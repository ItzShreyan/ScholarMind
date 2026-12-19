import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isHostOwner } from "@/lib/host";
import { mapSiteSettings } from "@/lib/site-settings";

const featureFlagsSchema = z.object({
  aiChat: z.boolean().optional(),
  studyTools: z.boolean().optional(),
  webSearch: z.boolean().optional(),
  deepResearch: z.boolean().optional(),
  imageAnalysis: z.boolean().optional(),
  uploads: z.boolean().optional(),
  googleAuth: z.boolean().optional(),
  onboarding: z.boolean().optional(),
  announcements: z.boolean().optional(),
  proModel: z.boolean().optional(),
  visionModel: z.boolean().optional(),
  providerFailover: z.boolean().optional()
});

const schema = z
  .object({
    aiDailyLimit: z.number().int().min(1).max(200).optional(),
    aiHourlyLimit: z.number().int().min(0).max(100).optional(),
    chatDailyLimit: z.number().int().min(1).max(200).optional(),
    toolDailyLimit: z.number().int().min(1).max(200).optional(),
    examWeeklyLimit: z.number().int().min(1).max(20).optional(),
    examPracticeWeeklyLimit: z.number().int().min(1).max(20).optional(),
    researchModeLocked: z.boolean().optional(),
    maintenanceMessage: z.string().max(280).optional(),

    bannerEnabled: z.boolean().optional(),
    bannerText: z.string().max(280).optional(),
    bannerType: z.enum(["info", "maintenance", "warning", "success"]).optional(),
    bannerStartsAt: z.string().nullable().optional(),
    bannerEndsAt: z.string().nullable().optional(),
    bannerTimezone: z.string().min(1).max(80).optional(),
    bannerDismissible: z.boolean().optional(),
    bannerAudience: z.enum(["all", "signed_in", "signed_out"]).optional(),
    bumpBannerRevision: z.boolean().optional(),

    tokenDailyAllowance: z.number().int().min(1000).max(5_000_000).optional(),
    tokenMonthlyAllowance: z.number().int().min(1000).max(100_000_000).optional(),
    globalDailyTokenBudget: z.number().int().min(10_000).max(1_000_000_000).optional(),
    globalMonthlyTokenBudget: z.number().int().min(10_000).max(50_000_000_000).optional(),
    maxConcurrentGenerations: z.number().int().min(1).max(10).optional(),
    requestsPerMinute: z.number().int().min(1).max(60).optional(),

    featureFlags: featureFlagsSchema.optional()
  })
  .superRefine((val, ctx) => {
    if (val.bannerStartsAt && Number.isNaN(Date.parse(val.bannerStartsAt))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid banner start timestamp.", path: ["bannerStartsAt"] });
    }
    if (val.bannerEndsAt && Number.isNaN(Date.parse(val.bannerEndsAt))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid banner end timestamp.", path: ["bannerEndsAt"] });
    }
    if (val.bannerStartsAt && val.bannerEndsAt && Date.parse(val.bannerEndsAt) <= Date.parse(val.bannerStartsAt)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "End time must be after start time.", path: ["bannerEndsAt"] });
    }
    if (
      val.tokenDailyAllowance !== undefined &&
      val.tokenMonthlyAllowance !== undefined &&
      val.tokenMonthlyAllowance < val.tokenDailyAllowance
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Monthly token allowance must be at least the daily allowance.",
        path: ["tokenMonthlyAllowance"]
      });
    }
    if (
      val.globalDailyTokenBudget !== undefined &&
      val.globalMonthlyTokenBudget !== undefined &&
      val.globalMonthlyTokenBudget < val.globalDailyTokenBudget
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Global monthly budget must be at least the global daily budget.",
        path: ["globalMonthlyTokenBudget"]
      });
    }
  });

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isHostOwner(user.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data } = await supabase.from("study_site_settings").select("*").eq("id", true).maybeSingle();
  return NextResponse.json({ settings: mapSiteSettings(data as Record<string, unknown> | null) });
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isHostOwner(user.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const body = schema.parse(await req.json());
    const { data: existingRow } = await supabase
      .from("study_site_settings")
      .select("*")
      .eq("id", true)
      .maybeSingle();
    const current = mapSiteSettings(existingRow as Record<string, unknown> | null);

    const nextBannerText = body.bannerText !== undefined ? body.bannerText.trim() : current.bannerText;
    const nextBannerType = body.bannerType ?? current.bannerType;
    const shouldBump =
      body.bumpBannerRevision ||
      nextBannerText !== current.bannerText ||
      nextBannerType !== current.bannerType;
    const nextRevision = shouldBump ? current.bannerRevision + 1 : current.bannerRevision;

    const mergedFlags = { ...current.featureFlags, ...(body.featureFlags ?? {}) };
    const researchModeLocked =
      body.researchModeLocked !== undefined
        ? body.researchModeLocked
        : !mergedFlags.deepResearch;

    const basePayload = {
      id: true,
      ai_daily_limit: body.aiDailyLimit ?? current.aiDailyLimit,
      ai_hourly_limit: body.aiHourlyLimit ?? current.aiHourlyLimit,
      chat_daily_limit: body.chatDailyLimit ?? current.chatDailyLimit,
      tool_daily_limit: body.toolDailyLimit ?? current.toolDailyLimit,
      exam_weekly_limit: body.examWeeklyLimit ?? current.examWeeklyLimit,
      exam_practice_weekly_limit: body.examPracticeWeeklyLimit ?? current.examPracticeWeeklyLimit,
      research_mode_locked: researchModeLocked,
      maintenance_message: body.maintenanceMessage ?? current.maintenanceMessage
    };

    const fullPayload = {
      ...basePayload,
      banner_enabled: body.bannerEnabled ?? current.bannerEnabled,
      banner_text: nextBannerText,
      banner_type: nextBannerType,
      banner_starts_at: body.bannerStartsAt === undefined ? current.bannerStartsAt : body.bannerStartsAt,
      banner_ends_at: body.bannerEndsAt === undefined ? current.bannerEndsAt : body.bannerEndsAt,
      banner_timezone: body.bannerTimezone ?? current.bannerTimezone,
      banner_dismissible: body.bannerDismissible ?? current.bannerDismissible,
      banner_audience: body.bannerAudience ?? current.bannerAudience,
      banner_revision: nextRevision,
      token_daily_allowance: body.tokenDailyAllowance ?? current.tokenDailyAllowance,
      token_monthly_allowance: body.tokenMonthlyAllowance ?? current.tokenMonthlyAllowance,
      global_daily_token_budget: body.globalDailyTokenBudget ?? current.globalDailyTokenBudget,
      global_monthly_token_budget: body.globalMonthlyTokenBudget ?? current.globalMonthlyTokenBudget,
      max_concurrent_generations: body.maxConcurrentGenerations ?? current.maxConcurrentGenerations,
      requests_per_minute: body.requestsPerMinute ?? current.requestsPerMinute,
      feature_flags: mergedFlags
    };

    let result = await supabase
      .from("study_site_settings")
      .upsert(fullPayload, { onConflict: "id" })
      .select("*")
      .single();

    if (result.error && /column .* does not exist|schema cache/i.test(result.error.message)) {
      result = await supabase
        .from("study_site_settings")
        .upsert(basePayload, { onConflict: "id" })
        .select("*")
        .single();
    }

    if (result.error) throw result.error;

    try {
      revalidateTag("site-settings");
      revalidatePath("/", "layout");
    } catch {
      // Ignore outside request context.
    }

    return NextResponse.json({ settings: mapSiteSettings(result.data as Record<string, unknown>) });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Unable to save settings." },
      { status: 400 }
    );
  }
}
