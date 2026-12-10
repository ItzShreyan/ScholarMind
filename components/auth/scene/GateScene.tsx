"use client";

import { useId } from "react";
import Image from "next/image";
import { m } from "framer-motion";
import type { AuthVisualState, VaultPhase } from "../lib/auth-types";
import { AUTH_MOTION } from "../lib/auth-motion";
import { GateSceneDefs, Starburst } from "./AuthSceneDefs";
import { GateLock } from "./GateLock";
import { ParticleField } from "./ParticleField";
import { EnvelopeGlyph, type EnvelopePose } from "./EnvelopeGlyph";
import { ARCH_RADIUS, DOORWAY, DOORWAY_CENTER, GATE_VIEW, LOCK, ROSETTE } from "./gate-geometry";

/**
 * The ScholarMind gate.
 *
 * A photograph of the academy gate, with the security mechanism, the
 * verification envelope and the knowledge particles drawn over it in the
 * photograph's own coordinate space. The overlay uses `slice`, which is the
 * SVG equivalent of `object-fit: cover`, so every drawn element maps onto the
 * same pixel of the artwork at every viewport size — the lock cannot drift off
 * the archway on a phone.
 *
 * It reads `visualState` and nothing else, so the picture can never disagree
 * with the authentication result behind it.
 */

/**
 * A 24px webp of the shipped crop, inlined so the panel never flashes empty
 * while the photograph decodes. It is generated from `gate.webp` itself, so the
 * two can never drift apart.
 */
const GATE_BLUR =
  "data:image/webp;base64,UklGRgABAABXRUJQVlA4IPQAAACQBgCdASoYACEAPu1srVCppiQiqqgBMB2JYgC7M5HzGCmVfJXC+NbzX93UVgdtarh//wfNEtuSZfOHjmMAAP7p+RpSnCcTK/SRAGzc/0io51qG57f7Z5xqkKTgBzOMfnam9jSByqbmmDt/vxX9cQAolFl5epavVO2V2vtvM1+nnVDW6gC79hONx5KftLrLA0pmDWAE2b69zjkoi4wIGOJ7K5Ig1BR+OrI8v0/fS7n/qxWKav9iFyk+FiE+HS6D/JfRRJ4WHpl+iiJ63mdXR3blz9ed4/3xOwOp/98J9m9ZPRKfFYKfrJpsya2V2g3AOAfmDSAA";

/** Envelope sits on the threshold, then rises to the seal. */
const ENVELOPE_REST_Y = 980;
const ENVELOPE_SEALED_Y = LOCK.ringCy - 30;

function envelopePoseFor(state: AuthVisualState): EnvelopePose | null {
  switch (state) {
    case "account-created":
      return "dispatched";
    case "verification-pending":
      return "sealed";
    default:
      return null;
  }
}

type Props = {
  visualState: AuthVisualState;
  vaultPhase: VaultPhase;
  showsVault: boolean;
  allowMotion: boolean;
  hasError: boolean;
};

export function GateScene({ visualState, vaultPhase, showsVault, allowMotion, hasError }: Props) {
  const uid = useId().replace(/[:]/g, "");
  const pose = envelopePoseFor(visualState);
  const opening = vaultPhase === "unlocking" || vaultPhase === "open";
  const sealed = vaultPhase === "locked";

  const restEnvelope = pose === "dispatched";

  return (
    <div className="gate">
      <Image
        src="/auth/gate.webp"
        alt="The ScholarMind gate: a carved stone archway with a brass rosette at its keystone, opening onto an illuminated castle above a flight of steps."
        fill
        priority
        sizes="(max-width: 1023px) 100vw, 46vw"
        placeholder="blur"
        blurDataURL={GATE_BLUR}
        className="gate__photo"
      />

      <div className="gate__scrim" aria-hidden="true" />

      <svg
        className="gate__overlay"
        viewBox={`0 0 ${GATE_VIEW.width} ${GATE_VIEW.height}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <GateSceneDefs uid={uid} />

        <ParticleField
          active={allowMotion}
          intensity={opening ? 1.4 : sealed ? 0.65 : 1}
          burst={opening}
          width={GATE_VIEW.width}
          height={GATE_VIEW.height}
        />

        {/* Ambient warmth held in the doorway while the gate is untouched. */}
        <m.ellipse
          initial={false}
          animate={{ opacity: showsVault || opening ? 0 : 0.5 }}
          transition={{ duration: allowMotion ? 0.7 : 0 }}
          cx={DOORWAY_CENTER.x}
          cy={DOORWAY_CENTER.y + 20}
          rx={ARCH_RADIUS * 1.02}
          ry={(DOORWAY.floor - DOORWAY.apex) / 2}
          fill={`url(#${uid}-ember)`}
        />

        <GateLock uid={uid} phase={vaultPhase} allowMotion={allowMotion} hasError={hasError} />

        {/* Recovery: the key returning to the mechanism. */}
        {visualState === "recovery" || visualState === "reset-success" ? (
          <g transform={`translate(${DOORWAY_CENTER.x + 132} ${LOCK.ringCy + 48}) rotate(-24)`}>
            <m.g
              initial={false}
              animate={{ y: visualState === "reset-success" ? 0 : allowMotion ? [8, -8, 8] : 0 }}
              transition={
                allowMotion && visualState !== "reset-success"
                  ? { duration: 6, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.3 }
              }
            >
              <circle cx={0} cy={0} r={16} fill="none" stroke={`url(#${uid}-bronze)`} strokeWidth={4.5} />
              <rect x={11} y={-2.5} width={38} height={5} rx={2.5} fill={`url(#${uid}-bronze)`} />
              <rect x={38} y={2} width={6} height={9} rx={1.5} fill={`url(#${uid}-bronze)`} />
              <rect x={28} y={2} width={5} height={7} rx={1.5} fill={`url(#${uid}-bronze)`} />
            </m.g>
          </g>
        ) : null}

        {/* The verification envelope. */}
        {pose ? (
          <g transform={`translate(${DOORWAY_CENTER.x} 0)`}>
            <m.g
              initial={false}
              animate={{
                y: restEnvelope ? ENVELOPE_REST_Y : ENVELOPE_SEALED_Y,
                scale: restEnvelope ? 1.25 : 0.7,
                opacity: restEnvelope ? 1 : 0
              }}
              transition={
                allowMotion
                  ? { ...AUTH_MOTION.dramatic, opacity: { duration: 0.9, delay: restEnvelope ? 0 : 0.3 } }
                  : { duration: 0 }
              }
              style={{ transformOrigin: `0px 0px` }}
            >
              <EnvelopeGlyph uid={uid} pose={pose} allowMotion={allowMotion} />
            </m.g>
          </g>
        ) : null}

        {/* Confirmed unlock: the artwork's own brass rosette ignites. */}
        <m.g
          initial={false}
          animate={{ opacity: opening ? 1 : 0, scale: opening ? 1 : 0.72, rotate: opening ? 0 : -20 }}
          transition={allowMotion ? { ...AUTH_MOTION.gentle, delay: opening ? 0.55 : 0 } : { duration: 0 }}
          style={{ transformOrigin: `${ROSETTE.cx}px ${ROSETTE.cy}px` }}
        >
          <Starburst
            cx={ROSETTE.cx}
            cy={ROSETTE.cy}
            radius={ROSETTE.r * 2.1}
            rayCount={16}
            fill="#fff3d8"
            opacity={0.28}
          />
        </m.g>
      </svg>
    </div>
  );
}
