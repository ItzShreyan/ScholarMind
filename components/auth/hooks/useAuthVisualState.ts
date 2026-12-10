"use client";

import { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { useMotionTier } from "@/hooks/useMotionTier";
import type { AuthNotice, AuthView, AuthVisualState, VaultPhase } from "../lib/auth-types";
import {
  resolveVisualState,
  sceneShowsVault,
  statusFor,
  vaultPhaseFor,
  type AuthTransient
} from "../lib/auth-visual-state";

type Args = {
  view: AuthView;
  busy: boolean;
  notice: AuthNotice | null;
  /** Set only by a page that has confirmed a real session with Supabase. */
  verified?: boolean;
  /** Set only when sign-up genuinely succeeded and confirmation is pending. */
  accountCreated?: boolean;
};

type StatusKey = "waiting" | "verified" | "locked" | "open" | "idle";

type Result = {
  visualState: AuthVisualState;
  vaultPhase: VaultPhase;
  status: StatusKey;
  /** True when the vault mechanism is the subject of the scene. */
  showsVault: boolean;
  /** False for reduced-motion users and low-power devices. */
  allowMotion: boolean;
  /** True only when a real error is on screen. Drives the alert pulse. */
  hasError: boolean;
};

/**
 * Translates screen + request status into what the world should do.
 *
 * Reads `busy`, `notice` and the two explicit flags — all of which come from
 * real Supabase responses — so a failed sign-in can never produce the unlocked
 * scene, and the lock can never open on a client-side guess.
 */
export function useAuthVisualState({
  view,
  busy,
  notice,
  verified = false,
  accountCreated = false
}: Args): Result {
  const prefersReducedMotion = useReducedMotion();
  const { tier } = useMotionTier();

  const allowMotion = prefersReducedMotion !== true && tier === "full";
  const hasError = notice?.tone === "error";

  const transient = useMemo<AuthTransient>(() => {
    if (verified) return { kind: "verified" };
    if (busy) return { kind: "submitting" };
    if (accountCreated) return { kind: "account-created" };
    if (hasError) {
      return { kind: "failed", scope: view === "signup" ? "signup" : "signin" };
    }
    return null;
  }, [accountCreated, busy, hasError, verified, view]);

  const visualState = resolveVisualState(view, transient);

  return {
    visualState,
    vaultPhase: vaultPhaseFor(visualState),
    status: statusFor(visualState),
    showsVault: sceneShowsVault(visualState),
    allowMotion,
    hasError
  };
}
