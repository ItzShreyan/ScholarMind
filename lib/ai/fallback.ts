/**
 * Non-streaming generation with a real fallback chain.
 *
 * The old chain asked *every* provider regardless of configuration, so a
 * deployment with only OpenRouter still spent time calling Together and
 * Gemini and then reported "Missing TOGETHER_API_KEY" as a failure. That is
 * not a fallback — it is noise.
 *
 * This version:
 *   - only includes providers whose key is actually configured,
 *   - skips a provider that recently failed (see `providers/health.ts`),
 *   - classifies each failure so a 404 and a 429 are handled differently,
 *   - turns the final failure into a typed, student-safe error, while the
 *     detailed reasons stay in the server log.
 */

import { createHash } from "crypto";
import { AIRequest } from "@/types";
import { getCached, setCached } from "@/lib/cache";
import { AIProvider } from "@/lib/ai/types";
import { geminiProvider } from "@/lib/ai/providers/gemini";
import { groqProvider } from "@/lib/ai/providers/groq";
import { groqProviderV2 } from "@/lib/ai/providers/groq_v2";
import { huggingFaceProvider } from "@/lib/ai/providers/huggingface";
import { localProvider } from "@/lib/ai/providers/local";
import { openrouterProviderV2 } from "@/lib/ai/providers/openrouter_v2";
import { togetherProvider } from "@/lib/ai/providers/together";
import { selectProvider } from "@/lib/ai/router";
import { normalizeAIText, normalizeErrorMessage } from "@/lib/ai/util";
import { extractStructuredOutput, looksLikeReasoningLeak } from "@/lib/ai/strip-reasoning";
import { hasOpenRouterKey } from "@/lib/ai/openrouter-keys";
import {
  classifyProviderFailure,
  classifyThrownError,
  statusFromError,
  studentFacingFailure,
  type ProviderFailureClass
} from "@/lib/ai/providers/error-class";
import { isCoolingDown, recordProviderFailure, recordProviderSuccess } from "@/lib/ai/providers/health";
import { AIServiceError } from "@/lib/ai/errors";

const providers: Record<string, AIProvider> = {
  gemini: geminiProvider,
  groq: groqProvider,
  groq_v2: groqProviderV2,
  huggingface: huggingFaceProvider,
  local: localProvider,
  openrouter_v2: openrouterProviderV2,
  together: togetherProvider
};

function env(value?: string | null) {
  return typeof value === "string" && value.trim().length > 0;
}

/** Whether this provider has the credentials to be worth attempting. */
export function isProviderConfigured(name: string): boolean {
  switch (name) {
    case "openrouter_v2":
      return hasOpenRouterKey();
    case "gemini":
      return env(process.env.GEMINI_API_KEY);
    case "groq":
    case "groq_v2":
      return env(process.env.GROQ_API_KEY);
    case "together":
      return env(process.env.TOGETHER_API_KEY);
    case "huggingface":
      return env(process.env.HUGGINGFACE_API_KEY);
    case "local":
      return true;
    default:
      return false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function hasRemoteProviderConfigured() {
  return ["openrouter_v2", "gemini", "groq", "together", "huggingface"].some(isProviderConfigured);
}

const remoteOnlyToolActions = new Set([
  "summary",
  "flashcards",
  "quiz",
  "notes",
  "exam",
  "concepts",
  "hard_mode",
  "study_plan",
  "insights"
]);

function inputForProvider(input: AIRequest, provider: AIProvider) {
  return provider.name === "gemini" || provider.name === "openrouter_v2"
    ? input
    : { ...input, imageAttachments: undefined };
}

function requiresRemoteAI(input: AIRequest) {
  return remoteOnlyToolActions.has(String(input.action || input.mode || ""));
}

function normalizeInput(input: AIRequest): AIRequest {
  const message = input.message || input.prompt || input.content || "";
  const mode = input.mode || input.action;
  const history = input.history?.slice(-8) ?? [];

  return {
    ...input,
    message,
    mode,
    history
  };
}

const groundingStopWords = new Set([
  "about", "answer", "because", "chapter", "content", "definition", "example",
  "explain", "explanation", "guide", "help", "learn", "material", "notes",
  "prompt", "question", "revise", "source", "sources", "step", "steps",
  "study", "summary", "teach", "topic", "tutor", "uploaded", "using",
  "what", "your"
]);

function groundingTerms(text: string) {
  return [...new Set(
    (text.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).filter((term) => !groundingStopWords.has(term))
  )];
}

function isGroundedEnough(text: string, input: AIRequest) {
  if (!input.context) return true;
  const response = text.toLowerCase();
  const contextTerms = groundingTerms(`${input.prompt || ""} ${input.context || ""}`).slice(0, 12);
  if (!contextTerms.length) return true;
  return contextTerms.some((term) => response.includes(term));
}

function isBadResponse(text: string, input: AIRequest): boolean {
  const normalized = (text || "").trim();
  if (!normalized) return true;
  if (normalized.toLowerCase() === "[object object]" || normalized === "{}") return true;

  const mode = String(input.mode || "");
  if (normalized.length < 10 && looksLikeReasoningLeak(text, mode)) return true;

  if (mode === "summary" && input.context && normalized.length < 30 && !isGroundedEnough(normalized, input)) {
    return true;
  }

  return false;
}

/** Summarise the failure classes into the single most useful one. */
function summariseFailure(failures: ProviderFailureClass[]): ProviderFailureClass {
  const ordered: ProviderFailureClass[] = ["rate_limit", "timeout", "unavailable", "server", "network", "empty", "not_found", "bad_request", "auth", "credits", "unknown"];
  for (const candidate of ordered) {
    if (failures.includes(candidate)) return candidate;
  }
  return "unknown";
}

type AttemptOutcome =
  | {
      ok: true;
      result: {
        text: string;
        provider: string;
        model?: string;
        usage?: import("@/lib/ai/types").AIUsageMeta;
        latencyMs?: number;
        fallbackUsed?: boolean;
      };
    }
  | { ok: false; failure: ProviderFailureClass; detail: string; status: number | null; retryAfter?: string | null };

async function attemptProvider(provider: AIProvider, input: AIRequest): Promise<AttemptOutcome> {
  const startedAt = Date.now();
  try {
    const result = await withTimeout(
      provider.generate(inputForProvider(input, provider)),
      input.imageAttachments?.length ? 25000 : 20000,
      provider.name
    );
    const normalizedText = extractStructuredOutput(normalizeAIText(result.text));
    if (normalizedText && !isBadResponse(normalizedText, input)) {
      return {
        ok: true,
        result: {
          ...result,
          text: normalizedText,
          latencyMs: result.latencyMs ?? Date.now() - startedAt
        }
      };
    }
    return { ok: false, failure: "empty", detail: "bad/empty response", status: null };
  } catch (error) {
    const message = normalizeErrorMessage(error);
    const status = statusFromError(error);
    const retryAfter = error && typeof error === "object" && "retryAfter" in error
      ? ((error as { retryAfter?: string | null }).retryAfter ?? null)
      : null;
    const classified = classifyProviderFailure({
      status,
      detail: message,
      retryAfter,
      isTimeoutMessage: /timed out/i.test(message)
    });
    // A plain parsing/thrown error without a status falls through to the
    // thrown classifier for a better guess.
    const finalClassified = status === null && classified.failure === "unknown"
      ? classifyThrownError(error)
      : classified;
    return {
      ok: false,
      failure: finalClassified.failure,
      detail: finalClassified.detail,
      status: finalClassified.status,
      retryAfter
    };
  }
}

export async function generateWithFallback(rawInput: AIRequest) {
  const input = normalizeInput(rawInput);
  const strictRemote = requiresRemoteAI(input);
  const contextHash = input.context
    ? createHash("md5").update(input.context).digest("hex").slice(0, 8)
    : "no-context";
  const imageHash = input.imageAttachments?.length
    ? createHash("md5").update(input.imageAttachments.map((image) => image.data).join("")).digest("hex").slice(0, 8)
    : "no-images";
  const cacheKey = JSON.stringify({
    v: 11,
    mode: input.mode,
    examMode: input.examMode,
    message: input.message,
    contextHash,
    imageHash
  });
  const cached = getCached(cacheKey);
  if (cached) {
    return {
      text: normalizeAIText(cached),
      provider: "cache" as const,
      model: undefined as string | undefined,
      usage: undefined as import("@/lib/ai/types").AIUsageMeta | undefined,
      latencyMs: 0,
      fallbackUsed: false
    };
  }

  if (strictRemote && !hasRemoteProviderConfigured()) {
    throw new AIServiceError({
      code: "ai_not_configured",
      message: "Study tools need an AI provider configured before they can run. Ask the site admin to add an AI provider key.",
      httpStatus: 503,
      detail: "No remote AI provider configured (OPENROUTER_API_KEY, GEMINI_API_KEY, GROQ_API_KEY all empty)."
    });
  }

  const selected = selectProvider(input);
  const primary = providers[selected];

  // Ordered attempt list: primary first, then configured fallbacks.
  const fallbackOrder: AIProvider[] = input.imageAttachments?.length
    ? [
        providers.openrouter_v2,
        providers.gemini,
        providers.groq_v2,
        providers.groq,
        providers.together,
        providers.huggingface
      ]
    : strictRemote
      ? [
          providers.openrouter_v2,
          providers.groq_v2,
          providers.groq,
          providers.gemini,
          providers.together,
          providers.huggingface
        ]
      : [
          providers.groq_v2,
          providers.groq,
          providers.gemini,
          providers.openrouter_v2,
          providers.together,
          providers.huggingface,
          providers.local
        ];

  const ordered: AIProvider[] = [];
  const seen = new Set<string>();
  for (const candidate of [primary, ...fallbackOrder]) {
    if (!candidate || seen.has(candidate.name)) continue;
    seen.add(candidate.name);
    if (!isProviderConfigured(candidate.name)) continue;
    if (strictRemote && candidate.name === "local") continue;
    ordered.push(candidate);
  }

  if (!ordered.length) {
    throw new AIServiceError({
      code: "ai_not_configured",
      message: "Study tools need an AI provider configured before they can run. Ask the site admin to add an AI provider key.",
      httpStatus: 503,
      detail: "No configured provider passed the allow-list for this request."
    });
  }

  const failures: string[] = [];
  const failureClasses: ProviderFailureClass[] = [];

  let attempts = 0;
  for (const provider of ordered) {
    if (isCoolingDown(provider.name)) {
      failures.push(`${provider.name}: cooling down`);
      continue;
    }

    const isFallback = attempts > 0;
    attempts += 1;
    const outcome = await attemptProvider(provider, input);
    if (outcome.ok) {
      recordProviderSuccess(provider.name);
      setCached(cacheKey, outcome.result.text);
      return {
        ...outcome.result,
        fallbackUsed: Boolean(outcome.result.fallbackUsed || isFallback)
      };
    }

    failures.push(`${provider.name}: ${outcome.detail}`);
    failureClasses.push(outcome.failure);
    recordProviderFailure(provider.name, outcome.failure, {
      reason: outcome.detail
    });
  }

  // Log the detail server-side only. The student gets a short, honest message.
  console.error("ai_generation_all_providers_failed", {
    action: input.action,
    mode: input.mode,
    failures: failures.slice(0, 6)
  });

  const representative = summariseFailure(failureClasses);
  const safe = studentFacingFailure(representative);

  throw new AIServiceError({
    code: safe.code,
    message: strictRemote
      ? "Study tools could not reach a working AI provider right now. Your sources are safe — press generate again in a moment."
      : safe.message,
    httpStatus: safe.httpStatus,
    detail: failures.join(" | ")
  });
}
