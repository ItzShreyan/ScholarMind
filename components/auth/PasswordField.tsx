"use client";

import { useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { AuthField } from "./AuthField";

/**
 * A password input with a working reveal control.
 *
 * The toggle is a `button` with an accessible label that describes the action it
 * will perform ("Show password" / "Hide password") and an `aria-pressed` state,
 * so it is usable with a screen reader and reachable by keyboard. The revealed
 * value is only ever held in this component's memory for the length of the
 * visit — it is never written anywhere.
 */

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  error?: string;
  hint?: ReactNode;
  /** Text shown on the right of the label, e.g. the forgot-password link. */
  labelAction?: ReactNode;
  disabled?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
};

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  error,
  hint,
  labelAction,
  disabled,
  onFocus,
  onBlur
}: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <AuthField
      id={id}
      label={label}
      type={visible ? "text" : "password"}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      autoComplete={autoComplete}
      placeholder={placeholder}
      error={error}
      hint={hint}
      labelAction={labelAction}
      disabled={disabled}
      onFocus={onFocus}
      onBlur={onBlur}
      required
      trailing={
        <button
          type="button"
          className="auth-reveal"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
          disabled={disabled}
          tabIndex={0}
        >
          {visible ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
          <span>{visible ? "Hide" : "Show"}</span>
        </button>
      }
    />
  );
}
