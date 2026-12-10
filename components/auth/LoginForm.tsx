"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { AuthField } from "./AuthField";
import { PasswordField } from "./PasswordField";
import { AuthSubmit } from "./AuthSubmit";
import { GoogleButton } from "./GoogleButton";
import { AuthNoticeBox } from "./AuthNotice";
import { useAuthClient } from "./hooks/useAuthClient";
import { isPlausibleEmail, normalizeEmail, withAuthTimeout } from "./lib/auth-requests";
import { buildCallbackUrl, DEFAULT_POST_AUTH_PATH } from "./lib/auth-view-routes";
import { getAuthErrorMessage, logAuthFailure } from "@/lib/auth/error-messages";
import type { AuthFieldErrors, AuthNotice } from "./lib/auth-types";

/**
 * Sign in.
 *
 * Three real paths — email and password, Google, and recovery — and no others.
 * Every outcome shown here comes from the provider's response, and the failure
 * copy is identical whether the address is unknown or the password is wrong, so
 * the form never confirms that an account exists.
 */

type Props = {
  busy: boolean;
  notice: AuthNotice | null;
  allowMotion: boolean;
  nextPath?: string;
  onBusyChange: (busy: boolean) => void;
  onNoticeChange: (notice: AuthNotice | null) => void;
  /** Switch to sign-up in place, without a page load. */
  onSwitchView?: () => void;
};

const EMAIL_ID = "signin-email";
const PASSWORD_ID = "signin-password";

export function LoginForm({
  busy,
  notice,
  allowMotion,
  nextPath = DEFAULT_POST_AUTH_PATH,
  onBusyChange,
  onNoticeChange,
  onSwitchView
}: Props) {
  const router = useRouter();
  const supabase = useAuthClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [googleBusy, setGoogleBusy] = useState(false);

  const clearField = (field: keyof AuthFieldErrors) => {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (notice?.tone === "error") onNoticeChange(null);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    onNoticeChange(null);

    const nextErrors: AuthFieldErrors = {};
    if (!email.trim()) nextErrors.email = "Enter your email address.";
    else if (!isPlausibleEmail(email)) nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Enter your password.";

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
      const { error } = await withAuthTimeout(
        supabase.auth.signInWithPassword({ email: normalizeEmail(email), password })
      );

      if (error) {
        logAuthFailure("sign-in", error);
        onBusyChange(false);
        onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "sign-in") });
        return;
      }

      // A real session exists now. The vault opens because of this response,
      // not because the button was pressed.
      onNoticeChange({ tone: "success", message: "Signed in. Opening your dashboard…" });
      router.replace(nextPath);
      router.refresh();
    } catch (error) {
      logAuthFailure("sign-in", error);
      onBusyChange(false);
      onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "sign-in") });
    }
  };

  const onGoogle = async () => {
    if (busy || googleBusy) return;
    onNoticeChange(null);

    if (!supabase) {
      onNoticeChange({
        tone: "error",
        message: getAuthErrorMessage({ code: "auth_unavailable" }, "oauth")
      });
      return;
    }

    setGoogleBusy(true);
    try {
      const { error } = await withAuthTimeout(
        supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: buildCallbackUrl(window.location.origin, nextPath) }
        })
      );
      if (error) {
        logAuthFailure("oauth", error);
        setGoogleBusy(false);
        onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "oauth") });
      }
      // On success the browser is already leaving for Google.
    } catch (error) {
      logAuthFailure("oauth", error);
      setGoogleBusy(false);
      onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "oauth") });
    }
  };

  return (
    <>
      <GoogleButton onClick={onGoogle} loading={googleBusy} disabled={busy} />
      <div className="auth-divider">or with email</div>

      <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={busy}>
        <AuthField
          id={EMAIL_ID}
          label="Email address"
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            clearField("email");
          }}
          placeholder="you@example.com"
          autoComplete="email"
          inputMode="email"
          icon={<Mail size={15} />}
          error={errors.email}
          disabled={busy}
          required
        />

        <PasswordField
          id={PASSWORD_ID}
          label="Password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            clearField("password");
          }}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password}
          disabled={busy}
          labelAction={
            <Link className="auth-link" href="/auth/forgot-password">
              Forgot password?
            </Link>
          }
        />

        <AuthSubmit loading={busy} loadingLabel="Signing in…">
          Sign in
        </AuthSubmit>
      </form>

      <AuthNoticeBox notice={notice} allowMotion={allowMotion} />

      <div className="auth-footer">
        <p className="auth-footer__switch">
          {"Don't have an account? "}
          {onSwitchView ? (
            <button type="button" className="auth-link" onClick={onSwitchView}>
              Create one
            </button>
          ) : (
            <Link className="auth-link" href="/auth?mode=signup">
              Create one
            </Link>
          )}
        </p>
        <p className="auth-footer__legal">
          <Link href="/terms">Terms</Link>
          <span aria-hidden="true">·</span>
          <Link href="/privacy">Privacy</Link>
        </p>
      </div>
    </>
  );
}
