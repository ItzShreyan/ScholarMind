"use client";

import * as React from "react";
import { Check } from "lucide-react";

/**
 * One selectable choice in the redesigned study-profile questionnaire.
 *
 * Deliberately compact — a grid of these reads as choices, not as giant
 * marketing cards. The selected state animates in a small check so the
 * feedback is clear without colour being the only signal.
 */
export function OptionTile({
  label,
  selected,
  onClick,
  hint,
  icon
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`group relative flex min-h-12 items-center gap-2.5 rounded-[16px] border px-3.5 py-2.5 text-left text-sm transition-all duration-150 ${
        selected
          ? "border-[rgba(233,206,154,0.65)] bg-[rgba(233,206,154,0.12)] text-[color:var(--text-1)]"
          : "border-[color:var(--surface-border)] bg-white/3 text-[color:var(--text-2)] hover:border-[rgba(233,206,154,0.35)] hover:text-[color:var(--text-1)]"
      }`}
    >
      {icon ? (
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[12px] transition-colors ${
            selected ? "bg-[rgba(233,206,154,0.2)] text-[color:var(--accent-gold)]" : "bg-white/6 text-[color:var(--text-3)]"
          }`}
        >
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-[13px] font-medium">{label}</span>
        {hint ? <span className="mt-0.5 text-[10px] font-normal text-[color:var(--text-3)]">{hint}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className={`ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all duration-150 ${
          selected
            ? "scale-100 border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[#1a1208]"
            : "scale-90 border-[rgba(243,240,233,0.2)] text-transparent"
        }`}
      >
        <Check className="h-3 w-3" strokeWidth={3} />
      </span>
    </button>
  );
}
