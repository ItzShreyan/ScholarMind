import { NextResponse } from "next/server";
import { normalizeAIText, normalizeErrorMessage } from "@/lib/ai/util";
import { extractStructuredOutputWithReasoning } from "@/lib/ai/strip-reasoning";
import { getOpenRouterKeys } from "@/lib/ai/openrouter-keys";
import {
  estimateRequestReservation,
  estimateUsagePayload,
  formatTokenExhaustionResponse,
  reconcileTokenUsage,
  reserveTokenUsage,
  type TokenTier
} from "@/lib/ai/tokens";
import { prepareStudioSources } from "@/lib/ai/prepared-sources";
import { getUserPreferences } from "@/lib/db/queries";
import { buildResponseStyleInstruction } from "@/lib/preferences/defaults";
import { getSiteSettings } from "@/lib/site-settings";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { geminiProvider } from "@/lib/ai/providers/gemini";
import { buildOpenRouterContent } from "@/lib/ai/providers/openrouter-content";
import {
  CHAT_MODELS,
  getModelChain,
  normalizeModelChoice,
  resolveChatModel,
  type ChatModelChoice
} from "@/lib/ai/models";
import {
  streamChatCompletion,
  type ChatStreamEvent,
  type ProviderMessage
} from "@/lib/ai/openrouter-stream";
import { buildChatSystemPrompt } from "@/lib/ai/prompts/chat-system";
import { learningModeInstruction, normalizeLearningMode } from "@/lib/ai/learning-modes";
import {
  normalizeWebSearchMode,
  planWebResearch,
  type WebSearchMode
} from "@/lib/ai/research-intent";
import { researchWeb, type WebCitation } from "@/lib/ai/web-research";
import { researchWebDeep } from "@/lib/ai/deep-research";
import { studentFacingFailure, type ProviderFailureClass } from "@/lib/ai/providers/error-class";

function normalizeHistory(history: unknown): Array<{ role: "user" | "assistant"; content: string }> {
  if (!Array.isArray(history)) return [];

  return history
    .slice(-8)
    .flatMap((item) => {
      const record = item as { role?: string; content?: unknown };
      const content = normalizeAIText(record?.content);
      if (!content) return [];

      return [{
        role: record?.role === "assistant" || record?.role === "ai" ? "assistant" : "user",
        content
      } satisfies { role: "user" | "assistant"; content: string }];
    });
}

type ScholarMindMeta = {
  model: string;
  tier: string;
  choice: ChatModelChoice;
  auto: boolean;
  reason: string;
  /**
   * Live web sources that informed this answer. Present only when a search
   * actually ran and returned something, so the UI can list real citations
   * rather than implying research that never happened.
   */
  sources?: Array<WebCitation & { excerpt?: string }>;
  research?: {
    mode: WebSearchMode;
    depth: "quick" | "deep";
    queries: string[];
    domains: string[];
    degraded?: string;
    conflicts: number;
    tensions?: Array<{ topic?: string; a?: string; b?: string; sourceA?: string; sourceB?: string }>;
  };
};

/** One SSE frame in the exact shape the client already parses. */
function sseFrame(
  delta: { content?: string; reasoning?: string },
  meta?: ScholarMindMeta
): string {
  return `data: ${JSON.stringify({
    choices: [{ delta: { content: delta.content ?? "", reasoning: delta.reasoning ?? "" } }],
    ...(meta ? { scholarMind: meta } : {})
  })}\n\n`;
}

function buildMeta(
  model: string,
  tier: string,
  choice: ChatModelChoice,
  reason: string
): ScholarMindMeta {
  return { model, tier, choice, auto: choice === "auto", reason };
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Sign in to use the AI tutor." }, { status: 401 });
    }

    const { input } = await req.json();
    const apiKeys = getOpenRouterKeys();
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

    if (!apiKeys.length && !geminiConfigured) {
      return NextResponse.json(
        { error: "Missing an AI provider key. Add GEMINI_API_KEY or OPENROUTER_API_KEY in .env.local, then restart npm run dev." },
        { status: 400 }
      );
    }

    const message = normalizeAIText(input?.message || input?.prompt || "");
    if (!message) {
      return NextResponse.json({ error: "No chat message was provided." }, { status: 400 });
    }

    const requestStartedAt = Date.now();
    const [siteSettings, userPrefs] = await Promise.all([
      getSiteSettings(supabase),
      getUserPreferences(user.id, supabase).catch(() => null)
    ]);

    if (!siteSettings.featureFlags.aiChat) {
      return NextResponse.json(
        { error: "AI Chat is temporarily paused by the site owner.", code: "feature_disabled" },
        { status: 503 }
      );
    }

    const includeStudioContext =
      typeof input?.includeStudioContext === "boolean"
        ? input.includeStudioContext
        : userPrefs?.aiIncludeStudioContext ?? true;

    const clientContext = includeStudioContext ? normalizeAIText(input?.context || "") : "";
    const screenContext = normalizeAIText(input?.screenContext || "");

    const prepared =
      includeStudioContext && input?.sessionId
        ? await prepareStudioSources({
            supabase,
            userId: user.id,
            sessionId: input.sessionId,
            query: message,
            includeImages: siteSettings.featureFlags.imageAnalysis,
            maxCharacters: 12000,
            maxChunks: 12
          })
        : {
            sources: [],
            contextText: "",
            imageAttachments: [],
            warnings: [],
            readyCount: 0,
            failedCount: 0,
            totalCount: 0
          };

    const context = includeStudioContext ? prepared.contextText || clientContext : "";
    const vision = {
      attachments: prepared.imageAttachments,
      warnings: prepared.warnings
    };
    const history = normalizeHistory(input?.history || input?.messages);

    const learningModeId = normalizeLearningMode(input?.learningMode ?? userPrefs?.aiLearningMode);
    const modeInstruction = learningModeInstruction(learningModeId);
    const responseStyleInstruction = buildResponseStyleInstruction(userPrefs?.aiResponseStyle ?? []);

    let choice = normalizeModelChoice(input?.modelChoice ?? userPrefs?.aiModelPreference);
    if (!siteSettings.featureFlags.proModel && choice === "pro") {
      choice = "flash";
    }
    const hasImages = vision.attachments.length > 0 && siteSettings.featureFlags.visionModel;
    const resolved = resolveChatModel(choice, message, hasImages);
    const effectiveTier = (!siteSettings.featureFlags.proModel && resolved.tier === "pro" ? "flash" : resolved.tier) as TokenTier;
    const models = hasImages
      ? getModelChain("vision")
      : choice === "auto"
        ? Array.from(new Set([resolved.modelId, ...getModelChain(effectiveTier as "pro" | "flash")]))
        : getModelChain(choice);

    const tokenReservation = await reserveTokenUsage(supabase, {
      userId: user.id,
      requestType: hasImages ? "vision" : "chat",
      feature: "chat",
      tier: effectiveTier,
      reservedTokens: estimateRequestReservation({
        promptText: `${message}\n${history.map((h) => h.content).join("\n")}`,
        contextText: `${context}\n${screenContext}`,
        expectedOutputTokens: 1400,
        imageCount: vision.attachments.length
      }),
      limits: {
        dailyAllowance: siteSettings.tokenDailyAllowance,
        monthlyAllowance: siteSettings.tokenMonthlyAllowance,
        globalDailyBudget: siteSettings.globalDailyTokenBudget,
        globalMonthlyBudget: siteSettings.globalMonthlyTokenBudget,
        requestsPerMinute: siteSettings.requestsPerMinute
      }
    });

    if (!tokenReservation.allowed) {
      return NextResponse.json(formatTokenExhaustionResponse(tokenReservation), { status: 429 });
    }

    const releaseUsage = async () => {
      await reconcileTokenUsage(supabase, {
        requestId: tokenReservation.requestId,
        status: "failed",
        latencyMs: Date.now() - requestStartedAt,
        errorClass: "chat_failed"
      });
    };

    const rawWebSearchMode: WebSearchMode = normalizeWebSearchMode(
      input?.webSearchMode ??
        (userPrefs?.aiWebResearch === "off"
          ? "off"
          : userPrefs?.aiWebResearch === "when_requested"
            ? "off"
            : "auto")
    );
    const allowWebSearch = siteSettings.featureFlags.webSearch;
    const allowDeepResearch = siteSettings.featureFlags.deepResearch && !siteSettings.researchModeLocked;
    const effectiveWebMode: WebSearchMode = !allowWebSearch
      ? "off"
      : rawWebSearchMode === "deep" && !allowDeepResearch
        ? "on"
        : rawWebSearchMode === "auto" && learningModeId === "research"
          ? "on"
          : rawWebSearchMode;

    const webSearchMode: WebSearchMode = effectiveWebMode;
    const researchPlan = planWebResearch(webSearchMode, message, {
      hasSourceContext: Boolean(context.trim())
    });

    let researchSummary = "";
    let researchSources: Array<WebCitation & { excerpt?: string }> = [];
    let researchMeta: ScholarMindMeta["research"] | undefined;

    if (researchPlan.search && researchPlan.depth === "deep") {
      const deep = await researchWebDeep(message);
      if (deep.used) {
        researchSummary = deep.summary;
        researchSources = deep.citations.map((citation) => ({
          title: citation.title,
          url: citation.url,
          source: citation.source,
          trustLabel: citation.trustLabel,
          excerpt: citation.excerpt
        }));
        researchMeta = {
          mode: webSearchMode,
          depth: "deep",
          queries: deep.queries,
          domains: deep.domains,
          conflicts: deep.tensions.length,
          tensions: deep.tensions.slice(0, 4).map((t) => ({
            topic: (t as { topic?: string; claim?: string }).topic ?? (t as { claim?: string }).claim,
            a: (t as { quoteA?: string; a?: string }).quoteA ?? (t as { a?: string }).a,
            b: (t as { quoteB?: string; b?: string }).quoteB ?? (t as { b?: string }).b,
            sourceA: (t as { sourceA?: string }).sourceA,
            sourceB: (t as { sourceB?: string }).sourceB
          })),
          ...(deep.degraded ? { degraded: deep.degraded } : {})
        };
      } else if (deep.degraded) {
        researchMeta = {
          mode: webSearchMode,
          depth: "deep",
          queries: deep.queries,
          domains: [],
          conflicts: 0,
          degraded: deep.degraded
        };
      }
    } else if (researchPlan.search) {
      const quick = await researchWeb(message);
      if (quick.used) {
        researchSummary = quick.summary;
        researchSources = quick.citations;
        researchMeta = {
          mode: webSearchMode,
          depth: "quick",
          queries: [],
          domains: Array.from(
            new Set(
              quick.citations
                .map((citation) => {
                  try {
                    return new URL(citation.url).hostname.replace(/^www\./, "");
                  } catch {
                    return "";
                  }
                })
                .filter(Boolean)
            )
          ),
          conflicts: 0
        };
      }
    }

    const meta: ScholarMindMeta = {
      ...buildMeta(
        resolved.modelId,
        effectiveTier,
        choice,
        resolved.decision
          ? `Auto chose ${CHAT_MODELS[resolved.decision.tier].label}${
              resolved.decision.signals.length ? ` — this ${resolved.decision.signals.join(", ")}` : ""
            }`
          : `${CHAT_MODELS[choice as "pro" | "flash"]?.label ?? "Selected"} model`
      ),
      ...(researchSources.length ? { sources: researchSources } : {}),
      ...(researchMeta ? { research: researchMeta } : {})
    };

    const messages: ProviderMessage[] = [
      {
        role: "system",
        content: buildChatSystemPrompt(
          context,
          screenContext,
          researchSummary,
          modeInstruction,
          responseStyleInstruction
        )
      },
      ...history.map((item) => ({ role: item.role, content: item.content } satisfies ProviderMessage)),
      { role: "user", content: buildOpenRouterContent(message, vision.attachments) }
    ];

    if (hasImages) {
      console.info("openrouter_vision_chat_request", {
        userId: user.id,
        sessionId: input?.sessionId,
        imageCount: vision.attachments.length,
        model: resolved.modelId
      });
    }

    if (!apiKeys.length) {
      return await respondWithGeminiFallback({
        userId: user.id,
        message,
        context,
        screenContext,
        history,
        vision,
        releaseUsage
      });
    }

    /*
     * Peek the first event before committing to a streaming response.
     *
     * This is what keeps correct HTTP semantics: if every model and key fails
     * we can still return a JSON 400 and release the reserved usage, instead of
     * opening a 200 stream that immediately dies.
     */
    const correlationId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`;

    const iterator = streamChatCompletion({
      messages,
      models,
      apiKeys,
      tier: effectiveTier,
      temperature: 0.35,
      maxTokens: 1400,
      includeReasoning: effectiveTier !== "vision" || hasImages,
      referer: getSiteUrl(),
      sort: effectiveTier === "flash" ? "throughput" : undefined,
      allowFallbacks: siteSettings.featureFlags.providerFailover,
      maxKeyAttempts: 3,
      signal: req.signal,
      onFailure: (info) => {
        console.warn("openrouter_stream_failure", {
          correlationId,
          userId: user.id,
          model: info.model,
          failure: info.failure,
          status: info.status,
          detail: info.detail.slice(0, 160)
        });
      }
    });

    const first = await iterator.next();

    const firstFailure =
      first.done
        ? { message: studentFacingFailure("empty").message, code: "ai_unavailable", failure: "empty" as ProviderFailureClass }
        : first.value.type === "error"
          ? first.value
          : null;

    if (firstFailure) {
      console.error("chat_stream_failed_before_first_token", {
        correlationId,
        userId: user.id,
        failure: firstFailure.failure,
        code: firstFailure.code
      });

      if (geminiConfigured && firstFailure.failure !== "timeout" && firstFailure.code !== "aborted") {
        return await respondWithGeminiFallback({
          userId: user.id,
          message,
          context,
          screenContext,
          history,
          vision,
          releaseUsage,
          priorFailure: firstFailure.message
        });
      }

      await releaseUsage();
      const safe = studentFacingFailure(firstFailure.failure);
      return NextResponse.json(
        { error: firstFailure.message || safe.message, code: firstFailure.code || safe.code },
        { status: safe.httpStatus }
      );
    }

    /*
     * `IteratorResult` types `value` as `ChatStreamEvent | void`, so `done` has
     * to be narrowed before the event can be read off it. At this point the
     * first event is known to be a real `model` event.
     */
    const firstEvent = first.done ? undefined : (first.value as ChatStreamEvent);
    if (!firstEvent || firstEvent.type !== "model") {
      await releaseUsage();
      return NextResponse.json({ error: "The AI stream returned an unexpected first event." }, { status: 400 });
    }

    const encoder = new TextEncoder();
    let streamedOutput = "";
    let activeModel = firstEvent.model;
    let fallbackUsed = Boolean(firstEvent.fallbackUsed);
    let ttftMs: number | null = null;
    let verifiedUsage: { inputTokens: number; outputTokens: number; totalTokens: number } | null = null;
    let reconciled = false;

    const finalizeUsage = async (status: "completed" | "cancelled" | "failed", errorClass?: string) => {
      if (reconciled) return;
      reconciled = true;
      const est = estimateUsagePayload(
        `${message}\n${context}\n${screenContext}\n${history.map((h) => h.content).join("\n")}`,
        streamedOutput
      );
      const usage = verifiedUsage
        ? { ...verifiedUsage, measurement: "verified" as const }
        : est;
      await reconcileTokenUsage(supabase, {
        requestId: tokenReservation.requestId,
        status,
        inputTokens: status === "failed" ? 0 : usage.inputTokens,
        outputTokens: status === "failed" ? 0 : usage.outputTokens,
        totalTokens: status === "failed" ? 0 : usage.totalTokens,
        measurement: usage.measurement,
        model: activeModel,
        provider: "openrouter",
        tier: effectiveTier,
        latencyMs: Date.now() - requestStartedAt,
        ttftMs,
        errorClass: errorClass ?? null,
        fallbackUsed
      });
    };

    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        try {
          controller.enqueue(encoder.encode(sseFrame({}, { ...meta, model: firstEvent.model })));

          for await (const event of iterator) {
            if (event.type === "model") {
              activeModel = event.model;
              fallbackUsed = Boolean(event.fallbackUsed);
              controller.enqueue(encoder.encode(sseFrame({}, { ...meta, model: event.model })));
              continue;
            }

            if (event.type === "usage") {
              verifiedUsage = {
                inputTokens: event.inputTokens,
                outputTokens: event.outputTokens,
                totalTokens: event.totalTokens
              };
              continue;
            }

            if (event.type === "error") {
              controller.enqueue(encoder.encode(sseFrame({ content: `\n\n_${event.message}_` })));
              continue;
            }

            if (ttftMs === null && (event.content || event.reasoning)) {
              ttftMs = Date.now() - requestStartedAt;
            }
            streamedOutput += event.content || "";
            controller.enqueue(
              encoder.encode(sseFrame({ content: event.content, reasoning: event.reasoning }))
            );
          }

          await finalizeUsage(streamedOutput.trim() ? "completed" : "failed", streamedOutput.trim() ? undefined : "empty");
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        } catch (error) {
          await finalizeUsage(
            req.signal.aborted || streamedOutput.trim() ? "cancelled" : "failed",
            req.signal.aborted ? "aborted" : "stream_error"
          );
          controller.enqueue(
            encoder.encode(
              sseFrame({ content: `\n\n_${normalizeErrorMessage(error, "The answer stopped early.")}_` })
            )
          );
        } finally {
          if (!closed) {
            closed = true;
            controller.close();
          }
        }
      },
      async cancel() {
        await finalizeUsage("cancelled", "aborted");
      }
    });

    return new Response(body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Connection: "keep-alive",
        // Disable proxy buffering so tokens actually arrive incrementally.
        "X-Accel-Buffering": "no"
      }
    });
  } catch (error) {
    return NextResponse.json(
      { error: normalizeErrorMessage(error, "Unable to contact the AI tutor.") },
      { status: 400 }
    );
  }
}

/**
 * Gemini is the last-resort provider. Used only when every OpenRouter key and
 * model failed, and only when nothing has been streamed yet — so it can never
 * restarts an answer the student is already reading.
 */
async function respondWithGeminiFallback({
  userId,
  message,
  context,
  screenContext,
  history,
  vision,
  releaseUsage,
  priorFailure
}: {
  userId: string;
  message: string;
  context: string;
  screenContext: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  vision: { attachments: Array<{ mimeType: string; data: string; name: string }> };
  releaseUsage: () => Promise<void>;
  priorFailure?: string;
}) {
  try {
    const result = await geminiProvider.generate({
      action: "chat",
      prompt: message,
      context: [context, screenContext].filter(Boolean).join("\n\n"),
      history,
      sessionId: undefined,
      imageAttachments: vision.attachments
    });

    const normalized = extractStructuredOutputWithReasoning(result.text);
    if (normalized.text.trim()) {
      console.info("chat_gemini_fallback_succeeded", {
        userId,
        imageCount: vision.attachments.length,
        priorFailure: priorFailure ? "yes" : "no"
      });

      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              sseFrame(
                {},
                buildMeta("gemini-fallback", "gemini", "auto", "OpenRouter was unavailable, so Gemini answered")
              )
            )
          );
          controller.enqueue(
            encoder.encode(sseFrame({ content: normalized.text, reasoning: normalized.reasoning }))
          );
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      });

      return new Response(body, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "X-Accel-Buffering": "no"
        }
      });
    }

    await releaseUsage();
    return NextResponse.json({ error: "Gemini returned an empty chat message." }, { status: 400 });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown Gemini error";
    console.error("chat_gemini_fallback_failed", {
      userId,
      imageCount: vision.attachments.length,
      message: detail
    });
    await releaseUsage();
    // Never surface raw provider detail to the student — keep it in the log.
    const safe = studentFacingFailure("unavailable");
    return NextResponse.json(
      { error: priorFailure || safe.message, code: safe.code },
      { status: safe.httpStatus }
    );
  }
}
