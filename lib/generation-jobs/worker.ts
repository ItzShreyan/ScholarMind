/**
 * The durable generation worker.
 *
 * Uses the shared `prepareStudioSources` pipeline (including vision image
 * attachments!) and enforces token reservation/reconciliation + host feature
 * flags so background jobs never bypass allowances or miss image sources.
 */

import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateWithFallback } from "@/lib/ai/fallback";
import { isAIServiceError } from "@/lib/ai/errors";
import { prepareStudioSources } from "@/lib/ai/prepared-sources";
import { getSiteSettings } from "@/lib/site-settings";
import {
  estimateRequestReservation,
  estimateUsagePayload,
  reconcileTokenUsage,
  reserveTokenUsage
} from "@/lib/ai/tokens";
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
  const startedAt = Date.now();
  let reservationId: string | null = null;

  try {
    const siteSettings = await getSiteSettings(supabase);
    if (!siteSettings.featureFlags.studyTools) {
      await failGenerationJob(
        supabase,
        userId,
        job.id,
        "feature_disabled",
        "Study tool generation is temporarily paused by the site owner."
      );
      return;
    }

    await updateJobStage(supabase, userId, job.id, "Preparing sources");

    const draft = draftForJob(job);
    const initialPrompt = buildToolPrompt(draft, []);

    const prepared = await prepareStudioSources({
      supabase,
      userId,
      sessionId: job.sessionId,
      query: initialPrompt,
      includeImages: siteSettings.featureFlags.imageAnalysis,
      maxCharacters: job.action === "notes" ? 20000 : job.action === "exam" ? 14000 : 12000,
      maxChunks: job.action === "notes" ? 18 : 14
    });

    if (prepared.totalCount === 0) {
      await failGenerationJob(
        supabase,
        userId,
        job.id,
        "no_sources",
        "Add at least one source file to this studio, then try again."
      );
      return;
    }

    if (prepared.readyCount === 0 && prepared.imageAttachments.length === 0) {
      const reason =
        prepared.warnings[0] || "Source extraction needs attention. Retry extraction or upload a clearer copy.";
      await failGenerationJob(supabase, userId, job.id, "source_extraction_failed", reason);
      return;
    }

    await updateJobStage(
      supabase,
      userId,
      job.id,
      `Preparing ${prepared.readyCount || prepared.imageAttachments.length} ${
        (prepared.readyCount || prepared.imageAttachments.length) === 1 ? "source" : "sources"
      }`
    );

    const fileLikeList = prepared.sources
      .filter((s) => s.extractionStatus !== "failed")
      .map((s) => ({
        id: s.fileId,
        file_name: s.fileName,
        file_type: s.mimeType,
        storage_path: "",
        extracted_text: s.extractedText ?? "",
        source_enabled: true
      })) as FileItem[];

    const prompt = buildToolPrompt(draft, fileLikeList);
    const expectedOutput =
      job.action === "notes" || (job.action === "exam" && job.input.examMode !== "practice") ? 2800 : 1200;

    const reservation = await reserveTokenUsage(supabase, {
      userId,
      requestType: "tool",
      feature: job.action,
      tier: prepared.imageAttachments.length ? "vision" : "study",
      jobId: job.id,
      reservedTokens: estimateRequestReservation({
        promptText: prompt,
        contextText: prepared.contextText,
        expectedOutputTokens: expectedOutput,
        imageCount: prepared.imageAttachments.length
      }),
      limits: {
        dailyAllowance: siteSettings.tokenDailyAllowance,
        monthlyAllowance: siteSettings.tokenMonthlyAllowance,
        globalDailyBudget: siteSettings.globalDailyTokenBudget,
        globalMonthlyBudget: siteSettings.globalMonthlyTokenBudget,
        requestsPerMinute: siteSettings.requestsPerMinute
      }
    });

    if (!reservation.allowed) {
      await failGenerationJob(
        supabase,
        userId,
        job.id,
        reservation.reason,
        reservation.reason === "global_budget_exhausted"
          ? "ScholarMind reached its shared AI capacity for now. Try again later."
          : "Your free AI usage has run out for this window. Check Settings → AI Usage."
      );
      return;
    }

    reservationId = reservation.requestId;
    await updateJobStage(supabase, userId, job.id, "Generating");

    const result = await generateWithFallback({
      action: job.action as AIAction,
      prompt,
      context: prepared.contextText,
      examMode: job.action === "exam" ? (job.input.examMode ?? "full") : undefined,
      imageAttachments: prepared.imageAttachments
    });

    const output = typeof result.text === "string" ? result.text : JSON.stringify(result.text || "");
    if (!output.trim()) {
      await reconcileTokenUsage(supabase, {
        requestId: reservationId,
        status: "failed",
        latencyMs: Date.now() - startedAt,
        errorClass: "empty"
      });
      await failGenerationJob(supabase, userId, job.id, "empty", "The provider returned an empty result. Try again.");
      return;
    }

    const usageMeta = result.usage ?? estimateUsagePayload(`${prompt}\n${prepared.contextText}`, output);
    await reconcileTokenUsage(supabase, {
      requestId: reservationId,
      status: "completed",
      inputTokens: usageMeta.inputTokens,
      outputTokens: usageMeta.outputTokens,
      totalTokens: usageMeta.totalTokens,
      measurement: usageMeta.measurement,
      model: result.model ?? null,
      provider: result.provider,
      tier: prepared.imageAttachments.length ? "vision" : "study",
      latencyMs: result.latencyMs ?? Date.now() - startedAt,
      fallbackUsed: Boolean(result.fallbackUsed)
    });

    await updateJobStage(supabase, userId, job.id, "Saving result");

    const label = ACTION_LABELS[job.action] || job.action;
    const resultId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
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
    if (reservationId) {
      await reconcileTokenUsage(supabase, {
        requestId: reservationId,
        status: "failed",
        latencyMs: Date.now() - startedAt,
        errorClass: isAIServiceError(error) ? error.code : "generation_failed"
      });
    }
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
