"use client";

import { AnimatePresence, m } from "framer-motion";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { AuthNotice as Notice } from "./lib/auth-types";
import { authFieldVariants, collapseVariants } from "./lib/auth-motion";

/**
 * The single place a form result is announced.
 *
 * Errors are `role="alert"` so a screen reader interrupts; everything else is a
 * polite status. The message is always the outcome of a real request — this
 * component never invents one.
 */

type Props = {
  notice: Notice | null;
  allowMotion: boolean;
};

const ICONS = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info
} as const;

export function AuthNoticeBox({ notice, allowMotion }: Props) {
  const variants = collapseVariants(allowMotion, authFieldVariants);

  return (
    <AnimatePresence initial={false}>
      {notice ? (
        <m.div
          key={`${notice.tone}-${notice.message}`}
          className="auth-notice"
          data-tone={notice.tone}
          role={notice.tone === "error" ? "alert" : "status"}
          aria-live={notice.tone === "error" ? "assertive" : "polite"}
          variants={variants}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          {(() => {
            const Icon = ICONS[notice.tone];
            return <Icon className="auth-notice__icon" size={15} aria-hidden="true" />;
          })()}
          <span>{notice.message}</span>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
