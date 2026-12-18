/**
 * Durable generation jobs — types and store.
 *
 * A job is a row in `study_generation_jobs`. This module is the only place
 * that reads or writes that table, so ownership rules and status transitions
 * live together.
 *
 * Every query is scoped by `user_id`; the RLS policy enforces the same thing
 * in the database. A job id belonging to someone else is simply not found.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AIAction } from "@/lib/studio/types";

export type GenerationJobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export type GenerationJobInput = {
  count?: number;
  difficulty?: "foundation" | "exam";
  examMode?: "full" | "practice";
  focus?: string;
  /** The originating question, kept short for the chat description. */
  origin?: string;
};

export type GenerationJob = {
  id: string;
  sessionId: string;
  action: AIAction;
  status: GenerationJobStatus;
  progressStage: string | null;
  resultId: string | null;
  input: GenerationJobInput;
  errorCode: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
};

export type JobRow = {
  id: string;
  session_id: string;
  action: string;
  status: GenerationJobStatus;
  progress_stage: string | null;
  result_id: string | null;
  input: GenerationJobInput | null;
  error_code: string | null;
  error_message: string | null;
  attempts: number | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
};

export function mapJobRow(row: JobRow): GenerationJob {
  return {
    id: row.id,
    sessionId: row.session_id,
    action: row.action as AIAction,
    status: row.status,
    progressStage: row.progress_stage,
    resultId: row.result_id,
    input: row.input ?? {},
    errorCode: row.error_code,
    errorMessage: row.error_message,
    attempts: row.attempts ?? 0,
    createdAt: row.created_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    updatedAt: row.updated_at
  };
}

/** Honest stage label for a job — never a fake percentage. */
export function jobStageLabel(job: Pick<GenerationJob, "status" | "progressStage">): string {
  if (job.status === "queued") return "Queued";
  if (job.status === "completed") return "Completed";
  if (job.status === "failed") return "Failed";
  if (job.status === "cancelled") return "Cancelled";
  return job.progressStage || "Generating";
}

/** Human title for a job row in the workspace list. */
export function jobTitle(job: Pick<GenerationJob, "action" | "input">): string {
  const labels: Record<string, string> = {
    summary: "Summary",
    notes: "AI Notes",
    flashcards: "Flashcards",
    quiz: "Quiz",
    exam: "Exam",
    concepts: "Concepts",
    hard_mode: "Hard mode",
    study_plan: "Study plan",
    insights: "Insights"
  };
  const base = labels[job.action] || job.action;
  const focus = job.input?.focus?.trim();
  return focus ? `${base} · ${focus.slice(0, 40)}` : base;
}

export async function createGenerationJob({
  supabase,
  userId,
  sessionId,
  action,
  input,
  idempotencyKey
}: {
  supabase: SupabaseClient;
  userId: string;
  sessionId: string;
  action: AIAction;
  input: GenerationJobInput;
  idempotencyKey: string;
}): Promise<{ job: GenerationJob; created: boolean }> {
  // Idempotency: if this key was already used, return the existing job rather
  // than generating the same artefact twice.
  const { data: existing } = await supabase
    .from("study_generation_jobs")
    .select("*")
    .eq("user_id", userId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existing) {
    return { job: mapJobRow(existing as JobRow), created: false };
  }

  const { data, error } = await supabase
    .from("study_generation_jobs")
    .insert({
      user_id: userId,
      session_id: sessionId,
      action,
      status: "queued",
      progress_stage: "Queued",
      input,
      idempotency_key: idempotencyKey
    })
    .select("*")
    .single();

  if (error) {
    // A race on the unique constraint returns the winning row.
    const { data: raced } = await supabase
      .from("study_generation_jobs")
      .select("*")
      .eq("user_id", userId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (raced) return { job: mapJobRow(raced as JobRow), created: false };
    throw error;
  }

  return { job: mapJobRow(data as JobRow), created: true };
}

export async function getGenerationJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string
): Promise<GenerationJob | null> {
  const { data, error } = await supabase
    .from("study_generation_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapJobRow(data as JobRow) : null;
}

export async function listGenerationJobs(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
  limit = 12
): Promise<GenerationJob[]> {
  const { data, error } = await supabase
    .from("study_generation_jobs")
    .select("*")
    .eq("user_id", userId)
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as JobRow[]).map(mapJobRow);
}

/** A job that has been claimed this many times without finishing is failed for good. */
export const MAX_JOB_ATTEMPTS = 3;

/**
 * Claim a queued (or failed, when retrying) job for this worker.
 *
 * The conditional update is the lease: two concurrent workers cannot both
 * move the same job to `running`.
 */
export async function claimGenerationJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  fromStatuses: GenerationJobStatus[] = ["queued", "failed"]
): Promise<GenerationJob | null> {
  const { data: existing } = await supabase
    .from("study_generation_jobs")
    .select("attempts")
    .eq("id", jobId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!existing) return null;
  if ((existing.attempts ?? 0) >= MAX_JOB_ATTEMPTS) return null;

  const { data, error } = await supabase
    .from("study_generation_jobs")
    .update({
      status: "running",
      progress_stage: "Preparing sources",
      started_at: new Date().toISOString(),
      attempts: (existing.attempts ?? 0) + 1,
      error_code: null,
      error_message: null
    })
    .eq("id", jobId)
    .eq("user_id", userId)
    .in("status", fromStatuses)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return data ? mapJobRow(data as JobRow) : null;
}

export async function updateJobStage(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  stage: string
): Promise<void> {
  await supabase
    .from("study_generation_jobs")
    .update({ progress_stage: stage })
    .eq("id", jobId)
    .eq("user_id", userId)
    .eq("status", "running");
}

export async function completeGenerationJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  resultId: string
): Promise<void> {
  await supabase
    .from("study_generation_jobs")
    .update({
      status: "completed",
      progress_stage: "Completed",
      result_id: resultId,
      completed_at: new Date().toISOString()
    })
    .eq("id", jobId)
    .eq("user_id", userId);
}

export async function failGenerationJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string,
  errorCode: string,
  errorMessage: string
): Promise<void> {
  await supabase
    .from("study_generation_jobs")
    .update({
      status: "failed",
      progress_stage: "Failed",
      error_code: errorCode,
      error_message: errorMessage, // already student-safe
      completed_at: new Date().toISOString()
    })
    .eq("id", jobId)
    .eq("user_id", userId);
}

export async function cancelGenerationJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string
): Promise<GenerationJob | null> {
  const { data, error } = await supabase
    .from("study_generation_jobs")
    .update({
      status: "cancelled",
      progress_stage: "Cancelled",
      completed_at: new Date().toISOString()
    })
    .eq("id", jobId)
    .eq("user_id", userId)
    .in("status", ["queued", "running", "failed"])
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data ? mapJobRow(data as JobRow) : null;
}

/** Reset a failed job back to queued so it can be retried safely. */
export async function requeueGenerationJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string
): Promise<GenerationJob | null> {
  const { data, error } = await supabase
    .from("study_generation_jobs")
    .update({
      status: "queued",
      progress_stage: "Queued",
      error_code: null,
      error_message: null,
      completed_at: null
    })
    .eq("id", jobId)
    .eq("user_id", userId)
    .eq("status", "failed")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data ? mapJobRow(data as JobRow) : null;
}

/** A job left `running` longer than this is presumed abandoned by its worker. */
export const STALE_JOB_MS = 120_000;

export function isStaleJob(job: GenerationJob): boolean {
  if (job.status !== "running") return false;
  const stamp = Date.parse(job.updatedAt || job.startedAt || job.createdAt);
  if (Number.isNaN(stamp)) return false;
  return Date.now() - stamp > STALE_JOB_MS;
}
