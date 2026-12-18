import { CheckCircle2, FileStack, FolderOpen, Sparkles, Target } from "lucide-react";
import type { LearningOverview } from "@/lib/learning/types";
import { WeeklyGoalEditor } from "@/components/dashboard/WeeklyGoalEditor";
import { AnimatedNumber } from "@/components/dashboard/AnimatedNumber";

/**
 * Real study statistics for the dashboard.
 *
 * Each tile is a count of stored rows, with the definition shown underneath so
 * the number cannot be mistaken for something it is not. There is no mastery
 * percentage, no predicted grade and no invented streak anywhere.
 */
export function StudyStatsGrid({ overview }: { overview: LearningOverview }) {
  const answers = overview.quizAnswersChecked;
  const accuracy = answers > 0 ? Math.round((overview.quizCorrectAnswers / answers) * 100) : null;

  const tiles = [
    {
      label: "Studios",
      Icon: FolderOpen,
      accent: "var(--accent-gold)",
      value: overview.studios.length,
      detail: overview.studios.length > 0 ? "Workspaces you have created" : "Create one to get started"
    },
    {
      label: "Sources",
      Icon: FileStack,
      accent: "var(--accent-gold)",
      value: overview.sourcesCount,
      detail: overview.sourcesCount > 0 ? "Files uploaded across studios" : "Upload notes to fill the library"
    },
    {
      label: "Answers checked",
      Icon: CheckCircle2,
      accent: "var(--accent-mint)",
      value: answers,
      detail: accuracy !== null ? `${accuracy}% correct, recorded from your checks` : "Quiz checks will be recorded here"
    },
    {
      label: "Study tools",
      Icon: Sparkles,
      accent: "var(--accent-sky)",
      value: overview.toolsCreated,
      detail: overview.toolsCreated > 0 ? "Generated summaries, quizzes, notes and more" : "Generate your first tool in a studio"
    }
  ] as const;

  return (
    <section aria-labelledby="study-stats-heading">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="label text-[color:var(--accent-gold)]">Your study overview</p>
          <h2 id="study-stats-heading" className="mt-1.5 font-display text-2xl font-semibold text-[color:var(--text-1)]">
            Real progress, counted honestly
          </h2>
        </div>
        <Target className="h-5 w-5 text-[color:var(--accent-mint)]" aria-hidden="true" />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded-[20px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] px-4 py-3.5"
          >
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
              <tile.Icon className="h-3.5 w-3.5" style={{ color: tile.accent }} aria-hidden="true" />
              {tile.label}
            </dt>
            <dd className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-[color:var(--text-1)]">
              <AnimatedNumber value={tile.value} />
            </dd>
            <dd className="mt-1 text-[11px] leading-5 text-[color:var(--text-3)]">{tile.detail}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 rounded-[20px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4">
        <WeeklyGoalEditor
          goalMinutes={overview.weeklyGoalMinutes}
          focusedMinutesThisWeek={overview.focusedMinutesThisWeek}
        />
      </div>
    </section>
  );
}
