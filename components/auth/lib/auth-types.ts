/**
 * Shared vocabulary for the ScholarMind authentication experience.
 *
 * Two separate concepts are deliberately kept apart:
 *
 *   AuthView         — which screen the student is looking at (routing)
 *   AuthVisualState  — what the animated world should be doing (motion)
 *
 * A view can only produce a visual state; it can never claim an authentication
 * result. Only a real backend response moves the world into a success state.
 */

/** Which screen is on the right-hand panel. */
export type AuthView =
  | "signin"
  | "signup"
  | "forgot-password"
  | "verification-pending"
  | "verification-error"
  | "reset-password"
  | "reset-success";

/** What the animated environment on the left is rendering. */
export type AuthVisualState =
  | "idle"
  | "login"
  | "signup"
  | "submitting"
  | "account-created"
  | "verification-pending"
  | "verification-success"
  | "unlocking"
  | "login-error"
  | "signup-error"
  | "recovery"
  | "reset-success";

/** How far through the vault sequence the scene is. */
export type VaultPhase = "hidden" | "forming" | "locking" | "locked" | "unlocking" | "open";

/** Real, live signals taken from the form. The scene reacts to these. */
export type AuthSceneSignals = {
  emailPresent: boolean;
  emailFocused: boolean;
  namePresent: boolean;
  passwordLength: number;
  passwordFocused: boolean;
  passwordVisible: boolean;
  /** 0–4, matching the four real password requirements. */
  requirementsMet: number;
};

export const emptySceneSignals: AuthSceneSignals = {
  emailPresent: false,
  emailFocused: false,
  namePresent: false,
  passwordLength: 0,
  passwordFocused: false,
  passwordVisible: false,
  requirementsMet: 0
};

/**
 * The machine-readable readout shown on the scene's status chip.
 *
 * `open` is the resting state of the gate; it is never the result of a
 * request. Only `waiting` and `verified` can come from a confirmed provider
 * response, and `locked` only from a real failure.
 */
export type AuthStatusKey = "open" | "waiting" | "verified" | "locked";

/** A message shown under the form. Never rendered without a real cause. */
export type AuthNotice = {
  tone: "error" | "success" | "info";
  message: string;
};

/** Per-field validation copy. Keys match the real inputs only. */
export type AuthFieldErrors = Partial<
  Record<"firstName" | "lastName" | "email" | "password" | "confirmPassword", string>
>;
