"use client";

import { m } from "framer-motion";
import { AUTH_MOTION } from "./lib/auth-motion";
import { evaluatePassword } from "./lib/auth-password";

/**
 * Password strength meter with four connected segments and precisely centred
 * circular requirement checkmarks.
 */

type Props = {
  password: string;
  allowMotion: boolean;
  /** Ties the requirements list to the input's aria-describedby. */
  id?: string;
};

const SEGMENT_COUNT = 4;

const SCORE_COLOURS = {
  1: "#c45143",
  2: "#b57c29",
  3: "#3e8cb0",
  4: "#3c8a69"
} as const;

export function PasswordMeter({ password, allowMotion, id }: Props) {
  const strength = evaluatePassword(password);
  const tone =
    strength.score > 0 ? SCORE_COLOURS[strength.score as 1 | 2 | 3 | 4] : "var(--paper-muted)";
  const filled = strength.score;

  return (
    <div className="pw" id={id}>
      <div className="pw__track" aria-hidden="true">
        {Array.from({ length: SEGMENT_COUNT }, (_unused, index) => {
          const active = index < filled;
          return (
            <span key={index} className="pw__seg">
              <m.span
                className="pw__fill"
                initial={false}
                animate={{ scaleX: active ? 1 : 0, backgroundColor: tone }}
                transition={allowMotion ? AUTH_MOTION.snap : { duration: 0 }}
              />
            </span>
          );
        })}
      </div>

      <div className="pw__row">
        <span className="pw__label" data-score={strength.score} aria-live="polite">
          {password ? strength.label : "Password strength"}
        </span>
        <span className="pw__count">{strength.requirementsMet}/4 requirements</span>
      </div>

      <ul className="pw__reqs">
        {strength.requirements.map((requirement) => (
          <li key={requirement.id} className="pw__req" data-met={requirement.met}>
            <span className="pw__req-mark" aria-hidden="true">
              <m.svg
                viewBox="0 0 12 12"
                width="10"
                height="10"
                fill="none"
                className="pw__req-check"
                initial={false}
                animate={{
                  opacity: requirement.met ? 1 : 0,
                  scale: requirement.met ? 1 : 0.5
                }}
                transition={allowMotion ? AUTH_MOTION.snap : { duration: 0 }}
              >
                <path
                  d="M2.5 6.2L4.9 8.6L9.5 3.6"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </m.svg>
            </span>
            <span>{requirement.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
