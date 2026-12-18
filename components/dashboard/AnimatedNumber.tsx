"use client";

import * as React from "react";
import { useReducedMotion } from "framer-motion";

/**
 * A number that counts up once when it mounts. Used only where numbers arrive
 * as part of the dashboard opening; it settles quickly and never loops. Under
 * reduced motion the final value is shown immediately.
 */
export function AnimatedNumber({ value, durationMs = 650 }: { value: number; durationMs?: number }) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = React.useState(0);
  const frameRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (reduced || value <= 0 || typeof window === "undefined") {
      setDisplay(value);
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(value * eased));
      if (t < 1) frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [durationMs, reduced, value]);

  return <>{display}</>;
}
