"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Check, ChevronDown, Sparkles, Wand2, Zap } from "lucide-react";
import { CHAT_MODELS, classifyChatPrompt, type ChatModelChoice } from "@/lib/ai/models";

const OPTIONS: Array<{
  value: ChatModelChoice;
  label: string;
  Icon: typeof Zap;
  blurb: string;
}> = [
  {
    value: "auto",
    label: "Auto",
    Icon: Wand2,
    blurb: "Chooses between Flash and Pro based on the question."
  },
  {
    value: "flash",
    label: "Flash",
    Icon: Zap,
    blurb: "Faster responses for everyday questions and revision."
  },
  {
    value: "pro",
    label: "Pro",
    Icon: Sparkles,
    blurb: "Deeper reasoning for harder questions, multi-step problems and programming."
  }
];

/**
 * Compact model picker: a single "Auto ▾" button that opens a short menu.
 *
 * The full explanations live in the menu rather than permanently above the
 * composer. Auto still previews what it would pick for the draft, using the
 * same pure classifier the server runs.
 */
export function StudioModelMenu({
  value,
  onChange,
  previewPrompt = "",
  disabled = false
}: {
  value: ChatModelChoice;
  onChange: (choice: ChatModelChoice) => void;
  previewPrompt?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && event.target instanceof Node && rootRef.current.contains(event.target)) return;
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

  const autoPreview = useMemo(() => {
    if (value !== "auto" || !previewPrompt.trim()) return null;
    return classifyChatPrompt(previewPrompt);
  }, [value, previewPrompt]);

  const active = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${active.label}`}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-9 items-center gap-1 rounded-full border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] px-3 text-xs font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text-1)] disabled:opacity-50"
      >
        <active.Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {active.label}
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open ? (
          <m.div
            role="menu"
            aria-label="Choose a model"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="absolute bottom-12 right-0 z-40 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] p-1.5 shadow-2xl"
          >
            {OPTIONS.map((option) => {
              const isActive = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    isActive ? "bg-[color:var(--surface-3)]" : "hover:bg-[color:var(--surface-1)]"
                  }`}
                >
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center">
                    {isActive ? (
                      <Check className="h-3.5 w-3.5 text-[color:var(--accent-gold)]" aria-hidden="true" />
                    ) : (
                      <option.Icon className="h-3.5 w-3.5 text-[color:var(--text-3)]" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-[color:var(--text-1)]">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-[color:var(--text-3)]">
                      {option.blurb}
                    </span>
                  </span>
                </button>
              );
            })}

            {autoPreview ? (
              <p className="mt-1 rounded-xl bg-[color:var(--surface-1)] px-2.5 py-2 text-[11px] leading-4 text-[color:var(--text-3)]">
                For this draft Auto will use {CHAT_MODELS[autoPreview.tier].label}
                {autoPreview.signals.length ? ` — this ${autoPreview.signals.join(", ")}` : " — nothing here needs extra reasoning"}.
              </p>
            ) : null}
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
