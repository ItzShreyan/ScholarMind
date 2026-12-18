import Link from "next/link";
import { ArrowRight, Clock3, FolderOpen, Sparkles } from "lucide-react";
import type { StudioSummary } from "@/lib/learning/types";
import { pluralize } from "@/components/dashboard/dashboardWorldStats";

/**
 * Recent studios as compact rows with subtle separators rather than a wall of
 * rounded cards. The active studio keeps a quiet marker so it can be found at
 * a glance.
 */
export function RecentStudiesList({
  studios,
  activeStudioId
}: {
  studios: StudioSummary[];
  activeStudioId: string | null;
}) {
  const recent = studios.slice(0, 5);

  return (
    <section aria-labelledby="recent-studies-heading">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="label text-[color:var(--accent-gold)]">Recent studies</p>
          <h2 id="recent-studies-heading" className="mt-1.5 font-display text-lg font-semibold text-[color:var(--text-1)]">
            Pick up where you left off
          </h2>
        </div>
        <Link
          href="/studio"
          className="text-[11px] font-semibold text-[color:var(--accent-sky)] hover:underline"
        >
          All studios
        </Link>
      </div>

      {recent.length === 0 ? (
        <p className="mt-3 rounded-[18px] border border-dashed border-[color:var(--surface-border)] p-4 text-sm text-[color:var(--text-2)]">
          Your studios will appear here once you create the first one.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-[color:var(--surface-border)]">
          {recent.map((studio) => {
            const isActive = studio.id === activeStudioId;
            return (
              <li key={studio.id}>
                <Link
                  href={`/dashboard/workspace/${studio.id}`}
                  className="group flex min-h-[56px] items-center gap-3 py-3 transition-colors"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border ${
                      isActive
                        ? "border-[rgba(233,206,154,0.55)] bg-[rgba(233,206,154,0.14)]"
                        : "border-[color:var(--surface-border)] bg-[color:var(--surface-2)]"
                    }`}
                  >
                    {studio.subject ? (
                      <Sparkles
                        className="h-4 w-4"
                        style={{ color: isActive ? "var(--accent-gold)" : "var(--accent-sky)" }}
                        aria-hidden="true"
                      />
                    ) : (
                      <FolderOpen
                        className="h-4 w-4"
                        style={{ color: isActive ? "var(--accent-gold)" : "var(--text-3)" }}
                        aria-hidden="true"
                      />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[color:var(--text-1)]">
                        {studio.title}
                      </span>
                      {isActive ? (
                        <span className="shrink-0 rounded-full bg-[rgba(233,206,154,0.16)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-[color:var(--accent-gold)]">
                          Active
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[color:var(--text-3)]">
                      {studio.subject ? <span>{studio.subject}</span> : null}
                      <span className="inline-flex items-center gap-1">
                        <FolderOpen className="h-3 w-3" aria-hidden="true" />
                        {studio.sourceCount} {pluralize(studio.sourceCount, "source")}
                      </span>
                      {studio.lastActivityLabel ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="h-3 w-3" aria-hidden="true" />
                          {studio.lastActivityLabel}
                        </span>
                      ) : null}
                    </span>
                  </span>

                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-[color:var(--text-3)] opacity-50 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
