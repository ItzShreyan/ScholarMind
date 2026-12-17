"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A cooldown that is only ever started by a real, successful request.
 *
 * It stores the wall-clock moment the cooldown expires and ticks against that,
 * so the countdown shown is the real remaining time even if the tab was
 * backgrounded, and it never runs down a timer for an email that was not sent.
 */
export function useResendCooldown() {
  const [remainingMs, setRemainingMs] = useState(0);
  const expiresAtRef = useRef<number>(0);
  const active = remainingMs > 0;

  useEffect(() => {
    if (!active) return;

    const timer = window.setInterval(() => {
      const left = Math.max(0, expiresAtRef.current - Date.now());
      setRemainingMs(left);
      if (left <= 0) window.clearInterval(timer);
    }, 500);

    return () => window.clearInterval(timer);
  }, [active]);

  const start = useCallback((seconds: number) => {
    const safeSeconds = Math.max(0, Math.min(600, Math.round(seconds)));
    if (safeSeconds <= 0) return;
    expiresAtRef.current = Date.now() + safeSeconds * 1000;
    setRemainingMs(safeSeconds * 1000);
  }, []);

  const clear = useCallback(() => {
    expiresAtRef.current = 0;
    setRemainingMs(0);
  }, []);

  const secondsRemaining = Math.ceil(remainingMs / 1000);

  return {
    isCoolingDown: remainingMs > 0,
    secondsRemaining,
    start,
    clear
  };
}
