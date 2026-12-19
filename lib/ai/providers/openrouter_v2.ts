import { AIProvider } from "@/lib/ai/types";
import { buildPrompt } from "@/lib/ai/prompt";
import { AIRequest } from "@/types";
import { fetchWithTimeout } from "@/lib/ai/providers/shared";
import { normalizeAIText, normalizeErrorMessage } from "@/lib/ai/util";
import { getOpenRouterKeys } from "@/lib/ai/openrouter-keys";
import {
  classifyProviderFailure,
  classifyThrownError,
  providerHttpError
} from "@/lib/ai/providers/error-class";
import { isCoolingDown, recordProviderFailure, recordProviderSuccess } from "@/lib/ai/providers/health";
import {
  buildOpenRouterContent,
  type OpenRouterContent
} from "@/lib/ai/providers/openrouter-content";
import { VISION_MODEL, getModelChain } from "@/lib/ai/models";
import { getSiteUrl } from "@/lib/site-url";

type OpenRouterMessage = {
  role: "user" | "assistant";
  content: OpenRouterContent;
};

type WorkspaceScreenshotDescriptionInput = {
  imageBase64: string;
  mimeType?: string;
  question: string;
};

export async function describeWorkspaceScreenshot({
  imageBase64,
  mimeType = "image/png",
  question
}: WorkspaceScreenshotDescriptionInput) {
  const apiKeys = getOpenRouterKeys();
  if (!apiKeys.length) throw new Error("Missing OPENROUTER_API_KEY");

  const prompt = [
    "Describe what's visible on screen relevant to answering the user's question.",
    "Focus on the currently visible workspace content, open note/page/tool, diagrams, text, tables, controls, and any visible student work.",
    "Be concise, factual, and do not answer the user's question directly; provide visual context for another tutor model.",
    `User question: ${question}`
  ].join("\n");

  const messages: OpenRouterMessage[] = [
    {
      role: "user",
      content: [
        { type: "text", text: prompt },
        {
          type: "image_url",
          image_url: { url: `data:${mimeType};base64,${imageBase64}` }
        }
      ]
    }
  ];

  const failures: string[] = [];

  for (const [index, apiKey] of apiKeys.entries()) {
    const res = await fetchWithTimeout(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": getSiteUrl(),
          "X-Title": "ScholarMind"
        },
        body: JSON.stringify({
          model: VISION_MODEL.id,
          messages,
          temperature: 0.15,
          max_tokens: 700,
          reasoning: { exclude: true },
          include_reasoning: false,
          stream: false
        })
      },
      30000
    );

    if (!res.ok) {
      const details = normalizeErrorMessage(await res.text(), `OpenRouter vision failed: ${res.status}`);
      failures.push(`key ${index + 1}: ${details}`);
      const classified = classifyProviderFailure({ status: res.status, detail: details });
      if (index < apiKeys.length - 1 && classified.rotateKey) continue;
      recordProviderFailure("openrouter", classified.failure, { model: VISION_MODEL.id, reason: classified.detail });
      throw providerHttpError(details, res.status);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const description = normalizeAIText(data?.choices?.[0]?.message?.content);
    if (!description) throw new Error("OpenRouter vision returned an empty screen description.");
    return description;
  }

  throw new Error(`OpenRouter vision keys failed. ${failures.join(" | ")}`);
}

function buildMessagesForModel(input: AIRequest, modelIsVisionCapable: boolean): OpenRouterMessage[] {
  const prompt = buildPrompt(input);
  const history = Array.isArray(input.history) ? input.history.filter((item) => normalizeAIText(item.content)) : [];
  // Only pass image attachments if the candidate model can actually read images.
  // Sending image_url to a text-only model causes OpenRouter 404: "No endpoints found that support image input"
  const imageAttachments = modelIsVisionCapable ? input.imageAttachments : undefined;
  const currentMessage = {
    role: "user" as const,
    content: buildOpenRouterContent(prompt, imageAttachments)
  };
  if (!history.length) return [currentMessage];
  return [...history, currentMessage];
}

export const openrouterProviderV2: AIProvider = {
  name: "openrouter_v2",
  async generate(input) {
    const apiKeys = getOpenRouterKeys();
    if (!apiKeys.length) throw new Error("Missing OPENROUTER_API_KEY");

    const hasImages = Boolean(input.imageAttachments?.length);
    const isStudy = input.action !== "chat";

    // Model candidates:
    // When images are present: Nemotron Super VL natively handles multimodal vision first.
    // When text-only: Flash model (baidu/ernie-5.5-flash) -> Nemotron Super VL -> Flint.
    const candidateModels: string[] = isStudy
      ? hasImages
        ? getModelChain("vision")
        : getModelChain("study")
      : hasImages
        ? getModelChain("vision")
        : getModelChain("flash");

    // Right-sized token limits so tools generate quickly without long delays
    const maxTokens =
      input.action === "notes"
        ? 2800
        : input.action === "exam"
          ? (input.examMode === "practice" ? 1600 : 2800)
          : input.action === "quiz" || input.action === "flashcards"
            ? 1200
            : input.action === "summary"
              ? 800
              : 1200;

    const temperature =
      input.action === "notes"
        ? 0.3
        : input.action === "quiz" || input.action === "flashcards"
          ? 0.2
          : input.action === "exam"
            ? 0.25
            : 0.3;

    // Fast per-attempt timeout (12s for tools, 18s for long notes/exams)
    const timeoutMs = input.action === "notes" || input.action === "exam" ? 18000 : 12000;

    const failures: string[] = [];
    const maxKeyAttempts = Math.min(apiKeys.length, 3);
    let lastStatus: number | undefined;
    let lastReason = "OpenRouter models failed";

    for (const model of candidateModels) {
      if (isCoolingDown("openrouter", model)) {
        failures.push(`${model}: cooling down`);
        continue;
      }

      const isVisionModel =
        model.includes("super-vl") ||
        model.includes("nano-omni") ||
        model.includes("gemma");

      const messages = buildMessagesForModel(input, isVisionModel);
      let modelFailed = false;

      for (const [keyIndex, apiKey] of apiKeys.slice(0, maxKeyAttempts).entries()) {
        try {
          const res = await fetchWithTimeout(
            "https://openrouter.ai/api/v1/chat/completions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
                "HTTP-Referer": getSiteUrl(),
                "X-Title": "ScholarMind"
              },
              body: JSON.stringify({
                model,
                messages,
                temperature,
                max_tokens: maxTokens,
                include_reasoning: false,
                provider: { sort: "throughput", allow_fallbacks: true }
              })
            },
            timeoutMs
          );

          if (!res.ok) {
            const details = normalizeErrorMessage(await res.text(), `OpenRouter V2 failed: ${res.status}`);
            const classified = classifyProviderFailure({
              status: res.status,
              detail: details,
              retryAfter: res.headers.get("retry-after")
            });
            failures.push(`${model} key ${keyIndex + 1}: ${classified.detail}`);
            lastStatus = res.status;
            lastReason = classified.detail;
            if (keyIndex < maxKeyAttempts - 1 && classified.rotateKey) {
              continue;
            }
            modelFailed = true;
            recordProviderFailure("openrouter", classified.failure, { model, reason: classified.detail });
            break;
          }

          const callStartedAt = Date.now();
          const data = (await res.json()) as {
            model?: string;
            choices?: Array<{ message?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          };
          const rawText = normalizeAIText(data?.choices?.[0]?.message?.content);
          if (rawText) {
            recordProviderSuccess("openrouter", model);
            const usageObj = data?.usage;
            const hasUsage =
              usageObj &&
              (typeof usageObj.prompt_tokens === "number" ||
                typeof usageObj.completion_tokens === "number" ||
                typeof usageObj.total_tokens === "number");
            const inputTokens = Math.max(0, Math.round(usageObj?.prompt_tokens ?? 0));
            const outputTokens = Math.max(0, Math.round(usageObj?.completion_tokens ?? 0));
            const totalTokens = Math.max(
              inputTokens + outputTokens,
              Math.round(usageObj?.total_tokens ?? 0)
            );
            return {
              provider: "openrouter_v2" as const,
              text: rawText,
              model: data?.model || model,
              fallbackUsed: model !== candidateModels[0],
              latencyMs: Date.now() - callStartedAt,
              usage: hasUsage
                ? {
                  inputTokens,
                  outputTokens,
                  totalTokens,
                  measurement: "verified" as const
                }
                : undefined
            };
          }
          failures.push(`${model}: empty content received`);
          modelFailed = true;
          recordProviderFailure("openrouter", "empty", { model, reason: "empty content received" });
        } catch (error) {
          const classified = classifyThrownError(error);
          failures.push(`${model}: ${classified.detail}`);
          lastReason = classified.detail;
          modelFailed = true;
          recordProviderFailure("openrouter", classified.failure, { model, reason: classified.detail });
          break;
        }
      }

      if (modelFailed) continue;
    }

    throw providerHttpError(`OpenRouter models failed: ${lastReason}`, lastStatus);
  }
};
