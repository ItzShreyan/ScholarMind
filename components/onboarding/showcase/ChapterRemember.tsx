import { CalendarRange, Clock, Repeat, BarChart3 } from "lucide-react";

/**
 * Showcase chapter 4 — Remember.
 *
 * A preview of the revision planner and spaced repetition: exam date, daily
 * plan days, and the review schedule that brings cards back when they are due.
 */
export function ChapterRemember() {
  const days = [
    { day: "Day 1", focus: "Forces & motion", status: "done" },
    { day: "Day 2", focus: "Newton's laws", status: "done" },
    { day: "Day 3", focus: "Momentum", status: "today" },
    { day: "Day 4", focus: "Mixed paper", status: "upcoming" }
  ] as const;

  return (
    <div className="grid items-center gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="panel order-2 rounded-[26px] p-4 sm:p-5 lg:order-1">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
            <CalendarRange className="h-3.5 w-3.5 text-[color:var(--accent-mint)]" aria-hidden="true" />
            Revision plan
          </p>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[10px] text-[color:var(--text-2)]">
            <Clock className="h-3 w-3" aria-hidden="true" /> Daily
          </span>
        </div>

        <ol className="mt-3 space-y-1.5">
          {days.map((item) => (
            <li
              key={item.day}
              className={`flex items-center gap-3 rounded-[14px] border px-3 py-2.5 text-xs ${
                item.status === "today"
                  ? "border-[rgba(233,206,154,0.55)] bg-[rgba(233,206,154,0.1)] text-[color:var(--text-1)]"
                  : "border-[color:var(--surface-border)] text-[color:var(--text-2)]"
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${
                  item.status === "done"
                    ? "bg-[rgba(143,194,172,0.28)] text-[color:var(--accent-mint)]"
                    : item.status === "today"
                      ? "bg-[rgba(233,206,154,0.3)] text-[color:var(--accent-gold)]"
                      : "bg-white/10 text-[color:var(--text-3)]"
                }`}
              >
                {item.status === "done" ? "✓" : item.day.split(" ")[1]}
              </span>
              <span className="flex-1">{item.focus}</span>
              <span className="text-[10px] uppercase tracking-[0.12em] text-[color:var(--text-3)]">
                {item.status === "today" ? "Today" : item.status === "done" ? "Done" : "Next"}
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-[14px] border border-[color:var(--surface-border)] bg-white/3 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[color:var(--text-3)]">
              <Repeat className="h-3 w-3 text-[color:var(--accent-mint)]" aria-hidden="true" /> Spaced repetition
            </p>
            <p className="mt-1 text-xs text-[color:var(--text-2)]">Cards return when they are due</p>
          </div>
          <div className="rounded-[14px] border border-[color:var(--surface-border)] bg-white/3 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[color:var(--text-3)]">
              <BarChart3 className="h-3 w-3 text-[color:var(--accent-sky)]" aria-hidden="true" /> Statistics
            </p>
            <p className="mt-1 text-xs text-[color:var(--text-2)]">Real activity on your dashboard</p>
          </div>
        </div>
      </div>

      <div className="order-1 lg:order-2">
        <p className="label text-[color:var(--accent-mint)]">Chapter 4 · Remember</p>
        <h2 className="display-section mt-3 text-[color:var(--text-1)]">Build knowledge that lasts.</h2>
        <p className="mt-4 max-w-md text-sm leading-7 text-[color:var(--text-2)]">
          Plan the weeks before an exam, then let spaced repetition bring each flashcard back at the
          right moment — and see your real progress on the dashboard.
        </p>

        <ul className="mt-5 space-y-2.5 text-sm text-[color:var(--text-2)]">
          {[
            "Revision plans from an exam date, with a task for each day",
            "Spaced repetition that schedules due flashcards",
            "A revision queue that ranks what is due now",
            "Honest study statistics from real activity"
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <Repeat className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--accent-mint)]" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
