import Link from "next/link";
import { ArrowRight, BookMarked, FolderOpen, NotebookPen } from "lucide-react";
import type { StudioSummary } from "@/lib/learning/types";
import { pluralize } from "@/components/dashboard/dashboardWorldStats";
import { NewStudioButton } from "@/components/dashboard/NewStudioButton";

/**
 * "Continue studying" — the single most prominent action on the dashboard.
 *
 * The studio comes from the student's saved `last_studio_id` when that
 * preference is on and the studio belongs to them; otherwise the server picks
 * the most recently active one. Nothing here is timed or estimated: the source
 * count and last-activity label are stored facts, and no "minutes remaining"
 * appears anywhere because no persisted timer session backs that claim.
 */
export function ContinueStudyingCard({
  studio,
  studioCount
}: {
  studio: StudioSummary | null;
  studioCount: number;
}) {
  if (!studio) {
    return (
      <section
        aria-labelledby="continue-empty-heading"
        className="rounded-[26px] border border-dashed border-[color:var(--surface-border)] p-5 sm:p-6"
      >
        <p className="label text-[color:var(--accent-gold)]">Continue studying</p>
        <h2
          id="continue-empty-heading"
          className="mt-2 font-display text-xl font-semibold text-[color:var(--text-1)] sm:text-2xl"
        >
          Your progress starts here.
        </h2>
        <p className="mt-1.5 max-w-lg text-sm leading-7 text-[color:var(--text-2)]">
          Create your first studio to begin tracking your learning. Add the notes you already revise
          from, and every number on this page starts filling in from real activity.
        </p>
        <div className="mt-4">
          <NewStudioButton nextIndex={studioCount} label="Create your first studio" />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="continue-heading">
      <p className="label text-[color:var(--accent-gold)]">Continue studying</p>
      <Link
        href={`/dashboard/workspace/${studio.id}`}
        id="continue-heading"
        className="group mt-2 flex flex-col gap-4 rounded-[26px] border border-[rgba(233,206,154,0.34)] bg-[linear-gradient(135deg,rgba(233,206,154,0.1),rgba(16,25,34,0.9)_55%)] p-5 transition-colors hover:border-[rgba(233,206,154,0.7)] sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-2)]">
              <BookMarked className="h-3 w-3 text-[color:var(--accent-gold)]" aria-hidden="true" />
              Last active studio
            </span>
            {studio.subject ? (
              <span className="rounded-full bg-[rgba(136,183,206,0.14)] px-2.5 py-1 text-[10px] font-semibold text-[color:var(--accent-sky)]">
                {studio.subject}
              </span>
            ) : null}
          </div>

          <p className="mt-2.5 truncate font-display text-xl font-semibold text-[color:var(--text-1)] sm:text-2xl">
            {studio.title}
          </p>

          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--text-3)]">
            <span className="inline-flex items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              {studio.sourceCount} {pluralize(studio.sourceCount, "source")}
            </span>
            {studio.lastActivityLabel ? <span>Active {studio.lastActivityLabel}</span> : null}
          </p>
        </div>

        <span className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-[color:var(--primary-fg)] transition-transform group-hover:translate-x-0.5"
          style={{
            background:
              "linear-gradient(135deg, var(--primary-from), var(--primary-via) 55%, var(--primary-to))"
          }}
        >
          <NotebookPen className="h-4 w-4" aria-hidden="true" />
          Resume
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </Link>
    </section>
  );
}
