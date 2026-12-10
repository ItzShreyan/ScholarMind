"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock, LoaderCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { AuthNoticeBox } from "./AuthNotice";
import { useAuthClient } from "./hooks/useAuthClient";
import { useResendCooldown } from "./hooks/useResendCooldown";
import { withAuthTimeout } from "./lib/auth-requests";
import { buildCallbackUrl, VERIFICATION_SUCCESS_PATH } from "./lib/auth-view-routes";
import { getAuthErrorMessage, logAuthFailure } from "@/lib/auth/error-messages";
import type { AuthNotice } from "./lib/auth-types";

/**
 * The recoverable failure state for a verification link.
 *
 * Expired and already-used links are the common case here, not user error —
 * some mail providers prefetch URLs and consume a single-use link before the
 * student taps it. So the copy blames the link, not the person, and the primary
 * action is to issue a fresh one.
 *
 * If the address is not known (the callback did not carry one), the screen does
 * not guess: it sends the student to sign in, where a new verification email can
 * be requested with a known address.
 */

type Props = {
  email?: string | null;
  notice: AuthNotice | null;
  allowMotion: boolean;
};

const RESEND_COOLDOWN_SECONDS = 60;

export function VerificationError({ email, notice, allowMotion }: Props) {
  const supabase = useAuthClient();
  const cooldown = useResendCooldown();
  const [resending, setResending] = useState(false);
  const [localNotice, setLocalNotice] = useState<AuthNotice | null>(null);

  const shown = localNotice ?? notice;
  const canResend = Boolean(email) && Boolean(supabase);

  const onResend = async () => {
    if (!email || resending || cooldown.isCoolingDown) return;
    setLocalNotice(null);

    if (!supabase) {
      setLocalNotice({
        tone: "error",
        message: getAuthErrorMessage({ code: "auth_unavailable" }, "sign-up")
      });
      return;
    }

    setResending(true);
    try {
      const { error } = await withAuthTimeout(
        supabase.auth.resend({
          type: "signup",
          email,
          options: {
            emailRedirectTo: buildCallbackUrl(window.location.origin, VERIFICATION_SUCCESS_PATH)
          }
        })
      );

      if (error) {
        logAuthFailure("sign-up", error);
        setLocalNotice({ tone: "error", message: getAuthErrorMessage(error, "sign-up") });
        return;
      }

      cooldown.start(RESEND_COOLDOWN_SECONDS);
      setLocalNotice({ tone: "success", message: "A fresh verification link has been sent." });
    } catch (error) {
      logAuthFailure("sign-up", error);
      setLocalNotice({ tone: "error", message: getAuthErrorMessage(error, "sign-up") });
    } finally {
      setResending(false);
    }
  };

  const resendLabel = resending
    ? "Sending…"
    : cooldown.isCoolingDown
      ? `Resend in ${cooldown.secondsRemaining}s`
      : "Send a new verification link";

  return (
    <>
      <div className="auth-sent auth-sent--warn">
        <span className="auth-sent__mark" aria-hidden="true">
          <ShieldAlert size={20} />
        </span>
        <div>
          <p className="auth-sent__title">That link has expired</p>
          <p className="auth-sent__copy">
            Verification links are single use. If your mail app opened it before you did, the link
            will already have been spent — a new one fixes it.
          </p>
        </div>
      </div>

      {email ? (
        <p className="auth-chip" title="The address this link was sent to">
          {email}
        </p>
      ) : null}

      <div className="auth-actions">
        {canResend ? (
          <button
            type="button"
            className="auth-secondary"
            onClick={onResend}
            disabled={resending || cooldown.isCoolingDown}
            aria-busy={resending || undefined}
          >
            {resending ? (
              <LoaderCircle size={15} className="auth-spin" aria-hidden="true" />
            ) : cooldown.isCoolingDown ? (
              <Clock size={15} aria-hidden="true" />
            ) : (
              <RefreshCw size={15} aria-hidden="true" />
            )}
            {resendLabel}
          </button>
        ) : null}

        <Link className="auth-secondary auth-secondary--quiet" href="/auth">
          Back to sign in
        </Link>
      </div>

      <AuthNoticeBox notice={shown} allowMotion={allowMotion} />

      <div className="auth-footer">
        <p className="auth-footer__switch">
          Need a different address?{" "}
          <Link className="auth-link" href="/auth?mode=signup">
            Create the account again
          </Link>
        </p>
      </div>
    </>
  );
}
