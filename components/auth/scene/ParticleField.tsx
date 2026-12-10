"use client";

import { memo, useMemo } from "react";
import { m } from "framer-motion";

/**
 * Knowledge particles drifting through the gate scene.
 *
 * Deterministic by construction: positions come from a fixed seed, so server
 * and client render the same thing and nothing jitters on hydration. Each
 * particle has its own duration and delay, so the field never pulses in unison.
 *
 * Tuned for the photograph: sparse, faint, and biased to the edges of the
 * frame. The archway is the subject — particles are atmosphere around it, not
 * confetti over it.
 *
 * When `active` is false the field renders in place, without drift, at a lower
 * opacity. It never disappears: the world should still read as a world.
 */

const GLYPHS = ["Σ", "π", "∫", "√", "≈", "÷", "ƒ", "λ", "θ", "∞"] as const;

type ParticleKind = "dot" | "glyph" | "sheet";

type Particle = {
  id: number;
  kind: ParticleKind;
  /** Normalised 0–1, multiplied by the scene's own width/height at render. */
  x: number;
  y: number;
  size: number;
  glyph?: string;
  driftX: number;
  driftY: number;
  duration: number;
  delay: number;
  opacity: number;
  rotate: number;
};

/** Mulberry32 — small, fast, and stable across engines. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildParticles(count: number): Particle[] {
  const random = seeded(0x5c4013);
  const particles: Particle[] = [];

  for (let index = 0; index < count; index += 1) {
    const roll = random();
    const kind: ParticleKind = roll > 0.86 ? "sheet" : roll > 0.52 ? "glyph" : "dot";

    // Push particles away from the centre column so the doorway stays clean.
    const side = random() > 0.5 ? 1 : -1;
    const spread = 0.12 + random() * 0.38;
    const x = Math.min(0.97, Math.max(0.03, 0.5 + side * spread));
    const y = 0.06 + random() * 0.88;

    particles.push({
      id: index,
      kind,
      x,
      y,
      size: kind === "sheet" ? 7 + random() * 5 : kind === "glyph" ? 9 + random() * 7 : 1.4 + random() * 2,
      glyph: kind === "glyph" ? GLYPHS[Math.floor(random() * GLYPHS.length)] : undefined,
      driftX: (random() - 0.5) * 30,
      driftY: -10 - random() * 26,
      duration: 11 + random() * 10,
      delay: random() * 7,
      opacity: kind === "sheet" ? 0.2 + random() * 0.14 : 0.18 + random() * 0.3,
      rotate: (random() - 0.5) * 14
    });
  }

  return particles;
}

type Props = {
  /** Ambient drift. False on reduced-motion tiers; the field still renders. */
  active: boolean;
  /** How much the field is drawn in: 0–1. */
  intensity?: number;
  /** Extra outward movement released on a confirmed unlock. */
  burst?: boolean;
  /** The scene's coordinate space. */
  width: number;
  height: number;
};

function ParticleFieldImpl({ active, intensity = 1, burst = false, width, height }: Props) {
  const particles = useMemo(() => buildParticles(24), []);

  return (
    <g aria-hidden="true" opacity={0.35 + intensity * 0.45}>
      {particles.map((particle) => {
        const motion = active
          ? {
              x: [0, particle.driftX, 0],
              y: [0, particle.driftY, 0],
              opacity: [particle.opacity * 0.45, particle.opacity, particle.opacity * 0.45]
            }
          : burst
            ? { x: particle.driftX * 2.6, y: particle.driftY * 3, opacity: 0 }
            : { x: 0, y: 0, opacity: particle.opacity };

        return (
          // Position lives on the outer group as an attribute; the drift is
          // animated on the inner one. Motion writes x/y through CSS
          // `transform`, which would otherwise overwrite the placement.
          <g
            key={particle.id}
            transform={`translate(${particle.x * width} ${particle.y * height}) rotate(${particle.rotate})`}
          >
            <m.g
              initial={false}
              animate={motion}
              transition={
                active
                  ? {
                      duration: particle.duration,
                      delay: particle.delay,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }
                  : { duration: burst ? 1.2 : 0, ease: "easeOut" }
              }
            >
            {particle.kind === "dot" ? (
              <circle r={particle.size} fill="#f4e3c2" />
            ) : particle.kind === "glyph" ? (
              <text
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={particle.size}
                fontFamily="var(--font-mono, ui-monospace, monospace)"
                fill="#f1ede4"
                opacity={0.72}
              >
                {particle.glyph}
              </text>
            ) : (
              <g>
                <rect
                  x={-particle.size}
                  y={-particle.size * 1.2}
                  width={particle.size * 2}
                  height={particle.size * 2.4}
                  rx={1.4}
                  fill="#f1ede4"
                  opacity={0.1}
                  stroke="#f1ede4"
                  strokeOpacity={0.22}
                  strokeWidth={0.7}
                />
                <line
                  x1={-particle.size * 0.5}
                  y1={-particle.size * 0.4}
                  x2={particle.size * 0.5}
                  y2={-particle.size * 0.4}
                  stroke="#f1ede4"
                  strokeOpacity={0.26}
                  strokeWidth={0.7}
                />
                <line
                  x1={-particle.size * 0.5}
                  y1={0}
                  x2={particle.size * 0.16}
                  y2={0}
                  stroke="#f1ede4"
                  strokeOpacity={0.2}
                  strokeWidth={0.7}
                />
              </g>
            )}
            </m.g>
          </g>
        );
      })}
    </g>
  );
}

export const ParticleField = memo(ParticleFieldImpl);
