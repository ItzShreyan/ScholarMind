"use client";

import { m } from "framer-motion";
import { Quote, X } from "lucide-react";
import { describeContextSource, type SelectedTextContext } from "@/lib/studio/composer";

/**
 * The selected-text attachment shown directly above the composer.
 *
 * Shows the passage the student selected and, only where reliably known, its
 * source and page. It deliberately does not show the internal context block
 * sent to the AI — the student sees what they chose.
 */
export function StudioContextAttachment({
  context,
  onRemove
}: {
  context: SelectedTextContext;
  onRemove: () => void;
}) {
  const source = describeContextSource(context);
  const preview = context.text.length > 260 ? `${context.text.slice(0, 260)}…` : context.text;

  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      className="rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] px-3 py-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-3)]">
          <Quote className="h-3 w-3" aria-hidden="true" />
          Selected text
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove selected text"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[color:var(--text-3)] transition-colors hover:bg-[color:var(--surface-2)] hover:text-[color:var(--text-1)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-5 text-[color:var(--text-2)]">
        “{preview}”
      </p>

      {source ? (
        <p className="mt-1.5 truncate text-[11px] text-[color:var(--text-3)]">{source}</p>
      ) : null}
    </m.div>
  );
}
