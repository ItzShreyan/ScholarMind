"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { AnimatePresence, m } from "framer-motion";
import { ArrowUp, Square, X } from "lucide-react";
import { getLearningMode, type LearningModeId } from "@/lib/ai/learning-modes";
import { WEB_SEARCH_MODES, type WebSearchMode } from "@/lib/ai/research-intent";
import type { ChatModelChoice } from "@/lib/ai/models";
import type { SelectedTextContext } from "@/lib/studio/composer";
import { StudioContextAttachment } from "./StudioContextAttachment";
import { StudioModeMenu } from "./StudioModeMenu";
import { StudioModelMenu } from "./StudioModelMenu";

/**
 * The AI Chat composer.
 *
 * Small and composed: a plus menu for less-frequent controls, a compact model
 * picker, the selected-text attachment and the active-mode chip when set. The
 * entire learning-mode list is no longer rendered above the input.
 */
export function StudioComposer({
  text,
  onTextChange,
  onSend,
  onStop,
  loading = false,
  sendDisabled = false,
  hasSources = true,
  learningMode,
  onChangeLearningMode,
  webSearchMode,
  onChangeWebSearchMode,
  modelChoice,
  onChangeModelChoice,
  selectedContext,
  onRemoveContext,
  onAttachFile
}: {
  text: string;
  onTextChange: (value: string) => void;
  onSend: () => void;
  onStop?: () => void;
  loading?: boolean;
  sendDisabled?: boolean;
  hasSources?: boolean;
  learningMode: LearningModeId;
  onChangeLearningMode: (mode: LearningModeId) => void;
  webSearchMode: WebSearchMode;
  onChangeWebSearchMode: (mode: WebSearchMode) => void;
  modelChoice: ChatModelChoice;
  onChangeModelChoice: (choice: ChatModelChoice) => void;
  selectedContext: SelectedTextContext | null;
  onRemoveContext: () => void;
  onAttachFile?: () => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeMode = getLearningMode(learningMode);
  const searchMode = WEB_SEARCH_MODES.find((mode) => mode.id === webSearchMode);

  // Auto-grow the textarea with its content, up to a sensible cap.
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 180)}px`;
  }, [text]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    if (!loading && !sendDisabled) onSend();
  };

  const canSend = !loading && !sendDisabled && text.trim().length > 0;

  return (
    <div className="rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-2.5">
      <AnimatePresence initial={false}>
        {selectedContext ? (
          <div className="mb-2">
            <StudioContextAttachment context={selectedContext} onRemove={onRemoveContext} />
          </div>
        ) : null}
      </AnimatePresence>

      {(learningMode !== "explain" || webSearchMode !== "auto") ? (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {learningMode !== "explain" ? (
            <m.span
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-3)] py-1 pl-2.5 pr-1 text-[11px] font-semibold text-[color:var(--accent-gold)]"
            >
              {activeMode.label}
              <button
                type="button"
                onClick={() => onChangeLearningMode("explain")}
                aria-label={`Remove ${activeMode.label} mode`}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[color:var(--text-3)] transition-colors hover:bg-black/20 hover:text-[color:var(--text-1)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </m.span>
          ) : null}

          {webSearchMode !== "auto" && searchMode ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--text-2)]">
              {searchMode.label}
              <button
                type="button"
                onClick={() => onChangeWebSearchMode("auto")}
                aria-label="Reset web search to Auto"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[color:var(--text-3)] transition-colors hover:bg-black/20 hover:text-[color:var(--text-1)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-end gap-2">
        <StudioModeMenu
          learningMode={learningMode}
          webSearchMode={webSearchMode}
          onChangeLearningMode={onChangeLearningMode}
          onChangeWebSearchMode={onChangeWebSearchMode}
          onAttachFile={onAttachFile}
          disabled={loading}
        />

        <textarea
          ref={textareaRef}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          aria-label="Ask ScholarMind"
          placeholder={
            selectedContext
              ? "Ask about this passage..."
              : hasSources
                ? "Ask ScholarMind anything..."
                : "Say hi, or upload files for source-grounded tutoring"
          }
          className="min-h-9 max-h-[180px] flex-1 resize-none bg-transparent px-1 py-1.5 text-[14px] leading-6 text-[color:var(--text-1)] outline-none placeholder:text-[color:var(--text-3)]"
        />

        {loading && onStop ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop generating"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--surface-3)] text-[color:var(--text-1)] transition-colors hover:bg-[color:var(--accent-coral)] hover:text-black"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!canSend}
            onClick={onSend}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--accent-gold)] text-black transition-opacity disabled:opacity-40"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-between px-1">
        <StudioModelMenu
          value={modelChoice}
          onChange={onChangeModelChoice}
          previewPrompt={text}
          disabled={loading}
        />
        <span className="text-[10px] text-[color:var(--text-3)]">Enter to send · Shift+Enter new line</span>
      </div>
    </div>
  );
}
