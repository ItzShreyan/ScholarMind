"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Check, Globe2, Paperclip, Plus, Sparkles } from "lucide-react";
import { LEARNING_MODES, type LearningModeId } from "@/lib/ai/learning-modes";
import { WEB_SEARCH_MODES, type WebSearchMode } from "@/lib/ai/research-intent";

/**
 * The composer's plus menu.
 *
 * Replaces the permanently-expanded learning-mode strip and the web-search
 * card that used to sit above the input. Everything inside is a real control
 * wired to real state — no inert "coming soon" options.
 */
export function StudioModeMenu({
  learningMode,
  webSearchMode,
  onChangeLearningMode,
  onChangeWebSearchMode,
  onAttachFile,
  disabled = false
}: {
  learningMode: LearningModeId;
  webSearchMode: WebSearchMode;
  onChangeLearningMode: (mode: LearningModeId) => void;
  onChangeWebSearchMode: (mode: WebSearchMode) => void;
  onAttachFile?: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current) return;
      if (event.target instanceof Node && rootRef.current.contains(event.target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selectMode = (id: LearningModeId) => {
    onChangeLearningMode(id);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Learning mode and chat actions"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${
          open
            ? "border-[color:var(--accent-sky)] bg-[color:var(--surface-2)] text-[color:var(--accent-sky)]"
            : "border-[color:var(--surface-border)] bg-[color:var(--surface-1)] text-[color:var(--text-2)] hover:text-[color:var(--text-1)]"
        }`}
      >
        <Plus className={`h-4 w-4 transition-transform ${open ? "rotate-45" : ""}`} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open ? (
          <m.div
            id={menuId}
            role="menu"
            aria-label="Learning mode"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="absolute bottom-12 left-0 z-40 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] p-1.5 shadow-2xl"
          >
            <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-3)]">
              Learning mode
            </p>
            <div className="max-h-64 overflow-y-auto">
              {LEARNING_MODES.map((mode) => {
                const active = mode.id === learningMode;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => selectMode(mode.id)}
                    className={`flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      active ? "bg-[color:var(--surface-3)]" : "hover:bg-[color:var(--surface-1)]"
                    }`}
                  >
                    <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center">
                      {active ? (
                        <Check className="h-3.5 w-3.5 text-[color:var(--accent-gold)]" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3 w-3 text-[color:var(--text-3)]" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-[color:var(--text-1)]">
                        {mode.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-4 text-[color:var(--text-3)]">
                        {mode.blurb}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="my-1.5 h-px bg-[color:var(--surface-border)]" />

            <p className="flex items-center gap-1.5 px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-3)]">
              <Globe2 className="h-3 w-3" aria-hidden="true" />
              Web search
            </p>
            <div className="grid grid-cols-2 gap-1 px-1.5">
              {WEB_SEARCH_MODES.map((mode) => {
                const active = mode.id === webSearchMode;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    title={mode.blurb}
                    onClick={() => {
                      onChangeWebSearchMode(mode.id);
                      setOpen(false);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold transition-colors ${
                      active
                        ? "bg-[color:var(--surface-3)] text-[color:var(--accent-gold)]"
                        : "text-[color:var(--text-2)] hover:bg-[color:var(--surface-1)]"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {onAttachFile ? (
              <>
                <div className="my-1.5 h-px bg-[color:var(--surface-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onAttachFile();
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[color:var(--text-2)] transition-colors hover:bg-[color:var(--surface-1)] hover:text-[color:var(--text-1)]"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  Attach a file
                </button>
              </>
            ) : null}
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
