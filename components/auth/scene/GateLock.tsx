"use client";

import { m } from "framer-motion";
import { AUTH_MOTION } from "../lib/auth-motion";
import type { VaultPhase } from "../lib/auth-types";
import {
  ARCH_PATH,
  DOORWAY,
  DOORWAY_CENTER,
  LOCK,
  LEFT_LEAF_PATH,
  RIGHT_LEAF_PATH,
  RING_TURN
} from "./gate-geometry";

/**
 * The ScholarMind security seal, mounted in the photographed archway.
 *
 * Deliberately not a steel door. The artwork behind it is the best thing on the
 * screen, and a slab of plate metal would cover exactly what the student came
 * to look at. So the seal is a pane of smoked glass that keeps the castle
 * legible behind it, held by a bronze ring that turns, a bar that drops across
 * the seam and two bolts that run out into the stone.
 *
 * Everything is drawn in the photograph's own coordinates, so it lands on the
 * arch at any viewport size.
 *
 * The phase is the only thing that moves it, and the phase is derived from a
 * real Supabase result. `open` cannot be produced from this component, from a
 * view name, or from a click — see `auth-visual-state.ts`.
 */

const { left, right, apex, floor } = DOORWAY;
const { ringCx, ringCy, ringR, hubR, boltY, crossbarY, leafTravel, lampCy } = LOCK;

/** Studs around the ring, evenly spaced, starting at the top. */
const STUDS = Array.from({ length: 16 }, (_unused, index) => {
  const angle = (index / 16) * Math.PI * 2 - Math.PI / 2;
  return {
    x: ringCx + Math.cos(angle) * (ringR - 9),
    y: ringCy + Math.sin(angle) * (ringR - 9)
  };
});

/** Bronze leading lines across the pane, evenly spaced down the opening. */
const LEADING = Array.from({ length: 7 }, (_unused, index) => {
  const span = floor - apex;
  return Math.round(apex + (span * (index + 1)) / 8);
});

type Props = {
  uid: string;
  phase: VaultPhase;
  allowMotion: boolean;
  /** A real error is on screen: the lamp signals it, then settles. */
  hasError: boolean;
};

export function GateLock({ uid, phase, allowMotion, hasError }: Props) {
  const visible = phase !== "hidden";
  const open = phase === "unlocking" || phase === "open";
  const secured = phase === "locking" || phase === "locked";

  const transition = allowMotion ? AUTH_MOTION.dramatic : { duration: 0 };
  const lamp = open ? "#8fc2ac" : hasError ? "#e2796c" : "#dca566";

  return (
    <g opacity={visible ? 1 : 0} aria-hidden="true">
      <defs>
        <clipPath id={`${uid}-door-clip`}>
          <path d={ARCH_PATH} />
        </clipPath>
      </defs>

      {/* ---- Light behind the pane, revealed only once it opens ---------- */}
      <m.path
        d={ARCH_PATH}
        fill={`url(#${uid}-bloom)`}
        initial={false}
        animate={{ opacity: open ? 1 : 0 }}
        transition={{ duration: allowMotion ? 0.85 : 0, delay: allowMotion && open ? 0.28 : 0 }}
      />

      {/* ---- The seal pane: two glass halves that part on success -------- */}
      <g clipPath={`url(#${uid}-door-clip)`}>
        {[
          { d: LEFT_LEAF_PATH, x: -leafTravel, index: 0 },
          { d: RIGHT_LEAF_PATH, x: leafTravel, index: 1 }
        ].map((leaf) => (
          <m.g
            key={leaf.index}
            initial={false}
            animate={{ x: open ? leaf.x : 0 }}
            transition={allowMotion ? { ...AUTH_MOTION.dramatic, delay: open ? 0.12 : 0 } : { duration: 0 }}
          >
            <path d={leaf.d} fill={`url(#${uid}-glass)`} />
            <path d={leaf.d} fill={`url(#${uid}-sheen)`} />

            {/* The seam: a bronze joint down the middle of the opening. */}
            <line
              x1={DOORWAY_CENTER.x}
              y1={apex}
              x2={DOORWAY_CENTER.x}
              y2={floor}
              stroke={`url(#${uid}-bronze)`}
              strokeOpacity={0.85}
              strokeWidth={3}
            />
          </m.g>
        ))}

        {/* Leading lines sit on the pane, not on a leaf, so the halves slide
            through them and the grid reads as the frame rather than the glass. */}
        <g opacity={open ? 0 : 0.42}>
          {LEADING.map((y) => (
            <line
              key={`leading-${y}`}
              x1={left}
              y1={y}
              x2={right}
              y2={y}
              stroke={`url(#${uid}-bronze)`}
              strokeWidth={1.1}
            />
          ))}
        </g>
      </g>

      {/* ---- Crossbar: drops across the seam when the gate is secured ---- */}
      <m.g
        initial={false}
        animate={{ y: secured ? 0 : -30, opacity: open ? 0 : secured ? 1 : 0 }}
        transition={allowMotion ? { ...AUTH_MOTION.dramatic, delay: secured ? 0.14 : 0 } : { duration: 0 }}
      >
        <rect
          x={left - 10}
          y={crossbarY}
          width={right - left + 20}
          height={14}
          rx={5}
          fill={`url(#${uid}-bronze)`}
        />
        <rect
          x={left - 10}
          y={crossbarY + 1}
          width={right - left + 20}
          height={4}
          rx={2}
          fill="#fff3d8"
          opacity={0.34}
        />
        <circle cx={left + 10} cy={crossbarY + 7} r={2.4} fill="#0b1218" opacity={0.45} />
        <circle cx={right - 10} cy={crossbarY + 7} r={2.4} fill="#0b1218" opacity={0.45} />
      </m.g>

      {/* ---- Base bolts: run out into the stone jambs -------------------- */}
      {[
        { dir: -1 as const, edge: left },
        { dir: 1 as const, edge: right }
      ].map(({ dir, edge }) => (
        <m.g
          key={dir}
          initial={false}
          animate={{
            x: (open ? dir * leafTravel : 0) + (secured ? dir * 16 : -dir * 14),
            opacity: open ? 0 : 1
          }}
          transition={allowMotion ? { ...AUTH_MOTION.dramatic, delay: secured ? 0.06 : 0 } : { duration: 0 }}
        >
          <rect
            x={dir < 0 ? edge : edge - 52}
            y={boltY - 10}
            width={52}
            height={20}
            rx={6}
            fill={`url(#${uid}-bronze)`}
          />
          <rect
            x={dir < 0 ? edge + 4 : edge - 48}
            y={boltY - 10}
            width={44}
            height={5}
            rx={2.5}
            fill="#fff3d8"
            opacity={0.32}
          />
        </m.g>
      ))}

      {/* ---- The seal ---------------------------------------------------- */}
      <m.g
        initial={false}
        animate={{ opacity: open ? 0 : 1 }}
        transition={{ duration: allowMotion ? 0.35 : 0 }}
      >
        {/* A bronze bed, so the ring is mounted on something. */}
        <circle cx={ringCx} cy={ringCy} r={ringR - 18} fill="#0b161d" fillOpacity={0.72} />

        {/* Turning ring. */}
        <m.g
          initial={false}
          animate={{ rotate: secured ? RING_TURN : 0 }}
          transition={transition}
          style={{ transformOrigin: `${ringCx}px ${ringCy}px` }}
        >
          <circle
            cx={ringCx}
            cy={ringCy}
            r={ringR - 9}
            fill="none"
            stroke={`url(#${uid}-bronze)`}
            strokeWidth={15}
          />
          <circle
            cx={ringCx}
            cy={ringCy}
            r={ringR - 17}
            fill="none"
            stroke="#050a0e"
            strokeOpacity={0.45}
            strokeWidth={1.2}
          />
          {STUDS.map((stud, index) => (
            <circle key={`stud-${index}`} cx={stud.x} cy={stud.y} r={2.4} fill="#2a1d0d" opacity={0.55} />
          ))}
          {/* One ivory index mark, so the rotation is legible. */}
          <circle cx={ringCx} cy={ringCy - (ringR - 9)} r={4} fill="#fff3d8" />
        </m.g>

        {/* Hub. */}
        <circle cx={ringCx} cy={ringCy} r={hubR} fill="#0c1720" fillOpacity={0.9} stroke="#c39a63" strokeWidth={1.8} />
        <m.g
          initial={false}
          animate={{ rotate: secured ? -45 : 0 }}
          transition={transition}
          style={{ transformOrigin: `${ringCx}px ${ringCy}px` }}
        >
          {[0, 120, 240].map((angle) => (
            <rect
              key={`spoke-${angle}`}
              x={ringCx - 2.5}
              y={ringCy - hubR + 6}
              width={5}
              height={hubR - 11}
              rx={2.5}
              fill="#e9d3ae"
              opacity={0.72}
              transform={`rotate(${angle} ${ringCx} ${ringCy})`}
            />
          ))}
        </m.g>
        <circle cx={ringCx} cy={ringCy} r={8} fill={`url(#${uid}-bronze)`} />
      </m.g>

      {/* ---- Status lamp -------------------------------------------------- */}
      <circle cx={ringCx} cy={lampCy} r={20} fill={`url(#${uid}-ember)`} />
      <m.circle
        initial={false}
        animate={{
          fill: lamp,
          opacity: hasError ? [0.3, 1, 0.3] : secured ? [0.6, 1, 0.6] : 1,
          scale: hasError ? [1, 1.24, 1] : 1
        }}
        transition={
          allowMotion
            ? {
                fill: { duration: 0.3 },
                opacity: hasError
                  ? { duration: 0.62, repeat: 2 }
                  : secured
                    ? { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
                    : { duration: 0.4 },
                scale: { duration: 0.34 }
              }
            : { duration: 0 }
        }
        cx={ringCx}
        cy={lampCy}
        r={5.5}
        style={{ transformOrigin: `${ringCx}px ${lampCy}px` }}
      />

      {/* ---- Bronze sill at the threshold -------------------------------- */}
      <rect
        x={left - 6}
        y={floor - 9}
        width={right - left + 12}
        height={9}
        rx={2}
        fill={`url(#${uid}-bronze)`}
        opacity={0.4}
      />
    </g>
  );
}
