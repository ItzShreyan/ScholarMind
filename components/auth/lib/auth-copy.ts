import type { AuthStatusKey, AuthView, AuthVisualState } from "./auth-types";

/**
 * All copy for the authentication experience, in one place.
 *
 * Two registers are kept apart on purpose:
 *   - the right-hand panel: short, plain, task-focused (the student is busy)
 *   - the left-hand world: editorial and atmospheric (the world is speaking)
 */

export type SceneCopy = {
  /** Small tracked label above the big statement. */
  eyebrow: string;
  /** The large editorial line. */
  headline: string;
  /** Supporting sentence under it. */
  support: string;
  /** Live status line tied to the current authentication state. */
  status: string;
};

const BASE_SUPPORT =
  "One place to organise your learning, understand difficult ideas and build knowledge that lasts.";

export const SCENE_COPY: Record<AuthVisualState, SceneCopy> = {
  idle: {
    eyebrow: "Welcome to ScholarMind",
    headline: "Your next chapter starts here.",
    support: BASE_SUPPORT,
    status: "The gateway is open."
  },
  login: {
    eyebrow: "Welcome to ScholarMind",
    headline: "Your next chapter starts here.",
    support: BASE_SUPPORT,
    status: "Welcome back to your world."
  },
  signup: {
    eyebrow: "Start your journey",
    headline: "Your next chapter starts here.",
    support: BASE_SUPPORT,
    status: "Let's build your learning world."
  },
  submitting: {
    eyebrow: "Welcome to ScholarMind",
    headline: "Your next chapter starts here.",
    support: BASE_SUPPORT,
    status: "Opening the gateway…"
  },
  "account-created": {
    eyebrow: "Account created",
    headline: "Your place is taking shape.",
    support: "One last step before your learning world is ready.",
    status: "Securing your place in ScholarMind."
  },
  "verification-pending": {
    eyebrow: "Account created",
    headline: "Your account is protected.",
    support: "Confirm your email to unlock your ScholarMind experience.",
    status: "Waiting for verification."
  },
  "verification-success": {
    eyebrow: "Verified",
    headline: "Your world is ready.",
    support: "The gate is open. Everything you saved is waiting behind it.",
    status: "Verification confirmed."
  },
  unlocking: {
    eyebrow: "Verified",
    headline: "Your world is ready.",
    support: "The bolts are retracting and the gateway is opening.",
    status: "Unlocking your world."
  },
  "login-error": {
    eyebrow: "Welcome to ScholarMind",
    headline: "Your next chapter starts here.",
    support: BASE_SUPPORT,
    status: "The gateway stayed closed. Check your details."
  },
  "signup-error": {
    eyebrow: "Start your journey",
    headline: "Your next chapter starts here.",
    support: BASE_SUPPORT,
    status: "Your world was not created yet."
  },
  recovery: {
    eyebrow: "Recovery",
    headline: "Every door has a way back.",
    support: "We'll return the key to your learning world.",
    status: "Preparing a recovery link."
  },
  "reset-success": {
    eyebrow: "Recovery",
    headline: "A new key, cut and fitted.",
    support: "Your security mechanism has been updated.",
    status: "Password updated."
  }
};

export type PanelCopy = {
  eyebrow: string;
  headline: string;
  support: string;
};

/** The view union is defined once, in `auth-types`, and reused here. */
export type AuthViewKey = AuthView;

export const PANEL_COPY: Record<AuthViewKey, PanelCopy> = {
  signin: {
    eyebrow: "Welcome back",
    headline: "Welcome back.",
    support: "Your learning world is waiting for you."
  },
  signup: {
    eyebrow: "Start your journey",
    headline: "Create your account.",
    support: "Build your own space for learning, discovery and progress."
  },
  "forgot-password": {
    eyebrow: "Recovery",
    headline: "Forgot your password?",
    support: "No worries. We'll help you get back into your learning world."
  },
  "verification-pending": {
    eyebrow: "One last step",
    headline: "Check your inbox.",
    support: "We've sent you a link to verify your email address."
  },
  "verification-error": {
    eyebrow: "Link not used",
    headline: "That link didn't work.",
    support: "Verification links expire, and some inboxes open them before you do."
  },
  "reset-password": {
    eyebrow: "New password",
    headline: "Create a new password.",
    support: "Choose something new. Your old password will stop working."
  },
  "reset-success": {
    eyebrow: "Updated",
    headline: "Your password has been updated.",
    support: "The new key fits. Your account is ready when you are."
  }
};

/**
 * The scene's status readout, one label per `AuthStatusKey`.
 *
 * Written for the chip rather than for the panel: a short phrase that describes
 * the gate in the artwork, so the picture and the words always agree.
 */
export const STATUS_LABELS: Record<AuthStatusKey, string> = {
  open: "Gateway open",
  waiting: "Waiting for verification",
  verified: "Verified",
  locked: "Locked"
};
