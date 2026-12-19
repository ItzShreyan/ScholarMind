"use client";

import Link from "next/link";
import { Clock, Gauge, ArrowLeft } from "lucide-react";

type Props = {
  code: "user_daily_exhausted" | "user_monthly_exhausted" | "global_budget_exhausted" | "rate_limit";
  usedTokens?: number;
  allowance?: number;
  resetAt?: string | null;
  onDismiss?: () => void;
};

function formatReset(resetAt?: string | null): string {
  if (!resetAt) return "soon";
  const d = new Date(resetAt);
  if (Number.isNaN(d.getTime())) return "soon";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function QuotaExhaustedNotice({ code, usedTokens, allowance, resetAt, onDismiss }: Props) {
  const isPersonal = code === "user_daily_exhausted" || code === "user_monthly_exhausted";
  const isGlobal = code === "global_budget_exhausted";

  const title = isPersonal
    ? "Your free AI usage has run out."
    : isGlobal
      ? "Shared AI capacity reached for now."
      : "Slow down for a moment.";

  const copy = isPersonal
    ? "Your included AI allowance has been used. Your usage will reset at the displayed time. Your conversations, drafts, and uploaded notes are safe."
    : isGlobal
      ? "ScholarMind's shared site-wide AI capacity has been reached for this window. Non-AI study tools remain available."
      : "You sent several AI requests in quick succession. Wait a few seconds and try again.";

  return (
    <div
      role="status"
      className="rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4 text-sm"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
          {code === "rate_limit" ? <Clock className="h-4 w-4" /> : <Gauge className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-semibold text-[color:var(--text-1)]">{title}</p>
          <p className="text-xs leading-relaxed text-[color:var(--text-2)]">{copy}</p>

          {isPersonal && typeof allowance === "number" ? (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[color:var(--text-3)]">
              <span>
                Used:{" "}
                <strong className="font-semibold text-[color:var(--text-1)] tabular-nums">
                  {(usedTokens ?? 0).toLocaleString()}
                </strong>
              </span>
              <span>
                Allowance:{" "}
                <strong className="font-semibold text-[color:var(--text-1)] tabular-nums">
                  {allowance.toLocaleString()} tokens
                </strong>
              </span>
              <span>
                Resets:{" "}
                <strong className="font-semibold text-[color:var(--text-1)]">
                  {formatReset(resetAt)}
                </strong>
              </span>
            </div>
          ) : resetAt ? (
            <p className="text-xs text-[color:var(--text-3)]">
              Next reset: <strong className="text-[color:var(--text-1)]">{formatReset(resetAt)}</strong>
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href="/settings#ai-usage"
              className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--surface-3)] px-3 py-1.5 text-xs font-semibold text-[color:var(--text-1)] transition hover:brightness-110"
            >
              View AI Usage
            </Link>
            {onDismiss ? (
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center gap-1 rounded-full border border-[color:var(--surface-border)] px-3 py-1.5 text-xs font-medium text-[color:var(--text-2)] transition hover:text-[color:var(--text-1)]"
              >
                <ArrowLeft className="h-3 w-3" />
                Return to study
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
