import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_JOB_ATTEMPTS,
  cancelGenerationJob,
  failGenerationJob,
  getGenerationJob,
  isStaleJob,
  requeueGenerationJob
} from "@/lib/generation-jobs/jobs";
import { scheduleGenerationJob } from "@/lib/generation-jobs/worker";

export const runtime = "nodejs";
export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

/**
 * Poll one job.
 *
 * The response returns immediately with the current row. If the job is still
 * `queued` — or was abandoned by a worker that ran out of time and is now
 * stale — it is re-scheduled server-side (`after()`), so work advances without
 * this poll connection staying open. The claim inside the scheduler is
 * conditional, so several polls can never run the same job twice.
 */
export async function GET(_req: Request, { params }: Params) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to view this job." }, { status: 401 });

    const { id } = await params;
    let job = await getGenerationJob(supabase, user.id, id);
    if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });

    const shouldRun = job.status === "queued" || isStaleJob(job);
    if (shouldRun) {
      if (job.attempts >= MAX_JOB_ATTEMPTS) {
        await failGenerationJob(
          supabase,
          user.id,
          id,
          "stalled",
          "This generation stopped before it finished. Your sources are safe — try again."
        );
        job = await getGenerationJob(supabase, user.id, id);
      } else {
        scheduleGenerationJob({
          supabase,
          userId: user.id,
          jobId: id,
          fromStatuses: job.status === "running" ? ["running"] : ["queued"]
        });
      }
    }

    return NextResponse.json({ job });
  } catch (error) {
    console.error("generation_job_get_failed", {
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    return NextResponse.json({ error: "Unable to check that job right now." }, { status: 500 });
  }
}

/** Cancel or retry a job. Retry puts a failed job back to `queued`. */
export async function PATCH(req: Request, { params }: Params) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to change this job." }, { status: 401 });

    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as { op?: string };

    if (body.op === "cancel") {
      const job = await cancelGenerationJob(supabase, user.id, id);
      if (!job) return NextResponse.json({ error: "Job not found or already finished." }, { status: 404 });
      return NextResponse.json({ job });
    }

    if (body.op === "retry") {
      const job = await requeueGenerationJob(supabase, user.id, id);
      if (!job) return NextResponse.json({ error: "Only failed jobs can be retried." }, { status: 409 });
      // Start the retry server-side right away.
      scheduleGenerationJob({ supabase, userId: user.id, jobId: id, fromStatuses: ["queued"] });
      return NextResponse.json({ job });
    }

    return NextResponse.json({ error: "Unknown operation." }, { status: 400 });
  } catch (error) {
    console.error("generation_job_patch_failed", {
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    return NextResponse.json({ error: "Unable to update that job right now." }, { status: 500 });
  }
}
