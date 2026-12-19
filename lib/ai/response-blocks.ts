/**
 * Typed structured output protocol for ScholarMind Assistant responses.
 *
 * Every model-emitted structured block is strictly validated with Zod at
 * runtime before rendering. Invalid blocks fall back safely to plain
 * sanitized markdown/code — raw HTML or scripts are never executed.
 */

import { z } from "zod";

export const chartPointSchema = z.object({
  label: z.string().min(1).max(80),
  value: z.number().finite()
});

export const chartBlockSchema = z.object({
  type: z.literal("chart").optional(),
  kind: z.enum(["bar", "line", "pie"]).default("bar"),
  title: z.string().max(120).optional(),
  unit: z.string().max(24).optional(),
  data: z.array(chartPointSchema).min(1).max(24)
});

export const dataAnalysisBlockSchema = z.object({
  type: z.literal("data_analysis").optional(),
  title: z.string().max(120).optional(),
  summary: z.string().min(1).max(600),
  columns: z.array(z.string().max(60)).min(1).max(10),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))).min(1).max(50),
  chart: chartBlockSchema.optional(),
  observations: z.array(z.string().max(280)).max(8).optional(),
  methodology: z.string().max(500).optional()
});

export const fileAnalysisBlockSchema = z.object({
  type: z.literal("file_analysis").optional(),
  fileName: z.string().min(1).max(160),
  mimeType: z.string().max(80).optional(),
  status: z.enum(["ready", "partial", "failed"]).default("ready"),
  facts: z.array(z.string().max(320)).max(12).default([]),
  observations: z.array(z.string().max(320)).max(12).optional(),
  warning: z.string().max(280).optional()
});

export const toolResultBlockSchema = z.object({
  type: z.literal("tool_result").optional(),
  jobId: z.string().max(120).optional(),
  resultId: z.string().max(120).optional(),
  action: z.string().max(40),
  title: z.string().max(140),
  status: z.enum(["queued", "running", "completed", "failed"]).default("completed"),
  summary: z.string().max(240).optional()
});

export const assistantResponseBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), content: z.string() }),
  z.object({ type: z.literal("math"), latex: z.string() }),
  z.object({ type: z.literal("code"), language: z.string(), code: z.string() }),
  z.object({
    type: z.literal("table"),
    columns: z.array(z.string()),
    rows: z.array(z.array(z.unknown()))
  }),
  z.object({ type: z.literal("chart"), config: chartBlockSchema }),
  z.object({ type: z.literal("data_analysis"), config: dataAnalysisBlockSchema }),
  z.object({ type: z.literal("steps"), steps: z.array(z.object({ title: z.string(), detail: z.string().optional() })) }),
  z.object({
    type: z.literal("practice"),
    question: z.string(),
    hint: z.string().optional(),
    expectedAnswer: z.string().optional()
  }),
  z.object({
    type: z.literal("sources"),
    sources: z.array(
      z.object({
        title: z.string(),
        url: z.string(),
        source: z.string().optional(),
        excerpt: z.string().optional()
      })
    )
  }),
  z.object({ type: z.literal("file_analysis"), config: fileAnalysisBlockSchema }),
  z.object({ type: z.literal("tool_result"), jobId: z.string().optional(), resultId: z.string().optional(), action: z.string(), title: z.string() })
]);

export type ChartBlockData = z.infer<typeof chartBlockSchema>;
export type DataAnalysisBlockData = z.infer<typeof dataAnalysisBlockSchema>;
export type FileAnalysisBlockData = z.infer<typeof fileAnalysisBlockSchema>;
export type ToolResultBlockData = z.infer<typeof toolResultBlockSchema>;
export type AssistantResponseBlock = z.infer<typeof assistantResponseBlockSchema>;

export function parseValidatedJsonBlock<T>(
  raw: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): T | null {
  try {
    const parsed = JSON.parse(raw);
    const res = schema.safeParse(parsed);
    return res.success ? res.data : null;
  } catch {
    return null;
  }
}

export function validateAssistantBlock(input: unknown): AssistantResponseBlock | null {
  const res = assistantResponseBlockSchema.safeParse(input);
  return res.success ? res.data : null;
}
