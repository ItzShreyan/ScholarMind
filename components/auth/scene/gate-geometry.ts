/**
 * The one place the gate's measurements live.
 *
 * The left half of the sign-in screen is a photograph. Its doorway is measured
 * from the artwork, so every overlay — the seal, the bolts, the envelope, the
 * light — is drawn in the photograph's own pixel space and lands on the
 * archway at any viewport size without a single hand-tuned offset.
 *
 * `apex` is exactly `spring - radius`, which is what makes the arch a true
 * semicircle sitting on straight jambs. The two must stay in step: change the
 * width and the apex follows.
 */

/**
 * The photograph's coordinate space.
 *
 * These are the measurements of the crop that actually ships
 * (`public/auth/gate.webp`), not of the original upload — the same crop the
 * blur placeholder in `GateScene` is generated from.
 */
export const GATE_VIEW = { width: 1300, height: 1804 } as const;

/** The measured opening, in the crop's pixels. */
export const DOORWAY = {
  left: 470,
  right: 844,
  /** Inner apex of the stone arch. */
  apex: 466,
  /** Where the arch's curve meets the straight jamb. */
  spring: 653,
  /** The threshold, at the head of the steps. */
  floor: 1140
} as const;

const { left, right, apex, spring, floor } = DOORWAY;

/** Half the opening's width — also the arch's radius. */
export const ARCH_RADIUS = (right - left) / 2;

export const DOORWAY_CENTER = {
  x: (left + right) / 2,
  y: (apex + floor) / 2
} as const;

/** The full opening, as one path. The seal's pane is cut to this. */
export const ARCH_PATH = [
  `M ${left} ${floor}`,
  `L ${left} ${spring}`,
  `A ${ARCH_RADIUS} ${ARCH_RADIUS} 0 0 1 ${right} ${spring}`,
  `L ${right} ${floor}`,
  "Z"
].join(" ");

/**
 * The two halves of the seal pane.
 *
 * Drawn as real shapes rather than one shape cut by a clip: each half carries
 * the correct half-arch on its top edge, so the seam between them stays a
 * straight line down the middle of the opening even while they are sliding
 * apart on a successful verification.
 */
export const LEFT_LEAF_PATH = [
  `M ${left} ${floor}`,
  `L ${left} ${spring}`,
  `A ${ARCH_RADIUS} ${ARCH_RADIUS} 0 0 1 ${DOORWAY_CENTER.x} ${apex}`,
  `L ${DOORWAY_CENTER.x} ${floor}`,
  "Z"
].join(" ");

export const RIGHT_LEAF_PATH = [
  `M ${DOORWAY_CENTER.x} ${apex}`,
  `A ${ARCH_RADIUS} ${ARCH_RADIUS} 0 0 1 ${right} ${spring}`,
  `L ${right} ${floor}`,
  `L ${DOORWAY_CENTER.x} ${floor}`,
  "Z"
].join(" ");

/**
 * The security mechanism's own centrelines.
 *
 * The ring sits low in the opening so the crown of the arch stays clear — a
 * seal set into a threshold, not a disc pasted over a doorway. The artwork's
 * castle stays readable behind it.
 */
export const LOCK = {
  ringCx: DOORWAY_CENTER.x,
  ringCy: 862,
  ringR: 116,
  hubR: 34,
  /** Base bolts, low enough to stay clear of the ring. */
  boltY: 1058,
  /** The bar that drops across the seam when the gate is secured. */
  crossbarY: 666,
  /** How far a pane half travels when the gate opens. */
  leafTravel: 190,
  /** Where the small status lamp sits, between ring and bolt. */
  lampCy: 1002
} as const;

/** Degrees of rotation the outer ring turns through as it locks. */
export const RING_TURN = 78;

/**
 * The carved rosette in the artwork's keystone.
 *
 * The artwork already carries a brass star above the arch, so the unlock burst
 * is not drawn somewhere new — it ignites the one that is already there.
 * Measured from the artwork, not chosen.
 */
export const ROSETTE = { cx: 657, cy: 262, r: 46 } as const;
