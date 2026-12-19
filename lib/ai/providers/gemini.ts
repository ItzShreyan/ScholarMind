import { GoogleGenerativeAI } from "@google/generative-ai";
import { AIProvider } from "@/lib/ai/types";
import { buildPrompt } from "@/lib/ai/prompt";
import { normalizeAIText } from "@/lib/ai/util";
import {
  classifyProviderFailure,
  classifyThrownError,
  providerHttpError
} from "@/lib/ai/providers/error-class";
import { isCoolingDown, recordProviderFailure, recordProviderSuccess } from "@/lib/ai/providers/health";

/**
 * Gemini model chain.
 *
 * `GEMINI_MODEL` is tried first when configured; the rest are model ids the
 * Google Generative AI SDK currently serves. A 404 (retired model) or 503
 * (temporary outage) moves to the next candidate instead of failing the
 * request outright.
 */
function geminiModelChain(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  return Array.from(
    new Set([configured, "gemini-2.5-flash", "gemini-2.0-flash"].filter(Boolean) as string[])
  );
}

export const geminiProvider: AIProvider = {
  name: "gemini",
  async generate(input) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
    const client = new GoogleGenerativeAI(apiKey);
    const prompt = buildPrompt(input);
    const parts = input.imageAttachments?.length
      ? [
        { text: prompt },
        ...input.imageAttachments.map((image) => ({
          inlineData: { mimeType: image.mimeType, data: image.data }
        }))
      ]
      : prompt;

    let lastStatus: number | undefined;
    let lastReason = "Gemini failed";

    for (const modelId of geminiModelChain()) {
      if (isCoolingDown("gemini", modelId)) continue;

      try {
        const startedAt = Date.now();
        const model = client.getGenerativeModel({ model: modelId });
        const result = await model.generateContent(parts);
        const text = normalizeAIText(result.response.text());
        if (!text) {
          recordProviderFailure("gemini", "empty", { model: modelId, reason: "empty response" });
          lastReason = "empty response";
          continue;
        }
        recordProviderSuccess("gemini", modelId);
        const um = result.response.usageMetadata;
        const hasVerifiedUsage =
          um &&
          typeof um.promptTokenCount === "number" &&
          typeof um.candidatesTokenCount === "number";
        return {
          provider: "gemini",
          text,
          model: modelId,
          latencyMs: Date.now() - startedAt,
          usage: hasVerifiedUsage
            ? {
              inputTokens: um.promptTokenCount ?? 0,
              outputTokens: um.candidatesTokenCount ?? 0,
              totalTokens:
                um.totalTokenCount ?? (um.promptTokenCount ?? 0) + (um.candidatesTokenCount ?? 0),
              measurement: "verified" as const
            }
            : undefined
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error ?? "Gemini failed");
        // The SDK surfaces status in the message string ("[503 Service Unavailable]"
        // or "404 models/... is not found").
        const statusMatch = message.match(/\b(400|401|403|404|429|50[0-9])\b/);
        const status = statusMatch ? Number(statusMatch[1]) : undefined;
        const classified = status
          ? classifyProviderFailure({ status, detail: message })
          : classifyThrownError(error);
        lastStatus = status;
        lastReason = classified.detail;
        recordProviderFailure("gemini", classified.failure, { model: modelId, reason: classified.detail });
        // Retired model / temporary outage / rate limit → try the next model.
        continue;
      }
    }

    throw providerHttpError(`Gemini failed: ${lastReason}`, lastStatus);
  }
};
