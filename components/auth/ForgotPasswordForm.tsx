"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Mail, MailCheck } from "lucide-react";
import { AuthField } from "./AuthField";
import { AuthSubmit } from "./AuthSubmit";
import { AuthNoticeBox } from "./AuthNotice";
import { useAuthClient } from "./hooks/useAuthClient";
import { isPlausibleEmail, normalizeEmail, withAuthTimeout } from "./lib/auth-requests";
import { buildCallbackUrl, PASSWORD_RESET_PATH } from "./lib/auth-view-routes";
import { getAuthErrorMessage, logAuthFailure } from "@/lib/auth/error-messages";
import type { AuthNotice } from "./lib/auth-types";

/**
 * Forgot password.
 *
 * One field, one request, one confirmation. Supabase is asked to send a recovery
 * link to the project's callback route, which exchanges the code and then hands
 * the student to the reset screen — so the link in the email is the only thing
 * that can open the reset form.
 *
 * The confirmation is shown for any syntactically valid address and says "if the
 * address is eligible". That is deliberate: this screen must never reveal which
 * addresses have accounts.
 */

type Props = {
  busy: boolean;
  notice: AuthNotice | null;
  allowMotion: boolean;
  onBusyChange: (busy: boolean) => void;
  onNoticeChange: (notice: AuthNotice | null) => void;
};

const EMAIL_ID = "forgot-email";

export function ForgotPasswordForm({
  busy,
  notice,
  allowMotion,
  onBusyChange,
  onNoticeChange
}: Props) {
  const supabase = useAuthClient();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [sentTo, setSentTo] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    onNoticeChange(null);

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (!isPlausibleEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    setError(undefined);

    if (!supabase) {
      onNoticeChange({
        tone: "error",
        message: getAuthErrorMessage({ code: "auth_unavailable" }, "sign-in")
      });
      return;
    }

    onBusyChange(true);
    const address = normalizeEmail(email);

    try {
      const { error: requestError } = await withAuthTimeout(
        supabase.auth.resetPasswordForEmail(address, {
          redirectTo: buildCallbackUrl(window.location.origin, PASSWORD_RESET_PATH)
        })
      );

      if (requestError) {
        logAuthFailure("sign-in", requestError);
        onBusyChange(false);
        onNoticeChange({ tone: "error", message: getAuthErrorMessage(requestError, "sign-in") });
        return;
      }

      onBusyChange(false);
      setSentTo(address);
    } catch (requestError) {
      logAuthFailure("sign-in", requestError);
      onBusyChange(false);
      onNoticeChange({ tone: "error", message: getAuthErrorMessage(requestError, "sign-in") });
    }
  };

  if (sentTo) {
    return (
      <>
        <div className="auth-sent">
          <span className="auth-sent__mark" aria-hidden="true">
            <MailCheck size={22} />
          </span>
          <div>
            <p className="auth-sent__title">Check your inbox</p>
            <p className="auth-sent__copy">
              {"We've sent password reset instructions if the address is eligible."}
            </p>
          </div>
        </div>

        <p className="auth-chip" title="The address you entered">
          {sentTo}
        </p>

        <div className="auth-actions">
          <Link className="auth-secondary" href="/auth">
            Return to sign in
          </Link>
        </div>

        <p className="auth-hint" style={{ marginTop: "0.85rem" }}>
          The link expires shortly after it is sent. If nothing arrives, check your spam
          folder before requesting another.
        </p>
      </>
    );
  }

  return (
    <>
      <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={busy}>
        <AuthField
          id={EMAIL_ID}
          label="Email address"
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError(undefined);
            if (notice?.tone === "error") onNoticeChange(null);
          }}
          placeholder="you@example.com"
          autoComplete="email"
          inputMode="email"
          icon={<Mail size={15} />}
          error={error}
          disabled={busy}
          required
        />

        <AuthSubmit loading={busy} loadingLabel="Sending reset link…">
          Send reset link
        </AuthSubmit>
      </form>

      <AuthNoticeBox notice={notice} allowMotion={allowMotion} />

      <div className="auth-footer">
        <p className="auth-footer__switch">
          Remembered it?{" "}
          <Link className="auth-link" href="/auth">
            Back to sign in
          </Link>
        </p>
      </div>
    </>
  );
}
