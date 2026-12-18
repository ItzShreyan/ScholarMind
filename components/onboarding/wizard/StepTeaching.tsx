"use client";

import { onboardingOptions } from "@/lib/onboarding-options";
import { OptionTile } from "@/components/onboarding/wizard/OptionTile";
import { toggleValue, type OnboardingFormState } from "@/components/onboarding/wizard/types";

/**
 * Step 3 — How should your tutor teach?
 *
 * Preserves the real option lists and the data they map to: learning style
 * (multi-select), main goal (single-select) and discovery source
 * (multi-select).
 */
export function StepTeaching({
  form,
  onChange
}: {
  form: OnboardingFormState;
  onChange: (patch: Partial<OnboardingFormState>) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2.5 text-sm font-semibold text-[color:var(--text-1)]">
          Learning style <span className="font-normal text-[color:var(--text-3)]">— pick any that help</span>
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {onboardingOptions.learningStyles.map((style) => (
            <OptionTile
              key={style}
              label={style}
              selected={form.learningStyle.includes(style)}
              onClick={() => onChange({ learningStyle: toggleValue(form.learningStyle, style) })}
            />
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2.5 text-sm font-semibold text-[color:var(--text-1)]">Main goal</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {onboardingOptions.goals.map((goal) => (
            <OptionTile
              key={goal}
              label={goal}
              selected={form.goal === goal}
              onClick={() => onChange({ goal })}
            />
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2.5 text-sm font-semibold text-[color:var(--text-1)]">
          How did you find ScholarMind?{" "}
          <span className="font-normal text-[color:var(--text-3)]">(optional)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {onboardingOptions.discovery.map((source) => {
            const selected = form.discoverySource.includes(source);
            return (
              <button
                key={source}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ discoverySource: toggleValue(form.discoverySource, source) })}
                className={`inline-flex min-h-10 items-center rounded-full border px-3.5 text-xs font-medium transition-colors ${
                  selected
                    ? "border-[rgba(233,206,154,0.65)] bg-[rgba(233,206,154,0.14)] text-[color:var(--text-1)]"
                    : "border-[color:var(--surface-border)] text-[color:var(--text-3)] hover:text-[color:var(--text-1)]"
                }`}
              >
                {source}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
