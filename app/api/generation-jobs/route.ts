import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  createGenerationJob,
  listGenerationJobs
} from "@/lib/generation-jobs/jobs";
import { scheduleGenerationJob } from "@/lib/generation-jobs/worker";

export const runtime = "nodejs";

const ACTIONS = [
  "summary",
  "flashcards",
  "quiz",
  "notes",
  "exam",
  "insights",
  "hard_mode",
  "study_plan",
  "concepts"
] as const;

const postSchema = z.object({
  sessionId: z.string().uuid(),
  action: z.enum(ACTIONS),
  focus: z.string().max(600).optional(),
  count: z.number().int().min(1).max(40).optional(),
  difficulty: z.enum(["foundation", "exam"]).optional(),
  examMode: z.enum(["full", "practice"]).optional(),
  idempotencyKey: z.string().min(8).max(120)
});

export async function GET(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to view generation jobs." }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("sessionId");
    if (!sessionId) return NextResponse.json({ error: "Missing sessionId parameter." }, { status: 400 });

    const jobs = await listGenerationJobs(supabase, user.id, sessionId);
    return NextResponse.json({ jobs });
  } catch (error) {
    console.error("generation_jobs_list_failed", {
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    return NextResponse.json({ error: "Unable to load generation jobs right now." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to generate study tools." }, { status: 401 });

    const body = postSchema.parse(await req.json());

    const { data: session, error: sessionError } = await supabase
      .from("study_sessions")
      .select("id")
      .eq("id", body.sessionId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return NextResponse.json({ error: "You can only generate inside your own studio." }, { status: 403 });

    const { job, created } = await createGenerationJob({
      supabase,
      userId: user.id,
      sessionId: body.sessionId,
      action: body.action,
      input: {
        focus: body.focus,
        count: body.count,
        difficulty: body.difficulty,
        examMode: body.examMode
      },
      idempotencyKey: body.idempotencyKey
    });

    // Start the work server-side, independent of whether the browser stays
    // open. The response returns immediately; the job row carries progress.
    if (created) {
      scheduleGenerationJob({ supabase, userId: user.id, jobId: job.id, fromStatuses: ["queued"] });
    }

    return NextResponse.json({ job, created }, { status: created ? 201 : 200 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "That generation request was not valid." }, { status: 400 });
    }
    console.error("generation_jobs_create_failed", {
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    const missing = error instanceof Error && /study_generation_jobs/.test(error.message);
    return NextResponse.json(
      {
        error: missing
          ? "Generation jobs are not set up yet. Run the study_generation_jobs migration."
          : "Unable to start that generation right now."
      },
      { status: missing ? 503 : 500 }
    );
  }
}
