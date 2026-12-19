import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isHostOwner } from "@/lib/host";

function resolveRange(params: URLSearchParams): { start: Date; end: Date; label: string } {
  const range = params.get("range") || "30d";
  const now = new Date();
  const end = params.get("end") ? new Date(params.get("end")!) : now;
  const safeEnd = Number.isNaN(end.getTime()) ? now : end;

  if (range === "custom" && params.get("start")) {
    const start = new Date(params.get("start")!);
    if (!Number.isNaN(start.getTime()) && start < safeEnd) {
      return { start, end: safeEnd, label: `${start.toISOString().slice(0, 10)} → ${safeEnd.toISOString().slice(0, 10)}` };
    }
  }

  const days = range === "today" ? 1 : range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const start = new Date(safeEnd.getTime() - days * 86_400_000);
  if (range === "today") {
    start.setUTCHours(0, 0, 0, 0);
  }
  return { start, end: safeEnd, label: range === "today" ? "Today" : `Last ${days} days` };
}

export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isHostOwner(user.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const url = new URL(req.url);
  const { start, end, label } = resolveRange(url.searchParams);

  try {
    const { data, error } = await supabase.rpc("get_host_analytics", {
      p_start: start.toISOString(),
      p_end: end.toISOString()
    });

    if (!error && data) {
      return NextResponse.json({ ...(data as Record<string, unknown>), rangeLabel: label, source: "rpc" });
    }
  } catch {
    // Fall back to sanitized direct counts below.
  }

  // Fallback when migration_host_analytics.sql hasn't been applied yet.
  const [{ data: events }, { data: onboarding }] = await Promise.all([
    supabase
      .from("study_site_events")
      .select("visitor_key, user_id, event_type, feature, created_at")
      .gte("created_at", start.toISOString())
      .lte("created_at", end.toISOString())
      .limit(5000),
    supabase.from("study_user_onboarding").select("completed_at")
  ]);

  const rows = events ?? [];
  const featureUsers = new Map<string, Set<string>>();
  for (const ev of rows) {
    if (ev.event_type === "feature_use" && ev.feature) {
      const set = featureUsers.get(ev.feature) ?? new Set<string>();
      set.add(ev.user_id || ev.visitor_key);
      featureUsers.set(ev.feature, set);
    }
  }

  const dauSet = new Set(
    rows
      .filter((e) => Date.parse(e.created_at) >= Date.now() - 86_400_000)
      .map((e) => e.user_id || e.visitor_key)
  );
  const wauSet = new Set(
    rows
      .filter((e) => Date.parse(e.created_at) >= Date.now() - 7 * 86_400_000)
      .map((e) => e.user_id || e.visitor_key)
  );
  const mauSet = new Set(rows.map((e) => e.user_id || e.visitor_key));

  return NextResponse.json({
    range: { start: start.toISOString(), end: end.toISOString() },
    rangeLabel: label,
    source: "fallback",
    users: {
      totalRegistered: null,
      newInRange: null,
      dau: dauSet.size,
      wau: wauSet.size,
      mau: mauSet.size,
      returningUsers: null,
      onboardingCompleted: (onboarding ?? []).filter((o) => o.completed_at).length,
      activatedUsers: null,
      studiosCreated: null,
      sourceUploads: null
    },
    featureAdoption: Array.from(featureUsers.entries())
      .map(([feature, users]) => ({
        feature,
        uniqueUsers: users.size,
        events: rows.filter((r) => r.event_type === "feature_use" && r.feature === feature).length
      }))
      .sort((a, b) => b.uniqueUsers - a.uniqueUsers),
    ai: {
      totalRequests: null,
      completedRequests: null,
      failedRequests: null,
      cancelledRequests: null,
      avgLatencyMs: null,
      avgTtftMs: null,
      tokensConsumed: null,
      fallbackCount: null,
      rateLimitErrors: null,
      providerOutages: null,
      byModel: [],
      byFeature: []
    },
    uploads: {
      attempts: rows.filter((r) => r.event_type === "upload_attempt").length,
      succeeded: rows.filter((r) => r.event_type === "upload_succeeded").length,
      failed: rows.filter((r) => r.event_type === "upload_failed").length,
      extractionFailed: rows.filter((r) => r.event_type === "extraction_failed").length,
      avgTransferMs: null,
      avgExtractionMs: null,
      topFormats: []
    },
    browser: {
      searches: rows.filter((r) => r.event_type === "source_search").length,
      imports: rows.filter((r) => r.event_type === "source_import").length,
      navSuccesses: rows.filter((r) => r.event_type === "browser_nav").length,
      navFailures: rows.filter((r) => r.event_type === "browser_nav_failed").length,
      avgLoadMs: null
    },
    dailySeries: []
  });
}
