"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Clock, LoaderCircle, Mail, RefreshCw, ShieldAlert } from "lucide-react";
import { AuthField } from "./AuthField";
import { AuthNoticeBox } from "./AuthNotice";
import { useAuthClient } from "./hooks/useAuthClient";
import { useResendCooldown } from "./hooks/useResendCooldown";
import { displayAuthEmail, isPlausibleEmail, normalizeEmail, withAuthTimeout } from "./lib/auth-requests";
import { buildCallbackUrl, VERIFICATION_SUCCESS_PATH } from "./lib/auth-view-routes";
import { getAuthErrorMessage, logAuthFailure } from "@/lib/auth/error-messages";
import type { AuthNotice } from "./lib/auth-types";

/**
 * Recoverable failure state for a verification link.
 * Allows requesting a fresh verification link even when the callback URL did
 * not carry an email address.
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
  const [typedEmail, setTypedEmail] = useState(email ?? "");
  const [resending, setResending] = useState(false);
  const [localNotice, setLocalNotice] = useState<AuthNotice | null>(null);

  const shown = localNotice ?? notice;
  const knownAddress = email ? displayAuthEmail(email) : null;

  const onResend = async (event?: FormEvent) => {
    event?.preventDefault();
    const targetRaw = knownAddress || typedEmail;
    if (!targetRaw.trim() || !isPlausibleEmail(targetRaw)) {
      setLocalNotice({ tone: "error", message: "Enter a valid email address to send a new link." });
      return;
    }
    if (resending || cooldown.isCoolingDown) return;
    setLocalNotice(null);

    if (!supabase) {
      setLocalNotice({
        tone: "error",
        message: getAuthErrorMessage({ code: "auth_unavailable" }, "sign-up")
      });
      return;
    }

    const address = normalizeEmail(targetRaw);
    setResending(true);
    try {
      const { error } = await withAuthTimeout(
        supabase.auth.resend({
          type: "signup",
          email: address,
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
      setLocalNotice({
        tone: "success",
        message: `A fresh verification link has been sent to ${displayAuthEmail(address)}.`
      });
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
          <p className="auth-sent__title">That link has expired or could not be used</p>
          <p className="auth-sent__copy">
            Verification links are single use. If your mail app opened it before you did, or it
            expired, request a fresh link below.
          </p>
        </div>
      </div>

      {knownAddress ? (
        <p className="auth-chip" title="The address this link was sent to">
          {knownAddress}
        </p>
      ) : (
        <form className="auth-form" onSubmit={onResend} noValidate>
          <AuthField
            id="verify-error-email"
            label="Email address"
            type="email"
            value={typedEmail}
            onChange={(e) => {
              setTypedEmail(e.target.value);
              if (localNotice?.tone === "error") setLocalNotice(null);
            }}
            placeholder="you@example.com"
            autoComplete="email"
            inputMode="email"
            icon={<Mail size={15} />}
            disabled={resending}
          />
        </form>
      )}

      <div className="auth-actions">
        <button
          type="button"
          className="auth-secondary"
          onClick={() => void onResend()}
          disabled={resending || cooldown.isCoolingDown || !supabase}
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

        <Link className="auth-secondary auth-secondary--quiet" href="/auth">
          Return to sign in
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
