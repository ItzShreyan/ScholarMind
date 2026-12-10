"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";

/**
 * The unlocked state.
 *
 * Rendered only by a page that has confirmed a real session with Supabase — the
 * component itself takes no action and cannot assert anything. Its single
 * button goes to the authenticated destination.
 */

type Props = {
  destination: string;
  /** The student's name, if user metadata has one. Never required. */
  firstName?: string | null;
};

export function VerificationSuccess({ destination, firstName }: Props) {
  return (
    <>
      <div className="auth-sent">
        <span className="auth-sent__mark auth-sent__mark--mint" aria-hidden="true">
          <CheckCircle2 size={22} />
        </span>
        <div>
          <p className="auth-sent__title">
            {firstName ? `You're in, ${firstName}.` : "You're in!"}
          </p>
          <p className="auth-sent__copy">
            Your ScholarMind account is verified. Your learning world is open.
          </p>
        </div>
      </div>

      <div className="auth-status auth-status--paper" data-tone="mint" aria-live="polite">
        <span className="auth-status__dot" aria-hidden="true" />
        Verified
      </div>

      <div className="auth-actions">
        <Link className="auth-submit" href={destination}>
          <span className="auth-submit__label">
            Enter ScholarMind
            <ArrowRight size={16} className="auth-submit__arrow" aria-hidden="true" />
          </span>
        </Link>
      </div>

      <p className="auth-hint" style={{ marginTop: "0.9rem" }}>
        You will stay signed in on this device.
      </p>
    </>
  );
}
