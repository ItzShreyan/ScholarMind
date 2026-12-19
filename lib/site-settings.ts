import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import {
  defaultChatDailyLimit,
  defaultExamGeneratorWeeklyLimit,
  defaultExamPracticeWeeklyLimit,
  defaultFreePreviewDailyLimit,
  defaultFreePreviewHourlyLimit,
  defaultToolDailyLimit
} from "@/lib/ai/preview";
import {
  DEFAULT_DAILY_ALLOWANCE,
  DEFAULT_GLOBAL_DAILY_BUDGET,
  DEFAULT_GLOBAL_MONTHLY_BUDGET,
  DEFAULT_MONTHLY_ALLOWANCE,
  DEFAULT_REQUESTS_PER_MINUTE
} from "@/lib/ai/tokens";

type AppSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type BannerType = "info" | "maintenance" | "warning" | "success";
export type BannerAudience = "all" | "signed_in" | "signed_out";

export type FeatureFlags = {
  aiChat: boolean;
  studyTools: boolean;
  webSearch: boolean;
  deepResearch: boolean;
  imageAnalysis: boolean;
  uploads: boolean;
  googleAuth: boolean;
  onboarding: boolean;
  announcements: boolean;
  proModel: boolean;
  visionModel: boolean;
  providerFailover: boolean;
};

export const defaultFeatureFlags: FeatureFlags = {
  aiChat: true,
  studyTools: true,
  webSearch: true,
  deepResearch: true,
  imageAnalysis: true,
  uploads: true,
  googleAuth: true,
  onboarding: true,
  announcements: true,
  proModel: true,
  visionModel: true,
  providerFailover: true
};

export type PublicBanner = {
  text: string;
  type: BannerType;
  dismissible: boolean;
  audience: BannerAudience;
  revision: number;
  endsAt: string | null;
};

export type SiteSettings = {
  // Legacy request-count limits (kept internally for backwards compat)
  aiDailyLimit: number;
  aiHourlyLimit: number;
  chatDailyLimit: number;
  toolDailyLimit: number;
  examWeeklyLimit: number;
  examPracticeWeeklyLimit: number;
  researchModeLocked: boolean;
  maintenanceMessage: string;

  // Announcement & maintenance banner controls
  bannerEnabled: boolean;
  bannerText: string;
  bannerType: BannerType;
  bannerStartsAt: string | null;
  bannerEndsAt: string | null;
  bannerTimezone: string;
  bannerDismissible: boolean;
  bannerAudience: BannerAudience;
  bannerRevision: number;

  // Token-based AI allowances & global safety budgets
  tokenDailyAllowance: number;
  tokenMonthlyAllowance: number;
  globalDailyTokenBudget: number;
  globalMonthlyTokenBudget: number;
  maxConcurrentGenerations: number;
  requestsPerMinute: number;

  // Server-enforced feature switches
  featureFlags: FeatureFlags;
};

export const defaultSiteSettings: SiteSettings = {
  aiDailyLimit: defaultFreePreviewDailyLimit,
  aiHourlyLimit: defaultFreePreviewHourlyLimit,
  chatDailyLimit: defaultChatDailyLimit,
  toolDailyLimit: defaultToolDailyLimit,
  examWeeklyLimit: defaultExamGeneratorWeeklyLimit,
  examPracticeWeeklyLimit: defaultExamPracticeWeeklyLimit,
  researchModeLocked: false,
  maintenanceMessage: "",

  bannerEnabled: false,
  bannerText: "",
  bannerType: "info",
  bannerStartsAt: null,
  bannerEndsAt: null,
  bannerTimezone: "Europe/London",
  bannerDismissible: true,
  bannerAudience: "all",
  bannerRevision: 1,

  tokenDailyAllowance: DEFAULT_DAILY_ALLOWANCE,
  tokenMonthlyAllowance: DEFAULT_MONTHLY_ALLOWANCE,
  globalDailyTokenBudget: DEFAULT_GLOBAL_DAILY_BUDGET,
  globalMonthlyTokenBudget: DEFAULT_GLOBAL_MONTHLY_BUDGET,
  maxConcurrentGenerations: 2,
  requestsPerMinute: DEFAULT_REQUESTS_PER_MINUTE,

  featureFlags: { ...defaultFeatureFlags }
};

export function normalizeFeatureFlags(raw?: unknown): FeatureFlags {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof FeatureFlags, unknown>>;
  const result: FeatureFlags = { ...defaultFeatureFlags };
  (Object.keys(defaultFeatureFlags) as Array<keyof FeatureFlags>).forEach((key) => {
    if (typeof input[key] === "boolean") {
      result[key] = input[key] as boolean;
    }
  });
  return result;
}

export function isBannerActiveAt(settings: Pick<
  SiteSettings,
  "bannerEnabled" | "bannerText" | "bannerStartsAt" | "bannerEndsAt" | "featureFlags"
>, nowMs = Date.now()): boolean {
  if (!settings.featureFlags.announcements) return false;
  if (!settings.bannerEnabled) return false;
  if (!settings.bannerText || !settings.bannerText.trim()) return false;
  if (settings.bannerStartsAt) {
    const starts = Date.parse(settings.bannerStartsAt);
    if (Number.isFinite(starts) && starts > nowMs) return false;
  }
  if (settings.bannerEndsAt) {
    const ends = Date.parse(settings.bannerEndsAt);
    if (Number.isFinite(ends) && ends <= nowMs) return false;
  }
  return true;
}

export function activeBannerFromSettings(settings: SiteSettings, nowMs = Date.now()): PublicBanner | null {
  if (!isBannerActiveAt(settings, nowMs)) return null;
  return {
    text: settings.bannerText.trim(),
    type: settings.bannerType,
    dismissible: settings.bannerDismissible,
    audience: settings.bannerAudience,
    revision: settings.bannerRevision,
    endsAt: settings.bannerEndsAt
  };
}

export function mapSiteSettings(row?: Record<string, unknown> | null): SiteSettings {
  const r = row ?? {};
  const bannerType =
    r.banner_type === "maintenance" ||
    r.banner_type === "warning" ||
    r.banner_type === "success" ||
    r.banner_type === "info"
      ? r.banner_type
      : defaultSiteSettings.bannerType;
  const bannerAudience =
    r.banner_audience === "signed_in" || r.banner_audience === "signed_out" || r.banner_audience === "all"
      ? r.banner_audience
      : defaultSiteSettings.bannerAudience;

  const featureFlags = normalizeFeatureFlags(r.feature_flags);
  if (r.research_mode_locked === true && typeof (r.feature_flags as Record<string, unknown> | undefined)?.deepResearch !== "boolean") {
    featureFlags.deepResearch = false;
  }

  return {
    aiDailyLimit: Math.max(1, Number(r.ai_daily_limit ?? defaultSiteSettings.aiDailyLimit) || defaultSiteSettings.aiDailyLimit),
    aiHourlyLimit: Math.max(0, Number(r.ai_hourly_limit ?? defaultSiteSettings.aiHourlyLimit) || 0),
    chatDailyLimit: Math.max(1, Number(r.chat_daily_limit ?? defaultSiteSettings.chatDailyLimit) || defaultSiteSettings.chatDailyLimit),
    toolDailyLimit: Math.max(1, Number(r.tool_daily_limit ?? defaultSiteSettings.toolDailyLimit) || defaultSiteSettings.toolDailyLimit),
    examWeeklyLimit: Math.max(1, Number(r.exam_weekly_limit ?? defaultSiteSettings.examWeeklyLimit) || defaultSiteSettings.examWeeklyLimit),
    examPracticeWeeklyLimit: Math.max(
      1,
      Number(r.exam_practice_weekly_limit ?? defaultSiteSettings.examPracticeWeeklyLimit) ||
        defaultSiteSettings.examPracticeWeeklyLimit
    ),
    researchModeLocked: Boolean(r.research_mode_locked ?? defaultSiteSettings.researchModeLocked),
    maintenanceMessage: typeof r.maintenance_message === "string" ? r.maintenance_message : "",

    bannerEnabled: Boolean(r.banner_enabled ?? false),
    bannerText: typeof r.banner_text === "string" ? r.banner_text : "",
    bannerType,
    bannerStartsAt: typeof r.banner_starts_at === "string" ? r.banner_starts_at : null,
    bannerEndsAt: typeof r.banner_ends_at === "string" ? r.banner_ends_at : null,
    bannerTimezone: typeof r.banner_timezone === "string" && r.banner_timezone.trim() ? r.banner_timezone : "Europe/London",
    bannerDismissible: typeof r.banner_dismissible === "boolean" ? r.banner_dismissible : true,
    bannerAudience,
    bannerRevision: Math.max(1, Number(r.banner_revision ?? 1) || 1),

    tokenDailyAllowance: Math.max(1000, Number(r.token_daily_allowance ?? DEFAULT_DAILY_ALLOWANCE) || DEFAULT_DAILY_ALLOWANCE),
    tokenMonthlyAllowance: Math.max(1000, Number(r.token_monthly_allowance ?? DEFAULT_MONTHLY_ALLOWANCE) || DEFAULT_MONTHLY_ALLOWANCE),
    globalDailyTokenBudget: Math.max(10000, Number(r.global_daily_token_budget ?? DEFAULT_GLOBAL_DAILY_BUDGET) || DEFAULT_GLOBAL_DAILY_BUDGET),
    globalMonthlyTokenBudget: Math.max(10000, Number(r.global_monthly_token_budget ?? DEFAULT_GLOBAL_MONTHLY_BUDGET) || DEFAULT_GLOBAL_MONTHLY_BUDGET),
    maxConcurrentGenerations: Math.max(1, Math.min(10, Number(r.max_concurrent_generations ?? 2) || 2)),
    requestsPerMinute: Math.max(1, Math.min(60, Number(r.requests_per_minute ?? DEFAULT_REQUESTS_PER_MINUTE) || DEFAULT_REQUESTS_PER_MINUTE)),

    featureFlags
  };
}

export async function getSiteSettings(existingClient?: AppSupabaseClient): Promise<SiteSettings> {
  const supabase = existingClient ?? (await createClient());

  try {
    const { data } = await supabase.from("study_site_settings").select("*").eq("id", true).maybeSingle();
    return mapSiteSettings(data as Record<string, unknown> | null);
  } catch {
    return defaultSiteSettings;
  }
}

export const getCachedPublicBanner = unstable_cache(
  async (): Promise<PublicBanner | null> => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return null;

    try {
      const supabase = createSupabaseClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      // Prefer SECURITY DEFINER public RPC so RLS hardening never hides an
      // intentional announcement from signed-out visitors on /auth.
      const rpcRes = await supabase.rpc("get_public_site_config");
      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === "object") {
        const cfg = rpcRes.data as { banner?: PublicBanner | null; features?: Record<string, unknown> };
        const flags = normalizeFeatureFlags(cfg.features);
        if (!flags.announcements) return null;
        if (!cfg.banner || !cfg.banner.text?.trim()) return null;
        return cfg.banner;
      }

      // Fallback when migration_final_upgrade.sql hasn't been applied yet:
      // only show explicit banner_enabled rows, NEVER expose legacy $0 budget text.
      const { data } = await supabase.from("study_site_settings").select("*").eq("id", true).maybeSingle();
      if (!data) return null;
      return activeBannerFromSettings(mapSiteSettings(data as Record<string, unknown>));
    } catch {
      return null;
    }
  },
  ["scholarmind-public-banner"],
  { revalidate: 30, tags: ["site-settings"] }
);

export const getCachedSiteSettings = unstable_cache(
  async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return defaultSiteSettings;

    try {
      const supabase = createSupabaseClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      const { data } = await supabase.from("study_site_settings").select("*").eq("id", true).maybeSingle();
      return mapSiteSettings(data as Record<string, unknown> | null);
    } catch {
      return defaultSiteSettings;
    }
  },
  ["scholarmind-site-settings"],
  { revalidate: 30, tags: ["site-settings"] }
);
