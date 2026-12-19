"use client";

import type { ReactElement } from "react";
import { LoaderCircle } from "lucide-react";
import { AnswerBlock } from "@/components/dashboard/chat-blocks/AnswerBlock";
import { ChartBlock } from "@/components/dashboard/chat-blocks/ChartBlock";
import { CheckBlock } from "@/components/dashboard/chat-blocks/CheckBlock";
import { DataAnalysisBlock } from "@/components/dashboard/chat-blocks/DataAnalysisBlock";
import { FileAnalysisBlock } from "@/components/dashboard/chat-blocks/FileAnalysisBlock";
import { PracticeBlock } from "@/components/dashboard/chat-blocks/PracticeBlock";
import { StepsBlock } from "@/components/dashboard/chat-blocks/StepsBlock";
import { TermsBlock } from "@/components/dashboard/chat-blocks/TermsBlock";
import { ToolResultBlock } from "@/components/dashboard/chat-blocks/ToolResultBlock";
import {
  parseAnswer,
  parseCheck,
  parsePractice,
  parseSteps,
  parseTerms
} from "@/components/dashboard/chat-blocks/parse";
import {
  chartBlockSchema,
  dataAnalysisBlockSchema,
  fileAnalysisBlockSchema,
  parseValidatedJsonBlock,
  toolResultBlockSchema
} from "@/lib/ai/response-blocks";

export const CHAT_BLOCK_LANGUAGES = [
  "steps",
  "answer",
  "practice",
  "check",
  "terms",
  "chart",
  "data_analysis",
  "file_analysis",
  "tool_result"
] as const;

export type ChatBlockLanguage = (typeof CHAT_BLOCK_LANGUAGES)[number];

export function readBlockLanguage(className: string | undefined): ChatBlockLanguage | null {
  if (!className) return null;
  const match = className.match(/language-([a-z_]+)/i);
  if (!match) return null;
  const language = match[1].toLowerCase();
  return (CHAT_BLOCK_LANGUAGES as readonly string[]).includes(language)
    ? (language as ChatBlockLanguage)
    : null;
}

function StreamingBlockPlaceholder({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="my-3 flex items-center gap-2 rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] px-4 py-3 text-xs text-[color:var(--text-3)]"
    >
      <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[var(--accent-sky)]" aria-hidden="true" />
      <span>Preparing {label}…</span>
    </div>
  );
}

/**
 * Render a validated structured block, or `null` to fall back cleanly to the
 * normal code block renderer (never blank, never executes HTML/scripts).
 * While streaming, incomplete JSON blocks show a quiet placeholder instead of
 * flashing raw partial braces.
 */
export function renderChatBlock(
  language: ChatBlockLanguage,
  source: string,
  isStreaming = false
): ReactElement | null {
  switch (language) {
    case "steps": {
      const data = parseSteps(source);
      return data ? <StepsBlock data={data} /> : null;
    }
    case "answer": {
      const data = parseAnswer(source);
      return data ? <AnswerBlock data={data} /> : null;
    }
    case "practice": {
      const data = parsePractice(source);
      return data ? <PracticeBlock data={data} /> : null;
    }
    case "check": {
      const data = parseCheck(source);
      return data ? <CheckBlock data={data} /> : null;
    }
    case "terms": {
      const data = parseTerms(source);
      return data ? <TermsBlock data={data} /> : null;
    }
    case "chart": {
      const data = parseValidatedJsonBlock(source, chartBlockSchema);
      if (data) return <ChartBlock data={data} />;
      return isStreaming ? <StreamingBlockPlaceholder label="chart" /> : null;
    }
    case "data_analysis": {
      const data = parseValidatedJsonBlock(source, dataAnalysisBlockSchema);
      if (data) return <DataAnalysisBlock data={data} />;
      return isStreaming ? <StreamingBlockPlaceholder label="data analysis" /> : null;
    }
    case "file_analysis": {
      const data = parseValidatedJsonBlock(source, fileAnalysisBlockSchema);
      if (data) return <FileAnalysisBlock data={data} />;
      return isStreaming ? <StreamingBlockPlaceholder label="file analysis" /> : null;
    }
    case "tool_result": {
      const data = parseValidatedJsonBlock(source, toolResultBlockSchema);
      if (data) return <ToolResultBlock data={data} />;
      return isStreaming ? <StreamingBlockPlaceholder label="study tool card" /> : null;
    }
    default:
      return null;
  }
}

export { BlockActionContext, useBlockAction } from "@/components/dashboard/chat-blocks/BlockActionContext";

export {
  AnswerBlock,
  ChartBlock,
  CheckBlock,
  DataAnalysisBlock,
  FileAnalysisBlock,
  PracticeBlock,
  StepsBlock,
  TermsBlock,
  ToolResultBlock
};
