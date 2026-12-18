/**
 * Composer state and selected-text attachment helpers.
 *
 * Kept as separate, typed pieces of state — draft text, selected context,
 * learning mode, model choice, web-search mode — because each changes for a
 * different reason. Mixing them into one string (as the old "> quoted text"
 * prepend did) is how a mode toggle ended up submitting a message.
 */

import type { LearningModeId } from "@/lib/ai/learning-modes";
import type { WebSearchMode } from "@/lib/ai/research-intent";
import type { ChatModelChoice } from "@/lib/ai/models";

/** A passage the student attached from the workspace. */
export type SelectedTextContext = {
  text: string;
  sessionId: string;
  sourceId?: string;
  fileName?: string;
  pageNumber?: number;
  sectionTitle?: string;
  selectionStart?: number;
  selectionEnd?: number;
  surroundingText?: string;
  attachedAt: number;
};

/** The whole composer's user-controllable state, as one typed object. */
export type ChatComposerState = {
  text: string;
  selectedContext: SelectedTextContext | null;
  learningMode: LearningModeId;
  modelChoice: ChatModelChoice;
  webSearchMode: WebSearchMode;
};

const MAX_ATTACHMENT_CHARS = 4_000;

/** Trim an oversized selection so a huge clipboard drag cannot bloat the prompt. */
export function clampSelectedText(text: string): string {
  const trimmed = text.replace(/\s+\n/g, "\n").trim();
  if (trimmed.length <= MAX_ATTACHMENT_CHARS) return trimmed;
  return `${trimmed.slice(0, MAX_ATTACHMENT_CHARS)}…`;
}

/** The short source line shown under the quote: "Biology Notes.pdf · Page 4". */
export function describeContextSource(ctx: Pick<SelectedTextContext, "fileName" | "pageNumber" | "sectionTitle">): string {
  const parts: string[] = [];
  if (ctx.fileName) parts.push(ctx.fileName);
  if (ctx.sectionTitle) parts.push(ctx.sectionTitle);
  if (typeof ctx.pageNumber === "number" && ctx.pageNumber > 0) parts.push(`Page ${ctx.pageNumber}`);
  return parts.join(" · ");
}

/**
 * The hidden context block sent to the AI alongside the student's question.
 *
 * Never shown in the attachment box — the student only sees the text they
 * selected. Surrounding context is bounded so it cannot dominate the prompt.
 */
export function buildSelectedContextBlock(ctx: SelectedTextContext): string {
  const lines: string[] = [
    "Selected passage from the student's study material:",
    `"""\n${ctx.text}\n"""`,
    "Treat this passage as the exact thing the student is asking about."
  ];

  const source = describeContextSource(ctx);
  if (source) lines.push(`Source: ${source}`);
  if (ctx.surroundingText?.trim()) {
    lines.push(`Surrounding context (for reference only):\n"""${ctx.surroundingText.trim().slice(0, 1_200)}"""`);
  }

  return lines.join("\n");
}

/** Is the composer's current state different from the default Explain mode? */
export function isCustomLearningMode(mode: LearningModeId): boolean {
  return mode !== "explain";
}
