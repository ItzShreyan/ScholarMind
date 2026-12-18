import { AIProvider } from "@/lib/ai/types";
import { buildPrompt } from "@/lib/ai/prompt";
import { AIRequest } from "@/types";
import { fetchWithTimeout } from "@/lib/ai/providers/shared";
import { normalizeAIText, normalizeErrorMessage } from "@/lib/ai/util";
import {
  classifyProviderFailure,
  classifyThrownError,
  providerHttpError
} from "@/lib/ai/providers/error-class";
import { isCoolingDown, recordProviderFailure, recordProviderSuccess } from "@/lib/ai/providers/health";

async function streamResponseToText(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let accumulated = "";
  let buffer = "";

  const drain = (chunk: string) => {
    for (const line of chunk.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const payload = line.replace(/^data:\s*/, "").trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        const fragment = (json.choices?.[0]?.delta?.content as string) || "";
        accumulated += fragment;
      } catch {
        // Ignore malformed frames rather than failing the whole stream.
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newlineIndex: number;
    while ((newlineIndex = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 2);
      if (chunk) drain(chunk);
    }
  }

  if (buffer) drain(buffer);
  return accumulated;
}

function buildMessages(input: AIRequest) {
  const prompt = buildPrompt(input);
  const history = Array.isArray(input.history) ? input.history.filter((item) => normalizeAIText(item.content)) : [];
  if (!history.length) return [{ role: "user" as const, content: prompt }];
  return [...history, { role: "user" as const, content: prompt }];
}

/**
 * Model candidate chain.
 *
 * `GROQ_MODEL` is tried first if set; the remaining ids are ones Groq
 * currently serves. A 404 (the classic "Groq V2 failed: 404") means the model
 * id was retired — we move to the next rather than surfacing an error the
 * student cannot act on.
 */
function groqModelChain(): string[] {
  const configured = process.env.GROQ_MODEL?.trim();
  const defaults = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "openai/gpt-oss-20b"
  ];
  return Array.from(new Set([configured, ...defaults].filter(Boolean) as string[]));
}

export const groqProviderV2: AIProvider = {
  name: "groq_v2",
  async generate(input) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("Missing GROQ_API_KEY");
    const messages = buildMessages(input);
    const action = String(input.action || input.mode || "");
    const maxTokens =
      action === "notes"
        ? 5500
        : action === "exam"
          ? 4500
          : action === "quiz" || action === "flashcards"
            ? 2800
            : 1600;
    const timeoutMs =
      action === "notes" || action === "exam" ? 45000 : action === "quiz" || action === "flashcards" ? 30000 : 20000;

    let lastStatus: number | undefined;
    let lastReason = "Groq failed";

    for (const model of groqModelChain()) {
      if (isCoolingDown("groq_v2", model)) continue;

      try {
        const res = await fetchWithTimeout(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
              model,
              messages,
              temperature: action === "quiz" || action === "flashcards" ? 0.25 : 0.4,
              max_tokens: maxTokens,
              stream: true
            })
          },
          timeoutMs
        );

        if (!res.ok) {
          const detail = normalizeErrorMessage(await res.text().catch(() => ""), `Groq V2 failed: ${res.status}`);
          const classified = classifyProviderFailure({ status: res.status, detail });
          lastStatus = res.status;
          lastReason = classified.detail;
          recordProviderFailure("groq_v2", classified.failure, { model, reason: classified.detail });
          // Move to the next model regardless: 404 is a retired id, 429 is
          // rate-limiting this model, 5xx is transient.
          continue;
        }

        const rawText = await streamResponseToText(res);
        const text = normalizeAIText(rawText);
        if (!text) {
          recordProviderFailure("groq_v2", "empty", { model, reason: "empty stream" });
          lastReason = "empty stream";
          continue;
        }

        recordProviderSuccess("groq_v2", model);
        return { provider: "groq_v2" as const, text };
      } catch (error) {
        const classified = classifyThrownError(error);
        lastReason = classified.detail;
        recordProviderFailure("groq_v2", classified.failure, { model, reason: classified.detail });
      }
    }

    throw providerHttpError(`Groq V2 failed: ${lastReason}`, lastStatus);
  }
};
