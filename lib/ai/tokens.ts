/**
 * Token-based AI usage estimation, reservation, reconciliation, and summary.
 *
 * Uses Supabase SECURITY DEFINER RPCs (`reserve_ai_tokens`, `reconcile_ai_tokens`,
 * `get_my_ai_usage_summary`) when `migration_token_usage.sql` is applied, so
 * concurrent requests cannot bypass daily/monthly user allowances or global
 * site token budgets.
 *
 * When the RPC is not yet installed (e.g. a fresh local database before running
 * SQL migrations), it degrades gracefully to an in-memory per-process ledger
 * with the exact same interface and honest `measurement` tagging.
 */

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type TokenMeasurement = "verified" | "estimated";
export type TokenRequestType = "chat" | "tool" | "vision" | "research";
export type TokenTier = "flash" | "pro" | "vision" | "study";
export type TokenStatus = "reserved" | "completed" | "failed" | "cancelled";

export type TokenUsagePayload = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  measurement: TokenMeasurement;
};

export type ReserveTokenResult = {
  allowed: boolean;
  reason:
    | "ok"
    | "unauthorized"
    | "rate_limit"
    | "user_daily_exhausted"
    | "user_monthly_exhausted"
    | "global_budget_exhausted";
  requestId: string;
  reservedTokens: number;
  usedToday: number;
  usedMonth: number;
  dailyAllowance: number;
  monthlyAllowance: number;
  resetAt: string;
};

export type StudentUsageSummary = {
  usedToday: number;
  usedWeek: number;
  usedMonth: number;
  dailyAllowance: number;
  monthlyAllowance: number;
  remainingToday: number;
  remainingMonth: number;
  nextDailyResetAt: string;
  nextMonthlyResetAt: string;
  byType: Record<string, number>;
  byTier: Record<string, number>;
  dailyHistory: Array<{ day: string; tokens: number }>;
  recent: Array<{
    id: string;
    requestType: string;
    feature: string;
    tier: string;
    model: string | null;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    measurement: TokenMeasurement;
    status: string;
    createdAt: string;
  }>;
};

export const DEFAULT_DAILY_ALLOWANCE = Math.max(
  1000,
  Number(process.env.AI_TOKEN_DAILY_ALLOWANCE ?? 60_000) || 60_000
);
export const DEFAULT_MONTHLY_ALLOWANCE = Math.max(
  DEFAULT_DAILY_ALLOWANCE,
  Number(process.env.AI_TOKEN_MONTHLY_ALLOWANCE ?? 1_000_000) || 1_000_000
);
export const DEFAULT_GLOBAL_DAILY_BUDGET = Math.max(
  10_000,
  Number(process.env.AI_GLOBAL_DAILY_TOKEN_BUDGET ?? 600_000) || 600_000
);
export const DEFAULT_GLOBAL_MONTHLY_BUDGET = Math.max(
  DEFAULT_GLOBAL_DAILY_BUDGET,
  Number(process.env.AI_GLOBAL_MONTHLY_TOKEN_BUDGET ?? 15_000_000) || 15_000_000
);
export const DEFAULT_REQUESTS_PER_MINUTE = Math.max(
  1,
  Number(process.env.AI_REQUESTS_PER_MINUTE ?? 6) || 6
);

/** Conservative token estimate (~4 characters per token) — always marked "estimated". */
export function estimateTokensFromText(text: string): number {
  const cleaned = (text || "").trim();
  if (!cleaned) return 0;
  return Math.max(1, Math.ceil(cleaned.length / 4));
}

export function estimateRequestReservation({
  promptText,
  contextText = "",
  expectedOutputTokens = 1200,
  imageCount = 0
}: {
  promptText: string;
  contextText?: string;
  expectedOutputTokens?: number;
  imageCount?: number;
}): number {
  const inputEstimate =
    estimateTokensFromText(promptText) +
    estimateTokensFromText(contextText) +
    imageCount * 600 +
    150;
  return Math.min(100_000, Math.max(200, inputEstimate + expectedOutputTokens));
}

export function estimateUsagePayload(inputText: string, outputText: string): TokenUsagePayload {
  const inputTokens = estimateTokensFromText(inputText);
  const outputTokens = estimateTokensFromText(outputText);
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    measurement: "estimated"
  };
}

/* -------------------------------------------------------------------------
 * In-memory fallback ledger (used only if migration_token_usage.sql hasn't
 * been applied yet, and directly exercised by unit tests).
 * ------------------------------------------------------------------------- */
type MemRow = {
  id: string;
  userId: string;
  requestId: string;
  requestType: TokenRequestType;
  feature: string;
  tier: TokenTier;
  model: string | null;
  provider: string | null;
  status: TokenStatus;
  reservedTokens: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  measurement: TokenMeasurement;
  createdAt: number;
};

const memLedger = new Map<string, MemRow>();

export function _resetMemoryTokenLedger() {
  memLedger.clear();
}

function utcDayStart(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function utcMonthStart(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

function utcNextDayIso(nowMs: number): string {
  return new Date(utcDayStart(nowMs) + 86_400_000).toISOString();
}

function utcNextMonthIso(nowMs: number): string {
  const d = new Date(nowMs);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
}

export function reserveTokensInMemory({
  userId,
  requestId = `tok-${randomUUID()}`,
  requestType,
  feature,
  tier,
  reservedTokens,
  dailyAllowance = DEFAULT_DAILY_ALLOWANCE,
  monthlyAllowance = DEFAULT_MONTHLY_ALLOWANCE,
  globalDailyBudget = DEFAULT_GLOBAL_DAILY_BUDGET,
  globalMonthlyBudget = DEFAULT_GLOBAL_MONTHLY_BUDGET,
  requestsPerMinute = DEFAULT_REQUESTS_PER_MINUTE,
  nowMs = Date.now()
}: {
  userId: string;
  requestId?: string;
  requestType: TokenRequestType;
  feature: string;
  tier: TokenTier;
  reservedTokens: number;
  dailyAllowance?: number;
  monthlyAllowance?: number;
  globalDailyBudget?: number;
  globalMonthlyBudget?: number;
  requestsPerMinute?: number;
  nowMs?: number;
}): ReserveTokenResult {
  const dayStart = utcDayStart(nowMs);
  const monthStart = utcMonthStart(nowMs);
  const minuteAgo = nowMs - 60_000;
  const staleBefore = nowMs - 15 * 60_000;

  let userDay = 0;
  let userMonth = 0;
  let globalDay = 0;
  let globalMonth = 0;
  let recentRpm = 0;

  for (const row of memLedger.values()) {
    if (row.status === "reserved" && row.createdAt < staleBefore) {
      row.status = "failed";
      row.reservedTokens = 0;
      continue;
    }
    if (row.status === "failed" || row.createdAt < monthStart) continue;
    const charged = row.status === "reserved" ? row.reservedTokens : row.totalTokens;
    globalMonth += charged;
    if (row.createdAt >= dayStart) globalDay += charged;
    if (row.userId === userId) {
      userMonth += charged;
      if (row.createdAt >= dayStart) userDay += charged;
      if (row.createdAt >= minuteAgo) recentRpm += 1;
    }
  }

  if (recentRpm >= requestsPerMinute) {
    return {
      allowed: false,
      reason: "rate_limit",
      requestId,
      reservedTokens: 0,
      usedToday: userDay,
      usedMonth: userMonth,
      dailyAllowance,
      monthlyAllowance,
      resetAt: new Date(nowMs + 60_000).toISOString()
    };
  }

  const reserve = Math.max(100, Math.min(100_000, Math.round(reservedTokens)));

  if (userDay + reserve > dailyAllowance) {
    return {
      allowed: false,
      reason: "user_daily_exhausted",
      requestId,
      reservedTokens: 0,
      usedToday: userDay,
      usedMonth: userMonth,
      dailyAllowance,
      monthlyAllowance,
      resetAt: utcNextDayIso(nowMs)
    };
  }

  if (userMonth + reserve > monthlyAllowance) {
    return {
      allowed: false,
      reason: "user_monthly_exhausted",
      requestId,
      reservedTokens: 0,
      usedToday: userDay,
      usedMonth: userMonth,
      dailyAllowance,
      monthlyAllowance,
      resetAt: utcNextMonthIso(nowMs)
    };
  }

  if (globalDay + reserve > globalDailyBudget || globalMonth + reserve > globalMonthlyBudget) {
    return {
      allowed: false,
      reason: "global_budget_exhausted",
      requestId,
      reservedTokens: 0,
      usedToday: userDay,
      usedMonth: userMonth,
      dailyAllowance,
      monthlyAllowance,
      resetAt:
        globalDay + reserve > globalDailyBudget ? utcNextDayIso(nowMs) : utcNextMonthIso(nowMs)
    };
  }

  memLedger.set(requestId, {
    id: requestId,
    userId,
    requestId,
    requestType,
    feature,
    tier,
    model: null,
    provider: null,
    status: "reserved",
    reservedTokens: reserve,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    measurement: "estimated",
    createdAt: nowMs
  });

  return {
    allowed: true,
    reason: "ok",
    requestId,
    reservedTokens: reserve,
    usedToday: userDay + reserve,
    usedMonth: userMonth + reserve,
    dailyAllowance,
    monthlyAllowance,
    resetAt: utcNextDayIso(nowMs)
  };
}

export function reconcileTokensInMemory({
  requestId,
  status,
  inputTokens = 0,
  outputTokens = 0,
  totalTokens = 0,
  measurement = "estimated",
  model = null,
  provider = null,
  tier
}: {
  requestId: string;
  status: "completed" | "failed" | "cancelled";
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  measurement?: TokenMeasurement;
  model?: string | null;
  provider?: string | null;
  tier?: TokenTier;
}) {
  const row = memLedger.get(requestId);
  if (!row) return;
  row.status = status;
  row.reservedTokens = 0;
  if (status === "failed") {
    row.inputTokens = 0;
    row.outputTokens = 0;
    row.totalTokens = 0;
  } else {
    row.inputTokens = Math.max(0, Math.round(inputTokens));
    row.outputTokens = Math.max(0, Math.round(outputTokens));
    row.totalTokens = Math.max(row.inputTokens + row.outputTokens, Math.round(totalTokens));
  }
  row.measurement = measurement;
  if (model) row.model = model;
  if (provider) row.provider = provider;
  if (tier) row.tier = tier;
}

export function getMemoryUsageSummary(
  userId: string,
  dailyAllowance = DEFAULT_DAILY_ALLOWANCE,
  monthlyAllowance = DEFAULT_MONTHLY_ALLOWANCE,
  nowMs = Date.now()
): StudentUsageSummary {
  const dayStart = utcDayStart(nowMs);
  const weekStart = dayStart - 6 * 86_400_000;
  const monthStart = utcMonthStart(nowMs);
  let usedToday = 0;
  let usedWeek = 0;
  let usedMonth = 0;
  const byType: Record<string, number> = {};
  const byTier: Record<string, number> = {};
  const dayBuckets = new Map<string, number>();

  for (let i = 13; i >= 0; i -= 1) {
    const key = new Date(dayStart - i * 86_400_000).toISOString().slice(0, 10);
    dayBuckets.set(key, 0);
  }

  const rows = Array.from(memLedger.values())
    .filter((r) => r.userId === userId && (r.status === "completed" || r.status === "cancelled"))
    .sort((a, b) => b.createdAt - a.createdAt);

  for (const r of rows) {
    const dayKey = new Date(r.createdAt).toISOString().slice(0, 10);
    if (dayBuckets.has(dayKey)) {
      dayBuckets.set(dayKey, (dayBuckets.get(dayKey) ?? 0) + r.totalTokens);
    }
    if (r.createdAt >= monthStart) {
      usedMonth += r.totalTokens;
      byType[r.requestType] = (byType[r.requestType] ?? 0) + r.totalTokens;
      byTier[r.tier] = (byTier[r.tier] ?? 0) + r.totalTokens;
    }
    if (r.createdAt >= weekStart) usedWeek += r.totalTokens;
    if (r.createdAt >= dayStart) usedToday += r.totalTokens;
  }

  return {
    usedToday,
    usedWeek,
    usedMonth,
    dailyAllowance,
    monthlyAllowance,
    remainingToday: Math.max(0, dailyAllowance - usedToday),
    remainingMonth: Math.max(0, monthlyAllowance - usedMonth),
    nextDailyResetAt: utcNextDayIso(nowMs),
    nextMonthlyResetAt: utcNextMonthIso(nowMs),
    byType,
    byTier,
    dailyHistory: Array.from(dayBuckets.entries()).map(([day, tokens]) => ({ day, tokens })),
    recent: rows.slice(0, 20).map((r) => ({
      id: r.id,
      requestType: r.requestType,
      feature: r.feature,
      tier: r.tier,
      model: r.model,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      totalTokens: r.totalTokens,
      measurement: r.measurement,
      status: r.status,
      createdAt: new Date(r.createdAt).toISOString()
    }))
  };
}

function isMissingRpc(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : "";
  return /could not find the function|does not exist|schema cache|PGRST202/i.test(msg);
}

export async function reserveTokenUsage(
  supabase: SupabaseClient,
  args: {
    userId: string;
    requestType: TokenRequestType;
    feature: string;
    tier: TokenTier;
    reservedTokens: number;
    jobId?: string | null;
    limits?: {
      dailyAllowance?: number;
      monthlyAllowance?: number;
      globalDailyBudget?: number;
      globalMonthlyBudget?: number;
      requestsPerMinute?: number;
    };
  }
): Promise<ReserveTokenResult> {
  const requestId = `tok-${randomUUID()}`;
  try {
    const { data, error } = await supabase.rpc("reserve_ai_tokens", {
      p_request_id: requestId,
      p_request_type: args.requestType,
      p_feature: args.feature,
      p_tier: args.tier,
      p_reserved_tokens: Math.max(100, Math.min(100_000, Math.round(args.reservedTokens))),
      p_job_id: args.jobId ?? null
    });

    if (error) {
      if (isMissingRpc(error)) {
        return reserveTokensInMemory({
          userId: args.userId,
          requestId,
          requestType: args.requestType,
          feature: args.feature,
          tier: args.tier,
          reservedTokens: args.reservedTokens,
          ...args.limits
        });
      }
      throw error;
    }

    const row = (data ?? {}) as Partial<ReserveTokenResult>;
    return {
      allowed: Boolean(row.allowed),
      reason: (row.reason as ReserveTokenResult["reason"]) ?? "ok",
      requestId: row.requestId || requestId,
      reservedTokens: Number(row.reservedTokens ?? args.reservedTokens),
      usedToday: Number(row.usedToday ?? 0),
      usedMonth: Number(row.usedMonth ?? 0),
      dailyAllowance: Number(row.dailyAllowance ?? args.limits?.dailyAllowance ?? DEFAULT_DAILY_ALLOWANCE),
      monthlyAllowance: Number(row.monthlyAllowance ?? args.limits?.monthlyAllowance ?? DEFAULT_MONTHLY_ALLOWANCE),
      resetAt: row.resetAt || utcNextDayIso(Date.now())
    };
  } catch {
    return reserveTokensInMemory({
      userId: args.userId,
      requestId,
      requestType: args.requestType,
      feature: args.feature,
      tier: args.tier,
      reservedTokens: args.reservedTokens,
      ...args.limits
    });
  }
}

export async function reconcileTokenUsage(
  supabase: SupabaseClient,
  args: {
    requestId: string;
    status: "completed" | "failed" | "cancelled";
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    measurement?: TokenMeasurement;
    model?: string | null;
    provider?: string | null;
    tier?: TokenTier;
    latencyMs?: number | null;
    ttftMs?: number | null;
    errorClass?: string | null;
    fallbackUsed?: boolean;
  }
): Promise<void> {
  reconcileTokensInMemory(args);
  try {
    const { error } = await supabase.rpc("reconcile_ai_tokens", {
      p_request_id: args.requestId,
      p_status: args.status,
      p_input_tokens: Math.max(0, Math.round(args.inputTokens ?? 0)),
      p_output_tokens: Math.max(0, Math.round(args.outputTokens ?? 0)),
      p_total_tokens: Math.max(0, Math.round(args.totalTokens ?? 0)),
      p_measurement: args.measurement ?? "estimated",
      p_model: args.model ?? null,
      p_provider: args.provider ?? null,
      p_tier: args.tier ?? null,
      p_latency_ms: args.latencyMs != null ? Math.round(args.latencyMs) : null,
      p_ttft_ms: args.ttftMs != null ? Math.round(args.ttftMs) : null,
      p_error_class: args.errorClass ?? null,
      p_fallback_used: Boolean(args.fallbackUsed)
    });
    if (error && !isMissingRpc(error)) {
      console.warn("reconcile_ai_tokens_failed", { message: error.message.slice(0, 120) });
    }
  } catch {
    // Non-blocking: in-memory fallback already updated.
  }
}

export async function getStudentUsageSummary(
  supabase: SupabaseClient,
  userId: string
): Promise<StudentUsageSummary> {
  try {
    const { data, error } = await supabase.rpc("get_my_ai_usage_summary");
    if (!error && data && typeof data === "object") {
      const d = data as Partial<StudentUsageSummary>;
      return {
        usedToday: Number(d.usedToday ?? 0),
        usedWeek: Number(d.usedWeek ?? 0),
        usedMonth: Number(d.usedMonth ?? 0),
        dailyAllowance: Number(d.dailyAllowance ?? DEFAULT_DAILY_ALLOWANCE),
        monthlyAllowance: Number(d.monthlyAllowance ?? DEFAULT_MONTHLY_ALLOWANCE),
        remainingToday: Number(d.remainingToday ?? DEFAULT_DAILY_ALLOWANCE),
        remainingMonth: Number(d.remainingMonth ?? DEFAULT_MONTHLY_ALLOWANCE),
        nextDailyResetAt: d.nextDailyResetAt || utcNextDayIso(Date.now()),
        nextMonthlyResetAt: d.nextMonthlyResetAt || utcNextMonthIso(Date.now()),
        byType: d.byType ?? {},
        byTier: d.byTier ?? {},
        dailyHistory: Array.isArray(d.dailyHistory) ? d.dailyHistory : [],
        recent: Array.isArray(d.recent) ? d.recent : []
      };
    }
  } catch {
    // Fall back below.
  }
  return getMemoryUsageSummary(userId);
}

export function formatTokenExhaustionResponse(result: ReserveTokenResult) {
  if (result.reason === "global_budget_exhausted") {
    return {
      code: "global_budget_exhausted" as const,
      error: "ScholarMind has reached its shared AI capacity for this period. Please try again after the reset time.",
      usage: result
    };
  }
  if (result.reason === "rate_limit") {
    return {
      code: "rate_limit" as const,
      error: "You are sending AI requests very quickly. Wait a few seconds and try again.",
      usage: result
    };
  }
  return {
    code: result.reason,
    error: "Your free AI usage has run out. Your included AI allowance will reset at the displayed time.",
    usage: result
  };
}
