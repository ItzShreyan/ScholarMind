"use client";

import { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useBannerOffset } from "@/hooks/useBannerOffset";
import { AuthLayout } from "./AuthLayout";
import { AuthOutcome } from "./AuthOutcome";
import { AuthScenePanel } from "./AuthScenePanel";
import { AuthPanel } from "./AuthPanel";
import { LoginForm } from "./LoginForm";
import { SignupForm } from "./SignupForm";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { ResetPasswordForm } from "./ResetPasswordForm";
import { VerificationPending } from "./VerificationPending";
import { VerificationSuccess } from "./VerificationSuccess";
import { VerificationError } from "./VerificationError";
import { useAuthVisualState } from "./hooks/useAuthVisualState";
import { PANEL_COPY } from "./lib/auth-copy";
import { DEFAULT_POST_AUTH_PATH } from "./lib/auth-view-routes";
import type { AuthNotice, AuthView } from "./lib/auth-types";

/**
 * The authentication experience, assembled.
 *
 * One piece of state decides both halves of the screen: `view` picks the form,
 * and the same value — narrowed through `useAuthVisualState` — decides what the
 * world is doing. Nothing about the picture is set directly; it is always a
 * consequence of where the student is and what the provider last said.
 *
 * `sessionUser` is only ever supplied by a server component that has already
 * checked the session with Supabase. That is the single reason the vault can
 * open, and it cannot be forged from the client.
 */

type Props = {
  initialView: AuthView;
  nextPath?: string;
  /** Present only when a real, verified session was confirmed server-side. */
  sessionUser?: { firstName: string | null; needsOnboarding?: boolean } | null;
  /** A real callback failure message, already translated for a student. */
  initialError?: string | null;
  /** An address carried through a flow, when the server knows it. */
  initialEmail?: string | null;
};

export function AuthExperience({
  initialView,
  nextPath = DEFAULT_POST_AUTH_PATH,
  sessionUser = null,
  initialError = null,
  initialEmail = null
}: Props) {
  const [view, setView] = useState<AuthView>(initialView);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<AuthNotice | null>(
    initialError ? { tone: "error", message: initialError } : null
  );
  const [pendingEmail, setPendingEmail] = useState<string | null>(initialEmail);
  const [accountCreated, setAccountCreated] = useState(false);

  // The auth composition fills exactly one viewport, minus whatever the site
  // announcement banner is taking above it — otherwise the scene's foot is
  // pushed under the fold on every screen that shows the banner.
  useBannerOffset();

  // A confirmed session only opens the vault on the screen that is about
  // verification. On the reset screen a session is a prerequisite, not a result.
  const isVerifiedView = Boolean(sessionUser) && view === "verification-pending";

  const visual = useAuthVisualState({
    view,
    busy,
    notice,
    verified: isVerifiedView,
    accountCreated
  });

  const copy = useMemo(() => {
    if (view === "verification-pending" && sessionUser) {
      return {
        eyebrow: "Email verified",
        headline: "Email verified.",
        support: "Your email is confirmed. Your learning world is ready."
      };
    }
    return PANEL_COPY[view];
  }, [sessionUser, view]);

  const handleAccountCreated = (email: string) => {
    setBusy(false);
    setPendingEmail(email);
    setAccountCreated(true);
    setNotice(null);
    setView("verification-pending");
  };

  const handleEmailUpdated = () => {
    setBusy(false);
    setNotice({ tone: "success", message: "Your password has been updated." });
    setView("reset-success");
  };

  // Sign-in and sign-up are two faces of one screen. Switching between them is
  // a state change, not a navigation, so the world above keeps running and no
  // field value survives the swap that should not.
  const switchView = (target: AuthView) => {
    setBusy(false);
    setNotice(null);
    setView(target);
  };

  const renderBody = () => {
    switch (view) {
      case "signup":
        return (
          <SignupForm
            busy={busy}
            notice={notice}
            allowMotion={visual.allowMotion}
            nextPath={nextPath}
            onBusyChange={setBusy}
            onNoticeChange={setNotice}
            onAccountCreated={handleAccountCreated}
            onSwitchView={() => switchView("signin")}
          />
        );

      case "forgot-password":
        return (
          <ForgotPasswordForm
            busy={busy}
            notice={notice}
            allowMotion={visual.allowMotion}
            onBusyChange={setBusy}
            onNoticeChange={setNotice}
          />
        );

      case "reset-password":
      case "reset-success":
        if (view === "reset-success") {
          return (
            <AuthOutcome
              tone="mint"
              title="New password saved"
              copy="Your old password no longer works. Use the new one the next time you sign in on another device."
              statusLabel="Password updated"
              actionLabel="Return to ScholarMind"
              actionHref={nextPath}
              icon={<CheckCircle2 size={22} />}
              footnote="You can keep using this device without signing in again."
            />
          );
        }
        return (
          <ResetPasswordForm
            busy={busy}
            notice={notice}
            allowMotion={visual.allowMotion}
            onBusyChange={setBusy}
            onNoticeChange={setNotice}
            onUpdated={handleEmailUpdated}
          />
        );

      case "verification-pending":
        if (sessionUser) {
          return (
            <VerificationSuccess
              destination={nextPath}
              firstName={sessionUser.firstName}
              needsOnboarding={sessionUser.needsOnboarding}
              allowMotion={visual.allowMotion}
            />
          );
        }
        if (!pendingEmail) {
          return (
            <VerificationError email={null} notice={notice} allowMotion={visual.allowMotion} />
          );
        }
        return (
          <VerificationPending
            email={pendingEmail}
            notice={notice}
            allowMotion={visual.allowMotion}
            onChangeEmail={() => {
              setPendingEmail(null);
              setAccountCreated(false);
              setNotice(null);
              setView("signup");
            }}
          />
        );

      case "verification-error":
        return (
          <VerificationError
            email={pendingEmail}
            notice={notice}
            allowMotion={visual.allowMotion}
          />
        );

      case "signin":
      default:
        return (
          <LoginForm
            busy={busy}
            notice={notice}
            allowMotion={visual.allowMotion}
            nextPath={nextPath}
            onBusyChange={setBusy}
            onNoticeChange={setNotice}
            onSwitchView={() => switchView("signup")}
          />
        );
    }
  };

  return (
    <AuthLayout
      scene={
        <AuthScenePanel
          visualState={visual.visualState}
          vaultPhase={visual.vaultPhase}
          showsVault={visual.showsVault}
          allowMotion={visual.allowMotion}
          hasError={visual.hasError}
        />
      }
    >
      <AuthPanel
        viewKey={`${view}-${sessionUser ? "verified" : "open"}`}
        eyebrow={copy.eyebrow}
        headline={copy.headline}
        support={copy.support}
        allowMotion={visual.allowMotion}
        backHref="/"
        backLabel="Back to home"
      >
        {renderBody()}
      </AuthPanel>
    </AuthLayout>
  );
}
