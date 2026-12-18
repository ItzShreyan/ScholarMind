/**
 * Shared shapes for ScholarMind's dashboard learning data.
 *
 * Every field is computed from durable records on the server and handed to the
 * dashboard as plain JSON. Nothing here is estimated, projected or filled with
 * a placeholder: absent data is `null` or `0`, and the UI renders an honest
 * empty state for it.
 */

/** Learning actions that have no durable record of their own. */
export const LEARNING_ACTIVITY_TYPES = [
  "quiz_answer_checked",
  "flashcard_flipped",
  "flashcard_reviewed",
  "focus_session_completed",
  "revision_task_completed"
] as const;

export type LearningActivityType = (typeof LEARNING_ACTIVITY_TYPES)[number];

/** Metadata allowed on an activity row. Small counters only. */
export type LearningActivityMetadata = {
  correct?: boolean;
  minutes?: number;
  action?: string;
};

export type StudioSummary = {
  id: string;
  title: string;
  /** Matched onboarding subject when the title genuinely contains one. */
  subject: string | null;
  sourceCount: number;
  /** Most recent recorded activity on this studio, or null when never touched. */
  lastActivityAt: string | null;
  /** Human relative label ("2h ago") computed on the server at render time. */
  lastActivityLabel: string | null;
  createdAt: string;
};

export type RecentMaterial = {
  id: string;
  title: string;
  action: string;
  label: string;
  sessionId: string | null;
  createdAt: string;
};

export type ActivityDay = {
  /** ISO date, UTC — e.g. "2026-12-17". */
  date: string;
  count: number;
};

export type ReviewSnapshot = {
  dueCount: number;
  totalCards: number;
  reviewedToday: number;
  streak: number;
  newCount: number;
};

export type LearningOverview = {
  studios: StudioSummary[];
  /** The studio Resume should open: saved preference if valid, else most recently active. */
  continueStudio: StudioSummary | null;
  sourcesCount: number;
  toolsCreated: number;
  quizAnswersChecked: number;
  quizCorrectAnswers: number;
  review: ReviewSnapshot | null;
  /** Seven entries, oldest first, ending today (UTC). */
  activityByDay: ActivityDay[];
  weekActionCount: number;
  weeklyGoalMinutes: number | null;
  focusedMinutesThisWeek: number;
  recentMaterials: RecentMaterial[];
  /** True when the analytics migration has not been applied yet. */
  activityLogUnavailable: boolean;
};

export const EMPTY_LEARNING_OVERVIEW: LearningOverview = {
  studios: [],
  continueStudio: null,
  sourcesCount: 0,
  toolsCreated: 0,
  quizAnswersChecked: 0,
  quizCorrectAnswers: 0,
  review: null,
  activityByDay: [],
  weekActionCount: 0,
  weeklyGoalMinutes: null,
  focusedMinutesThisWeek: 0,
  recentMaterials: [],
  activityLogUnavailable: false
};
