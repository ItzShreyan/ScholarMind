"use client";

import { onboardingOptions } from "@/lib/onboarding-options";
import { OptionTile } from "@/components/onboarding/wizard/OptionTile";
import { toggleValue, type OnboardingFormState } from "@/components/onboarding/wizard/types";

/**
 * Step 2 — What are you revising?
 *
 * Preserves the original conditional logic exactly: exam-board choices appear
 * only for a country/stage that has boards, and GCSE tier choices appear only
 * for tiered subjects in the UK GCSE pathway.
 */
export function StepSubjects({
  form,
  onChange
}: {
  form: OnboardingFormState;
  onChange: (patch: Partial<OnboardingFormState>) => void;
}) {
  const examBoardOptions =
    onboardingOptions.examBoards[form.country]?.[form.curriculumStage] ??
    onboardingOptions.examBoards[form.country]?.Other ??
    [];

  const tieredSelected = form.subjects.filter((subject) =>
    onboardingOptions.tieredSubjects.includes(subject)
  );
  const shouldAskTier =
    form.country === "United Kingdom" && form.curriculumStage === "GCSE" && tieredSelected.length > 0;

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2.5 text-sm font-semibold text-[color:var(--text-1)]">Subjects</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {onboardingOptions.subjects.map((subject) => (
            <OptionTile
              key={subject}
              label={subject}
              selected={form.subjects.includes(subject)}
              onClick={() => onChange({ subjects: toggleValue(form.subjects, subject) })}
            />
          ))}
        </div>
      </div>

      {examBoardOptions.length > 0 && form.subjects.length > 0 ? (
        <div className="rounded-[20px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4">
          <p className="text-sm font-semibold text-[color:var(--text-1)]">Exam board</p>
          <p className="mt-1 text-xs text-[color:var(--text-3)]">
            Choose the board for each subject where it matters. You can change this later in settings.
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {form.subjects.map((subject) => (
              <label key={subject} className="block text-xs font-semibold text-[color:var(--text-2)]">
                {subject}
                <select
                  value={form.examBoards[subject] || ""}
                  onChange={(event) =>
                    onChange({ examBoards: { ...form.examBoards, [subject]: event.target.value } })
                  }
                  className="mt-1.5 w-full rounded-[14px] border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-3 py-2.5 text-sm font-normal text-[color:var(--text-1)] outline-none focus:border-[var(--accent-sky)]"
                >
                  <option value="">Not sure yet</option>
                  {examBoardOptions.map((board) => (
                    <option key={board} value={board}>
                      {board}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {shouldAskTier ? (
        <div className="rounded-[20px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4">
          <p className="text-sm font-semibold text-[color:var(--text-1)]">Tier, where applicable</p>
          <p className="mt-1 text-xs text-[color:var(--text-3)]">
            For GCSE subjects with tiers, choose Foundation or Higher.
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {tieredSelected.map((subject) => (
              <div key={subject}>
                <p className="mb-1.5 text-xs font-semibold text-[color:var(--text-2)]">{subject}</p>
                <div className="flex gap-2">
                  {["Foundation", "Higher"].map((tier) => (
                    <button
                      key={`${subject}-${tier}`}
                      type="button"
                      aria-pressed={form.subjectTiers[subject] === tier}
                      onClick={() =>
                        onChange({ subjectTiers: { ...form.subjectTiers, [subject]: tier } })
                      }
                      className={`min-h-10 flex-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                        form.subjectTiers[subject] === tier
                          ? "border-[rgba(233,206,154,0.65)] bg-[rgba(233,206,154,0.14)] text-[color:var(--text-1)]"
                          : "border-[color:var(--surface-border)] text-[color:var(--text-3)] hover:text-[color:var(--text-1)]"
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <label className="block text-sm font-semibold text-[color:var(--text-1)]">
        University or custom subject{" "}
        <span className="font-normal text-[color:var(--text-3)]">(optional)</span>
        <input
          value={form.universitySubject}
          onChange={(event) => onChange({ universitySubject: event.target.value })}
          placeholder="e.g. Medicine, Law, Mechanical Engineering"
          className="mt-2 w-full rounded-[16px] border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-4 py-3 text-sm font-normal text-[color:var(--text-1)] outline-none focus:border-[var(--accent-sky)]"
        />
      </label>
    </div>
  );
}
