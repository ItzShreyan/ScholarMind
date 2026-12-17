import type { Transition, Variants } from "framer-motion";

/**
 * Motion for the authentication experience.
 *
 * Follows the project-wide rule in `lib/motion.ts`: animate `transform` and
 * `opacity` only. Springs are used for objects with physical weight (the vault,
 * the envelope) and plain eased transitions for text and fields, so the form
 * never wobbles while someone is typing in it.
 */
export const AUTH_MOTION = {
  /** Scene-level: the world settling into a new mode. */
  gentle: { type: "spring", stiffness: 100, damping: 22, mass: 1 },
  /** Interactive feedback: fields, buttons, tabs. */
  responsive: { type: "spring", stiffness: 170, damping: 25, mass: 0.8 },
  /** Heavy mechanism parts: bolts, shackle, rings. */
  dramatic: { type: "spring", stiffness: 70, damping: 20, mass: 1.3 },
  /** Small UI press. */
  snap: { type: "spring", stiffness: 420, damping: 30, mass: 0.7 }
} as const satisfies Record<string, Transition>;

/** Easing curves mirrored from the global tokens so CSS and JS agree. */
export const AUTH_EASE = {
  standard: [0.22, 1, 0.36, 1] as [number, number, number, number],
  cinematic: [0.16, 1, 0.3, 1] as [number, number, number, number]
};

/** Field entrance: a short, quiet rise. */
export const authFieldVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.28, ease: AUTH_EASE.standard } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.15, ease: AUTH_EASE.standard } }
};

/** Container that staggers each field in on screen entry. */
export const authFormVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.045, delayChildren: 0.06 }
  }
};

/** Panel swap between sign-in and sign-up. Continuous, never a page reload. */
export const authPanelVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: AUTH_EASE.standard } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.18, ease: AUTH_EASE.standard } }
};

/** Headline copy swap: fade with a small amount of travel. */
export const authCopyVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.26, ease: AUTH_EASE.standard } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.14, ease: AUTH_EASE.standard } }
};

/**
 * Collapse a variant set for a non-full motion tier.
 *
 * Same end state, no travel, no stagger — the layout is identical and the
 * meaning of every state change is preserved.
 */
export function collapseVariants(
  allowMotion: boolean,
  variants: Variants
): Variants | undefined {
  if (allowMotion) return variants;

  const collapsed: Variants = {};
  for (const [key, value] of Object.entries(variants)) {
    if (value === null || typeof value !== "object") {
      collapsed[key] = value;
      continue;
    }
    const { y: _y, x: _x, scale: _scale, rotate: _rotate, ...rest } = value as Record<string, unknown>;
    collapsed[key] = { ...rest, transition: { duration: 0 } };
  }
  return collapsed;
}
