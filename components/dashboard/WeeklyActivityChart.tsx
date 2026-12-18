import { Activity } from "lucide-react";
import type { ActivityDay } from "@/lib/learning/types";
import { weekdayShortLabel } from "@/lib/learning/calendar";

/**
 * Seven-day study activity. Bars are plain HTML with accessible text, so the
 * chart works for assistive tech and for anyone who prefers reading numbers.
 */
export function WeeklyActivityChart({
  days,
  weekActionCount
}: {
  days: ActivityDay[];
  weekActionCount: number;
}) {
  const max = Math.max(1, ...days.map((day) => day.count));
  const hasActivity = weekActionCount > 0;

  const summary = days
    .map((day) => `${weekdayShortLabel(day.date)} ${day.count}`)
    .join(", ");

  return (
    <section aria-labelledby="weekly-activity-heading" className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="label text-[color:var(--accent-sky)]">Weekly activity</p>
          <h2 id="weekly-activity-heading" className="mt-1.5 font-display text-lg font-semibold text-[color:var(--text-1)]">
            {hasActivity ? `${weekActionCount} learning ${weekActionCount === 1 ? "action" : "actions"} in 7 days` : "No activity yet"}
          </h2>
        </div>
        <Activity className="mt-1 h-4 w-4 shrink-0 text-[color:var(--accent-sky)]" aria-hidden="true" />
      </div>

      {hasActivity ? (
        <>
          <div className="mt-4 flex h-24 items-end gap-2" role="img" aria-label={`Learning actions per day: ${summary}`}>
            {days.map((day) => {
              const heightPercent = Math.max(6, Math.round((day.count / max) * 100));
              return (
                <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] tabular-nums text-[color:var(--text-3)]">{day.count}</span>
                  <div
                    className="w-full max-w-7 rounded-t-md"
                    style={{
                      height: `${heightPercent}%`,
                      background:
                        day.count > 0
                          ? "linear-gradient(180deg, var(--accent-gold), rgba(220,165,102,0.45))"
                          : "rgba(243,240,233,0.07)"
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2" aria-hidden="true">
            {days.map((day) => (
              <span key={day.date} className="flex-1 text-center text-[10px] text-[color:var(--text-3)]">
                {weekdayShortLabel(day.date)}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-4 flex flex-1 flex-col justify-center rounded-[18px] border border-dashed border-[color:var(--surface-border)] p-4">
          <p className="text-sm text-[color:var(--text-2)]">
            Check a quiz answer, flip a flashcard or upload a source and it shows up here.
          </p>
        </div>
      )}

      <p className="sr-only">Learning actions per day: {summary}.</p>
      <p className="mt-3 text-[11px] leading-5 text-[color:var(--text-3)]">
        Counts real actions: sources added, study tools generated, quiz answers checked, flashcards flipped and reviews completed.
      </p>
    </section>
  );
}
