"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { PasswordField } from "./PasswordField";
import { PasswordMeter } from "./PasswordMeter";
import { AuthSubmit } from "./AuthSubmit";
import { AuthNoticeBox } from "./AuthNotice";
import { useAuthClient } from "./hooks/useAuthClient";
import { withAuthTimeout } from "./lib/auth-requests";
import { passwordValidationMessage } from "./lib/auth-password";
import { getAuthErrorMessage, logAuthFailure } from "@/lib/auth/error-messages";
import type { AuthFieldErrors, AuthNotice } from "./lib/auth-types";

/**
 * Set a new password.
 *
 * Reachable only with a session that Supabase issued from a recovery link. On
 * mount the session is checked against the provider — if there is none, or it
 * has expired, the form is replaced by an honest expired-link state rather than
 * letting the student type into a form that cannot succeed.
 *
 * A confirmation field is included here, and only here: a mistyped password at
 * this point locks the student out entirely, and the check is local. Nothing
 * extra is sent to the backend.
 */

type Props = {
  busy: boolean;
  notice: AuthNotice | null;
  allowMotion: boolean;
  onBusyChange: (busy: boolean) => void;
  onNoticeChange: (notice: AuthNotice | null) => void;
  /** Called only after the provider confirms the update. */
  onUpdated: () => void;
};

const PASSWORD_ID = "reset-password";
const CONFIRM_ID = "reset-password-confirm";
const STRENGTH_ID = "reset-password-strength";

type SessionCheck = "checking" | "ready" | "expired";

export function ResetPasswordForm({
  busy,
  notice,
  allowMotion,
  onBusyChange,
  onNoticeChange,
  onUpdated
}: Props) {
  const supabase = useAuthClient();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [session, setSession] = useState<SessionCheck>("checking");

  useEffect(() => {
    if (!supabase) {
      setSession("expired");
      return;
    }

    let cancelled = false;
    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (cancelled) return;
        setSession(!error && data.user ? "ready" : "expired");
      })
      .catch(() => {
        if (!cancelled) setSession("expired");
      });

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    onNoticeChange(null);

    const nextErrors: AuthFieldErrors = {};
    if (!password) nextErrors.password = "Choose a new password.";
    else {
      const passwordError = passwordValidationMessage(password);
      if (passwordError) nextErrors.password = passwordError;
    }
    if (confirmPassword !== password) nextErrors.confirmPassword = "Both passwords must match.";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!supabase) {
      onNoticeChange({
        tone: "error",
        message: getAuthErrorMessage({ code: "auth_unavailable" }, "sign-in")
      });
      return;
    }

    onBusyChange(true);

    try {
      const { error } = await withAuthTimeout(supabase.auth.updateUser({ password }));

      if (error) {
        logAuthFailure("sign-in", error);
        onBusyChange(false);
        onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "sign-in") });
        return;
      }

      onUpdated();
    } catch (error) {
      logAuthFailure("sign-in", error);
      onBusyChange(false);
      onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "sign-in") });
    }
  };

  if (session === "checking") {
    return (
      <p className="auth-hint" aria-live="polite">
        Checking your recovery link…
      </p>
    );
  }

  if (session === "expired") {
    return (
      <>
        <div className="auth-sent auth-sent--warn">
          <span className="auth-sent__mark" aria-hidden="true">
            <ShieldAlert size={20} />
          </span>
          <div>
            <p className="auth-sent__title">This link is no longer valid</p>
            <p className="auth-sent__copy">
              Recovery links expire quickly and can only be used once. Request a fresh one and
              it will work.
            </p>
          </div>
        </div>

        <div className="auth-actions">
          <Link className="auth-secondary" href="/auth/forgot-password">
            Send a new link
          </Link>
          <Link className="auth-secondary auth-secondary--quiet" href="/auth">
            Back to sign in
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={busy}>
        <PasswordField
          id={PASSWORD_ID}
          label="New password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setErrors((current) => {
              if (!current.password) return current;
              const next = { ...current };
              delete next.password;
              return next;
            });
            if (notice?.tone === "error") onNoticeChange(null);
          }}
          placeholder="Create a new password"
          autoComplete="new-password"
          error={errors.password}
          disabled={busy}
          hint={<PasswordMeter password={password} allowMotion={allowMotion} id={STRENGTH_ID} />}
        />

        <PasswordField
          id={CONFIRM_ID}
          label="Confirm new password"
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            setErrors((current) => {
              if (!current.confirmPassword) return current;
              const next = { ...current };
              delete next.confirmPassword;
              return next;
            });
          }}
          placeholder="Type it once more"
          autoComplete="new-password"
          error={errors.confirmPassword}
          disabled={busy}
        />

        <AuthSubmit loading={busy} loadingLabel="Updating password…">
          Update password
        </AuthSubmit>
      </form>

      <AuthNoticeBox notice={notice} allowMotion={allowMotion} />

      <div className="auth-footer">
        <p className="auth-footer__switch">
          <Link className="auth-link" href="/auth">
            Back to sign in
          </Link>
        </p>
      </div>
    </>
  );
}
