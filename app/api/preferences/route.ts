import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { defaultUserPreferences } from "@/lib/preferences/defaults";
import { formatSupabaseSetupError } from "@/lib/supabase/setup";

const schema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  playfulMotion: z.boolean().optional(),
  rememberLastStudio: z.boolean().optional(),
  lastStudioId: z.preprocess(
    (value) => (typeof value === "string" && value.trim() ? value : value === null ? null : undefined),
    z.string().nullable().optional()
  ),
  defaultTool: z
    .enum(["summary", "flashcards", "quiz", "notes", "exam", "insights", "hard_mode", "study_plan", "concepts"])
    .optional(),
  weeklyGoalMinutes: z.number().int().min(5).max(10080).nullable().optional()
});

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data, error } = await supabase
      .from("study_user_preferences")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;

    const weeklyGoal = (data as { weekly_goal_minutes?: number | null } | null)?.weekly_goal_minutes;

    return NextResponse.json({
      ...defaultUserPreferences,
      theme: data?.theme === "light" ? "light" : defaultUserPreferences.theme,
      playfulMotion: data?.playful_motion ?? defaultUserPreferences.playfulMotion,
      rememberLastStudio: data?.remember_last_studio ?? defaultUserPreferences.rememberLastStudio,
      lastStudioId: data?.last_studio_id ?? defaultUserPreferences.lastStudioId,
      defaultTool: data?.default_tool ?? defaultUserPreferences.defaultTool,
      weeklyGoalMinutes: typeof weeklyGoal === "number" && weeklyGoal > 0 ? weeklyGoal : null
    });
  } catch (error) {
    return NextResponse.json(
      { error: formatSupabaseSetupError((error as Error).message || "Unable to load your preferences.") },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = schema.parse(await req.json());
    const payload = {
      user_id: user.id,
      theme: body.theme,
      playful_motion: body.playfulMotion,
      remember_last_studio: body.rememberLastStudio,
      last_studio_id: body.lastStudioId,
      default_tool: body.defaultTool,
      weekly_goal_minutes: body.weeklyGoalMinutes,
      updated_at: new Date().toISOString()
    };

    const filteredPayload = Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== undefined));

    const runUpsert = async (values: Record<string, unknown>) => {
      const { data, error } = await supabase
        .from("study_user_preferences")
        .upsert(values, { onConflict: "user_id" })
        .select("*")
        .single();
      return { data, error };
    };

    let { data, error } = await runUpsert(filteredPayload);

    // If the learning-world migration has not been applied yet, the weekly goal
    // column does not exist. Saving the rest of the preferences must still work.
    if (error && "weekly_goal_minutes" in filteredPayload && /weekly_goal_minutes/i.test(error.message || "")) {
      const withoutGoal = { ...filteredPayload };
      delete withoutGoal.weekly_goal_minutes;
      const retry = await runUpsert(withoutGoal);
      data = retry.data;
      error = retry.error;
    }

    if (error) throw error;

    const storedGoal = (data as { weekly_goal_minutes?: number | null } | null)?.weekly_goal_minutes;

    return NextResponse.json({
      theme: data.theme === "light" ? "light" : defaultUserPreferences.theme,
      playfulMotion: data.playful_motion ?? defaultUserPreferences.playfulMotion,
      rememberLastStudio: data.remember_last_studio ?? defaultUserPreferences.rememberLastStudio,
      lastStudioId: data.last_studio_id ?? defaultUserPreferences.lastStudioId,
      defaultTool: data.default_tool ?? defaultUserPreferences.defaultTool,
      weeklyGoalMinutes: typeof storedGoal === "number" && storedGoal > 0 ? storedGoal : null
    });
  } catch (error) {
    return NextResponse.json(
      { error: formatSupabaseSetupError((error as Error).message || "Unable to save your preferences.") },
      { status: 400 }
    );
  }
}
