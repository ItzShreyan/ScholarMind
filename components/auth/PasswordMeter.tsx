"use client";

import { m } from "framer-motion";
import { Check } from "lucide-react";
import { AUTH_MOTION } from "./lib/auth-motion";
import { evaluatePassword } from "./lib/auth-password";

/**
 * Password strength, drawn as four connected sections that fill and change
 * colour as the password improves.
 *
 * The score comes from `evaluatePassword`, which weighs length, variety and
 * obvious patterns — meeting the four requirements is the floor, not proof of
 * strength. Only shown while the student is choosing a password.
 */

type Props = {
  password: string;
  allowMotion: boolean;
  /** Ties the requirements list to the input's aria-describedby. */
  id?: string;
};

const SEGMENT_COUNT = 4;

const SCORE_COLOURS = {
  1: "#a83f33",
  2: "#96631c",
  3: "#2f6f8f",
  4: "#2f6b52"
} as const;

export function PasswordMeter({ password, allowMotion, id }: Props) {
  const strength = evaluatePassword(password);
  const tone =
    strength.score > 0 ? SCORE_COLOURS[strength.score as 1 | 2 | 3 | 4] : "#77818a";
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
        <span>{strength.requirementsMet}/4 requirements</span>
      </div>

      <ul className="pw__reqs">
        {strength.requirements.map((requirement) => (
          <li key={requirement.id} className="pw__req" data-met={requirement.met}>
            <span className="pw__req-mark" aria-hidden="true">
              {requirement.met ? <Check size={8} strokeWidth={3.5} /> : null}
            </span>
            {requirement.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
