"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * A completed state: one message, one status, one way forward.
 *
 * Used where the flow has genuinely finished — a password has been replaced, an
 * account has been confirmed. It takes no actions of its own and asserts
 * nothing; every caller shows it only after a real result.
 */

export type OutcomeTone = "mint" | "amber" | "danger";

type Props = {
  tone: OutcomeTone;
  title: string;
  copy: string;
  statusLabel: string;
  actionLabel: string;
  actionHref: string;
  icon: ReactNode;
  footnote?: string;
};

const TONE_CLASS: Record<OutcomeTone, string> = {
  mint: "auth-sent__mark--mint",
  amber: "auth-sent__mark--amber",
  danger: "auth-sent__mark--danger"
};

export function AuthOutcome({
  tone,
  title,
  copy,
  statusLabel,
  actionLabel,
  actionHref,
  icon,
  footnote
}: Props) {
  return (
    <>
      <div className="auth-sent">
        <span className={`auth-sent__mark ${TONE_CLASS[tone]}`} aria-hidden="true">
          {icon}
        </span>
        <div>
          <p className="auth-sent__title">{title}</p>
          <p className="auth-sent__copy">{copy}</p>
        </div>
      </div>

      <div className="auth-status auth-status--paper" data-tone={tone === "danger" ? "danger" : tone} aria-live="polite">
        <span className="auth-status__dot" aria-hidden="true" />
        {statusLabel}
      </div>

      <div className="auth-actions">
        <Link className="auth-submit" href={actionHref}>
          <span className="auth-submit__label">
            {actionLabel}
            <ArrowRight size={16} className="auth-submit__arrow" aria-hidden="true" />
          </span>
        </Link>
      </div>

      {footnote ? (
        <p className="auth-hint" style={{ marginTop: "0.9rem" }}>
          {footnote}
        </p>
      ) : null}
    </>
  );
}
