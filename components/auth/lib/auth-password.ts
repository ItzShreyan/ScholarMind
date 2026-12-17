/**
 * Password rules for the authentication experience.
 *
 * The four *requirements* are the real ones already enforced by the sign-up
 * form and by Supabase (8+ characters, upper- and lower-case, a number). They
 * are the only thing that can block a submission.
 *
 * The *strength* score is separate and deliberately stricter: meeting the four
 * requirements is the floor, not proof of a good password. A nine-character
 * `Password1` satisfies every rule and is still weak, so strength also weighs
 * length, character variety and the obvious patterns (repeats, sequences,
 * the word "password", dates).
 */

export const PASSWORD_MIN_LENGTH = 8;

export type PasswordRequirement = {
  id: "length" | "lower" | "upper" | "digit";
  label: string;
  met: boolean;
};

export type PasswordStrength = {
  /** 0–4. Zero means nothing typed. */
  score: 0 | 1 | 2 | 3 | 4;
  label: "Very weak" | "Weak" | "Fair" | "Strong" | "Very strong";
  requirements: PasswordRequirement[];
  /** Requirements met, 0–4. Used by the animated scene. */
  requirementsMet: number;
  /** True when every hard requirement is satisfied. */
  passesRequirements: boolean;
};

const STRENGTH_LABELS = ["Very weak", "Weak", "Fair", "Strong", "Very strong"] as const;

const OBVIOUS_PATTERNS = [
  /password/i,
  /qwerty/i,
  /letmein/i,
  /welcome/i,
  /scholarmind/i,
  /\b(19|20)\d{2}\b/,
  /(.)\1{2,}/
];

const SEQUENCES = ["0123456789", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "zxcvbnm"];

function hasSequence(password: string): boolean {
  const lower = password.toLowerCase();
  return SEQUENCES.some((sequence) => {
    for (let index = 0; index + 3 <= sequence.length; index += 1) {
      const chunk = sequence.slice(index, index + 3);
      const reversed = chunk.split("").reverse().join("");
      if (lower.includes(chunk) || lower.includes(reversed)) return true;
    }
    return false;
  });
}

function countCharacterClasses(password: string): number {
  let classes = 0;
  if (/[a-z]/.test(password)) classes += 1;
  if (/[A-Z]/.test(password)) classes += 1;
  if (/\d/.test(password)) classes += 1;
  if (/[^A-Za-z0-9]/.test(password)) classes += 1;
  return classes;
}

export function passwordRequirements(password: string): PasswordRequirement[] {
  return [
    { id: "length", label: `At least ${PASSWORD_MIN_LENGTH} characters`, met: password.length >= PASSWORD_MIN_LENGTH },
    { id: "lower", label: "A lower-case letter", met: /[a-z]/.test(password) },
    { id: "upper", label: "An upper-case letter", met: /[A-Z]/.test(password) },
    { id: "digit", label: "A number", met: /\d/.test(password) }
  ];
}

export function evaluatePassword(password: string): PasswordStrength {
  const requirements = passwordRequirements(password);
  const requirementsMet = requirements.filter((requirement) => requirement.met).length;
  const passesRequirements = requirementsMet === requirements.length;

  if (!password) {
    return {
      score: 0,
      label: STRENGTH_LABELS[0],
      requirements,
      requirementsMet: 0,
      passesRequirements: false
    };
  }

  // A password that cannot be submitted is never described as strong.
  if (!passesRequirements) {
    const score = requirementsMet <= 2 ? 1 : 1;
    return {
      score: score as 1,
      label: STRENGTH_LABELS[0],
      requirements,
      requirementsMet,
      passesRequirements: false
    };
  }

  let points = 2;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;
  if (countCharacterClasses(password) === 4) points += 1;
  if (OBVIOUS_PATTERNS.some((pattern) => pattern.test(password))) points -= 2;
  if (hasSequence(password)) points -= 1;
  if (new Set(password).size < password.length / 2) points -= 1;

  const score = Math.max(1, Math.min(4, points)) as 1 | 2 | 3 | 4;

  return {
    score,
    label: STRENGTH_LABELS[score],
    requirements,
    requirementsMet,
    passesRequirements
  };
}

/** The first unmet requirement, used as the field's blocking message. */
export function passwordValidationMessage(password: string): string {
  if (password.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (!/[a-z]/.test(password)) return "Include a lower-case letter.";
  if (!/[A-Z]/.test(password)) return "Include an upper-case letter.";
  if (!/\d/.test(password)) return "Include a number.";
  return "";
}
