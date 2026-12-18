/**
 * Turns the server's genuine learning overview into the short strings and
 * subtle illumination levels the 3D campus displays.
 *
 * Every number is a direct count from `LearningOverview`. When a count is zero
 * the text says so plainly (`No sources yet`) instead of inventing a value or
 * hiding the building.
 */

import type { LearningOverview } from "@/lib/learning/types";
import type { DashboardLandmarkId } from "@/components/world/dashboard/dashboardWorldTypes";

export type WorldLandmarkStat = {
  text: string;
  /** True when the student has no data for this place yet. */
  empty: boolean;
};

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : plural ?? `${singular}s`;
}

export function buildWorldLandmarkStats(overview: LearningOverview): Record<DashboardLandmarkId, WorldLandmarkStat> {
  const studioCount = overview.studios.length;
  const sources = overview.sourcesCount;
  const tools = overview.toolsCreated;
  const answers = overview.quizAnswersChecked;
  const review = overview.review;

  const accuracy =
    answers > 0 ? Math.round((overview.quizCorrectAnswers / answers) * 100) : null;

  const gardenStat: WorldLandmarkStat = review && review.dueCount > 0
    ? { text: `${review.dueCount} ${pluralize(review.dueCount, "card")} due`, empty: false }
    : review && review.totalCards > 0
      ? { text: `${review.reviewedToday} reviewed today`, empty: false }
      : { text: "No cards scheduled yet", empty: true };

  return {
    hub: studioCount > 0
      ? {
          text: `${studioCount} ${pluralize(studioCount, "studio")} · ${overview.weekActionCount} ${pluralize(overview.weekActionCount, "action")} this week`,
          empty: false
        }
      : { text: "No studios yet", empty: true },

    library: sources > 0
      ? { text: `${sources} ${pluralize(sources, "source")}`, empty: false }
      : { text: "No sources yet", empty: true },

    observatory: tools > 0
      ? { text: `${tools} ${pluralize(tools, "study tool")} created`, empty: false }
      : { text: "No study tools yet", empty: true },

    practice: answers > 0
      ? {
          text: `${answers} ${pluralize(answers, "answer")} checked${accuracy !== null ? ` · ${accuracy}% correct` : ""}`,
          empty: false
        }
      : { text: "No answers checked yet", empty: true },

    garden: gardenStat
  };
}

/**
 * Restrained 0–1 illumination per building, so the world reflects activity
 * without turning into a game. Scales are deliberately forgiving: a couple of
 * actions should be visible, and no amount of activity makes a building glare.
 */
export function buildWorldActivity(overview: LearningOverview): Record<DashboardLandmarkId, number> {
  const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

  return {
    hub: clamp01((overview.studios.length * 0.2 + overview.weekActionCount * 0.04) / 1),
    library: clamp01(overview.sourcesCount / 12),
    observatory: clamp01(overview.toolsCreated / 10),
    practice: clamp01(overview.quizAnswersChecked / 30),
    garden: clamp01(((overview.review?.reviewedToday ?? 0) + (overview.review?.streak ?? 0) * 0.5) / 10)
  };
}
