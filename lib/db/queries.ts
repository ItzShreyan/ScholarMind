import { createClient } from "@/lib/supabase/server";
import { defaultUserPreferences, type UserPreferences } from "@/lib/preferences/defaults";

type AppSupabaseClient = Awaited<ReturnType<typeof createClient>>;

async function resolveUserId(supabase: AppSupabaseClient, userId?: string) {
  if (userId) return userId;

  const {
    data: { user }
  } = await supabase.auth.getUser();

  return user?.id ?? null;
}

export async function getUserSessions(userId?: string, existingClient?: AppSupabaseClient) {
  const supabase = existingClient ?? (await createClient());
  const resolvedUserId = await resolveUserId(supabase, userId);
  if (!resolvedUserId) return [];

  const { data } = await supabase
    .from("study_sessions")
    .select("*")
    .eq("user_id", resolvedUserId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function getSessionFiles(
  sessionId: string,
  userId?: string,
  existingClient?: AppSupabaseClient
) {
  const supabase = existingClient ?? (await createClient());
  const resolvedUserId = await resolveUserId(supabase, userId);
  if (!resolvedUserId) return [];

  const { data } = await supabase
    .from("study_files")
    .select("*")
    .eq("session_id", sessionId)
    .eq("user_id", resolvedUserId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function getUserPreferences(userId?: string, existingClient?: AppSupabaseClient): Promise<UserPreferences> {
  const supabase = existingClient ?? (await createClient());
  const resolvedUserId = await resolveUserId(supabase, userId);
  if (!resolvedUserId) return defaultUserPreferences;

  const { data } = await supabase
    .from("study_user_preferences")
    .select("*")
    .eq("user_id", resolvedUserId)
    .maybeSingle();

  const row = (data ?? {}) as Record<string, unknown>;
  const weeklyGoalRaw = row.weekly_goal_minutes;

  return {
    theme: row.theme === "light" ? "light" : "dark",
    playfulMotion: typeof row.playful_motion === "boolean" ? row.playful_motion : defaultUserPreferences.playfulMotion,
    rememberLastStudio:
      typeof row.remember_last_studio === "boolean"
        ? row.remember_last_studio
        : defaultUserPreferences.rememberLastStudio,
    lastStudioId: typeof row.last_studio_id === "string" ? row.last_studio_id : defaultUserPreferences.lastStudioId,
    defaultTool: (row.default_tool as UserPreferences["defaultTool"]) ?? defaultUserPreferences.defaultTool,
    weeklyGoalMinutes:
      typeof weeklyGoalRaw === "number" && Number.isFinite(weeklyGoalRaw) && weeklyGoalRaw > 0 ? weeklyGoalRaw : null,
    aiModelPreference:
      row.ai_model_preference === "flash" || row.ai_model_preference === "pro" || row.ai_model_preference === "auto"
        ? row.ai_model_preference
        : defaultUserPreferences.aiModelPreference,
    aiLearningMode:
      typeof row.ai_learning_mode === "string" &&
        ["explain", "simplify", "step_by_step", "socratic", "exam", "quiz", "research"].includes(row.ai_learning_mode)
        ? (row.ai_learning_mode as UserPreferences["aiLearningMode"])
        : defaultUserPreferences.aiLearningMode,
    aiWebResearch:
      row.ai_web_research === "auto" || row.ai_web_research === "when_requested" || row.ai_web_research === "off"
        ? row.ai_web_research
        : defaultUserPreferences.aiWebResearch,
    aiResponseStyle: Array.isArray(row.ai_response_style)
      ? (row.ai_response_style.filter((s) =>
        ["concise", "detailed", "more_examples", "more_steps", "clearer_formatting"].includes(String(s))
      ) as UserPreferences["aiResponseStyle"])
      : defaultUserPreferences.aiResponseStyle,
    aiIncludeStudioContext:
      typeof row.ai_include_studio_context === "boolean"
        ? row.ai_include_studio_context
        : defaultUserPreferences.aiIncludeStudioContext,
    soundEnabled:
      typeof row.sound_enabled === "boolean" ? row.sound_enabled : defaultUserPreferences.soundEnabled,
    chatDensity:
      row.chat_density === "compact" || row.chat_density === "comfortable"
        ? row.chat_density
        : defaultUserPreferences.chatDensity,
    motionPreference:
      row.motion_preference === "auto" || row.motion_preference === "reduced" || row.motion_preference === "off"
        ? row.motion_preference
        : defaultUserPreferences.motionPreference
  };
}

export async function getRevisionPlans(userId?: string, existingClient?: AppSupabaseClient) {
  const supabase = existingClient ?? (await createClient());
  const resolvedUserId = await resolveUserId(supabase, userId);
  if (!resolvedUserId) return [];

  const { data } = await supabase
    .from("study_revision_plans")
    .select("*")
    .eq("user_id", resolvedUserId)
    .order("updated_at", { ascending: false });

  return data ?? [];
}
