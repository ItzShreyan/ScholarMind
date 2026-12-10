"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

/**
 * The primary action.
 *
 * `loading` is only ever set by a caller that has actually fired a request, and
 * while it is true the button is genuinely disabled — so a double click cannot
 * produce a second sign-up. The label stays readable throughout: it changes to
 * a present-tense description of what is happening, never to a bare spinner.
 */

type Props = {
  children: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  /** Replaces the arrow with a different affordance (e.g. a check). */
  icon?: ReactNode;
  type?: "submit" | "button";
  onClick?: () => void;
};

export function AuthSubmit({
  children,
  loading = false,
  loadingLabel = "Working…",
  disabled = false,
  icon,
  type = "submit",
  onClick
}: Props) {
  return (
    <button
      type={type}
      className="auth-submit"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
    >
      <span className="auth-submit__sheen" aria-hidden="true" />
      <span className="auth-submit__label">
        {loading ? <LoaderCircle size={16} className="auth-spin" aria-hidden="true" /> : null}
        {loading ? loadingLabel : children}
        {!loading && !icon ? (
          <ArrowRight size={16} className="auth-submit__arrow" aria-hidden="true" />
        ) : null}
        {!loading && icon ? icon : null}
      </span>
    </button>
  );
}
