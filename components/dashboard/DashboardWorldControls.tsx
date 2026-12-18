"use client";

import Link from "next/link";
import { ArrowUpRight, Compass } from "lucide-react";
import { DASHBOARD_LANDMARKS } from "@/components/world/dashboard/dashboardWorldLabels";
import type { DashboardLandmarkId } from "@/components/world/dashboard/dashboardWorldTypes";
import type { WorldLandmarkStat } from "@/components/dashboard/dashboardWorldStats";

/**
 * Keyboard and screen-reader access to the learning world.
 *
 * The 3D canvas is never the only way to reach a place. These are ordinary
 * buttons and links: focus a building in the 3D scene, or open its destination
 * directly.
 */
export function DashboardWorldFocusControls({
  activeId,
  onFocus,
  onOverview
}: {
  activeId: DashboardLandmarkId | null;
  onFocus: (id: DashboardLandmarkId) => void;
  onOverview: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Explore the learning world"
      className="flex flex-wrap items-center gap-1.5"
    >
      {DASHBOARD_LANDMARKS.map((landmark) => {
        const pressed = activeId === landmark.id;
        return (
          <button
            key={landmark.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onFocus(landmark.id)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors ${
              pressed
                ? "border-[rgba(233,206,154,0.6)] bg-[rgba(233,206,154,0.14)] text-[color:var(--text-1)]"
                : "border-[color:var(--surface-border)] text-[color:var(--text-3)] hover:border-[rgba(233,206,154,0.4)] hover:text-[color:var(--text-1)]"
            }`}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: landmark.accentHex }}
            />
            {landmark.name}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOverview}
        disabled={!activeId}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium text-[color:var(--text-3)] transition-colors hover:text-[color:var(--text-1)] disabled:opacity-40"
      >
        <Compass className="h-3.5 w-3.5" aria-hidden="true" />
        Overview
      </button>
    </div>
  );
}

/**
 * Direct destinations, listed as real links with the student's real statistics.
 * Rendered below the canvas so every place is one click or one Enter away.
 */
export function DashboardWorldDestinations({
  stats
}: {
  stats: Record<DashboardLandmarkId, WorldLandmarkStat>;
}) {
  return (
    <nav aria-label="Learning world destinations" className="flex flex-wrap gap-1.5">
      {DASHBOARD_LANDMARKS.map((landmark) => (
        <Link
          key={landmark.id}
          href={landmark.href}
          className="group inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[color:var(--surface-border)] px-3 text-[11px] font-medium text-[color:var(--text-3)] transition-colors hover:border-[rgba(233,206,154,0.45)] hover:text-[color:var(--text-1)]"
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: landmark.accentHex }}
          />
          {landmark.name}
          <span className="hidden text-[color:var(--text-3)] sm:inline">
            · {stats[landmark.id]?.text ?? ""}
          </span>
          <ArrowUpRight
            className="h-3 w-3 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </Link>
      ))}
    </nav>
  );
}
