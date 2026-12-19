"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const THEME_EVENT = "scholarmind:theme";

export function ThemeToggle() {
  const [light, setLight] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let ignore = false;

    const applyTheme = (nextLight: boolean, persistLocal = true) => {
      document.documentElement.classList.toggle("light", nextLight);
      if (persistLocal) {
        try {
          localStorage.setItem("theme", nextLight ? "light" : "dark");
        } catch {
          // Ignore storage errors.
        }
      }
      if (!ignore) {
        setLight(nextLight);
        setMounted(true);
      }
    };

    const hydrateTheme = async () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem("theme");
      } catch {
        saved = null;
      }

      if (saved === "light" || saved === "dark") {
        applyTheme(saved === "light", false);
      } else {
        applyTheme(document.documentElement.classList.contains("light"), false);
      }

      try {
        const response = await fetch("/api/preferences");
        const json = await response.json().catch(() => ({}));
        if (response.ok && (json.theme === "dark" || json.theme === "light")) {
          // Only override if the user hasn't explicitly chosen a theme locally.
          // If localStorage already holds a choice (e.g. toggled on /auth before login),
          // sync that choice up to the account instead of reverting it!
          if (!saved) {
            applyTheme(json.theme === "light", true);
          } else if (saved !== json.theme) {
            void fetch("/api/preferences", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ theme: saved })
            }).catch(() => {});
          }
        }
      } catch {
        // Keep resolved local theme.
      }
    };

    void hydrateTheme();

    const onThemeChange = (event: Event) => {
      const detail = (event as CustomEvent<{ theme?: string }>).detail;
      if (detail?.theme === "light" || detail?.theme === "dark") {
        setLight(detail.theme === "light");
      } else {
        setLight(document.documentElement.classList.contains("light"));
      }
    };
    window.addEventListener(THEME_EVENT, onThemeChange);

    return () => {
      ignore = true;
      window.removeEventListener(THEME_EVENT, onThemeChange);
    };
  }, []);

  const toggle = async () => {
    const nextLight = !light;
    const nextTheme = nextLight ? "light" : "dark";
    setLight(nextLight);
    document.documentElement.classList.toggle("light", nextLight);
    try {
      localStorage.setItem("theme", nextTheme);
    } catch {
      // Ignore storage errors.
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { theme: nextTheme } }));

    try {
      await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: nextTheme })
      });
    } catch {
      // Ignore network errors while unauthenticated.
    }
  };

  return (
    <button
      onClick={toggle}
      className="glass smooth-hover inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-2.5 sm:min-h-0 sm:min-w-0"
      aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
      aria-pressed={light}
      type="button"
    >
      {mounted && light ? (
        <Moon className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
