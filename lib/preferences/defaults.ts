export type PreferenceTool =
  | "summary"
  | "flashcards"
  | "quiz"
  | "notes"
  | "exam"
  | "insights"
  | "hard_mode"
  | "study_plan"
  | "concepts";

export type UserPreferences = {
  theme: "dark" | "light";
  playfulMotion: boolean;
  rememberLastStudio: boolean;
  lastStudioId: string | null;
  defaultTool: PreferenceTool;
  /**
   * Explicit weekly focused-study target in minutes. Null until the student
   * sets one — ScholarMind never assigns a target on their behalf.
   */
  weeklyGoalMinutes: number | null;
};

export const defaultUserPreferences: UserPreferences = {
  theme: "dark",
  playfulMotion: true,
  rememberLastStudio: true,
  lastStudioId: null,
  defaultTool: "summary",
  weeklyGoalMinutes: null
};

/** Allowed range for an explicit weekly goal (5 minutes to one week). */
export const WEEKLY_GOAL_MIN_MINUTES = 5;
export const WEEKLY_GOAL_MAX_MINUTES = 10080;
