import { NextResponse } from "next/server";
import { z } from "zod";
import { generateWithFallback } from "@/lib/ai/fallback";
import { isAIServiceError } from "@/lib/ai/errors";
import { getSiteSettings } from "@/lib/site-settings";
import { createClient } from "@/lib/supabase/server";
import { normalizeErrorMessage } from "@/lib/ai/util";
import { prepareStudioSources } from "@/lib/ai/prepared-sources";
import {
  estimateRequestReservation,
  estimateUsagePayload,
  formatTokenExhaustionResponse,
  reconcileTokenUsage,
  reserveTokenUsage
} from "@/lib/ai/tokens";

export const runtime = "nodejs";
export const maxDuration = 45;

const schema = z.object({
  action: z.enum([
    "summary",
    "flashcards",
    "quiz",
    "chat",
    "notes",
    "exam",
    "concepts",
    "hard_mode",
    "study_plan",
    "insights"
  ]),
  prompt: z.string().min(2),
  context: z.string().optional(),
  examMode: z.enum(["full", "practice"]).optional(),
  sessionId: z.preprocess(
    (value) => (typeof value === "string" && value.trim() ? value : undefined),
    z.string().optional()
  )
});

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const body = schema.parse(await req.json());
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Sign in to use study tools." }, { status: 401 });
    }

    const siteSettings = await getSiteSettings(supabase);
    if (!siteSettings.featureFlags.studyTools && body.action !== "chat") {
      return NextResponse.json(
        { error: "Study tool generation is temporarily paused by the site owner.", code: "feature_disabled" },
        { status: 503 }
      );
    }

    // Resolve actual owned files server-side so stale client context can never
    // produce "I do not have your notes" when sources exist in the Studio.
    const prepared = await prepareStudioSources({
      supabase,
      userId: user.id,
      sessionId: body.sessionId,
      query: body.prompt,
      includeImages: siteSettings.featureFlags.imageAnalysis,
      maxCharacters: body.action === "notes" ? 20000 : body.action === "exam" ? 14000 : 10000,
      maxChunks: body.action === "notes" ? 18 : 14
    });

    const mergedContext = prepared.contextText || (body.context?.trim() ?? "");

    const expectedOutput =
      body.action === "notes" || (body.action === "exam" && body.examMode !== "practice")
        ? 2800
        : body.action === "quiz" || body.action === "flashcards"
          ? 1200
          : 900;

    const reservation = await reserveTokenUsage(supabase, {
      userId: user.id,
      requestType: body.action === "chat" ? "chat" : "tool",
      feature: body.action,
      tier: prepared.imageAttachments.length ? "vision" : "study",
      reservedTokens: estimateRequestReservation({
        promptText: body.prompt,
        contextText: mergedContext,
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
      return NextResponse.json(formatTokenExhaustionResponse(reservation), { status: 429 });
    }

    try {
      const result = await generateWithFallback({
        action: body.action,
        prompt: body.prompt,
        context: mergedContext,
        examMode: body.examMode,
        imageAttachments: prepared.imageAttachments
      });

      const text = typeof result.text === "string" ? result.text : JSON.stringify(result.text || "");
      const usageMeta =
        result.usage ?? estimateUsagePayload(`${body.prompt}\n${mergedContext}`, text);

      await reconcileTokenUsage(supabase, {
        requestId: reservation.requestId,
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

      try {
        await supabase.from("study_site_events").insert({
          visitor_key: user.id,
          user_id: user.id,
          event_type: "feature_use",
          page: body.sessionId ? `/dashboard/workspace/${body.sessionId}` : "/dashboard",
          feature: body.action,
          metadata: {
            sessionId: body.sessionId ?? null,
            examMode: body.examMode ?? null,
            sourceCount: prepared.readyCount,
            imageCount: prepared.imageAttachments.length
          }
        });
      } catch {
        // Non-blocking telemetry.
      }

      return NextResponse.json({
        text,
        provider: result.provider,
        model: result.model ?? null,
        tokenUsage: usageMeta,
        usage: {
          usedToday: reservation.usedToday,
          usedMonth: reservation.usedMonth,
          dailyAllowance: reservation.dailyAllowance,
          monthlyAllowance: reservation.monthlyAllowance,
          resetAt: reservation.resetAt
        },
        sources: {
          readyCount: prepared.readyCount,
          failedCount: prepared.failedCount,
          totalCount: prepared.totalCount,
          warnings: prepared.warnings
        }
      });
    } catch (error) {
      await reconcileTokenUsage(supabase, {
        requestId: reservation.requestId,
        status: "failed",
        latencyMs: Date.now() - startedAt,
        errorClass: isAIServiceError(error) ? error.code : "generation_failed"
      });

      if (isAIServiceError(error)) {
        return NextResponse.json(
          { error: error.message, code: error.code },
          { status: error.httpStatus }
        );
      }

      return NextResponse.json(
        { error: normalizeErrorMessage(error, "Unable to generate that study tool right now.") },
        { status: 500 }
      );
    }
  } catch (error) {
    return NextResponse.json(
      { error: normalizeErrorMessage(error, "Invalid study tool request.") },
      { status: 400 }
    );
  }
}
