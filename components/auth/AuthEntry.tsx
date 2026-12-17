"use client";

import { useEffect, useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { useMotionTier } from "@/hooks/useMotionTier";
import { ScholarMark } from "@/components/brand/ScholarMark";
import { AUTH_EASE } from "./lib/auth-motion";

/**
 * The opening of the gate.
 *
 * Two ink leaves sit over the page, lit by a seam that draws downward, with the
 * mark in the middle. They then part and the page is simply there — no spinner,
 * no progress bar, nothing to read.
 *
 * It plays once per document load: a module-level flag means coming back from
 * the dashboard, or switching between sign-in and sign-up, never replays it.
 * Because the flag is only read inside an effect, the first client render
 * matches the server's, and hydration is clean.
 *
 * The overlay is `pointer-events: none` for its whole life, so the form is
 * usable from the first frame. Reduced motion gets a single short fade.
 */

const DOOR_DELAY = 0.58;
const DOOR_DURATION = 0.62;

/**
 * The absolute ceiling on how long the curtain may exist.
 *
 * Deliberately longer than the choreography and deliberately independent of it:
 * the overlay covers the whole page, so a missed frame, a throttled tab or a
 * stopped clock must never be able to leave a student looking at a black
 * rectangle. Nothing below can extend this.
 */
const CEILING_MS = 2000;

/** Per document load, not per mount. */
let hasPlayed = false;

export function AuthEntry() {
  const prefersReducedMotion = useReducedMotion();
  const { tier } = useMotionTier();
  const [opening, setOpening] = useState(false);
  const [finished, setFinished] = useState(false);

  const animate = prefersReducedMotion !== true && tier === "full";

  useEffect(() => {
    if (hasPlayed) {
      setFinished(true);
      return;
    }
    hasPlayed = true;

    // One frame with the gate closed, so the first painted frame is the gate
    // rather than the form flashing before it.
    const frame = requestAnimationFrame(() => setOpening(true));
    const ceiling = window.setTimeout(() => setFinished(true), CEILING_MS);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(ceiling);
    };
  }, []);

  useEffect(() => {
    if (!opening) return;
    const total = animate ? (DOOR_DELAY + DOOR_DURATION) * 1000 + 120 : 260;
    const timer = window.setTimeout(() => setFinished(true), total);
    return () => window.clearTimeout(timer);
  }, [animate, opening]);

  if (finished) return null;

  const easy = { duration: animate ? DOOR_DURATION : 0.22, ease: AUTH_EASE.cinematic } as const;

  return (
    <div className="entry" aria-hidden="true">
      <m.div
        className="entry__leaf entry__leaf--left"
        initial={{ x: 0 }}
        animate={{ x: opening ? "-101%" : 0 }}
        transition={animate ? { ...easy, delay: DOOR_DELAY } : easy}
      />
      <m.div
        className="entry__leaf entry__leaf--right"
        initial={{ x: 0 }}
        animate={{ x: opening ? "101%" : 0 }}
        transition={animate ? { ...easy, delay: DOOR_DELAY } : easy}
      />

      {/* The light in the seam, and the mark it reveals. */}
      <m.div
        className="entry__glow"
        initial={{ opacity: 0 }}
        animate={{ opacity: opening ? 0 : 1 }}
        transition={{ duration: animate ? 0.5 : 0.2, delay: animate ? 0.1 : 0 }}
      />

      {animate ? (
        <>
          <m.div
            className="entry__seam"
            initial={{ scaleY: 0 }}
            animate={{ scaleY: opening ? 1 : 0 }}
            transition={{ duration: 0.46, ease: AUTH_EASE.cinematic }}
          />
          <m.div
            className="entry__mark"
            initial={{ opacity: 0, scale: 0.86 }}
            animate={{ opacity: opening ? 0 : 1, scale: opening ? 1.04 : 1 }}
            transition={{ duration: 0.42, ease: AUTH_EASE.standard, delay: opening ? 0.34 : 0.14 }}
          >
            <ScholarMark tone="ivory" size={46} />
          </m.div>
        </>
      ) : null}
    </div>
  );
}
