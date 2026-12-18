"use client";

import * as React from "react";
import { m, useReducedMotion } from "framer-motion";

/**
 * Text layer for the one-time dashboard opening sequence.
 *
 * The 3D fly-in plays on the canvas underneath; this overlay adds the greeting
 * and a visible Skip control. It is mostly transparent so the world stays
 * visible, with darkened edges to keep the text legible.
 */
export function DashboardRevealOverlay({
  firstName,
  progress,
  onSkip
}: {
  firstName?: string;
  /** 0–1 from the scene, so the text arrives as the campus brightens. */
  progress: number;
  onSkip: () => void;
}) {
  const reduced = useReducedMotion();
  const showText = progress > 0.35;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center"
      aria-live="polite"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 62% 52% at 50% 48%, transparent 30%, rgba(4,8,12,0.72) 78%, rgba(4,8,12,0.94) 100%)"
        }}
      />

      <m.div
        initial={reduced ? undefined : { opacity: 0, y: 18 }}
        animate={showText ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="relative max-w-xl"
      >
        <p className="label text-[color:var(--accent-gold)]">ScholarMind</p>
        <h1 className="display-section mt-3 text-[color:var(--text-1)]">
          Welcome to your world{firstName ? `, ${firstName}` : ""}.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[color:var(--text-2)]">
          Your studies, sources and progress — one campus, ready when you are.
        </p>
      </m.div>

      <button
        type="button"
        onClick={onSkip}
        className="pointer-events-auto relative mt-8 inline-flex min-h-11 items-center rounded-full border border-[rgba(243,240,233,0.22)] bg-[rgba(8,13,18,0.72)] px-5 text-xs font-semibold text-[color:var(--text-2)] backdrop-blur-sm transition-colors hover:border-[rgba(233,206,154,0.55)] hover:text-[color:var(--text-1)]"
      >
        Skip introduction
      </button>
    </div>
  );
}
