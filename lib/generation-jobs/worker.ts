/**
 * The generation worker.
 *
 * Runs one job to completion: gathers the studio's sources, calls the
 * generation pipeline, saves the result to `study_tool_results` and links it
 * back on the job row. Every transition is written to the database so the
 * student's UI — which only polls the row — never depends on this request
 * staying alive.
 */

import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateWithFallback } from "@/lib/ai/fallback";
import { isAIServiceError } from "@/lib/ai/errors";
import { buildStudyContext } from "@/lib/ai/source-context";
import { buildToolPrompt, createToolDraft } from "@/lib/studio/tools";
import { summarizeGeneratedOutput } from "@/lib/studio/text";
import type { AIAction, FileItem, ToolDraft } from "@/lib/studio/types";
import {
  claimGenerationJob,
  completeGenerationJob,
  failGenerationJob,
  updateJobStage,
  type GenerationJob,
  type GenerationJobStatus
} from "@/lib/generation-jobs/jobs";

const ACTION_LABELS: Record<string, string> = {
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

function draftForJob(job: GenerationJob): ToolDraft {
  const base = createToolDraft(job.action);
  return {
    ...base,
    count: typeof job.input.count === "number" ? job.input.count : base.count,
    difficulty: job.input.difficulty ?? base.difficulty,
    examMode: job.input.examMode ?? base.examMode,
    focus: job.input.focus ?? ""
  };
}

export async function runGenerationJob({
  supabase,
  userId,
  job
}: {
  supabase: SupabaseClient;
  userId: string;
  job: GenerationJob;
}): Promise<void> {
  try {
    await updateJobStage(supabase, userId, job.id, "Preparing sources");

    const { data: fileRows, error: filesError } = await supabase
      .from("study_files")
      .select("id, file_name, extracted_text, file_type, storage_path, source_enabled")
      .eq("user_id", userId)
      .eq("session_id", job.sessionId);

    if (filesError) throw filesError;

    const files = ((fileRows ?? []) as FileItem[]).filter((file) => file.source_enabled !== false);
    if (!files.length) {
      await failGenerationJob(
        supabase,
        userId,
        job.id,
        "no_sources",
        "Add at least one source file to this studio, then try again."
      );
      return;
    }

    const draft = draftForJob(job);
    const prompt = buildToolPrompt(draft, files);
    const context = buildStudyContext(files, prompt, { maxCharacters: 12000, maxChunks: 12 });

    await updateJobStage(supabase, userId, job.id, "Generating");

    const result = await generateWithFallback({
      action: job.action as AIAction,
      prompt,
      context,
      examMode: job.action === "exam" ? (job.input.examMode ?? "full") : undefined
    });

    const output = typeof result.text === "string" ? result.text : JSON.stringify(result.text || "");
    if (!output.trim()) {
      await failGenerationJob(supabase, userId, job.id, "empty", "The provider returned an empty result. Try again.");
      return;
    }

    await updateJobStage(supabase, userId, job.id, "Saving result");

    const label = ACTION_LABELS[job.action] || job.action;
    const resultId = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `job-${crypto.randomUUID()}`
      : `job-${Date.now()}`;

    const { error: insertError } = await supabase.from("study_tool_results").insert({
      id: resultId,
      session_id: job.sessionId,
      user_id: userId,
      action: job.action,
      title: draft.focus ? `${label}: ${draft.focus.slice(0, 48)}` : label,
      label,
      preview: summarizeGeneratedOutput(output).slice(0, 160) || label,
      output
    });

    if (insertError) throw insertError;

    await completeGenerationJob(supabase, userId, job.id, resultId);
  } catch (error) {
    if (isAIServiceError(error)) {
      console.error("generation_job_failed", { jobId: job.id, code: error.code, detail: error.detail.slice(0, 160) });
      await failGenerationJob(supabase, userId, job.id, error.code, error.message);
      return;
    }
    console.error("generation_job_error", {
      jobId: job.id,
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    await failGenerationJob(
      supabase,
      userId,
      job.id,
      "generation_failed",
      "Something went wrong generating that. Your sources are safe — try again."
    );
  }
}
/**
 * Run a job to completion in the background of the current request.
 *
 * `after()` lets the HTTP response finish first while the generation keeps
 * running server-side — so closing the panel, switching tabs or navigating
 * away does not stop it. The claim inside is conditional, so if two requests
 * both schedule the same job only one of them actually generates.
 *
 * If the runtime ends the function mid-generation, the row stays `running`;
 * `isStaleJob` in the job store then lets the next poll resume it, and
 * `MAX_JOB_ATTEMPTS` stops a job that keeps dying from retrying forever.
 */
export function scheduleGenerationJob({
  supabase,
  userId,
  jobId,
  fromStatuses = ["queued"]
}: {
  supabase: SupabaseClient;
  userId: string;
  jobId: string;
  fromStatuses?: GenerationJobStatus[];
}): void {
  after(async () => {
    try {
      const claimed = await claimGenerationJob(supabase, userId, jobId, fromStatuses);
      if (!claimed) return;
      await runGenerationJob({ supabase, userId, job: claimed });
    } catch (error) {
      console.error("generation_job_schedule_failed", {
        jobId,
        message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
      });
    }
  });
}
