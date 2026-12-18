/**
 * Durable learning analytics for the dashboard.
 *
 * One server-side call assembles everything the dashboard shows as progress.
 * The rules it follows, in order of importance:
 *
 *   1. Nothing is estimated. Every number is a count of real rows.
 *   2. Existing durable data is read before new data is invented: sources come
 *      from `study_files`, tool runs from `study_tool_results`, reviews from
 *      `flashcard_reviews`.
 *   3. The optional activity log (`study_learning_activity`) only supplies what
 *      nothing else stores: quiz answers checked, flashcards flipped and SRS
 *      reviews, focus blocks, revision tasks. If the migration has not been
 *      applied yet, the dashboard still loads with those parts marked absent.
 */

import type { createClient } from "@/lib/supabase/server";
import { loadReviewStats } from "@/lib/reviews/queries";
import { getUserPreferences } from "@/lib/db/queries";
import { getOnboardingForUser } from "@/lib/onboarding";
import { defaultUserPreferences } from "@/lib/preferences/defaults";
import {
  isoDateKey,
  lastDays,
  matchSubjectInTitle,
  relativeActivityLabel,
  startOfWeek
} from "@/lib/learning/calendar";
import {
  EMPTY_LEARNING_OVERVIEW,
  type ActivityDay,
  type LearningOverview,
  type RecentMaterial,
  type StudioSummary
} from "@/lib/learning/types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type SessionRow = { id: string; title: string; created_at: string | null };
type FileRow = { session_id: string | null; created_at: string | null };
type ToolRow = {
  id: string;
  session_id: string | null;
  action: string;
  title: string;
  label: string;
  created_at: string | null;
};
type ActivityRow = {
  activity_type: string;
  metadata: Record<string, unknown> | null;
  occurred_at: string | null;
  session_id: string | null;
};

const ACTIVITY_WINDOW_DAYS = 7;
const RECENT_MATERIALS_LIMIT = 5;
const ACTIVITY_ROW_CAP = 5000;

function timeValue(iso: string | null | undefined): number {
  if (!iso) return 0;
  const value = new Date(iso).getTime();
  return Number.isFinite(value) ? value : 0;
}

function maxIso(current: string | null, candidate: string | null | undefined): string | null {
  if (!candidate) return current;
  if (!current) return candidate;
  return timeValue(candidate) > timeValue(current) ? candidate : current;
}

export async function loadLearningOverview(
  supabase: SupabaseServerClient,
  userId: string,
  options: { now?: Date } = {}
): Promise<LearningOverview> {
  const now = options.now ?? new Date();
  const dayKeys = lastDays(now, ACTIVITY_WINDOW_DAYS);
  const windowStartIso = `${dayKeys[0]}T00:00:00.000Z`;
  const weekStartIso = startOfWeek(now).toISOString();

  const [
    sessionsResponse,
    filesResponse,
    toolsCountResponse,
    recentToolsResponse,
    recentToolDatesResponse,
    activityResponse,
    preferences,
    onboarding
  ] = await Promise.all([
    supabase
      .from("study_sessions")
      .select("id, title, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase.from("study_files").select("session_id, created_at").eq("user_id", userId).limit(5000),
    supabase.from("study_tool_results").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("study_tool_results")
      .select("id, session_id, action, title, label, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(RECENT_MATERIALS_LIMIT),
    supabase
      .from("study_tool_results")
      .select("created_at")
      .eq("user_id", userId)
      .gte("created_at", windowStartIso)
      .limit(5000),
    supabase
      .from("study_learning_activity")
      .select("activity_type, metadata, occurred_at, session_id")
      .eq("user_id", userId)
      .gte("occurred_at", windowStartIso)
      .limit(ACTIVITY_ROW_CAP),
    getUserPreferences(userId, supabase).catch(() => defaultUserPreferences),
    getOnboardingForUser(userId, supabase).catch(() => null)
  ]);

  let review = null as LearningOverview["review"];
  try {
    review = await loadReviewStats(supabase, userId, now);
  } catch {
    review = null;
  }

  const sessions = (sessionsResponse.data ?? []) as SessionRow[];
  const files = (filesResponse.data ?? []) as FileRow[];
  const recentTools = (recentToolsResponse.data ?? []) as ToolRow[];
  const recentToolDates = (recentToolDatesResponse.data ?? []) as Array<{ created_at: string | null }>;

  // The activity log is optional: a missing table must not break the dashboard.
  const activityLogUnavailable = Boolean(activityResponse.error);
  const activityRows = activityLogUnavailable ? [] : ((activityResponse.data ?? []) as ActivityRow[]);

  const subjects = (onboarding?.subjects ?? []) as string[];

  /* ---- Per-studio rollup --------------------------------------------- */

  const sourcesBySession = new Map<string, number>();
  const lastActivityBySession = new Map<string, string | null>();

  sessions.forEach((session) => {
    lastActivityBySession.set(session.id, session.created_at);
  });

  files.forEach((file) => {
    if (!file.session_id) return;
    sourcesBySession.set(file.session_id, (sourcesBySession.get(file.session_id) ?? 0) + 1);
    lastActivityBySession.set(
      file.session_id,
      maxIso(lastActivityBySession.get(file.session_id) ?? null, file.created_at)
    );
  });

  recentTools.forEach((tool) => {
    if (!tool.session_id) return;
    lastActivityBySession.set(
      tool.session_id,
      maxIso(lastActivityBySession.get(tool.session_id) ?? null, tool.created_at)
    );
  });

  activityRows.forEach((row) => {
    if (!row.session_id) return;
    lastActivityBySession.set(
      row.session_id,
      maxIso(lastActivityBySession.get(row.session_id) ?? null, row.occurred_at)
    );
  });

  const studios: StudioSummary[] = sessions
    .map((session) => {
      const lastActivityAt = lastActivityBySession.get(session.id) ?? session.created_at;
      return {
        id: session.id,
        title: session.title,
        subject: matchSubjectInTitle(session.title, subjects),
        sourceCount: sourcesBySession.get(session.id) ?? 0,
        lastActivityAt,
        lastActivityLabel: relativeActivityLabel(lastActivityAt, now),
        createdAt: session.created_at ?? ""
      };
    })
    .sort((a, b) => {
      const delta = timeValue(b.lastActivityAt ?? b.createdAt) - timeValue(a.lastActivityAt ?? a.createdAt);
      if (delta !== 0) return delta;
      return a.title.localeCompare(b.title);
    });

  /* ---- Continue studying --------------------------------------------- */

  let continueStudio: StudioSummary | null = null;
  if (preferences.rememberLastStudio && preferences.lastStudioId) {
    const saved = studios.find((studio) => studio.id === preferences.lastStudioId) ?? null;
    if (saved) continueStudio = saved;
  }
  if (!continueStudio) {
    continueStudio = studios[0] ?? null;
  }

  /* ---- Activity by day ------------------------------------------------ */

  const countsByDay = new Map<string, number>(dayKeys.map((key) => [key, 0]));
  const bump = (iso: string | null | undefined, amount: number) => {
    if (!iso) return;
    const key = iso.slice(0, 10);
    if (!countsByDay.has(key)) return;
    countsByDay.set(key, (countsByDay.get(key) ?? 0) + amount);
  };

  activityRows.forEach((row) => bump(row.occurred_at, 1));
  recentToolDates.forEach((row) => bump(row.created_at, 1));
  files.forEach((row) => bump(row.created_at, 1));

  const activityByDay: ActivityDay[] = dayKeys.map((date) => ({ date, count: countsByDay.get(date) ?? 0 }));
  const weekActionCount = activityByDay.reduce((total, day) => total + day.count, 0);

  /* ---- Quiz + focus --------------------------------------------------- */

  let quizAnswersChecked = 0;
  let quizCorrectAnswers = 0;
  let focusedMinutesThisWeek = 0;

  activityRows.forEach((row) => {
    if (row.activity_type === "quiz_answer_checked") {
      quizAnswersChecked += 1;
      if (row.metadata?.correct === true) quizCorrectAnswers += 1;
    }
    if (row.activity_type === "focus_session_completed" && (row.occurred_at ?? "") >= weekStartIso) {
      const minutes = Number(row.metadata?.minutes);
      if (Number.isFinite(minutes) && minutes > 0) focusedMinutesThisWeek += minutes;
    }
  });

  /* ---- Recent generated materials ------------------------------------ */

  const recentMaterials: RecentMaterial[] = recentTools
    .filter((tool) => tool.created_at)
    .map((tool) => ({
      id: tool.id,
      title: tool.title,
      action: tool.action,
      label: tool.label,
      sessionId: tool.session_id,
      createdAt: tool.created_at as string
    }));

  const weeklyGoalRaw = preferences.weeklyGoalMinutes;
  const weeklyGoalMinutes =
    typeof weeklyGoalRaw === "number" && Number.isFinite(weeklyGoalRaw) && weeklyGoalRaw > 0 ? weeklyGoalRaw : null;

  return {
    ...EMPTY_LEARNING_OVERVIEW,
    studios,
    continueStudio,
    sourcesCount: files.length,
    toolsCreated: toolsCountResponse.count ?? 0,
    quizAnswersChecked,
    quizCorrectAnswers,
    review,
    activityByDay,
    weekActionCount,
    weeklyGoalMinutes,
    focusedMinutesThisWeek,
    recentMaterials,
    activityLogUnavailable
  };
}

/**
 * Aggregate counts used by world overlays where only a number is needed.
 * Re-exported from here so the dashboard server page has a single import.
 */
export function percent(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

export { isoDateKey };
