"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Mail, User } from "lucide-react";
import { AuthField } from "./AuthField";
import { PasswordField } from "./PasswordField";
import { PasswordMeter } from "./PasswordMeter";
import { AuthSubmit } from "./AuthSubmit";
import { GoogleButton } from "./GoogleButton";
import { AuthNoticeBox } from "./AuthNotice";
import { useAuthClient } from "./hooks/useAuthClient";
import { isPlausibleEmail, normalizeEmail, withAuthTimeout } from "./lib/auth-requests";
import { buildCallbackUrl, DEFAULT_POST_AUTH_PATH, VERIFICATION_SUCCESS_PATH } from "./lib/auth-view-routes";
import { passwordValidationMessage } from "./lib/auth-password";
import { getAuthErrorMessage, logAuthFailure } from "@/lib/auth/error-messages";
import type { AuthFieldErrors, AuthNotice } from "./lib/auth-types";

/**
 * Sign up.
 *
 * Only the fields the account actually has: the project stores `first_name` and
 * `last_name` in user metadata, so both are asked for and both are sent. There
 * is no password confirmation field, because Supabase does not use one and a
 * second box would be decoration.
 *
 * On a real successful response the parent is told the address and moves to the
 * verification screen. If the provider reports no session (the normal case when
 * email confirmation is on), no access is granted here — the account exists but
 * is not verified, and only the emailed link can change that.
 */

type Props = {
  busy: boolean;
  notice: AuthNotice | null;
  allowMotion: boolean;
  nextPath?: string;
  onBusyChange: (busy: boolean) => void;
  onNoticeChange: (notice: AuthNotice | null) => void;
  /** Called only after Supabase confirms the account was created. */
  onAccountCreated: (email: string) => void;
  /** Switch to sign-in in place, without a page load. */
  onSwitchView?: () => void;
};

const FIRST_ID = "signup-first-name";
const LAST_ID = "signup-last-name";
const EMAIL_ID = "signup-email";
const PASSWORD_ID = "signup-password";
const STRENGTH_ID = "signup-password-strength";

export function SignupForm({
  busy,
  notice,
  allowMotion,
  nextPath = DEFAULT_POST_AUTH_PATH,
  onBusyChange,
  onNoticeChange,
  onAccountCreated,
  onSwitchView
}: Props) {
  const supabase = useAuthClient();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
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
    if (!firstName.trim()) nextErrors.firstName = "Enter your first name.";
    if (!lastName.trim()) nextErrors.lastName = "Enter your last name.";
    if (!email.trim()) nextErrors.email = "Enter your email address.";
    else if (!isPlausibleEmail(email)) nextErrors.email = "Enter a valid email address.";

    if (!password) nextErrors.password = "Choose a password.";
    else {
      const passwordError = passwordValidationMessage(password);
      if (passwordError) nextErrors.password = passwordError;
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!supabase) {
      onNoticeChange({
        tone: "error",
        message: getAuthErrorMessage({ code: "auth_unavailable" }, "sign-up")
      });
      return;
    }

    onBusyChange(true);
    const address = normalizeEmail(email);

    try {
      const { data, error } = await withAuthTimeout(
        supabase.auth.signUp({
          email: address,
          password,
          options: {
            data: { first_name: firstName.trim(), last_name: lastName.trim() },
            emailRedirectTo: buildCallbackUrl(window.location.origin, VERIFICATION_SUCCESS_PATH)
          }
        })
      );

      if (error) {
        logAuthFailure("sign-up", error);
        onBusyChange(false);
        onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "sign-up") });
        return;
      }

      if (!data.user) {
        // No error and no user: nothing was created and nothing can be
        // confirmed. Say so instead of promising an email that will not come.
        onBusyChange(false);
        onNoticeChange({
          tone: "error",
          message: getAuthErrorMessage({ code: "auth_unavailable" }, "sign-up")
        });
        return;
      }

      // A duplicate address comes back as a user with no identities rather
      // than an error. That silence is deliberate — it stops anyone using
      // sign-up to test which addresses have accounts — so it is preserved
      // here: every successful request reaches the same pending screen, and
      // that screen explains what to do if no message arrives.
      onAccountCreated(address);
    } catch (error) {
      logAuthFailure("sign-up", error);
      onBusyChange(false);
      onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "sign-up") });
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
    } catch (error) {
      logAuthFailure("oauth", error);
      setGoogleBusy(false);
      onNoticeChange({ tone: "error", message: getAuthErrorMessage(error, "oauth") });
    }
  };

  return (
    <>
      <GoogleButton onClick={onGoogle} loading={googleBusy} disabled={busy} label="Sign up with Google" />
      <div className="auth-divider">or with email</div>

      <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={busy}>
        <div className="auth-form__row">
          <AuthField
            id={FIRST_ID}
            label="First name"
            value={firstName}
            onChange={(event) => {
              setFirstName(event.target.value);
              clearField("firstName");
            }}
            placeholder="Alex"
            autoComplete="given-name"
            icon={<User size={15} />}
            error={errors.firstName}
            disabled={busy}
            required
          />

          <AuthField
            id={LAST_ID}
            label="Last name"
            value={lastName}
            onChange={(event) => {
              setLastName(event.target.value);
              clearField("lastName");
            }}
            placeholder="Rivera"
            autoComplete="family-name"
            error={errors.lastName}
            disabled={busy}
            required
          />
        </div>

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
          placeholder="Create a password"
          autoComplete="new-password"
          error={errors.password}
          disabled={busy}
          hint={
            <>
              <span className="auth-sr" id={`${STRENGTH_ID}-label`}>
                Password strength
              </span>
              <PasswordMeter password={password} allowMotion={allowMotion} id={STRENGTH_ID} />
            </>
          }
        />

        <AuthSubmit loading={busy} loadingLabel="Creating your account…">
          Create account
        </AuthSubmit>
      </form>

      <AuthNoticeBox notice={notice} allowMotion={allowMotion} />

      <div className="auth-footer">
        <p className="auth-footer__switch">
          {"Already have an account? "}
          {onSwitchView ? (
            <button type="button" className="auth-link" onClick={onSwitchView}>
              Sign in
            </button>
          ) : (
            <Link className="auth-link" href="/auth">
              Sign in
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
