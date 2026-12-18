import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { LEARNING_ACTIVITY_TYPES } from "@/lib/learning/types";

export const runtime = "nodejs";

/**
 * POST /api/learning-activity
 *
 * Records one genuine learning action for the signed-in student.
 *
 * Security model:
 *   - the caller must have a verified Supabase session
 *   - `user_id` is taken from that session, never from the request body
 *   - `session_id`, when given, must belong to the same user
 *   - `metadata` is rebuilt from an allow-list, so no private prompt, document
 *     text, answer content or credential can ever be written to the log
 */

const metadataSchema = z.object({
  correct: z.boolean().optional(),
  minutes: z.number().finite().min(1).max(600).optional(),
  action: z.string().trim().max(40).optional()
});

const bodySchema = z.object({
  activityType: z.enum(LEARNING_ACTIVITY_TYPES),
  sessionId: z.string().uuid().nullable().optional(),
  metadata: metadataSchema.optional()
});

function sanitizeMetadata(
  activityType: (typeof LEARNING_ACTIVITY_TYPES)[number],
  metadata: z.infer<typeof metadataSchema> | undefined
): Record<string, unknown> {
  if (!metadata) return {};

  if (activityType === "quiz_answer_checked") {
    return typeof metadata.correct === "boolean" ? { correct: metadata.correct } : {};
  }

  if (activityType === "focus_session_completed") {
    return typeof metadata.minutes === "number" ? { minutes: Math.round(metadata.minutes) } : {};
  }

  return metadata.action ? { action: metadata.action } : {};
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = bodySchema.parse(await req.json());

    let sessionId: string | null = body.sessionId ?? null;
    if (sessionId) {
      const { data: owned } = await supabase
        .from("study_sessions")
        .select("id")
        .eq("id", sessionId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!owned) {
        return NextResponse.json({ error: "That studio does not belong to you." }, { status: 403 });
      }
    } else {
      sessionId = null;
    }

    const { error } = await supabase.from("study_learning_activity").insert({
      user_id: user.id,
      session_id: sessionId,
      activity_type: body.activityType,
      metadata: sanitizeMetadata(body.activityType, body.metadata)
    });

    if (error) {
      // Missing migration: the client cannot do anything about it, and the
      // study action itself already succeeded. Say so plainly without a 500.
      if (/study_learning_activity/i.test(error.message || "")) {
        return NextResponse.json({ recorded: false, reason: "activity_log_unavailable" }, { status: 202 });
      }
      throw error;
    }

    return NextResponse.json({ recorded: true }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to record that activity.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
