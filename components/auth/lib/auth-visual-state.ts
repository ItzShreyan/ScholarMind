import type { AuthView, AuthVisualState, VaultPhase } from "./auth-types";

/**
 * The bridge between authentication results and animation.
 *
 * This module is the single place where a screen becomes a picture. It is pure
 * and synchronous on purpose: it holds no state, fires no requests and can
 * invent nothing. Every input it takes — the current view and, at most, one
 * transient signal taken from a real Supabase response — is a fact the page has
 * already established. So a failed sign-in physically cannot produce the
 * unlocked vault, because "verified" only ever arrives as a transient signal
 * from a confirmed session, never from a view name.
 */

/**
 * A short-lived fact about the last real request.
 *
 * Exactly one may apply at a time, and `verified` outranks everything else so
 * that a confirmed session is never overwritten by a stale error message.
 */
export type AuthTransient =
  | { kind: "verified" }
  | { kind: "submitting" }
  | { kind: "account-created" }
  | { kind: "failed"; scope: "signin" | "signup" }
  | null;

/**
 * Which visual state a view should render, given the last real result.
 *
 * `verified` is checked first and unconditionally: once a session is confirmed
 * the world opens and stays open, whatever the URL says.
 */
export function resolveVisualState(
  view: AuthView,
  transient: AuthTransient
): AuthVisualState {
  if (transient?.kind === "verified") return "verification-success";

  switch (view) {
    case "verification-pending":
      return transient?.kind === "account-created" ? "account-created" : "verification-pending";

    case "verification-error":
      return "signup-error";

    case "forgot-password":
      return "recovery";

    case "reset-password":
      return "recovery";

    case "reset-success":
      return "reset-success";

    case "signup":
      if (transient?.kind === "failed") return "signup-error";
      if (transient?.kind === "submitting") return "submitting";
      return "signup";

    case "signin":
    default:
      if (transient?.kind === "failed") return "login-error";
      if (transient?.kind === "submitting") return "submitting";
      return "login";
  }
}

/**
 * How far through the lock sequence the mechanism should be.
 *
 * `locked` means pending — the bolts are home but the doorway is shut. Only the
 * `verified` state reaches `unlocking`, and that state exists solely because a
 * real session was confirmed.
 */
export function vaultPhaseFor(state: AuthVisualState): VaultPhase {
  switch (state) {
    case "account-created":
      return "forming";
    case "verification-pending":
      return "locked";
    case "verification-success":
    case "unlocking":
      return "unlocking";
    case "reset-success":
      return "locked";
    case "recovery":
      return "forming";
    default:
      return "hidden";
  }
}

/** Whether the scene should centre its composition on the vault. */
export function sceneShowsVault(state: AuthVisualState): boolean {
  switch (state) {
    case "account-created":
    case "verification-pending":
    case "verification-success":
    case "unlocking":
    case "recovery":
    case "reset-success":
      return true;
    default:
      return false;
  }
}

export type AuthStatusKey = "waiting" | "verified" | "locked" | "open" | "idle";

/**
 * The short machine-readable status shown in the scene's readout chip.
 *
 * Deliberately conservative: a form being submitted is not a success, so
 * `submitting` still reads as idle on the chip. Only the confirmed state turns
 * the chip mint.
 */
export function statusFor(state: AuthVisualState): AuthStatusKey {
  switch (state) {
    case "account-created":
    case "verification-pending":
      return "waiting";
    case "verification-success":
    case "unlocking":
    case "reset-success":
      return "verified";
    case "login-error":
    case "signup-error":
      return "locked";
    default:
      return "idle";
  }
}

/** Colour treatment for the status chip, tied to the same state. */
export function statusToneFor(state: AuthVisualState): "neutral" | "amber" | "mint" | "danger" {
  switch (statusFor(state)) {
    case "waiting":
      return "amber";
    case "verified":
      return "mint";
    case "locked":
      return "danger";
    default:
      return "neutral";
  }
}

/**
 * Which view a callback result should land on.
 *
 * Used by the verification callback: a confirmed session goes to the unlocked
 * world, anything else goes to the recoverable failure screen. No third option
 * is offered, so an ambiguous callback can never show success.
 */
export function viewForCallback(result: "confirmed" | "failed"): AuthView {
  return result === "confirmed" ? "verification-pending" : "verification-error";
}
