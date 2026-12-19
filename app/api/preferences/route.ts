import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  defaultUserPreferences,
  WEEKLY_GOAL_MAX_MINUTES,
  WEEKLY_GOAL_MIN_MINUTES,
  type AILearningPreference,
  type AIModelPreference,
  type AIResponseStyleOption,
  type AIWebResearchPreference,
  type ChatDensityPreference,
  type MotionPreferenceValue,
  type UserPreferences
} from "@/lib/preferences/defaults";

const preferencesSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  playfulMotion: z.boolean().optional(),
  rememberLastStudio: z.boolean().optional(),
  lastStudioId: z.string().uuid().nullable().optional(),
  defaultTool: z
    .enum(["summary", "flashcards", "quiz", "notes", "exam", "insights", "hard_mode", "study_plan", "concepts"])
    .optional(),
  weeklyGoalMinutes: z
    .number()
    .int()
    .min(WEEKLY_GOAL_MIN_MINUTES)
    .max(WEEKLY_GOAL_MAX_MINUTES)
    .nullable()
    .optional(),
  aiModelPreference: z.enum(["auto", "flash", "pro"]).optional(),
  aiLearningMode: z
    .enum(["explain", "simplify", "step_by_step", "socratic", "exam", "quiz", "research"])
    .optional(),
  aiWebResearch: z.enum(["auto", "when_requested", "off"]).optional(),
  aiResponseStyle: z
    .array(z.enum(["concise", "detailed", "more_examples", "more_steps", "clearer_formatting"]))
    .max(5)
    .optional(),
  aiIncludeStudioContext: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
  chatDensity: z.enum(["comfortable", "compact"]).optional(),
  motionPreference: z.enum(["auto", "reduced", "off"]).optional()
});

function mapPreferencesRow(row?: Record<string, unknown> | null): UserPreferences {
  const r = row ?? {};
  return {
    theme: r.theme === "light" ? "light" : "dark",
    playfulMotion: typeof r.playful_motion === "boolean" ? r.playful_motion : defaultUserPreferences.playfulMotion,
    rememberLastStudio:
      typeof r.remember_last_studio === "boolean"
        ? r.remember_last_studio
        : defaultUserPreferences.rememberLastStudio,
    lastStudioId: typeof r.last_studio_id === "string" ? r.last_studio_id : null,
    defaultTool: (r.default_tool as UserPreferences["defaultTool"]) ?? defaultUserPreferences.defaultTool,
    weeklyGoalMinutes: typeof r.weekly_goal_minutes === "number" ? r.weekly_goal_minutes : null,
    aiModelPreference:
      r.ai_model_preference === "flash" || r.ai_model_preference === "pro" || r.ai_model_preference === "auto"
        ? (r.ai_model_preference as AIModelPreference)
        : defaultUserPreferences.aiModelPreference,
    aiLearningMode:
      typeof r.ai_learning_mode === "string" &&
      ["explain", "simplify", "step_by_step", "socratic", "exam", "quiz", "research"].includes(r.ai_learning_mode)
        ? (r.ai_learning_mode as AILearningPreference)
        : defaultUserPreferences.aiLearningMode,
    aiWebResearch:
      r.ai_web_research === "auto" || r.ai_web_research === "when_requested" || r.ai_web_research === "off"
        ? (r.ai_web_research as AIWebResearchPreference)
        : defaultUserPreferences.aiWebResearch,
    aiResponseStyle: Array.isArray(r.ai_response_style)
      ? (r.ai_response_style.filter((s) =>
          ["concise", "detailed", "more_examples", "more_steps", "clearer_formatting"].includes(String(s))
        ) as AIResponseStyleOption[])
      : defaultUserPreferences.aiResponseStyle,
    aiIncludeStudioContext:
      typeof r.ai_include_studio_context === "boolean"
        ? r.ai_include_studio_context
        : defaultUserPreferences.aiIncludeStudioContext,
    soundEnabled:
      typeof r.sound_enabled === "boolean" ? r.sound_enabled : defaultUserPreferences.soundEnabled,
    chatDensity:
      r.chat_density === "compact" || r.chat_density === "comfortable"
        ? (r.chat_density as ChatDensityPreference)
        : defaultUserPreferences.chatDensity,
    motionPreference:
      r.motion_preference === "auto" || r.motion_preference === "reduced" || r.motion_preference === "off"
        ? (r.motion_preference as MotionPreferenceValue)
        : defaultUserPreferences.motionPreference
  };
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("study_user_preferences")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(mapPreferencesRow(data as Record<string, unknown> | null));
}

export async function PATCH(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const patch = preferencesSchema.parse(await req.json());
    const { data: existing } = await supabase
      .from("study_user_preferences")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    const current = mapPreferencesRow(existing as Record<string, unknown> | null);
    const merged: UserPreferences = {
      ...current,
      ...patch,
      lastStudioId: patch.lastStudioId === undefined ? current.lastStudioId : patch.lastStudioId,
      weeklyGoalMinutes:
        patch.weeklyGoalMinutes === undefined ? current.weeklyGoalMinutes : patch.weeklyGoalMinutes
    };

    const basePayload = {
      user_id: user.id,
      theme: merged.theme,
      playful_motion: merged.playfulMotion,
      remember_last_studio: merged.rememberLastStudio,
      last_studio_id: merged.lastStudioId,
      default_tool: merged.defaultTool,
      updated_at: new Date().toISOString()
    };

    const fullPayload = {
      ...basePayload,
      weekly_goal_minutes: merged.weeklyGoalMinutes,
      ai_model_preference: merged.aiModelPreference,
      ai_learning_mode: merged.aiLearningMode,
      ai_web_research: merged.aiWebResearch,
      ai_response_style: merged.aiResponseStyle,
      ai_include_studio_context: merged.aiIncludeStudioContext,
      sound_enabled: merged.soundEnabled,
      chat_density: merged.chatDensity,
      motion_preference: merged.motionPreference
    };

    let result = await supabase
      .from("study_user_preferences")
      .upsert(fullPayload, { onConflict: "user_id" })
      .select("*")
      .single();

    if (result.error && /column .* does not exist|schema cache/i.test(result.error.message)) {
      result = await supabase
        .from("study_user_preferences")
        .upsert(basePayload, { onConflict: "user_id" })
        .select("*")
        .single();
    }

    if (result.error) {
      return NextResponse.json({ error: result.error.message }, { status: 400 });
    }

    return NextResponse.json(mapPreferencesRow(result.data as Record<string, unknown>));
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Unable to save preferences." },
      { status: 400 }
    );
  }
}
