"use client";

import * as React from "react";
import { CheckCircle2, Layers, ListChecks, XCircle } from "lucide-react";

/**
 * Showcase chapter 3 — Practise.
 *
 * Includes a realistic interactive sample question so the student can feel how
 * checking an answer works. The question is illustrative; it is not claimed to
 * come from the student's material.
 */
const OPTIONS = [
  { key: "A", text: "The object keeps moving at constant speed in a straight line." },
  { key: "B", text: "The object decelerates until the resultant force disappears." },
  { key: "C", text: "The object accelerates in the direction of the resultant force." },
  { key: "D", text: "The object only moves when the resultant force is exactly zero." }
] as const;
const CORRECT = "C";

export function ChapterPractise() {
  const [selected, setSelected] = React.useState<string | null>(null);
  const answered = selected !== null;
  const isCorrect = selected === CORRECT;

  return (
    <div className="grid items-center gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      <div>
        <p className="label text-[color:var(--accent-mint)]">Chapter 3 · Practise</p>
        <h2 className="display-section mt-3 text-[color:var(--text-1)]">Turn understanding into confidence.</h2>
        <p className="mt-4 max-w-md text-sm leading-7 text-[color:var(--text-2)]">
          Testing yourself is how knowledge sticks. Generate quizzes, flashcards and full exam
          questions from the same sources you study from — then check each answer.
        </p>

        <ul className="mt-5 space-y-2.5 text-sm text-[color:var(--text-2)]">
          {[
            "Multiple-choice quizzes with worked explanations",
            "Flashcards for quick active-recall practice",
            "Exam-style questions and full mock papers",
            "Practice tools that tell you why an answer is right or wrong"
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--accent-mint)]" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="panel rounded-[26px] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
            <Layers className="h-3.5 w-3.5 text-[color:var(--accent-mint)]" aria-hidden="true" />
            Sample question
          </p>
          <span className="text-[10px] text-[color:var(--text-3)]">Try it — tap an option</span>
        </div>

        <p className="mt-3 text-sm font-semibold leading-6 text-[color:var(--text-1)]">
          A resultant force acts on an object. What happens next?
        </p>

        <div className="mt-3 grid gap-2" role="radiogroup" aria-label="Sample quiz options">
          {OPTIONS.map((option) => {
            const chosen = selected === option.key;
            const revealCorrect = answered && option.key === CORRECT;
            const revealWrong = answered && chosen && option.key !== CORRECT;
            return (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={chosen}
                onClick={() => setSelected(option.key)}
                className={`flex min-h-11 items-start gap-2.5 rounded-[14px] border px-3 py-2.5 text-left text-xs leading-5 transition-colors ${
                  revealCorrect
                    ? "border-[rgba(143,194,172,0.7)] bg-[rgba(143,194,172,0.12)] text-[color:var(--text-1)]"
                    : revealWrong
                      ? "border-[rgba(226,121,108,0.7)] bg-[rgba(226,121,108,0.1)] text-[color:var(--text-1)]"
                      : "border-[color:var(--surface-border)] bg-white/3 text-[color:var(--text-2)] hover:border-[rgba(233,206,154,0.4)]"
                }`}
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-semibold text-[color:var(--text-2)]">
                  {option.key}
                </span>
                <span className="flex-1">{option.text}</span>
                {revealCorrect ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--success)]" aria-hidden="true" />
                ) : null}
                {revealWrong ? (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--danger)]" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div aria-live="polite" className="min-h-[2.5rem]">
          {answered ? (
            <p className="mt-2.5 text-xs leading-5 text-[color:var(--text-2)]">
              {isCorrect ? "Correct. " : "Not quite. "}
              A resultant force makes the object accelerate in the direction of that force.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
