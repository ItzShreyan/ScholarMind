"use client";

import { BookOpen, GraduationCap, Landmark, School, UserRound } from "lucide-react";
import { onboardingOptions } from "@/lib/onboarding-options";
import { OptionTile } from "@/components/onboarding/wizard/OptionTile";
import type { OnboardingFormState } from "@/components/onboarding/wizard/types";

const LEVEL_META: Record<string, { hint: string; Icon: typeof School }> = {
  "GCSE / High school": { hint: "Years 10–11", Icon: School },
  "A-Level / Sixth form": { hint: "Years 12–13", Icon: GraduationCap },
  University: { hint: "Undergraduate or postgraduate", Icon: Landmark },
  "Adult learner": { hint: "Studying for yourself", Icon: BookOpen },
  "Adult / non-school testing": { hint: "Professional or access exams", Icon: BookOpen },
  Other: { hint: "Something else", Icon: UserRound }
};

/**
 * Step 1 — Where are you studying?
 *
 * Same data as the original wizard: education level, country, curriculum stage
 * and an optional region. Irrelevant combinations stay hidden because a stage
 * is only meaningful once one is chosen.
 */
export function StepStudying({
  form,
  onChange
}: {
  form: OnboardingFormState;
  onChange: (patch: Partial<OnboardingFormState>) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2.5 text-sm font-semibold text-[color:var(--text-1)]">Education level</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {onboardingOptions.levels.map((level) => {
            const meta = LEVEL_META[level] ?? { hint: "", Icon: GraduationCap };
            const Icon = meta.Icon;
            return (
              <OptionTile
                key={level}
                label={level}
                hint={meta.hint}
                icon={<Icon className="h-4 w-4" aria-hidden="true" />}
                selected={form.educationLevel === level}
                onClick={() => onChange({ educationLevel: level })}
              />
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-semibold text-[color:var(--text-1)]">
          Country
          <select
            value={form.country}
            onChange={(event) => onChange({ country: event.target.value, curriculumStage: "" })}
            className="mt-2 w-full rounded-[16px] border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-4 py-3 text-sm font-normal text-[color:var(--text-1)] outline-none focus:border-[var(--accent-sky)]"
          >
            {onboardingOptions.countries.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold text-[color:var(--text-1)]">
          Curriculum / stage
          <select
            value={form.curriculumStage}
            onChange={(event) => onChange({ curriculumStage: event.target.value })}
            className="mt-2 w-full rounded-[16px] border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-4 py-3 text-sm font-normal text-[color:var(--text-1)] outline-none focus:border-[var(--accent-sky)]"
          >
            <option value="">Choose a stage</option>
            {onboardingOptions.stages.map((stage) => (
              <option key={stage} value={stage}>
                {stage}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block text-sm font-semibold text-[color:var(--text-1)]">
        State / region <span className="font-normal text-[color:var(--text-3)]">(optional)</span>
        <input
          value={form.stateRegion}
          onChange={(event) => onChange({ stateRegion: event.target.value })}
          placeholder="e.g. England, California, NSW"
          className="mt-2 w-full rounded-[16px] border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-4 py-3 text-sm font-normal text-[color:var(--text-1)] outline-none focus:border-[var(--accent-sky)]"
        />
      </label>
    </div>
  );
}
