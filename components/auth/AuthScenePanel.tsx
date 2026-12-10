"use client";

import Link from "next/link";
import { AnimatePresence, m } from "framer-motion";
import { ScholarLockup } from "@/components/brand/ScholarLockup";
import { GateScene } from "./scene/GateScene";
import { SCENE_COPY, STATUS_LABELS } from "./lib/auth-copy";
import { statusFor, statusToneFor } from "./lib/auth-visual-state";
import { authCopyVariants, collapseVariants } from "./lib/auth-motion";
import type { AuthVisualState, VaultPhase } from "./lib/auth-types";

/**
 * The left half of the experience: the gate, and the gate's voice.
 *
 * The photograph fills the panel and the copy sits on it over a scrim, so the
 * statement reads without a card behind it. The picture and the words are
 * driven by the same `visualState`, so the statement always describes what the
 * illustration is actually doing — the student never reads "your world is
 * ready" over a closed gate.
 */

type Props = {
  visualState: AuthVisualState;
  vaultPhase: VaultPhase;
  showsVault: boolean;
  allowMotion: boolean;
  hasError: boolean;
};

export function AuthScenePanel({ visualState, vaultPhase, showsVault, allowMotion, hasError }: Props) {
  const copy = SCENE_COPY[visualState];
  const status = statusFor(visualState);
  const tone = statusToneFor(visualState);
  const copyVariants = collapseVariants(allowMotion, authCopyVariants);

  return (
    <>
      <div className="auth-scene__media">
        <GateScene
          visualState={visualState}
          vaultPhase={vaultPhase}
          showsVault={showsVault}
          allowMotion={allowMotion}
          hasError={hasError}
        />
      </div>

      <div className="auth-topbar">
        <Link href="/" className="auth-brand" aria-label="ScholarMind home">
          <ScholarLockup tone="ivory" size="md" />
        </Link>
      </div>

      <div className="auth-scene__copy">
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={`${visualState}-copy`}
            variants={copyVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <p className="auth-eyebrow">{copy.eyebrow}</p>
            <p className="auth-headline">{copy.headline}</p>
            <p className="auth-support">{copy.support}</p>
          </m.div>
        </AnimatePresence>

        <p className="auth-status" data-tone={tone} aria-live="polite">
          <span className="auth-status__dot" aria-hidden="true" />
          {STATUS_LABELS[status]}
        </p>
      </div>
    </>
  );
}
