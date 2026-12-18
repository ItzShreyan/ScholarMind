"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import clsx from "clsx";
import type { LearningOverview } from "@/lib/learning/types";
import type { DashboardLandmarkId } from "@/components/world/dashboard/dashboardWorldTypes";
import { DASHBOARD_LANDMARKS } from "@/components/world/dashboard/dashboardWorldLabels";
import {
  buildWorldActivity,
  buildWorldLandmarkStats
} from "@/components/dashboard/dashboardWorldStats";
import { DashboardWorldFallback } from "@/components/dashboard/DashboardWorldFallback";
import { DashboardWorldOverlay } from "@/components/dashboard/DashboardWorldOverlay";
import {
  DashboardWorldDestinations,
  DashboardWorldFocusControls
} from "@/components/dashboard/DashboardWorldControls";

/**
 * The dashboard's interactive learning world.
 *
 * Composes the three.js canvas (dynamic, client-only), the projected DOM
 * labels, the description card and the accessible controls. Everything below
 * the canvas is ordinary DOM, so the world is fully usable with a keyboard, a
 * screen reader, or no WebGL at all.
 */

const DashboardWorldCanvas = dynamic(
  () => import("@/components/dashboard/DashboardWorldCanvas").then((module) => module.DashboardWorldCanvas),
  {
    ssr: false,
    loading: () => <WorldStageSkeleton />
  }
);

export type DashboardWorldProps = {
  overview: LearningOverview;
  /** Height / sizing classes for the 3D stage. */
  stageClassName?: string;
  className?: string;
  /** Play the one-time opening fly-in once the scene is ready. */
  playIntro?: boolean;
  introDurationSeconds?: number;
  onIntroProgress?: (progress: number) => void;
  onIntroComplete?: () => void;
  /** Rendered over the stage (e.g. opening-sequence copy). */
  children?: React.ReactNode;
  /** Hide the control rows (used inside the opening sequence). */
  hideControls?: boolean;
  /** Hide the projected building labels (used during the opening fly-in). */
  showLabels?: boolean;
};

export function DashboardWorld({
  overview,
  stageClassName,
  className,
  playIntro = false,
  introDurationSeconds,
  onIntroProgress,
  onIntroComplete,
  children,
  hideControls = false,
  showLabels = true
}: DashboardWorldProps) {
  const [activeId, setActiveId] = React.useState<DashboardLandmarkId | null>(null);
  const [hoveredId, setHoveredId] = React.useState<DashboardLandmarkId | null>(null);
  const [failedReason, setFailedReason] = React.useState<string | null>(null);

  const stats = React.useMemo(() => buildWorldLandmarkStats(overview), [overview]);
  const activity = React.useMemo(() => buildWorldActivity(overview), [overview]);

  const displayedId = activeId ?? hoveredId;
  const displayed = displayedId ? DASHBOARD_LANDMARKS.find((item) => item.id === displayedId) ?? null : null;

  const handleActiveChange = React.useCallback((id: DashboardLandmarkId | null) => {
    setActiveId(id);
  }, []);

  return (
    <div className={clsx("flex flex-col gap-2.5", className)}>
      <div
        className={clsx(
          "relative overflow-hidden rounded-[var(--radius-xl)] border border-[color:var(--surface-border)] bg-[#080d12]",
          stageClassName ?? "h-[300px] sm:h-[380px] lg:h-[clamp(420px,46vh,560px)]"
        )}
        aria-label="Interactive 3D learning world"
      >
        {failedReason ? (
          <DashboardWorldFallback stats={stats} reason={failedReason} />
        ) : (
          <>
            <DashboardWorldCanvas
              stats={stats}
              activity={activity}
              activeId={activeId}
              onActiveChange={handleActiveChange}
              onHoverChange={setHoveredId}
              onFailure={setFailedReason}
              playIntro={playIntro}
              introDurationSeconds={introDurationSeconds}
              onIntroProgress={onIntroProgress}
              onIntroComplete={onIntroComplete}
              showLabels={showLabels}
            />

            {displayed ? (
              <DashboardWorldOverlay
                landmark={displayed}
                stat={stats[displayed.id]}
                active={activeId === displayed.id}
                onOverview={() => setActiveId(null)}
              />
            ) : (
              <p className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-[rgba(8,13,18,0.7)] px-3 py-1 text-[10px] text-[color:var(--text-3)] backdrop-blur-sm sm:bottom-4 sm:left-4 sm:text-[11px]">
                Hover or tap a building to look closer.
              </p>
            )}

            {children}
          </>
        )}
      </div>

      {!hideControls ? (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <DashboardWorldFocusControls
            activeId={activeId}
            onFocus={(id) => setActiveId((current) => (current === id ? null : id))}
            onOverview={() => setActiveId(null)}
          />
          <DashboardWorldDestinations stats={stats} />
        </div>
      ) : null}
    </div>
  );
}

function WorldStageSkeleton() {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 50% 46%, rgba(220,165,102,0.12), transparent 60%), linear-gradient(180deg, #0c141c 0%, #080d12 72%)"
        }}
      />
      <div className="absolute left-1/2 top-1/2 h-28 w-44 -translate-x-1/2 -translate-y-1/2 rounded-[999px] bg-white/5 blur-2xl" />
      <div className="absolute bottom-4 left-4 h-3 w-40 animate-pulse rounded-full bg-white/10" />
      <div className="absolute left-1/2 top-[38%] h-6 w-24 -translate-x-1/2 animate-pulse rounded-full bg-white/10" />
    </div>
  );
}
