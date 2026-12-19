"use client";

import { useEffect, useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

const THEME_EVENT = "scholarmind:theme";

/**
 * Theme toggle for the authentication gateway.
 * Shares `html.light` and `localStorage.theme` with ThemeToggle, avoids
 * hydration mismatch, respects reduced motion, and persists to account
 * preferences when a session already exists.
 */
export function AuthThemeToggle() {
  const [light, setLight] = useState(false);
  const [mounted, setMounted] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const sync = () => {
      setLight(document.documentElement.classList.contains("light"));
    };
    sync();
    setMounted(true);

    const onThemeChange = (event: Event) => {
      const detail = (event as CustomEvent<{ theme?: string }>).detail;
      if (detail?.theme === "light" || detail?.theme === "dark") {
        setLight(detail.theme === "light");
      } else {
        sync();
      }
    };

    window.addEventListener(THEME_EVENT, onThemeChange);
    return () => window.removeEventListener(THEME_EVENT, onThemeChange);
  }, []);

  const toggle = () => {
    const next = !light;
    const nextTheme = next ? "light" : "dark";
    setLight(next);
    document.documentElement.classList.toggle("light", next);
    try {
      localStorage.setItem("theme", nextTheme);
    } catch {
      // Private browsing may block storage; keep visual switch active.
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { theme: nextTheme } }));
    // Best-effort account sync if user is already signed in (ignored on 401).
    void fetch("/api/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: nextTheme })
    }).catch(() => {});
  };

  return (
    <m.button
      type="button"
      onClick={toggle}
      aria-label={light ? "Switch to dark appearance" : "Switch to light appearance"}
      aria-pressed={light}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
      className="auth-theme-toggle"
    >
      <m.span
        key={mounted && light ? "moon" : "sun"}
        initial={prefersReducedMotion ? false : { opacity: 0, rotate: -24, scale: 0.85 }}
        animate={{ opacity: 1, rotate: 0, scale: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: "easeOut" }}
        className="inline-flex"
      >
        {mounted && light ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
      </m.span>
    </m.button>
  );
}
