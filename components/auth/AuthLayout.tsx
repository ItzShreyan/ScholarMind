import type { ReactNode } from "react";
import { AuthEntry } from "./AuthEntry";
import { AuthThemeToggle } from "./AuthThemeToggle";
import "./auth.css";

/**
 * The fixed geometry of the authentication experience.
 *
 * Two halves, always: the gate on the left, warm ivory paper on the right.
 * Below 1024px they stack — the gate becomes a short, wide band at the top
 * rather than a shrunken version of the desktop composition, so the form is
 * never pushed off the first screen.
 *
 * Layout only. Everything inside is passed in.
 */
export function AuthLayout({ scene, children }: { scene: ReactNode; children: ReactNode }) {
  return (
    <main className="auth-page">
      <AuthEntry />
      <AuthThemeToggle />
      <div className="auth-split">
        <aside className="auth-scene" aria-label="The ScholarMind gate">
          {scene}
        </aside>
        <section className="auth-panel">{children}</section>
      </div>
    </main>
  );
}
