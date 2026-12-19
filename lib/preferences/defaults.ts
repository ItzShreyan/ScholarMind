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

export type AIModelPreference = "auto" | "flash" | "pro";
export type AILearningPreference =
  | "explain"
  | "simplify"
  | "step_by_step"
  | "socratic"
  | "exam"
  | "quiz"
  | "research";
export type AIWebResearchPreference = "auto" | "when_requested" | "off";
export type AIResponseStyleOption =
  | "concise"
  | "detailed"
  | "more_examples"
  | "more_steps"
  | "clearer_formatting";
export type ChatDensityPreference = "comfortable" | "compact";
export type MotionPreferenceValue = "auto" | "reduced" | "off";

export type UserPreferences = {
  theme: "dark" | "light";
  playfulMotion: boolean;
  rememberLastStudio: boolean;
  lastStudioId: string | null;
  defaultTool: PreferenceTool;
  weeklyGoalMinutes: number | null;
  aiModelPreference: AIModelPreference;
  aiLearningMode: AILearningPreference;
  aiWebResearch: AIWebResearchPreference;
  aiResponseStyle: AIResponseStyleOption[];
  aiIncludeStudioContext: boolean;
  soundEnabled: boolean;
  chatDensity: ChatDensityPreference;
  motionPreference: MotionPreferenceValue;
};

export const defaultUserPreferences: UserPreferences = {
  theme: "dark",
  playfulMotion: true,
  rememberLastStudio: true,
  lastStudioId: null,
  defaultTool: "summary",
  weeklyGoalMinutes: null,
  aiModelPreference: "auto",
  aiLearningMode: "explain",
  aiWebResearch: "auto",
  aiResponseStyle: [],
  aiIncludeStudioContext: true,
  soundEnabled: true,
  chatDensity: "comfortable",
  motionPreference: "auto"
};

export const WEEKLY_GOAL_MIN_MINUTES = 5;
export const WEEKLY_GOAL_MAX_MINUTES = 10080;

export function buildResponseStyleInstruction(styles: AIResponseStyleOption[]): string {
  if (!styles?.length) return "";
  const lines: string[] = [];
  if (styles.includes("concise")) {
    lines.push("- Keep explanations concise and scannable; avoid filler.");
  }
  if (styles.includes("detailed")) {
    lines.push("- Give thorough, detailed explanations covering nuance and reasoning.");
  }
  if (styles.includes("more_examples")) {
    lines.push("- Include concrete worked examples to illustrate every key idea.");
  }
  if (styles.includes("more_steps")) {
    lines.push("- Break problems and processes down into explicit step-by-step working.");
  }
  if (styles.includes("clearer_formatting")) {
    lines.push("- Use clear headings, short paragraphs, bullet points, and tables where helpful.");
  }
  return lines.length ? `## Student response preferences\n${lines.join("\n")}` : "";
}
