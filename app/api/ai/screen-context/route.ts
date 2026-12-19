import { NextResponse } from "next/server";
import { normalizeAIText, normalizeErrorMessage } from "@/lib/ai/util";
import { describeWorkspaceScreenshot } from "@/lib/ai/providers/openrouter_v2";
import { createClient } from "@/lib/supabase/server";
import { getSiteSettings } from "@/lib/site-settings";
import {
  estimateRequestReservation,
  estimateUsagePayload,
  formatTokenExhaustionResponse,
  reconcileTokenUsage,
  reserveTokenUsage
} from "@/lib/ai/tokens";

const maxScreenshotBase64Length = 4_500_000;

function parseDataUrlImage(value: unknown) {
  const dataUrl = normalizeAIText(value);
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return { mimeType: match[1], imageBase64: match[2] };
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Sign in to use screen-aware chat." }, { status: 401 });
    }

    const siteSettings = await getSiteSettings(supabase);
    if (!siteSettings.featureFlags.imageAnalysis) {
      return NextResponse.json(
        { error: "Image analysis is temporarily disabled.", code: "feature_disabled" },
        { status: 503 }
      );
    }

    const { input } = await req.json();
    const question = normalizeAIText(input?.question);
    const parsedImage = parseDataUrlImage(input?.imageDataUrl);

    if (!question) {
      return NextResponse.json({ error: "No screen-context question was provided." }, { status: 400 });
    }

    if (!parsedImage) {
      return NextResponse.json({ error: "A PNG, JPEG, or WebP data URL screenshot is required." }, { status: 400 });
    }

    if (parsedImage.imageBase64.length > maxScreenshotBase64Length) {
      return NextResponse.json({ error: "The workspace screenshot is too large to analyze." }, { status: 413 });
    }

    const reservation = await reserveTokenUsage(supabase, {
      userId: user.id,
      requestType: "vision",
      feature: "screen_context",
      tier: "vision",
      reservedTokens: estimateRequestReservation({
        promptText: question,
        expectedOutputTokens: 700,
        imageCount: 1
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
      const description = await describeWorkspaceScreenshot({
        question,
        imageBase64: parsedImage.imageBase64,
        mimeType: parsedImage.mimeType
      });

      const est = estimateUsagePayload(question, description);
      await reconcileTokenUsage(supabase, {
        requestId: reservation.requestId,
        status: "completed",
        inputTokens: est.inputTokens + 600,
        outputTokens: est.outputTokens,
        totalTokens: est.totalTokens + 600,
        measurement: "estimated",
        tier: "vision",
        provider: "openrouter_v2",
        latencyMs: Date.now() - startedAt
      });

      return NextResponse.json({ description });
    } catch (error) {
      await reconcileTokenUsage(supabase, {
        requestId: reservation.requestId,
        status: "failed",
        latencyMs: Date.now() - startedAt,
        errorClass: "vision_failed"
      });
      throw error;
    }
  } catch (error) {
    return NextResponse.json(
      { error: normalizeErrorMessage(error, "Unable to describe the current screen.") },
      { status: 400 }
    );
  }
}
