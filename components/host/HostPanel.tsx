"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sliders,
  XCircle
} from "lucide-react";
import type { BannerAudience, BannerType, FeatureFlags, SiteSettings } from "@/lib/site-settings";
import { normalizeErrorMessage } from "@/lib/ai/util";

type OnboardingRow = {
  discovery_source?: string[] | null;
  education_level?: string | null;
  country?: string | null;
  curriculum_stage?: string | null;
  subjects?: string[] | null;
  learning_style?: string[] | null;
  goal?: string | null;
  completed_at?: string | null;
};

type AnalyticsData = {
  rangeLabel: string;
  source: "rpc" | "fallback";
  users: {
    totalRegistered: number | null;
    newInRange: number | null;
    dau: number;
    wau: number;
    mau: number;
    returningUsers: number | null;
    onboardingCompleted: number;
    activatedUsers: number | null;
    studiosCreated: number | null;
    sourceUploads: number | null;
  };
  featureAdoption: Array<{ feature: string; uniqueUsers: number; events: number }>;
  ai: {
    totalRequests: number | null;
    completedRequests: number | null;
    failedRequests: number | null;
    cancelledRequests: number | null;
    avgLatencyMs: number | null;
    avgTtftMs: number | null;
    tokensConsumed: number | null;
    fallbackCount: number | null;
    rateLimitErrors: number | null;
    providerOutages: number | null;
    byModel: Array<{ model: string; tokens: number; requests: number }>;
    byFeature: Array<{ feature: string; tokens: number; requests: number }>;
  };
  uploads: {
    attempts: number;
    succeeded: number;
    failed: number;
    extractionFailed: number;
    avgTransferMs: number | null;
    avgExtractionMs: number | null;
    topFormats: Array<{ format: string; count: number }>;
  };
  browser: {
    searches: number;
    imports: number;
    navSuccesses: number;
    navFailures: number;
    avgLoadMs: number | null;
  };
};

type DiagnosticsData = {
  db: { connected: boolean; latencyMs: number; error: string | null };
  provider: {
    openRouterKeyCount: number;
    cooldowns: Array<{ key: string; failure: string; reason: string; expiresInMs: number }>;
    routing: { pro: string; flash: string; vision: string; fallbacks: Record<string, string[]> };
  };
  envPresence: Array<{ name: string; present: boolean }>;
  deployment: { nodeVersion: string; environment: string; commitRef: string | null; context: string | null };
  diagnosticsSource: "rpc" | "unavailable";
  diagnostics: {
    recentProviderErrors: Array<{ id: string; model: string | null; errorClass: string | null; createdAt: string }>;
    failedJobs: Array<{ id: string; action: string; errorCode: string | null; errorMessage: string | null }>;
    extractionFailures: Array<{ id: string; fileType: string; error: string | null }>;
    slowBrowserRequests: Array<{ id: string; feature: string | null; elapsedMs: number }>;
  };
};

type TabKey = "analytics" | "banner" | "controls" | "diagnostics";
type RangeKey = "today" | "7d" | "30d" | "90d" | "custom";

const FEATURE_LABELS: Array<{ key: keyof FeatureFlags; label: string; hint: string }> = [
  { key: "aiChat", label: "AI Chat", hint: "Allow conversational tutor requests" },
  { key: "studyTools", label: "Study tool generation", hint: "Notes, quizzes, flashcards, exams" },
  { key: "webSearch", label: "Web search", hint: "Built-in browser and source search" },
  { key: "deepResearch", label: "Deep research", hint: "Multi-query cross-checked research" },
  { key: "imageAnalysis", label: "Image analysis", hint: "Send uploaded images to vision model" },
  { key: "uploads", label: "Uploads", hint: "Allow uploading new studio files" },
  { key: "googleAuth", label: "Google authentication", hint: "Show Google sign-in/sign-up" },
  { key: "onboarding", label: "New user onboarding", hint: "Require onboarding wizard" },
  { key: "announcements", label: "Announcements", hint: "Render active maintenance banners" },
  { key: "proModel", label: "Pro model", hint: "Allow escalation to Pro tier" },
  { key: "visionModel", label: "Vision model", hint: "Allow multimodal image routing" },
  { key: "providerFailover", label: "Provider failover", hint: "Auto-rotate fallback models" }
];

function metric(value: number | null | undefined, suffix = ""): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toLocaleString()}${suffix}`;
}

export function HostPanel({
  initialSettings,
  initialOnboarding = []
}: {
  initialSettings: SiteSettings;
  initialOnboarding?: OnboardingRow[];
}) {
  const [tab, setTab] = useState<TabKey>("analytics");
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  const [range, setRange] = useState<RangeKey>("30d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const qs = new URLSearchParams({ range });
      if (range === "custom" && customStart) qs.set("start", customStart);
      if (range === "custom" && customEnd) qs.set("end", customEnd);
      const res = await fetch(`/api/host/analytics?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        setAnalytics((await res.json()) as AnalyticsData);
      }
    } finally {
      setLoadingAnalytics(false);
    }
  }, [customEnd, customStart, range]);

  const fetchDiagnostics = useCallback(async () => {
    setLoadingDiagnostics(true);
    try {
      const res = await fetch("/api/host/diagnostics", { cache: "no-store" });
      if (res.ok) {
        setDiagnostics((await res.json()) as DiagnosticsData);
      }
    } finally {
      setLoadingDiagnostics(false);
    }
  }, []);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    if (tab === "diagnostics" && !diagnostics) {
      void fetchDiagnostics();
    }
  }, [diagnostics, fetchDiagnostics, tab]);

  const saveSettings = async (override?: Partial<SiteSettings> & { bumpBannerRevision?: boolean }) => {
    setSaving(true);
    setStatus("");
    try {
      const payload = { ...settings, ...(override ?? {}) };
      const res = await fetch("/api/host/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok) throw new Error(normalizeErrorMessage(json.error, "Unable to save settings."));
      setSettings(json.settings as SiteSettings);
      setStatus("Saved and applied across ScholarMind.");
    } catch (error) {
      setStatus(normalizeErrorMessage(error, "Unable to save settings."));
    } finally {
      setSaving(false);
    }
  };

  const toggleFlag = (key: keyof FeatureFlags) => {
    setSettings((cur) => ({
      ...cur,
      featureFlags: { ...cur.featureFlags, [key]: !cur.featureFlags[key] }
    }));
  };

  const completedOnboarding = initialOnboarding.filter((r) => r.completed_at).length;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-12 pt-4 md:px-6">
      <section className="panel panel-border rounded-[28px] p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--accent-sky)]">
              Owner Command Deck
            </p>
            <h1 className="mt-1 text-3xl font-semibold">Host Panel</h1>
            <p className="muted mt-1 text-sm">
              Server-enforced controls, token budgets, maintenance scheduling, and privacy-safe analytics.
            </p>
          </div>
          {status ? (
            <p className="rounded-full bg-[color:var(--surface-2)] px-4 py-1.5 text-xs font-medium text-[color:var(--text-1)]">
              {status}
            </p>
          ) : null}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              { key: "analytics", label: "Analytics", icon: BarChart3 },
              { key: "banner", label: "Announcements & Maintenance", icon: Megaphone },
              { key: "controls", label: "AI Usage & Features", icon: Sliders },
              { key: "diagnostics", label: "Provider Health & Diagnostics", icon: Activity }
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === key
                  ? "bg-[var(--fg)] text-[var(--bg)]"
                  : "bg-[color:var(--surface-2)] text-[color:var(--text-2)] hover:text-[color:var(--text-1)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {tab === "analytics" ? (
        <section className="space-y-4">
          <div className="panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["today", "7d", "30d", "90d", "custom"] as RangeKey[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    range === r ? "bg-[var(--fg)] text-[var(--bg)]" : "bg-[color:var(--surface-2)] text-[color:var(--text-2)]"
                  }`}
                >
                  {r === "today" ? "Today" : r === "custom" ? "Custom" : r.toUpperCase()}
                </button>
              ))}
              {range === "custom" ? (
                <div className="flex items-center gap-2 pl-2 text-xs">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="rounded-lg bg-[color:var(--surface-2)] px-2 py-1"
                  />
                  <span>to</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="rounded-lg bg-[color:var(--surface-2)] px-2 py-1"
                  />
                </div>
              ) : null}
            </div>
            <div className="flex items-center gap-2 text-xs text-[color:var(--text-3)]">
              <span>{analytics?.rangeLabel ?? "Loading…"}</span>
              <button
                type="button"
                onClick={() => void fetchAnalytics()}
                className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-2)] px-3 py-1 font-medium text-[color:var(--text-1)]"
              >
                <RefreshCw className={`h-3 w-3 ${loadingAnalytics ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {analytics?.source === "fallback" ? (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
              Showing partial metrics from events. Run <code>supabase/migration_host_analytics.sql</code> to enable full server-side aggregation (registered users, AI tokens, latency, upload timings).
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Registered users", metric(analytics?.users.totalRegistered)],
              ["New in range", metric(analytics?.users.newInRange)],
              ["DAU / WAU / MAU", `${metric(analytics?.users.dau)} / ${metric(analytics?.users.wau)} / ${metric(analytics?.users.mau)}`],
              ["Onboarding done", metric(analytics?.users.onboardingCompleted ?? completedOnboarding)],
              ["Studios / Uploads", `${metric(analytics?.users.studiosCreated)} / ${metric(analytics?.users.sourceUploads)}`]
            ].map(([label, val]) => (
              <div key={label} className="panel rounded-2xl p-4">
                <p className="muted text-[11px] uppercase tracking-[0.12em]">{label}</p>
                <p className="mt-2 text-xl font-semibold tabular-nums">{val}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="panel rounded-2xl p-5">
              <h2 className="text-sm font-semibold">AI Analytics</h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between"><dt className="muted">Total / Completed</dt><dd className="font-semibold tabular-nums">{metric(analytics?.ai.totalRequests)} / {metric(analytics?.ai.completedRequests)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Failed / Cancelled</dt><dd className="font-semibold tabular-nums">{metric(analytics?.ai.failedRequests)} / {metric(analytics?.ai.cancelledRequests)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Tokens consumed</dt><dd className="font-semibold tabular-nums">{metric(analytics?.ai.tokensConsumed)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Avg latency / TTFT</dt><dd className="font-semibold tabular-nums">{metric(analytics?.ai.avgLatencyMs, "ms")} / {metric(analytics?.ai.avgTtftMs, "ms")}</dd></div>
                <div className="flex justify-between"><dt className="muted">Fallbacks / 429s / Outages</dt><dd className="font-semibold tabular-nums">{metric(analytics?.ai.fallbackCount)} / {metric(analytics?.ai.rateLimitErrors)} / {metric(analytics?.ai.providerOutages)}</dd></div>
              </dl>
            </div>

            <div className="panel rounded-2xl p-5">
              <h2 className="text-sm font-semibold">Upload Analytics</h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between"><dt className="muted">Attempts / Succeeded</dt><dd className="font-semibold tabular-nums">{metric(analytics?.uploads.attempts)} / {metric(analytics?.uploads.succeeded)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Failed uploads</dt><dd className="font-semibold tabular-nums">{metric(analytics?.uploads.failed)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Extraction failures</dt><dd className="font-semibold tabular-nums">{metric(analytics?.uploads.extractionFailed)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Avg transfer / extraction</dt><dd className="font-semibold tabular-nums">{metric(analytics?.uploads.avgTransferMs, "ms")} / {metric(analytics?.uploads.avgExtractionMs, "ms")}</dd></div>
              </dl>
            </div>

            <div className="panel rounded-2xl p-5">
              <h2 className="text-sm font-semibold">Browser Analytics</h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between"><dt className="muted">Searches</dt><dd className="font-semibold tabular-nums">{metric(analytics?.browser.searches)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Imported sources</dt><dd className="font-semibold tabular-nums">{metric(analytics?.browser.imports)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Nav success / failure</dt><dd className="font-semibold tabular-nums">{metric(analytics?.browser.navSuccesses)} / {metric(analytics?.browser.navFailures)}</dd></div>
                <div className="flex justify-between"><dt className="muted">Avg load time</dt><dd className="font-semibold tabular-nums">{metric(analytics?.browser.avgLoadMs, "ms")}</dd></div>
              </dl>
            </div>
          </div>

          <div className="panel rounded-2xl p-5">
            <h2 className="text-sm font-semibold">Feature adoption (unique users)</h2>
            {analytics?.featureAdoption.length ? (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {analytics.featureAdoption.map((row) => (
                  <div key={row.feature} className="rounded-xl bg-[color:var(--surface-2)] p-3 text-xs">
                    <p className="font-semibold capitalize">{row.feature.replace(/_/g, " ")}</p>
                    <p className="muted mt-1 tabular-nums">
                      {row.uniqueUsers} unique user{row.uniqueUsers === 1 ? "" : "s"} · {row.events} runs
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted mt-2 text-xs">No feature usage recorded in this period.</p>
            )}
          </div>
        </section>
      ) : null}

      {tab === "banner" ? (
        <section className="panel space-y-5 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Maintenance &amp; announcement banner</h2>
              <p className="muted text-xs">
                Hidden completely unless enabled with non-empty text inside its active window. Revision #{settings.bannerRevision}.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={settings.bannerEnabled}
                onChange={(e) => setSettings((s) => ({ ...s, bannerEnabled: e.target.checked }))}
              />
              Enable banner
            </label>
          </div>

          <textarea
            rows={3}
            maxLength={280}
            value={settings.bannerText}
            onChange={(e) => setSettings((s) => ({ ...s, bannerText: e.target.value }))}
            placeholder="Scheduled maintenance on Sunday 02:00–03:00 UTC."
            className="w-full rounded-xl border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-4 py-3 text-sm outline-none"
          />

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold">
              Type
              <select
                value={settings.bannerType}
                onChange={(e) => setSettings((s) => ({ ...s, bannerType: e.target.value as BannerType }))}
                className="mt-1 w-full rounded-lg bg-[color:var(--surface-2)] px-3 py-2 text-sm"
              >
                <option value="info">Info</option>
                <option value="maintenance">Maintenance</option>
                <option value="warning">Warning</option>
                <option value="success">Success</option>
              </select>
            </label>
            <label className="text-xs font-semibold">
              Audience
              <select
                value={settings.bannerAudience}
                onChange={(e) => setSettings((s) => ({ ...s, bannerAudience: e.target.value as BannerAudience }))}
                className="mt-1 w-full rounded-lg bg-[color:var(--surface-2)] px-3 py-2 text-sm"
              >
                <option value="all">Everyone</option>
                <option value="signed_in">Signed-in users</option>
                <option value="signed_out">Signed-out visitors</option>
              </select>
            </label>
            <label className="text-xs font-semibold">
              Start time
              <input
                type="datetime-local"
                value={settings.bannerStartsAt ? settings.bannerStartsAt.slice(0, 16) : ""}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    bannerStartsAt: e.target.value ? new Date(e.target.value).toISOString() : null
                  }))
                }
                className="mt-1 w-full rounded-lg bg-[color:var(--surface-2)] px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold">
              End time
              <input
                type="datetime-local"
                value={settings.bannerEndsAt ? settings.bannerEndsAt.slice(0, 16) : ""}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    bannerEndsAt: e.target.value ? new Date(e.target.value).toISOString() : null
                  }))
                }
                className="mt-1 w-full rounded-lg bg-[color:var(--surface-2)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.bannerDismissible}
                onChange={(e) => setSettings((s) => ({ ...s, bannerDismissible: e.target.checked }))}
              />
              Dismissible by users (shows close X button)
            </label>
            <label className="inline-flex items-center gap-2">
              Timezone
              <input
                value={settings.bannerTimezone}
                onChange={(e) => setSettings((s) => ({ ...s, bannerTimezone: e.target.value }))}
                className="rounded-lg bg-[color:var(--surface-2)] px-2.5 py-1 text-xs"
              />
            </label>
          </div>

          {settings.bannerText.trim() ? (
            <div className="rounded-xl border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-4 py-3 text-center text-xs">
              <span className="mr-2 rounded-full bg-white/10 px-2 py-0.5 uppercase tracking-wide">{settings.bannerType}</span>
              {settings.bannerText}
              {settings.bannerDismissible ? <span className="ml-3 opacity-60">×</span> : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSettings({ bumpBannerRevision: true })}
              className="rounded-full bg-[var(--fg)] px-5 py-2 text-xs font-semibold text-[var(--bg)]"
            >
              {saving ? "Saving…" : "Save & publish announcement"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSettings({ bannerEnabled: false })}
              className="rounded-full border border-[color:var(--surface-border)] px-5 py-2 text-xs font-semibold"
            >
              Cancel announcement
            </button>
          </div>
        </section>
      ) : null}

      {tab === "controls" ? (
        <section className="space-y-4">
          <div className="panel space-y-4 rounded-2xl p-6">
            <h2 className="text-lg font-semibold">Token allowances &amp; global safety budgets</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  ["tokenDailyAllowance", "Per-user daily tokens", 1000, 5_000_000],
                  ["tokenMonthlyAllowance", "Per-user monthly tokens", 1000, 100_000_000],
                  ["globalDailyTokenBudget", "Global daily token budget", 10_000, 1_000_000_000],
                  ["globalMonthlyTokenBudget", "Global monthly budget", 10_000, 50_000_000_000],
                  ["maxConcurrentGenerations", "Max concurrent generations", 1, 10],
                  ["requestsPerMinute", "Per-user requests / minute", 1, 60]
                ] as const
              ).map(([field, label, min, max]) => (
                <label key={field} className="text-xs font-semibold">
                  {label}
                  <input
                    type="number"
                    min={min}
                    max={max}
                    value={settings[field]}
                    onChange={(e) => setSettings((s) => ({ ...s, [field]: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-xl bg-[color:var(--surface-2)] px-3 py-2 text-sm tabular-nums"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="panel space-y-4 rounded-2xl p-6">
            <h2 className="text-lg font-semibold">Server-enforced feature controls</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURE_LABELS.map(({ key, label, hint }) => {
                const enabled = settings.featureFlags[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={enabled}
                    onClick={() => toggleFlag(key)}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] p-3 text-left transition hover:brightness-105"
                  >
                    <div>
                      <p className="text-xs font-semibold">{label}</p>
                      <p className="muted mt-0.5 text-[11px]">{hint}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        enabled ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"
                      }`}
                    >
                      {enabled ? "On" : "Off"}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSettings()}
              className="rounded-full bg-[var(--fg)] px-5 py-2 text-xs font-semibold text-[var(--bg)]"
            >
              {saving ? "Saving…" : "Save usage & feature controls"}
            </button>
          </div>
        </section>
      ) : null}

      {tab === "diagnostics" ? (
        <section className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void fetchDiagnostics()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--surface-2)] px-3.5 py-1.5 text-xs font-semibold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingDiagnostics ? "animate-spin" : ""}`} />
              Refresh diagnostics
            </button>
          </div>

          {diagnostics ? (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="panel rounded-2xl p-5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <ShieldCheck className="h-4 w-4 text-[var(--accent-sky)]" />
                    Database &amp; Deployment
                  </h2>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between"><dt className="muted">Database</dt><dd className={diagnostics.db.connected ? "text-emerald-400" : "text-rose-400"}>{diagnostics.db.connected ? `Connected (${diagnostics.db.latencyMs}ms)` : diagnostics.db.error || "Error"}</dd></div>
                    <div className="flex justify-between"><dt className="muted">OpenRouter keys configured</dt><dd className="font-semibold tabular-nums">{diagnostics.provider.openRouterKeyCount}</dd></div>
                    <div className="flex justify-between"><dt className="muted">Active Pro / Flash / Vision</dt><dd className="truncate pl-4 font-mono text-[10px]">{diagnostics.provider.routing.pro}</dd></div>
                    <div className="flex justify-between"><dt className="muted">Runtime / Env</dt><dd>{diagnostics.deployment.nodeVersion} · {diagnostics.deployment.environment}</dd></div>
                    {diagnostics.deployment.commitRef ? (
                      <div className="flex justify-between"><dt className="muted">Commit</dt><dd className="font-mono text-[10px]">{diagnostics.deployment.commitRef.slice(0, 8)}</dd></div>
                    ) : null}
                  </dl>
                </div>

                <div className="panel rounded-2xl p-5">
                  <h2 className="text-sm font-semibold">Environment variable presence</h2>
                  <ul className="mt-3 grid gap-1.5 text-xs sm:grid-cols-2">
                    {diagnostics.envPresence.map((item) => (
                      <li key={item.name} className="flex items-center justify-between gap-2 rounded-lg bg-[color:var(--surface-2)] px-2.5 py-1.5">
                        <span className="truncate font-mono text-[10px]">{item.name}</span>
                        {item.present ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="panel rounded-2xl p-5">
                  <h2 className="text-sm font-semibold">Recent provider errors</h2>
                  <p className="muted mt-2 text-xs">
                    {diagnostics.diagnostics.recentProviderErrors.length
                      ? `${diagnostics.diagnostics.recentProviderErrors.length} recorded`
                      : "No recent provider errors."}
                  </p>
                </div>
                <div className="panel rounded-2xl p-5">
                  <h2 className="text-sm font-semibold">Failed generation jobs &amp; extractions</h2>
                  <p className="muted mt-2 text-xs">
                    Jobs failed: {diagnostics.diagnostics.failedJobs.length} · Extraction failures:{" "}
                    {diagnostics.diagnostics.extractionFailures.length} · Slow browser requests:{" "}
                    {diagnostics.diagnostics.slowBrowserRequests.length}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <p className="muted text-xs">Loading diagnostics…</p>
          )}
        </section>
      ) : null}
    </main>
  );
}
