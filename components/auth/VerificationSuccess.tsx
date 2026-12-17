"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * The unlocked state.
 *
 * Rendered only by a page that has confirmed a real session with Supabase — the
 * component itself takes no action and cannot assert anything. The panel's own
 * heading already welcomes the student by name, so this block carries only what
 * the heading cannot: the confirmed status and the single way forward.
 */

type Props = {
  destination: string;
};

export function VerificationSuccess({ destination }: Props) {
  return (
    <>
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
