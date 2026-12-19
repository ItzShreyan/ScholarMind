"use client";

import { useEffect, useState } from "react";
import {
  BellRing,
  Bot,
  Gauge,
  LogOut,
  Palette,
  Sparkles,
  Stars,
  Volume2,
  VolumeX
} from "lucide-react";
import { useMotionTier } from "@/hooks/useMotionTier";
import type { MotionPreference } from "@/lib/motion-tier";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import {
  defaultUserPreferences,
  type AILearningPreference,
  type AIModelPreference,
  type AIResponseStyleOption,
  type AIWebResearchPreference,
  type ChatDensityPreference,
  type UserPreferences
} from "@/lib/preferences/defaults";
import { normalizeErrorMessage } from "@/lib/ai/util";
import type { OnboardingRecord } from "@/lib/onboarding-profile";
import { onboardingOptions } from "@/lib/onboarding-options";
import type { StudentUsageSummary } from "@/lib/ai/tokens";

const LEARNING_OPTIONS: Array<{ value: AILearningPreference; label: string }> = [
  { value: "explain", label: "Explain" },
  { value: "simplify", label: "Simplify" },
  { value: "step_by_step", label: "Step by step" },
  { value: "socratic", label: "Socratic" },
  { value: "exam", label: "Exam" },
  { value: "quiz", label: "Quiz" },
  { value: "research", label: "Research" }
];

const RESPONSE_STYLE_OPTIONS: Array<{ value: AIResponseStyleOption; label: string }> = [
  { value: "concise", label: "Concise answers" },
  { value: "detailed", label: "Detailed explanations" },
  { value: "more_examples", label: "More examples" },
  { value: "more_steps", label: "More step-by-step working" },
  { value: "clearer_formatting", label: "Clearer formatting" }
];

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

function formatResetDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function SettingsPanel({
  email,
  initialPreferences = defaultUserPreferences,
  initialOnboarding,
  initialUsage = null
}: {
  email?: string;
  initialPreferences?: UserPreferences;
  initialOnboarding?: OnboardingRecord | null;
  initialUsage?: StudentUsageSummary | null;
}) {
  const [theme, setTheme] = useState<"dark" | "light">(initialPreferences.theme);
  const [playfulMotion, setPlayfulMotion] = useState(initialPreferences.playfulMotion);
  const [rememberLastStudio, setRememberLastStudio] = useState(initialPreferences.rememberLastStudio);
  const [aiModelPreference, setAiModelPreference] = useState<AIModelPreference>(
    initialPreferences.aiModelPreference ?? "auto"
  );
  const [aiLearningMode, setAiLearningMode] = useState<AILearningPreference>(
    initialPreferences.aiLearningMode ?? "explain"
  );
  const [aiWebResearch, setAiWebResearch] = useState<AIWebResearchPreference>(
    initialPreferences.aiWebResearch ?? "auto"
  );
  const [aiResponseStyle, setAiResponseStyle] = useState<AIResponseStyleOption[]>(
    initialPreferences.aiResponseStyle ?? []
  );
  const [aiIncludeStudioContext, setAiIncludeStudioContext] = useState<boolean>(
    initialPreferences.aiIncludeStudioContext ?? true
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPreferences.soundEnabled ?? true);
  const [chatDensity, setChatDensity] = useState<ChatDensityPreference>(
    initialPreferences.chatDensity ?? "comfortable"
  );
  const [usage, setUsage] = useState<StudentUsageSummary | null>(initialUsage);
  const [examBoards, setExamBoards] = useState<Record<string, string>>(initialOnboarding?.exam_boards ?? {});
  const [subjectTiers, setSubjectTiers] = useState<Record<string, string>>(initialOnboarding?.subject_tiers ?? {});
  const [mounted, setMounted] = useState(false);
  const [saveState, setSaveState] = useState("Synced to your account.");
  const { preference: motionPreference, setPreference: setMotionPreference, tier: motionTier } = useMotionTier();

  useEffect(() => {
    setMounted(true);
    if (!initialUsage) {
      void fetch("/api/usage")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) setUsage(data as StudentUsageSummary);
        })
        .catch(() => {});
    }
  }, [initialUsage]);

  useEffect(() => {
    setTheme(initialPreferences.theme);
    setPlayfulMotion(initialPreferences.playfulMotion);
    setRememberLastStudio(initialPreferences.rememberLastStudio);
    setAiModelPreference(initialPreferences.aiModelPreference ?? "auto");
    setAiLearningMode(initialPreferences.aiLearningMode ?? "explain");
    setAiWebResearch(initialPreferences.aiWebResearch ?? "auto");
    setAiResponseStyle(initialPreferences.aiResponseStyle ?? []);
    setAiIncludeStudioContext(initialPreferences.aiIncludeStudioContext ?? true);
    setSoundEnabled(initialPreferences.soundEnabled ?? true);
    setChatDensity(initialPreferences.chatDensity ?? "comfortable");
  }, [initialPreferences]);

  useEffect(() => {
    setExamBoards(initialOnboarding?.exam_boards ?? {});
    setSubjectTiers(initialOnboarding?.subject_tiers ?? {});
  }, [initialOnboarding]);

  async function patchPreferences(patch: Partial<UserPreferences>) {
    setSaveState("Saving to your account...");

    try {
      const response = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch)
      });

      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(normalizeErrorMessage(json.error, "Unable to save your settings."));
      }

      setSaveState("Synced to your account.");
    } catch (error) {
      setSaveState(normalizeErrorMessage(error, "Unable to save your settings."));
    }
  }

  const updateTheme = (nextTheme: "dark" | "light") => {
    setTheme(nextTheme);
    try {
      localStorage.setItem("theme", nextTheme);
    } catch {}
    document.documentElement.classList.toggle("light", nextTheme === "light");
    window.dispatchEvent(new CustomEvent("scholarmind:theme", { detail: { theme: nextTheme } }));
    void patchPreferences({ theme: nextTheme });
  };

  const updatePlayfulMotion = (enabled: boolean) => {
    setPlayfulMotion(enabled);
    try {
      localStorage.setItem("scholarmind_playful_motion", enabled ? "on" : "off");
    } catch {}
    document.documentElement.setAttribute("data-playful", enabled ? "on" : "off");
    void patchPreferences({ playfulMotion: enabled });
  };

  const updateRememberLastStudio = (enabled: boolean) => {
    setRememberLastStudio(enabled);
    try {
      localStorage.setItem("scholarmind_remember_last_studio", enabled ? "on" : "off");
      if (!enabled) localStorage.removeItem("scholarmind_last_studio");
    } catch {}
    void patchPreferences(enabled ? { rememberLastStudio: true } : { rememberLastStudio: false, lastStudioId: null });
  };

  const toggleResponseStyle = (style: AIResponseStyleOption) => {
    const next = aiResponseStyle.includes(style)
      ? aiResponseStyle.filter((s) => s !== style)
      : [...aiResponseStyle, style];
    setAiResponseStyle(next);
    void patchPreferences({ aiResponseStyle: next });
  };

  const patchOnboarding = async (nextExamBoards = examBoards, nextSubjectTiers = subjectTiers) => {
    if (!initialOnboarding) return;
    setSaveState("Saving study profile...");

    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discoverySource: initialOnboarding.discovery_source ?? [],
          educationLevel: initialOnboarding.education_level || "Other",
          country: initialOnboarding.country || "Other",
          curriculumStage: initialOnboarding.curriculum_stage || "Other",
          stateRegion: initialOnboarding.state_region || "",
          subjects: initialOnboarding.subjects ?? [],
          examBoards: nextExamBoards,
          subjectTiers: nextSubjectTiers,
          universitySubject: initialOnboarding.university_subject || "",
          learningStyle: initialOnboarding.learning_style?.length ? initialOnboarding.learning_style : ["Step-by-step"],
          goal: initialOnboarding.goal || "Understand lessons faster"
        })
      });

      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(normalizeErrorMessage(json.error, "Unable to save study profile."));
      }

      setSaveState("Synced to your account.");
    } catch (error) {
      setSaveState(normalizeErrorMessage(error, "Unable to save study profile."));
    }
  };

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.setAttribute("data-playful", playfulMotion ? "on" : "off");
  }, [playfulMotion, theme]);

  const dailyPct = usage
    ? Math.min(100, Math.round((usage.usedToday / Math.max(1, usage.dailyAllowance)) * 100))
    : 0;
  const monthlyPct = usage
    ? Math.min(100, Math.round((usage.usedMonth / Math.max(1, usage.monthlyAllowance)) * 100))
    : 0;
  const maxDaily = Math.max(1, ...(usage?.dailyHistory ?? []).map((d) => d.tokens));

  return (
    <div className="space-y-6">
      {/* AI Usage Section */}
      <Card id="ai-usage">
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--accent-sky)]">
                AI Usage
              </p>
              <h2 className="mt-1 text-2xl font-semibold">Included token allowance</h2>
            </div>
            {usage ? (
              <span className="rounded-full bg-[color:var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[color:var(--text-2)]">
                Next daily reset: {formatResetDate(usage.nextDailyResetAt)}
              </span>
            ) : null}
          </div>
          <p className="muted text-sm">
            Track your tokens across Chat and Study Tools. Provider-verified counts are marked{" "}
            <strong>Verified</strong>; local estimates are clearly marked <strong>Estimated</strong>.
          </p>
        </CardHeader>
        <CardContent className="space-y-5 text-sm">
          {usage ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl bg-[color:var(--surface-2)] p-4">
                  <p className="muted text-xs">Used today</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatTokens(usage.usedToday)}</p>
                  <p className="muted mt-1 text-xs tabular-nums">
                    of {formatTokens(usage.dailyAllowance)} ({formatTokens(usage.remainingToday)} left)
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--surface-3)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-sky)] transition-all"
                      style={{ width: `${dailyPct}%` }}
                    />
                  </div>
                </div>
                <div className="rounded-2xl bg-[color:var(--surface-2)] p-4">
                  <p className="muted text-xs">Used this week</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatTokens(usage.usedWeek)}</p>
                  <p className="muted mt-1 text-xs">Rolling 7-day total</p>
                </div>
                <div className="rounded-2xl bg-[color:var(--surface-2)] p-4">
                  <p className="muted text-xs">Used this month</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatTokens(usage.usedMonth)}</p>
                  <p className="muted mt-1 text-xs tabular-nums">
                    of {formatTokens(usage.monthlyAllowance)} ({formatTokens(usage.remainingMonth)} left)
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--surface-3)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-mint)] transition-all"
                      style={{ width: `${monthlyPct}%` }}
                    />
                  </div>
                </div>
                <div className="rounded-2xl bg-[color:var(--surface-2)] p-4">
                  <p className="muted text-xs">Monthly reset</p>
                  <p className="mt-1 text-base font-semibold">{formatResetDate(usage.nextMonthlyResetAt)}</p>
                  <p className="muted mt-1 text-xs">UTC allowance window</p>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl bg-[color:var(--surface-2)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-3)]">
                    Last 14 days
                  </p>
                  <div className="mt-3 flex h-28 items-end gap-1.5" aria-label="14-day token usage chart">
                    {usage.dailyHistory.map((d) => (
                      <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`${d.day}: ${d.tokens.toLocaleString()} tokens`}>
                        <div className="flex h-20 w-full items-end rounded-md bg-[color:var(--surface-3)]/50 p-0.5">
                          <div
                            className="w-full rounded-sm bg-[var(--accent-sky)]"
                            style={{ height: `${d.tokens > 0 ? Math.max(8, (d.tokens / maxDaily) * 100) : 0}%` }}
                          />
                        </div>
                        <span className="text-[9px] text-[color:var(--text-3)]">{d.day.slice(8)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-[color:var(--surface-2)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-3)]">
                      By activity
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {["chat", "tool", "vision", "research"].map((key) => (
                        <li key={key} className="flex items-center justify-between">
                          <span className="capitalize text-[color:var(--text-2)]">
                            {key === "tool" ? "Study Tools" : key}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatTokens(usage.byType[key] ?? 0)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-2xl bg-[color:var(--surface-2)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-3)]">
                      By model tier
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {["flash", "pro", "vision", "study"].map((key) => (
                        <li key={key} className="flex items-center justify-between">
                          <span className="capitalize text-[color:var(--text-2)]">{key}</span>
                          <span className="font-semibold tabular-nums">
                            {formatTokens(usage.byTier[key] ?? 0)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {usage.recent.length ? (
                <div className="overflow-x-auto rounded-2xl border border-[color:var(--surface-border)]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[color:var(--surface-2)] text-[color:var(--text-3)]">
                      <tr>
                        <th className="px-3 py-2 font-medium">When</th>
                        <th className="px-3 py-2 font-medium">Type</th>
                        <th className="px-3 py-2 font-medium">Tier</th>
                        <th className="px-3 py-2 font-medium">Tokens</th>
                        <th className="px-3 py-2 font-medium">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[color:var(--surface-border)]">
                      {usage.recent.slice(0, 8).map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 text-[color:var(--text-2)]">{formatResetDate(row.createdAt)}</td>
                          <td className="px-3 py-2 capitalize">{row.feature || row.requestType}</td>
                          <td className="px-3 py-2 capitalize text-[color:var(--text-2)]">{row.tier}</td>
                          <td className="px-3 py-2 font-medium tabular-nums">{row.totalTokens.toLocaleString()}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                row.measurement === "verified"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-amber-500/15 text-amber-400"
                              }`}
                            >
                              {row.measurement === "verified" ? "Verified" : "Estimated"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted text-xs">No completed AI usage recorded yet in this window.</p>
              )}
            </>
          ) : (
            <p className="muted text-xs">Loading usage summary…</p>
          )}
        </CardContent>
      </Card>

      {/* AI Chat Settings */}
      <Card id="ai-chat">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-[var(--accent-sky)]" />
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--accent-sky)]">
              AI Chat
            </p>
          </div>
          <h2 className="text-2xl font-semibold">Tutor behaviour &amp; response style</h2>
          <p className="muted text-sm">
            These preferences sync to your account and directly adjust how ScholarMind Tutor answers.
          </p>
        </CardHeader>
        <CardContent className="grid gap-5 text-sm md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
              Default model
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(["auto", "flash", "pro"] as AIModelPreference[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={aiModelPreference === opt}
                  onClick={() => {
                    setAiModelPreference(opt);
                    try { localStorage.setItem("scholarmind_model_choice", opt); } catch {}
                    void patchPreferences({ aiModelPreference: opt });
                  }}
                  className={`rounded-xl px-3 py-2.5 text-xs font-semibold capitalize transition ${
                    aiModelPreference === opt
                      ? "bg-[var(--fg)] text-[var(--bg)]"
                      : "bg-[color:var(--surface-2)] text-[color:var(--text-2)]"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
              Web research
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: "auto", label: "Automatic" },
                  { value: "when_requested", label: "When asked" },
                  { value: "off", label: "Off" }
                ] as Array<{ value: AIWebResearchPreference; label: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={aiWebResearch === opt.value}
                  onClick={() => {
                    setAiWebResearch(opt.value);
                    void patchPreferences({ aiWebResearch: opt.value });
                  }}
                  className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                    aiWebResearch === opt.value
                      ? "bg-[var(--fg)] text-[var(--bg)]"
                      : "bg-[color:var(--surface-2)] text-[color:var(--text-2)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
              Learning preference
            </p>
            <div className="flex flex-wrap gap-2">
              {LEARNING_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={aiLearningMode === opt.value}
                  onClick={() => {
                    setAiLearningMode(opt.value);
                    try { localStorage.setItem("scholarmind_learning_mode", opt.value); } catch {}
                    void patchPreferences({ aiLearningMode: opt.value });
                  }}
                  className={`rounded-full px-3.5 py-2 text-xs font-medium transition ${
                    aiLearningMode === opt.value
                      ? "bg-[var(--fg)] text-[var(--bg)]"
                      : "bg-[color:var(--surface-2)] text-[color:var(--text-2)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
              Response preferences
            </p>
            <div className="flex flex-wrap gap-2">
              {RESPONSE_STYLE_OPTIONS.map((opt) => {
                const active = aiResponseStyle.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleResponseStyle(opt.value)}
                    className={`rounded-full border px-3.5 py-2 text-xs font-medium transition ${
                      active
                        ? "border-[var(--accent-sky)] bg-[var(--accent-sky)]/15 text-[color:var(--text-1)]"
                        : "border-[color:var(--surface-border)] bg-[color:var(--surface-2)] text-[color:var(--text-2)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[color:var(--surface-2)] p-4">
            <div>
              <p className="font-semibold">Include current studio context</p>
              <p className="muted mt-0.5 text-xs">
                Allow ScholarMind Tutor to read source-enabled files from your active studio. Private
                screen captures are never taken automatically.
              </p>
            </div>
            <button
              type="button"
              aria-pressed={aiIncludeStudioContext}
              onClick={() => {
                const next = !aiIncludeStudioContext;
                setAiIncludeStudioContext(next);
                void patchPreferences({ aiIncludeStudioContext: next });
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                aiIncludeStudioContext
                  ? "bg-emerald-500/20 text-emerald-400"
                  : "bg-[color:var(--surface-3)] text-[color:var(--text-2)]"
              }`}
            >
              {aiIncludeStudioContext ? "On" : "Off"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[color:var(--surface-2)] p-4">
            <div>
              <p className="font-semibold">Chat text density</p>
              <p className="muted mt-0.5 text-xs">Choose airy or compact spacing for long threads.</p>
            </div>
            <div className="flex gap-1.5">
              {(["comfortable", "compact"] as ChatDensityPreference[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={chatDensity === opt}
                  onClick={() => {
                    setChatDensity(opt);
                    void patchPreferences({ chatDensity: opt });
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    chatDensity === opt
                      ? "bg-[var(--fg)] text-[var(--bg)]"
                      : "bg-[color:var(--surface-3)] text-[color:var(--text-2)]"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Existing Profile, Appearance, Curriculum, Motion, Sound & Reminders */}
      <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <Card>
          <CardHeader className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--accent-coral)]">
              Account
            </p>
            <h1 className="text-4xl font-semibold">Your profile and study setup.</h1>
            <p className="muted text-sm">Preferences autosave to your account across devices.</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-[24px] bg-white/10 px-4 py-4">
              <p className="muted text-xs">Email</p>
              <p className="mt-1 font-medium">{email}</p>
            </div>
            <form action="/auth/signout" method="post">
              <Button type="submit" variant="secondary" size="lg" className="w-full justify-center">
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="md:col-span-2">
            <CardHeader className="space-y-2">
              <Palette className="h-5 w-5 text-[var(--accent-sky)]" />
              <p className="text-sm font-semibold">Appearance</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                {(["dark", "light"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={theme === option}
                    onClick={() => updateTheme(option)}
                    className={`rounded-[18px] px-4 py-3 text-sm font-medium transition ${
                      theme === option ? "bg-[var(--fg)] text-[var(--bg)]" : "bg-white/12"
                    }`}
                  >
                    {option === "dark" ? "Dark" : "Light"}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-2">
              {soundEnabled ? (
                <Volume2 className="h-5 w-5 text-[var(--accent-sky)]" />
              ) : (
                <VolumeX className="h-5 w-5 text-[color:var(--text-3)]" />
              )}
              <p className="text-sm font-semibold">Sound cues</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="muted text-xs">Timer chimes and subtle intro audio.</p>
              <button
                type="button"
                aria-pressed={soundEnabled}
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  try { localStorage.setItem("scholarmind_intro_sound", next ? "on" : "off"); } catch {}
                  void patchPreferences({ soundEnabled: next });
                }}
                className={`rounded-[18px] px-4 py-3 text-sm font-medium transition ${
                  soundEnabled ? "bg-[rgba(57,208,255,0.18)]" : "bg-white/12"
                }`}
              >
                {soundEnabled ? "Sound on" : "Sound off"}
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-2">
              <Sparkles className="h-5 w-5 text-[var(--accent-coral)]" />
              <p className="text-sm font-semibold">Playful motion</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="muted text-xs">Gentle expressive motion across studio surfaces.</p>
              <button
                type="button"
                aria-pressed={playfulMotion}
                onClick={() => updatePlayfulMotion(!playfulMotion)}
                className={`rounded-[18px] px-4 py-3 text-sm font-medium transition ${
                  playfulMotion ? "bg-[rgba(255,125,89,0.18)]" : "bg-white/12"
                }`}
              >
                {playfulMotion ? "Playful motion on" : "Playful motion off"}
              </button>
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardHeader className="space-y-2">
              <Gauge className="h-5 w-5 text-[var(--accent-sky)]" />
              <p className="text-sm font-semibold">Reduce animations</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: "auto", label: "Auto", hint: "Match this device" },
                    { value: "reduced", label: "Reduced", hint: "No travel or blur" },
                    { value: "off", label: "Off", hint: "No animation" }
                  ] as Array<{ value: MotionPreference; label: string; hint: string }>
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setMotionPreference(option.value);
                      void patchPreferences({ motionPreference: option.value });
                    }}
                    aria-pressed={motionPreference === option.value}
                    className={`rounded-[18px] px-3 py-3 text-left text-sm font-medium transition ${
                      motionPreference === option.value ? "bg-[rgba(57,208,255,0.18)]" : "bg-white/12"
                    }`}
                  >
                    <span className="block">{option.label}</span>
                    <span className="muted mt-1 block text-[11px] font-normal">{option.hint}</span>
                  </button>
                ))}
              </div>
              <p className="muted text-xs">
                Currently active:{" "}
                <span className="font-semibold text-[var(--text-2)]">
                  {motionTier === "full" ? "full motion" : motionTier === "reduced" ? "reduced motion" : "motion off"}
                </span>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-2">
              <Stars className="h-5 w-5 text-[var(--accent-mint)]" />
              <p className="text-sm font-semibold">Studio memory</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <button
                type="button"
                aria-pressed={rememberLastStudio}
                onClick={() => updateRememberLastStudio(!rememberLastStudio)}
                className={`rounded-[18px] px-4 py-3 text-sm font-medium transition ${
                  rememberLastStudio ? "bg-[rgba(57,208,255,0.18)]" : "bg-white/12"
                }`}
              >
                {rememberLastStudio ? "Remember last studio" : "Do not remember"}
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-2">
              <BellRing className="h-5 w-5 text-[var(--accent-coral)]" />
              <p className="text-sm font-semibold">Sync status</p>
            </CardHeader>
            <CardContent className="muted text-xs">
              {mounted ? saveState : "Synced to your account."}
            </CardContent>
          </Card>

          {initialOnboarding ? (
            <Card className="md:col-span-2">
              <CardHeader className="space-y-2">
                <Stars className="h-5 w-5 text-[var(--accent-sky)]" />
                <p className="text-sm font-semibold">Curriculum profile</p>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="rounded-[22px] bg-white/12 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent-coral)]">
                    {initialOnboarding.country || "Country"} • {initialOnboarding.curriculum_stage || "Stage"}
                  </p>
                  <p className="muted mt-2 text-xs">{(initialOnboarding.subjects ?? []).join(", ") || "No subjects saved yet."}</p>
                </div>
                <a
                  href="/onboarding?redo=1"
                  className="inline-flex w-full items-center justify-center rounded-[18px] bg-white/12 px-4 py-3 text-sm font-semibold transition hover:bg-white/18"
                >
                  Redo personalisation quiz
                </a>
                <div className="grid gap-3 md:grid-cols-2">
                  {(initialOnboarding.subjects ?? []).map((subject) => {
                    const examBoardOptions =
                      onboardingOptions.examBoards[initialOnboarding.country]?.[initialOnboarding.curriculum_stage] ??
                      onboardingOptions.examBoards[initialOnboarding.country]?.Other ??
                      [];
                    const showTier =
                      initialOnboarding.country === "United Kingdom" &&
                      initialOnboarding.curriculum_stage === "GCSE" &&
                      onboardingOptions.tieredSubjects.includes(subject);

                    return (
                      <div key={subject} className="rounded-[22px] bg-white/10 p-4">
                        <p className="font-semibold">{subject}</p>
                        {examBoardOptions.length ? (
                          <label className="mt-3 block text-xs font-semibold">
                            Exam board
                            <select
                              value={examBoards[subject] || ""}
                              onChange={(event) => {
                                const next = { ...examBoards, [subject]: event.target.value };
                                setExamBoards(next);
                                void patchOnboarding(next, subjectTiers);
                              }}
                              className="mt-2 w-full rounded-[16px] border border-white/12 bg-white/10 px-3 py-2 text-sm outline-none"
                            >
                              <option value="">Not sure yet</option>
                              {examBoardOptions.map((board) => (
                                <option key={board}>{board}</option>
                              ))}
                            </select>
                          </label>
                        ) : null}
                        {showTier ? (
                          <div className="mt-3">
                            <p className="text-xs font-semibold">Tier</p>
                            <div className="mt-2 flex gap-2">
                              {["Foundation", "Higher"].map((tier) => (
                                <button
                                  key={`${subject}-${tier}`}
                                  type="button"
                                  onClick={() => {
                                    const next = { ...subjectTiers, [subject]: tier };
                                    setSubjectTiers(next);
                                    void patchOnboarding(examBoards, next);
                                  }}
                                  className={`rounded-full px-3 py-2 text-xs font-medium transition ${
                                    subjectTiers[subject] === tier
                                      ? "bg-[linear-gradient(135deg,rgba(255,125,89,0.2),rgba(57,208,255,0.18))]"
                                      : "bg-white/12"
                                  }`}
                                >
                                  {tier}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
