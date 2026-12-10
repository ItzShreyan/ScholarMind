"use client";

import Link from "next/link";
import { AnimatePresence, m } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { authPanelVariants, collapseVariants } from "./lib/auth-motion";

/**
 * The right half: warm paper, and one task at a time.
 *
 * The heading block animates as a single unit whenever the view changes, so
 * switching between sign-in, sign-up and recovery reads as one continuous
 * space rather than three stacked pages.
 */

type Props = {
  /** Changes when the headline should re-enter. */
  viewKey: string;
  eyebrow: string;
  headline: string;
  support: string;
  allowMotion: boolean;
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
};

export function AuthPanel({
  viewKey,
  eyebrow,
  headline,
  support,
  allowMotion,
  backHref = "/",
  backLabel = "Back to home",
  children
}: Props) {
  const variants = collapseVariants(allowMotion, authPanelVariants);

  return (
    <div className="auth-panel__inner">
      <div className="auth-topbar">
        <Link href={backHref} className="auth-back auth-back--paper">
          <ArrowLeft size={14} aria-hidden="true" />
          {backLabel}
        </Link>
      </div>

      <div className="auth-panel__body">
        <AnimatePresence mode="wait" initial={false}>
          <m.div key={viewKey} variants={variants} initial="hidden" animate="visible" exit="exit">
            <p className="auth-panel__eyebrow">{eyebrow}</p>
            {/* The page's single h1 lives here: on every breakpoint the form
                heading is the one a screen reader should land on first. The
                statement on the left is editorial copy, so it is a paragraph. */}
            <h1 className="auth-panel__headline">{headline}</h1>
            <p className="auth-panel__support">{support}</p>

            {children}
          </m.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
