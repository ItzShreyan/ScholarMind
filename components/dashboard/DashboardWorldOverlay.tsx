"use client";

import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import type { DashboardLandmarkDescriptor } from "@/components/world/dashboard/dashboardWorldLabels";
import type { WorldLandmarkStat } from "@/components/dashboard/dashboardWorldStats";

/**
 * The card that describes the hovered or focused building.
 *
 * It is ordinary DOM outside the canvas, so its text is selectable, readable by
 * a screen reader, and its destination is a real link. `aria-live` announces the
 * building name as the student moves between them.
 */
export function DashboardWorldOverlay({
  landmark,
  stat,
  active,
  onOverview
}: {
  landmark: DashboardLandmarkDescriptor;
  stat: WorldLandmarkStat;
  active: boolean;
  onOverview: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-[19rem]">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto rounded-[20px] border border-[rgba(243,240,233,0.14)] bg-[rgba(8,13,18,0.9)] p-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)] backdrop-blur-md sm:p-4"
      >
        <div className="flex items-start justify-between gap-3">
          <p
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em]"
            style={{ color: landmark.accentHex }}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: landmark.accentHex }}
            />
            {landmark.name}
          </p>
          {active ? (
            <button
              type="button"
              onClick={onOverview}
              aria-label="Return to the overview"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[color:var(--text-3)] transition-colors hover:bg-white/10 hover:text-[color:var(--text-1)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <p className="mt-1.5 text-sm leading-6 text-[color:var(--text-2)]">{landmark.description}</p>

        <p className="mt-1.5 text-xs leading-5 text-[color:var(--text-3)]">
          {stat.text}
          {stat.empty ? " — it fills in as you study." : ""}
        </p>

        <Link
          href={landmark.href}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[color:var(--primary-fg)] transition-transform hover:translate-x-0.5"
          style={{
            background:
              "linear-gradient(135deg, var(--primary-from), var(--primary-via) 55%, var(--primary-to))"
          }}
        >
          {landmark.enterLabel}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
