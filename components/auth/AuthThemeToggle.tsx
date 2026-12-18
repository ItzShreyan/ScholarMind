"use client";

import { useEffect, useState } from "react";
import { m } from "framer-motion";
import { Moon, Sun } from "lucide-react";

/**
 * Theme toggle for the authentication gateway.
 *
 * Uses the same `html.light` class and `theme` localStorage key as the global
 * ThemeToggle, so the choice persists and applies when the student enters the
 * app. Reads synchronously on mount (the root layout already applies the
 * class before paint), so there is no flash of the wrong theme.
 */
export function AuthThemeToggle() {
  const [light, setLight] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // The <html> element already carries the resolved theme class.
    const isLight = document.documentElement.classList.contains("light");
    setLight(isLight);
    setMounted(true);
  }, []);

  const toggle = () => {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle("light", next);
    try {
      localStorage.setItem("theme", next ? "light" : "dark");
    } catch {
      // Storage can be unavailable in private contexts; the toggle still works
      // for this page view.
    }
  };

  return (
    <m.button
      type="button"
      onClick={toggle}
      aria-label={light ? "Switch to dark appearance" : "Switch to light appearance"}
      aria-pressed={light}
      whileTap={{ scale: 0.92 }}
      className="auth-theme-toggle"
    >
      <m.span
        key={mounted && light ? "moon" : "sun"}
        initial={{ opacity: 0, rotate: -30, scale: 0.8 }}
        animate={{ opacity: 1, rotate: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="inline-flex"
      >
        {mounted && light ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
      </m.span>
    </m.button>
  );
}
