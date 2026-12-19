"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";

/**
 * One input, one visual treatment.
 *
 * The focus state is local because it is purely cosmetic — the parent does not
 * need to know a field was focused. Validation state comes from the parent,
 * because that is real information. The animated light along the bottom edge is
 * a CSS transform, so nothing here re-renders on every frame of the animation.
 */

type Props = {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  /** The trailing control, e.g. the show/hide password button. */
  trailing?: ReactNode;
  /** Extra text on the right of the label row, e.g. "Forgot password?". */
  labelAction?: ReactNode;
  icon?: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className">;

export function AuthField({
  id,
  label,
  error,
  hint,
  trailing,
  labelAction,
  icon,
  onFocus,
  onBlur,
  ...inputProps
}: Props) {
  const [focused, setFocused] = useState(false);
  const invalid = Boolean(error);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [invalid ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="auth-field" data-focused={focused} data-invalid={invalid}>
      <label className="auth-label" htmlFor={id}>
        <span>{label}</span>
        {labelAction}
      </label>

      <div className="auth-shell">
        <span className="auth-shell__light" aria-hidden="true" />
        {icon ? (
          <span className="auth-shell__icon" aria-hidden="true">
            {icon}
          </span>
        ) : null}

        <input
          {...inputProps}
          id={id}
          className="auth-input"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
        />

        {trailing}
      </div>

      {invalid ? (
        <p className="auth-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}

      {hint ? (
        <div className="auth-hint" id={hintId}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}
