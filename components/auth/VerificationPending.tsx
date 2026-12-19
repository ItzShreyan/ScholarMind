"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock, ExternalLink, LoaderCircle, MailCheck, RefreshCw } from "lucide-react";
import { AuthNoticeBox } from "./AuthNotice";
import { useAuthClient } from "./hooks/useAuthClient";
import { useResendCooldown } from "./hooks/useResendCooldown";
import { displayAuthEmail, normalizeEmail, withAuthTimeout } from "./lib/auth-requests";
import { buildCallbackUrl, VERIFICATION_SUCCESS_PATH } from "./lib/auth-view-routes";
import { getWebmailInbox, spamFolderHint } from "./lib/mailbox";
import { getAuthErrorMessage, logAuthFailure } from "@/lib/auth/error-messages";
import type { AuthNotice } from "./lib/auth-types";

/**
 * Waiting for verification.
 *
 * Everything on this screen is real: the address is the one just submitted, the
 * "open your inbox" button only appears for a domain on the webmail allowlist,
 * and the resend cooldown starts only after Supabase confirms it accepted the
 * request. If the resend fails the student is told, and the cooldown does not
 * start, because no email was sent.
 *
 * The lock in the scene stays shut for this entire state. Nothing here can
 * verify an address; only the emailed link can.
 */

type Props = {
  email: string;
  notice: AuthNotice | null;
  allowMotion: boolean;
  onChangeEmail: () => void;
};

/** Guards against rapid repeats; the provider's own limit still applies. */
const RESEND_COOLDOWN_SECONDS = 60;

export function VerificationPending({ email, notice, allowMotion, onChangeEmail }: Props) {
  const supabase = useAuthClient();
  const cooldown = useResendCooldown();
  const [resending, setResending] = useState(false);
  const [localNotice, setLocalNotice] = useState<AuthNotice | null>(null);

  const inbox = getWebmailInbox(email);
  const shown = localNotice ?? notice;

  const onResend = async () => {
    if (resending || cooldown.isCoolingDown) return;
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
          email: normalizeEmail(email),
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
      setLocalNotice({ tone: "success", message: "Sent. A fresh verification link is on its way." });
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
      : "Resend verification email";

  const shownAddress = displayAuthEmail(email);

  return (
    <>
      <p className="auth-chip" title="The address this link was sent to">
        {shownAddress}
      </p>

      <div className="auth-actions">
        {inbox ? (
          <a className="auth-secondary" href={inbox.url} target="_blank" rel="noopener noreferrer">
            Open {inbox.label}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : null}

        <button
          type="button"
          className="auth-secondary auth-secondary--quiet"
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
      </div>

      <div className="auth-status auth-status--paper" data-tone="amber" aria-live="polite">
        <span className="auth-status__dot" aria-hidden="true" />
        Waiting for verification
      </div>

      <AuthNoticeBox notice={shown} allowMotion={allowMotion} />

      <div className="auth-sent">
        <span className="auth-sent__mark" aria-hidden="true">
          <MailCheck size={18} />
        </span>
        <div>
          <p className="auth-sent__title">Nothing yet?</p>
          <p className="auth-sent__copy">{spamFolderHint(shownAddress)}</p>
        </div>
      </div>

      <div className="auth-footer">
        <p className="auth-footer__switch">
          Wrong address?{" "}
          <button type="button" className="auth-link" onClick={onChangeEmail}>
            Change email
          </button>
        </p>
        <p className="auth-footer__switch">
          Already confirmed?{" "}
          <Link className="auth-link" href="/auth">
            Return to sign in
          </Link>
        </p>
      </div>
    </>
  );
}
