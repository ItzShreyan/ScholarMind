import Link from "next/link";
import { ArrowRight, CalendarClock, Flame, Layers } from "lucide-react";
import type { ReviewSnapshot } from "@/lib/learning/types";
import { pluralize } from "@/components/dashboard/dashboardWorldStats";

/**
 * Spaced-repetition summary. Every figure comes from `flashcard_reviews`.
 * When there is no deck yet the panel invites the student to review instead of
 * showing a zeroed streak.
 */
export function RevisionPanel({ review }: { review: ReviewSnapshot | null }) {
  if (!review) {
    return (
      <section aria-labelledby="revision-heading">
        <p className="label text-[color:var(--accent-mint)]">Revision</p>
        <h2 id="revision-heading" className="mt-1.5 font-display text-lg font-semibold text-[color:var(--text-1)]">
          Spaced repetition
        </h2>
        <p className="mt-2 text-xs leading-6 text-[color:var(--text-2)]">
          Review data is not available yet. Once your flashcard schedule is stored it will appear here.
        </p>
        <Link
          href="/review"
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[color:var(--surface-border)] px-4 text-xs font-semibold text-[color:var(--text-1)] hover:border-[rgba(143,194,172,0.5)]"
        >
          Open reviews
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </section>
    );
  }

  const hasDeck = review.totalCards > 0;
  const due = review.dueCount;

  return (
    <section aria-labelledby="revision-heading">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="label text-[color:var(--accent-mint)]">Revision</p>
          <h2 id="revision-heading" className="mt-1.5 font-display text-lg font-semibold text-[color:var(--text-1)]">
            {due > 0
              ? `${due} ${pluralize(due, "card")} due today`
              : hasDeck
                ? "Reviews are up to date"
                : "Start a review deck"}
          </h2>
        </div>
        <Link
          href="/review"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--surface-3)] px-4 text-xs font-semibold text-[color:var(--text-1)] transition hover:bg-[color:var(--surface-2)]"
        >
          {due > 0 ? "Start review" : "Open reviews"}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-[color:var(--surface-border)] pt-4">
        <div>
          <dt className="flex items-center gap-1.5 text-[11px] text-[color:var(--text-3)]">
            <Flame className="h-3.5 w-3.5 text-[color:var(--accent-gold)]" aria-hidden="true" />
            Streak
          </dt>
          <dd className="mt-1 font-display text-xl font-semibold tabular-nums text-[color:var(--text-1)]">
            {review.streak} {pluralize(review.streak, "day")}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-[11px] text-[color:var(--text-3)]">
            <CalendarClock className="h-3.5 w-3.5 text-[color:var(--accent-sky)]" aria-hidden="true" />
            Reviewed today
          </dt>
          <dd className="mt-1 font-display text-xl font-semibold tabular-nums text-[color:var(--text-1)]">
            {review.reviewedToday}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-[11px] text-[color:var(--text-3)]">
            <Layers className="h-3.5 w-3.5 text-[color:var(--accent-mint)]" aria-hidden="true" />
            In your deck
          </dt>
          <dd className="mt-1 font-display text-xl font-semibold tabular-nums text-[color:var(--text-1)]">
            {review.totalCards}
          </dd>
        </div>
      </dl>
    </section>
  );
}
