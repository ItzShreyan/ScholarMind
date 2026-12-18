"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle, Sparkles } from "lucide-react";
import { StepStudying } from "@/components/onboarding/wizard/StepStudying";
import { StepSubjects } from "@/components/onboarding/wizard/StepSubjects";
import { StepTeaching } from "@/components/onboarding/wizard/StepTeaching";
import {
  INITIAL_ONBOARDING_FORM,
  type OnboardingFormState
} from "@/components/onboarding/wizard/types";
import { normalizeErrorMessage } from "@/lib/ai/util";

/**
 * The existing three-step study-profile questionnaire, redesigned.
 *
 * Questions, option lists and the payload sent to `POST /api/onboarding` are
 * unchanged. Only the presentation changed: a guided conversation feel, a
 * visible progress trail, smooth transitions between steps, and an answer is
 * never discarded when moving backwards.
 */
type StepId = 0 | 1 | 2;

const STEPS = [
  {
    title: "Where are you studying?",
    copy: "This helps ScholarMind speak the right school language and level.",
    ready: (form: OnboardingFormState) =>
      Boolean(form.educationLevel && form.country && form.curriculumStage)
  },
  {
    title: "What are you revising?",
    copy: "Pick the subjects your tutor should prioritise.",
    ready: (form: OnboardingFormState) =>
      form.subjects.length > 0 || Boolean(form.universitySubject.trim())
  },
  {
    title: "How should your tutor teach?",
    copy: "Explanations, notes, quizzes and revision will be shaped around this.",
    ready: (form: OnboardingFormState) => form.learningStyle.length > 0 && Boolean(form.goal)
  }
] as const;

export function OnboardingWizard() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [form, setForm] = React.useState<OnboardingFormState>(INITIAL_ONBOARDING_FORM);
  const [step, setStep] = React.useState<StepId>(0);
  const [direction, setDirection] = React.useState<1 | -1>(1);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  const readyStates = STEPS.map((item) => item.ready(form));
  const currentReady = readyStates[step];

  const updateForm = (patch: Partial<OnboardingFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
    if (error) setError("");
  };

  const goTo = (next: StepId) => {
    if (next === step) return;
    setDirection(next > step ? 1 : -1);
    setStep(next);
    if (error) setError("");
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(normalizeErrorMessage(json.error, "Unable to save your profile."));
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (saveError) {
      setError(normalizeErrorMessage(saveError, "Unable to save your profile."));
    } finally {
      setSaving(false);
    }
  };

  const transition = reduced
    ? { duration: 0 }
    : { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <main className="mx-auto flex min-h-[100svh] w-full max-w-4xl items-start px-4 py-8 sm:px-6 lg:items-center lg:py-12">
      <section className="w-full">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label text-[color:var(--accent-gold)]">Your study profile</p>
            <h1 className="mt-1.5 font-display text-2xl font-semibold text-[color:var(--text-1)] sm:text-3xl">
              A few choices, then your world opens
            </h1>
          </div>

          <div className="flex items-center gap-2" aria-label="Progress">
            {STEPS.map((item, index) => {
              const done = readyStates[index];
              const active = index === step;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => goTo(index as StepId)}
                  aria-current={active ? "step" : undefined}
                  aria-label={`Step ${index + 1}: ${item.title}${done ? " (complete)" : ""}`}
                  className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                    active
                      ? "border-[rgba(233,206,154,0.6)] bg-[rgba(233,206,154,0.14)] text-[color:var(--text-1)]"
                      : done
                        ? "border-[rgba(143,194,172,0.45)] text-[color:var(--accent-mint)]"
                        : "border-[color:var(--surface-border)] text-[color:var(--text-3)]"
                  }`}
                >
                  {done ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <span>{index + 1}</span>}
                  <span className="hidden sm:inline">{index + 1}/3</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 rounded-[26px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-5 sm:p-6">
          <div className="mb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--accent-sky)]">
              Step {step + 1} of {STEPS.length}
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold text-[color:var(--text-1)]">
              {STEPS[step].title}
            </h2>
            <p className="mt-1 text-xs leading-5 text-[color:var(--text-3)]">{STEPS[step].copy}</p>
          </div>

          <div className="relative min-h-[280px]">
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <m.div
                key={step}
                custom={direction}
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: direction * 22 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: direction * -22 }}
                transition={transition}
              >
                {step === 0 ? <StepStudying form={form} onChange={updateForm} /> : null}
                {step === 1 ? <StepSubjects form={form} onChange={updateForm} /> : null}
                {step === 2 ? <StepTeaching form={form} onChange={updateForm} /> : null}
              </m.div>
            </AnimatePresence>
          </div>

          {error ? (
            <div
              role="alert"
              className="mt-5 rounded-[16px] border border-[rgba(226,121,108,0.4)] bg-[rgba(226,121,108,0.1)] px-4 py-3 text-sm text-[color:var(--text-1)]"
            >
              {error}
            </div>
          ) : null}

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-[color:var(--surface-border)] pt-4">
            <button
              type="button"
              onClick={() => goTo(Math.max(0, step - 1) as StepId)}
              disabled={step === 0 || saving}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text-1)] disabled:opacity-30"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>

            {step < 2 ? (
              <button
                type="button"
                onClick={() => goTo((step + 1) as StepId)}
                disabled={!currentReady}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-[color:var(--primary-fg)] disabled:opacity-40"
                style={{
                  background:
                    "linear-gradient(135deg, var(--primary-from), var(--primary-via) 55%, var(--primary-to))"
                }}
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={save}
                disabled={!currentReady || saving}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-[color:var(--primary-fg)] disabled:opacity-40"
                style={{
                  background:
                    "linear-gradient(135deg, var(--primary-from), var(--primary-via) 55%, var(--primary-to))"
                }}
              >
                {saving ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {saving ? "Saving…" : "Save and open my world"}
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-[color:var(--text-3)]">
          You can change these answers later in settings. Nothing is shared with anyone else.
        </p>
      </section>
    </main>
  );
}
