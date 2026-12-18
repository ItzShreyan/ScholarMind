/**
 * Client-side learning activity recorder.
 *
 * Fire-and-forget on purpose: the study action (checking an answer, flipping a
 * card, finishing a focus block) has already happened in the UI, so a failed
 * analytics write must never surface an error or block anything. The request
 * is small, JSON-only, and uses `keepalive` so it survives a page change.
 */

import type { LearningActivityMetadata, LearningActivityType } from "@/lib/learning/types";

type RecordOptions = {
  sessionId?: string | null;
  metadata?: LearningActivityMetadata;
};

export function recordLearningActivity(activityType: LearningActivityType, options: RecordOptions = {}): void {
  if (typeof window === "undefined") return;

  try {
    const body = JSON.stringify({
      activityType,
      sessionId: options.sessionId ?? null,
      metadata: options.metadata ?? {}
    });

    void fetch("/api/learning-activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "same-origin"
    }).catch(() => {
      // Recording is best-effort; the learning action itself already happened.
    });
  } catch {
    // Never let analytics break an interaction.
  }
}
