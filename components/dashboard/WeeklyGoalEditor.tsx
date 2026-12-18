"use client";

import * as React from "react";
import { Check, LoaderCircle, Target } from "lucide-react";

/**
 * Weekly focus goal.
 *
 * Null until the student sets one: ScholarMind never invents a target and then
 * shows a percentage against it. Progress is only displayed once a real goal
 * is stored, and it counts only completed focus-timer blocks recorded in
 * `study_learning_activity`.
 */
const PRESETS = [
  { minutes: 120, label: "2h" },
  { minutes: 300, label: "5h" },
  { minutes: 600, label: "10h" }
];

export function WeeklyGoalEditor({
  goalMinutes,
  focusedMinutesThisWeek
}: {
  goalMinutes: number | null;
  focusedMinutesThisWeek: number;
}) {
  const [editing, setEditing] = React.useState(false);
  const [goal, setGoal] = React.useState<number | null>(goalMinutes);
  const [draftHours, setDraftHours] = React.useState(
    goalMinutes ? String(Math.round((goalMinutes / 60) * 10) / 10) : ""
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  const saveGoal = async (minutes: number | null) => {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weeklyGoalMinutes: minutes })
      });
      const json = await response.json();
      if (!response.ok) throw new Error(typeof json.error === "string" ? json.error : "Unable to save that goal.");
      setGoal(minutes);
      setEditing(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save that goal.");
    } finally {
      setSaving(false);
    }
  };

  const submitHours = () => {
    const hours = Number(draftHours);
    if (!Number.isFinite(hours) || hours <= 0) {
      setError("Enter a number of hours greater than 0.");
      return;
    }
    const minutes = Math.round(hours * 60);
    if (minutes < 5 || minutes > 10080) {
      setError("Choose between 0.1 and 168 hours.");
      return;
    }
    void saveGoal(minutes);
  };

  const percentDone =
    goal && goal > 0 ? Math.max(0, Math.min(100, Math.round((focusedMinutesThisWeek / goal) * 100))) : null;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
          <Target className="h-3.5 w-3.5 text-[color:var(--accent-mint)]" aria-hidden="true" />
          Weekly focus goal
        </p>
        {!editing ? (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setError("");
            }}
            className="text-[11px] font-semibold text-[color:var(--accent-sky)] hover:underline"
          >
            {goal ? "Edit goal" : "Set a goal"}
          </button>
        ) : null}
      </div>

      {goal && percentDone !== null && !editing ? (
        <div className="mt-3">
          <p className="font-display text-2xl font-semibold tabular-nums text-[color:var(--text-1)]">
            {focusedMinutesThisWeek} <span className="text-sm font-medium text-[color:var(--text-3)]">/ {goal} min</span>
          </p>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-white/8"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentDone}
            aria-label="Progress toward your weekly focus goal"
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${percentDone}%`,
                background: "linear-gradient(90deg, var(--accent-mint), var(--accent-sky))"
              }}
            />
          </div>
          <p className="mt-2 text-[11px] leading-5 text-[color:var(--text-3)]">
            {percentDone}% of the goal you set, from completed focus-timer blocks this week.
          </p>
        </div>
      ) : null}

      {!goal && !editing ? (
        <p className="mt-2 text-xs leading-6 text-[color:var(--text-2)]">
          No goal set. Choose one if you want a target — we will only show a percentage against a goal you picked.
        </p>
      ) : null}

      {editing ? (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.minutes}
                type="button"
                onClick={() => void saveGoal(preset.minutes)}
                disabled={saving}
                className="inline-flex min-h-9 items-center rounded-full border border-[color:var(--surface-border)] px-3 text-[11px] font-semibold text-[color:var(--text-2)] hover:border-[rgba(233,206,154,0.5)]"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[color:var(--text-3)]">
              Or
              <input
                type="number"
                min={0.1}
                max={168}
                step={0.5}
                value={draftHours}
                onChange={(event) => setDraftHours(event.target.value)}
                className="w-16 rounded-[10px] border border-[color:var(--surface-border)] bg-white/6 px-2 py-1.5 text-xs text-[color:var(--text-1)] outline-none focus:border-[var(--accent-sky)]"
                aria-label="Weekly goal in hours"
              />
              hours
            </label>
            <button
              type="button"
              onClick={submitHours}
              disabled={saving}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white/10 px-3 text-[11px] font-semibold text-[color:var(--text-1)] hover:bg-white/16 disabled:opacity-50"
            >
              {saving ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setError("");
              }}
              className="text-[11px] text-[color:var(--text-3)] hover:text-[color:var(--text-1)]"
            >
              Cancel
            </button>
          </div>
          {goal ? (
            <button
              type="button"
              onClick={() => void saveGoal(null)}
              disabled={saving}
              className="text-[11px] text-[color:var(--text-3)] underline hover:text-[color:var(--text-1)]"
            >
              Remove goal
            </button>
          ) : null}
          {error ? (
            <p role="alert" className="text-[11px] text-[color:var(--danger)]">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
