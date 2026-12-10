"use client";

import { m } from "framer-motion";
import { AUTH_MOTION } from "../lib/auth-motion";

/**
 * The verification envelope: an ivory letter, drawn in its own 160 × 120 space
 * and positioned by the parent.
 *
 * Three poses, all driven by real state:
 *   closed    → resting, corner-lit, flap down
 *   dispatched → flap open, a confirmation seal appears, a thread leaves it
 *   sealed    → the envelope has folded into the security mechanism
 */

export type EnvelopePose = "closed" | "dispatched" | "sealed";

type Props = {
  uid: string;
  pose: EnvelopePose;
  allowMotion: boolean;
  /** Confirmed by a real response — the seal turns mint. */
  confirmed?: boolean;
};

const W = 124;
const H = 84;

export function EnvelopeGlyph({ uid, pose, allowMotion, confirmed = false }: Props) {
  const open = pose === "dispatched";
  const sealed = pose === "sealed";

  return (
    <g>
      {/* Warm halo, so the envelope reads as lit rather than pasted on. */}
      <ellipse cx={0} cy={0} rx={96} ry={72} fill={`url(#${uid}-paper-glow)`} opacity={sealed ? 0.2 : 0.7} />

      <m.g
        initial={false}
        animate={{
          opacity: sealed ? 0 : 1,
          scale: sealed ? 0.82 : 1,
          y: sealed ? -6 : 0
        }}
        transition={allowMotion ? AUTH_MOTION.gentle : { duration: 0 }}
      >
        {/* Back panel */}
        <rect x={-W / 2} y={-H / 2} width={W} height={H} rx={7} fill={`url(#${uid}-paper)`} />
        <rect
          x={-W / 2}
          y={-H / 2}
          width={W}
          height={H}
          rx={7}
          fill="none"
          stroke="#8a7f6d"
          strokeOpacity={0.35}
          strokeWidth={1}
        />

        {/* Letter peeking out once dispatched */}
        <m.rect
          initial={false}
          animate={{ y: open ? -26 : -6, opacity: open ? 1 : 0 }}
          transition={allowMotion ? { ...AUTH_MOTION.gentle, delay: 0.1 } : { duration: 0 }}
          x={-W / 2 + 12}
          y={-H / 2}
          width={W - 24}
          height={H - 18}
          rx={3}
          fill="#fffdf7"
        />
        <m.g
          initial={false}
          animate={{ opacity: open ? 1 : 0 }}
          transition={{ duration: allowMotion ? 0.3 : 0, delay: allowMotion ? 0.28 : 0 }}
        >
          <rect x={-W / 2 + 22} y={-H / 2 - 6} width={W - 60} height={3.5} rx={1.75} fill="#c9bfae" />
          <rect x={-W / 2 + 22} y={-H / 2 + 3} width={W - 74} height={3.5} rx={1.75} fill="#d8cfbe" />
          <rect x={-W / 2 + 22} y={-H / 2 + 12} width={W - 92} height={3.5} rx={1.75} fill="#d8cfbe" />
        </m.g>

        {/* Front panel + flap. The flap rotates up around its hinge. */}
        <m.path
          initial={false}
          animate={{ opacity: open ? 0 : 1 }}
          transition={{ duration: allowMotion ? 0.22 : 0 }}
          d={`M ${-W / 2} ${-H / 2 + 4} L 0 ${H / 2 - 26} L ${W / 2} ${-H / 2 + 4} L ${W / 2} ${H / 2} L ${-W / 2} ${H / 2} Z`}
          fill={`url(#${uid}-paper)`}
        />
        <m.path
          initial={false}
          animate={{ opacity: open ? 1 : 0 }}
          transition={{ duration: allowMotion ? 0.22 : 0 }}
          d={`M ${-W / 2} ${H / 2} L 0 ${-H / 2 + 30} L ${W / 2} ${H / 2} L ${W / 2} ${H / 2} L ${-W / 2} ${H / 2} Z`}
          fill="#efe8da"
        />
        <m.path
          initial={false}
          animate={{ opacity: open ? 0 : 1, scaleY: open ? 0.2 : 1 }}
          transition={allowMotion ? AUTH_MOTION.responsive : { duration: 0 }}
          style={{ transformOrigin: "0px -34px", transformBox: "view-box" }}
          d={`M ${-W / 2} ${-H / 2} L 0 ${H / 2 - 26} L ${W / 2} ${-H / 2} Z`}
          fill="#f7f2e7"
          stroke="#8a7f6d"
          strokeOpacity={0.28}
          strokeWidth={1}
        />
        {/* Fold creases */}
        <path
          d={`M ${-W / 2} ${H / 2} L 0 ${H / 2 - 26} L ${W / 2} ${H / 2}`}
          fill="none"
          stroke="#8a7f6d"
          strokeOpacity={0.22}
          strokeWidth={1}
        />

        {/* Confirmation seal */}
        <m.g
          initial={false}
          animate={{ opacity: open ? 1 : 0, scale: open ? 1 : 0.4 }}
          transition={allowMotion ? { ...AUTH_MOTION.responsive, delay: open ? 0.32 : 0 } : { duration: 0 }}
          style={{ transformOrigin: "0px 0px", transformBox: "view-box" }}
        >
          <circle cx={0} cy={6} r={15} fill={confirmed ? "#8fc2ac" : "#dca566"} />
          <path
            d="M -5.5 6 L -1.6 10 L 6 -1"
            fill="none"
            stroke="#0b1219"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </m.g>
      </m.g>

      {/* Thread: the link travelling from the envelope to the gateway. */}
      <m.path
        initial={false}
        animate={{ pathLength: open ? 1 : 0, opacity: open ? 1 : 0 }}
        transition={{ duration: allowMotion ? 0.85 : 0, ease: "easeInOut", delay: allowMotion && open ? 0.2 : 0 }}
        d="M 62 10 C 104 -14 128 -44 150 -62"
        fill="none"
        stroke="#e9ce9a"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeDasharray="4 5"
      />
    </g>
  );
}
