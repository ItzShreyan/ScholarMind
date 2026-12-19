/**
 * Streaming chat completion with classified failover.
 *
 * Two behaviours matter and are easy to confuse:
 *
 *   1. Failing over *before* the first token. We can pick another model or key
 *      and the student never notices beyond a short "trying another model".
 *   2. Failing *after* tokens have arrived. We can no longer swap models
 *      without visibly restarting the answer, so the partial text stays and an
 *      in-band note is sent instead.
 *
 * Every non-2xx response is classified (see `error-class.ts`). A 404 means the
 * model is gone and gets a long cooldown; a 429 rotates a key once and cools
 * the model briefly; a 503 "content safety screening unavailable" is an outage
 * that no key rotation can fix, so it cools the model and moves on.
 */

import { normalizeAIText, normalizeErrorMessage } from "@/lib/ai/util";
import {
  classifyProviderFailure,
  classifyThrownError,
  parseRetryAfter,
  studentFacingFailure,
  type ProviderFailureClass
} from "@/lib/ai/providers/error-class";
import { isCoolingDown, recordProviderFailure, recordProviderSuccess } from "@/lib/ai/providers/health";
import type { OpenRouterContent } from "@/lib/ai/providers/openrouter-content";

export type ProviderMessage = {
  role: "system" | "user" | "assistant";
  content: OpenRouterContent;
};

export type ChatStreamEvent =
  /** Emitted once, before any token, so the UI can label the answer. */
  | { type: "model"; model: string; tier: string; fallbackUsed?: boolean }
  | { type: "delta"; content: string; reasoning: string }
  /** Real token usage emitted by the provider when stream_options.include_usage is enabled. */
  | { type: "usage"; inputTokens: number; outputTokens: number; totalTokens: number; measurement: "verified" }
  /** A note the API route may surface. `message` is student-safe. */
  | { type: "error"; message: string; code: string; failure: ProviderFailureClass };

export type ProviderRoutingSort = "throughput" | "latency" | "price";

export type StreamChatOptions = {
  messages: ProviderMessage[];
  /** Model ids in preference order. The first that responds wins. */
  models: string[];
  apiKeys: string[];
  /** The tier label forwarded to the UI (`pro`, `flash` or `vision`). */
  tier: string;
  temperature: number;
  maxTokens: number;
  includeReasoning: boolean;
  referer: string;
  /** Aborts a stalled stream that has produced nothing for this long. */
  idleTimeoutMs?: number;
  /** Provider sort preference for interactive tiers. */
  sort?: ProviderRoutingSort;
  /** Allow OpenRouter to fail over between upstream providers. */
  allowFallbacks?: boolean;
  /**
   * How many keys to try for one model before moving on. Caps the "ten key
   * stampede": a provider-wide rate limit is not fixed by the tenth key.
   */
  maxKeyAttempts?: number;
  /** Optional caller cancellation (the student pressed Stop). */
  signal?: AbortSignal;
  /** Safe, secret-free telemetry hook for the route's structured logs. */
  onFailure?: (info: { model: string; failure: ProviderFailureClass; status: number | null; detail: string }) => void;
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_IDLE_TIMEOUT_MS = 45_000;
const DEFAULT_MAX_KEY_ATTEMPTS = 3;

function readDelta(payload: unknown): { content: string; reasoning: string } {
  const choice = (payload as { choices?: Array<{ delta?: Record<string, unknown> }> })?.choices?.[0];
  const delta = choice?.delta;
  if (!delta) return { content: "", reasoning: "" };

  const content = typeof delta.content === "string" ? delta.content : (normalizeAIText(delta.content) || "");
  let reasoning = typeof delta.reasoning === "string" ? delta.reasoning : (normalizeAIText(delta.reasoning) || "");

  if (!reasoning && Array.isArray(delta.reasoning_details)) {
    reasoning = (delta.reasoning_details as Array<{ text?: unknown }>)
      .map((detail) => (typeof detail?.text === "string" ? detail.text : normalizeAIText(detail?.text)))
      .filter(Boolean)
      .join("");
  }

  return { content, reasoning };
}

/** The most useful single class to report when every model failed. */
function summariseFailures(failures: ProviderFailureClass[]): ProviderFailureClass {
  const ordered: ProviderFailureClass[] = ["rate_limit", "timeout", "unavailable", "server", "network", "empty", "not_found", "bad_request", "auth", "credits", "unknown"];
  for (const candidate of ordered) {
    if (failures.includes(candidate)) return candidate;
  }
  return "unknown";
}

export async function* streamChatCompletion(
  options: StreamChatOptions
): AsyncGenerator<ChatStreamEvent, void, unknown> {
  const idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
  const maxKeyAttempts = Math.max(1, options.maxKeyAttempts ?? DEFAULT_MAX_KEY_ATTEMPTS);
  const failureClasses: ProviderFailureClass[] = [];
  const logFailures: Array<{ model: string; failure: ProviderFailureClass; status: number | null; detail: string }> = [];

  for (const model of options.models) {
    // A model that just returned a 404 or a 503 does not need asking again yet.
    if (isCoolingDown("openrouter", model)) {
      continue;
    }

    const keysForModel = options.apiKeys.slice(0, maxKeyAttempts);
    let shouldCoolModel = false;
    let modelFailure: ProviderFailureClass | null = null;
    let retryAfterMs: number | null = null;

    for (const [keyIndex, apiKey] of keysForModel.entries()) {
      if (options.signal?.aborted) {
        yield {
          type: "error",
          message: "The answer was stopped.",
          code: "aborted",
          failure: "timeout"
        };
        return;
      }

      const controller = new AbortController();
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      const resetIdleTimer = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => controller.abort(), idleTimeoutMs);
      };
      const onCallerAbort = () => controller.abort();
      if (options.signal) {
        if (options.signal.aborted) controller.abort();
        else options.signal.addEventListener("abort", onCallerAbort, { once: true });
      }

      let response: Response;
      try {
        resetIdleTimer();
        const body: Record<string, unknown> = {
          model,
          messages: options.messages,
          temperature: options.temperature,
          max_tokens: options.maxTokens,
          stream: true,
          stream_options: { include_usage: true },
          include_reasoning: options.includeReasoning,
          reasoning: { exclude: !options.includeReasoning }
        };
        if (options.sort || options.allowFallbacks !== false) {
          body.provider = {
            ...(options.sort ? { sort: options.sort } : {}),
            allow_fallbacks: options.allowFallbacks !== false
          };
        }

        response = await fetch(OPENROUTER_URL, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
            "HTTP-Referer": options.referer,
            "X-Title": "ScholarMind"
          },
          body: JSON.stringify(body)
        });
      } catch (error) {
        if (idleTimer) clearTimeout(idleTimer);
        if (options.signal) options.signal.removeEventListener("abort", onCallerAbort);

        if (options.signal?.aborted) {
          yield { type: "error", message: "The answer was stopped.", code: "aborted", failure: "timeout" };
          return;
        }

        const classified = classifyThrownError(error);
        failureClasses.push(classified.failure);
        modelFailure = classified.failure;
        logFailures.push({ model, failure: classified.failure, status: classified.status, detail: classified.detail });
        options.onFailure?.({ model, failure: classified.failure, status: classified.status, detail: classified.detail });
        // A network blip / timeout is not fixed by changing key: move to the
        // next model after a brief pause.
        shouldCoolModel = false;
        break;
      }

      if (!response.ok) {
        if (idleTimer) clearTimeout(idleTimer);
        if (options.signal) options.signal.removeEventListener("abort", onCallerAbort);

        const detail = normalizeErrorMessage(
          await response.text().catch(() => ""),
          `OpenRouter failed with status ${response.status}.`
        );
        const retryAfter = parseRetryAfter(response.headers.get("retry-after"));
        const classified = classifyProviderFailure({
          status: response.status,
          detail,
          retryAfter: response.headers.get("retry-after")
        });
        retryAfterMs = classified.retryAfterMs ?? retryAfter;

        failureClasses.push(classified.failure);
        modelFailure = classified.failure;
        logFailures.push({ model, failure: classified.failure, status: response.status, detail: classified.detail });
        options.onFailure?.({ model, failure: classified.failure, status: response.status, detail: classified.detail });

        // Rotate to the next key only when the problem is key-scoped and we
        // have not already burned our key budget.
        if (classified.rotateKey && keyIndex < keysForModel.length - 1) {
          continue;
        }

        // Otherwise this model is done for this request. Cool it down so the
        // next chat turn does not wait on it again.
        shouldCoolModel = classified.cooldown;
        break;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        if (idleTimer) clearTimeout(idleTimer);
        if (options.signal) options.signal.removeEventListener("abort", onCallerAbort);
        failureClasses.push("empty");
        modelFailure = "empty";
        shouldCoolModel = true;
        break;
      }

      yield { type: "model", model, tier: options.tier, fallbackUsed: model !== options.models[0] };

      const decoder = new TextDecoder();
      let buffer = "";
      let sentAnyToken = false;
      let sawError = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          resetIdleTimer();
          buffer += decoder.decode(value, { stream: true });

          const parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() ?? "";

          for (const part of parts) {
            for (const line of part.split(/\r?\n/)) {
              if (!line.startsWith("data:")) continue;
              const payload = line.replace(/^data:\s*/, "").trim();
              if (!payload || payload === "[DONE]") continue;

              let parsed: unknown;
              try {
                parsed = JSON.parse(payload);
              } catch {
                continue;
              }

              const upstreamError = (parsed as { error?: { message?: unknown; code?: unknown } })?.error;
              if (upstreamError) {
                sawError = true;
                const detail = normalizeErrorMessage(upstreamError, "provider error");
                const classified = classifyProviderFailure({ detail });
                failureClasses.push(classified.failure);
                logFailures.push({ model, failure: classified.failure, status: classified.status, detail: classified.detail });
                continue;
              }

              const usageObj = (parsed as {
                usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
              })?.usage;
              if (
                usageObj &&
                (typeof usageObj.prompt_tokens === "number" ||
                  typeof usageObj.completion_tokens === "number" ||
                  typeof usageObj.total_tokens === "number")
              ) {
                const inputTokens = Math.max(0, Math.round(usageObj.prompt_tokens ?? 0));
                const outputTokens = Math.max(0, Math.round(usageObj.completion_tokens ?? 0));
                const totalTokens = Math.max(
                  inputTokens + outputTokens,
                  Math.round(usageObj.total_tokens ?? 0)
                );
                yield {
                  type: "usage",
                  inputTokens,
                  outputTokens,
                  totalTokens,
                  measurement: "verified"
                };
              }

              const delta = readDelta(parsed);
              if (!delta.content && !delta.reasoning) continue;

              sentAnyToken = true;
              yield { type: "delta", content: delta.content, reasoning: delta.reasoning };
            }
          }
        }
      } catch (error) {
        if (!sentAnyToken) {
          const classified = classifyThrownError(error);
          failureClasses.push(classified.failure);
          modelFailure = classified.failure;
          logFailures.push({ model, failure: classified.failure, status: classified.status, detail: classified.detail });
        }
      } finally {
        if (idleTimer) clearTimeout(idleTimer);
        if (options.signal) options.signal.removeEventListener("abort", onCallerAbort);
        reader.cancel().catch(() => undefined);
      }

      if (sentAnyToken) {
        // A real answer arrived. Clear the model's cooldown even if the stream
        // ended with a late provider hiccup.
        recordProviderSuccess("openrouter", model);
        return;
      }

      if (sawError) {
        shouldCoolModel = true;
        break;
      }

      failureClasses.push("empty");
      modelFailure = "empty";
      shouldCoolModel = true;
      break;
    }

    if (shouldCoolModel) {
      recordProviderFailure("openrouter", modelFailure ?? "unknown", {
        model,
        reason: logFailures[logFailures.length - 1]?.detail,
        retryAfterMs
      });
    }
  }

  const representative = summariseFailures(failureClasses);
  const safe = studentFacingFailure(representative);
  yield {
    type: "error",
    message: safe.message,
    code: safe.code,
    failure: representative
  };
}
