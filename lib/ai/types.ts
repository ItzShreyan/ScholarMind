import { AIRequest } from "@/types";

export type AIProviderName =
  | "gemini"
  | "groq"
  | "groq_v2"
  | "huggingface"
  | "openrouter"
  | "openrouter_v2"
  | "together"
  | "local";

export type AIUsageMeta = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  measurement: "verified" | "estimated";
};

export type AIResult = {
  provider: AIProviderName;
  text: string;
  model?: string;
  usage?: AIUsageMeta;
  latencyMs?: number;
  fallbackUsed?: boolean;
};

export interface AIProvider {
  name: AIProviderName;
  generate(input: AIRequest): Promise<AIResult>;
}
