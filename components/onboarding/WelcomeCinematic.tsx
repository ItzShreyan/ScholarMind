"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { m, useReducedMotion } from "framer-motion";
import type { DashboardLandmarkId } from "@/components/world/dashboard/dashboardWorldTypes";
import type { WorldLandmarkStat } from "@/components/dashboard/dashboardWorldStats";
import type { CinematicSoundName } from "@/lib/audio/cinematic-sound";

const DashboardWorldCanvas = dynamic(
  () => import("@/components/dashboard/DashboardWorldCanvas").then((module) => module.DashboardWorldCanvas),
  { ssr: false }
);

const EMPTY_STAT: WorldLandmarkStat = { text: "", empty: true };
const EMPTY_STATS: Record<DashboardLandmarkId, WorldLandmarkStat> = {
  hub: EMPTY_STAT,
  library: EMPTY_STAT,
  observatory: EMPTY_STAT,
  practice: EMPTY_STAT,
  garden: EMPTY_STAT
};
const ZERO_ACTIVITY: Record<DashboardLandmarkId, number> = {
  hub: 0,
  library: 0,
  observatory: 0,
  practice: 0,
  garden: 0
};

const INTRO_SECONDS = 8;
const REDUCED_INTRO_SECONDS = 2.4;

/**
 * Stage 1 of the first-run experience: the full-screen opening sequence.
 *
 * The real ScholarMind 3D campus rises from darkness — the starburst appears,
 * the hub lights, knowledge particles sweep out along the paths, the camera
 * travels to the hub entrance, and the buildings are revealed in warm light.
 * The copy arrives only once the world is visible, and the sequence can be
 * skipped at any moment (the Skip control is rendered by the parent).
 */
export function WelcomeCinematic({
  onComplete,
  onSound
}: {
  onComplete: () => void;
  onSound: (name: CinematicSoundName) => void;
}) {
  const reduced = useReducedMotion();
  const [progress, setProgress] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const chimeFired = React.useRef(false);
  const portalFired = React.useRef(false);
  const completedRef = React.useRef(false);

  const handleProgress = React.useCallback(
    (value: number) => {
      setProgress(value);
      if (!chimeFired.current && value > 0.1) {
        chimeFired.current = true;
        onSound("chime");
      }
      if (!portalFired.current && value > 0.55) {
        portalFired.current = true;
        onSound("portal");
      }
    },
    [onSound]
  );

  const finish = React.useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onSound("complete");
    onComplete();
  }, [onComplete, onSound]);

  const showText = reduced === true || progress > 0.28;
  const veilOpacity = reduced === true ? 0 : Math.max(0, 0.92 - progress * 1.15);
  const starburstOpacity = reduced === true ? 0 : Math.max(0, 1 - progress * 2.1);

  return (
    <section
      className="fixed inset-0 z-40 overflow-hidden bg-[#05090d]"
      aria-label="Welcome to ScholarMind"
    >
      {failed ? (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 45%, rgba(220,165,102,0.2), transparent 62%), linear-gradient(180deg, #0b131b 0%, #05090d 75%)"
          }}
        />
      ) : (
        <DashboardWorldCanvas
          stats={EMPTY_STATS}
          activity={ZERO_ACTIVITY}
          activeId={null}
          onActiveChange={() => undefined}
          onFailure={() => setFailed(true)}
          playIntro
          introDurationSeconds={reduced === true ? REDUCED_INTRO_SECONDS : INTRO_SECONDS}
          onIntroProgress={handleProgress}
          onIntroComplete={finish}
          showLabels={false}
          interactive={false}
        />
      )}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-black transition-opacity duration-200"
        style={{ opacity: veilOpacity }}
      />

      {/* The ScholarMind starburst, before the campus appears. */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <svg
          viewBox="0 0 120 120"
          className="starburst h-20 w-20"
          style={{ opacity: starburstOpacity }}
          aria-hidden="true"
        >
          {Array.from({ length: 12 }).map((_, index) => {
            const angle = (index / 12) * 360;
            const long = index % 3 === 0;
            return (
              <line
                key={index}
                x1="60"
                y1="60"
                x2="60"
                y2={long ? 12 : 30}
                stroke="var(--accent-gold)"
                strokeWidth={long ? 2.4 : 1.2}
                strokeLinecap="round"
                transform={`rotate(${angle} 60 60)`}
              />
            );
          })}
          <circle cx="60" cy="60" r="4.5" fill="var(--accent-gold)" />
        </svg>
      </div>

      <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-[14svh] px-6 sm:items-center sm:pb-0">
        <m.div
          initial={reduced ? undefined : { opacity: 0, y: 20 }}
          animate={showText ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl text-center"
        >
          <p className="label text-[color:var(--accent-gold)]">ScholarMind</p>
          <h1 className="display-hero mt-4 text-[color:var(--text-1)]">Welcome to ScholarMind.</h1>
          <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[color:var(--text-2)] sm:text-base">
            Your space to organise, understand and master what you learn.
          </p>
        </m.div>
      </div>
    </section>
  );
}
