"use client";

import * as React from "react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, SkipForward } from "lucide-react";
import { ChapterCollect } from "@/components/onboarding/showcase/ChapterCollect";
import { ChapterUnderstand } from "@/components/onboarding/showcase/ChapterUnderstand";
import { ChapterPractise } from "@/components/onboarding/showcase/ChapterPractise";
import { ChapterRemember } from "@/components/onboarding/showcase/ChapterRemember";

/**
 * Stage 2 of the first-run experience: the interactive product showcase.
 *
 * Four chapters, each demonstrating a real part of ScholarMind with a faithful
 * interface preview. The student can move backwards and forwards freely, and
 * skip straight to their study profile.
 */
type Chapter = {
  id: string;
  label: string;
  Component: React.ComponentType;
};

const CHAPTERS: Chapter[] = [
  { id: "collect", label: "Collect", Component: ChapterCollect },
  { id: "understand", label: "Understand", Component: ChapterUnderstand },
  { id: "practise", label: "Practise", Component: ChapterPractise },
  { id: "remember", label: "Remember", Component: ChapterRemember }
];

export function ProductShowcase({
  onComplete,
  onChapterChange
}: {
  onComplete: () => void;
  /** Called when the chapter changes, so the parent can play a sound. */
  onChapterChange?: () => void;
}) {
  const [index, setIndex] = React.useState(0);
  const [direction, setDirection] = React.useState<1 | -1>(1);
  const reduced = useReducedMotion();
  const chapter = CHAPTERS[index];
  const isFirst = index === 0;
  const isLast = index === CHAPTERS.length - 1;

  const goTo = (next: number) => {
    const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, next));
    if (clamped === index) return;
    setDirection(clamped > index ? 1 : -1);
    setIndex(clamped);
    onChapterChange?.();
  };

  return (
    <section
      aria-label="ScholarMind product showcase"
      className="relative flex min-h-[100svh] flex-col bg-[var(--bg)]"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-8 pt-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="label text-[color:var(--accent-gold)]">A quick tour</p>
            <p className="mt-1 font-display text-lg font-semibold text-[color:var(--text-1)]">
              What you can do in ScholarMind
            </p>
          </div>

          <ol className="flex items-center gap-1.5" aria-label="Showcase chapters">
            {CHAPTERS.map((item, itemIndex) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => goTo(itemIndex)}
                  aria-current={itemIndex === index ? "step" : undefined}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition-colors ${
                    itemIndex === index
                      ? "bg-[rgba(233,206,154,0.16)] text-[color:var(--accent-gold)]"
                      : "text-[color:var(--text-3)] hover:text-[color:var(--text-1)]"
                  }`}
                >
                  <span className="tabular-nums">{itemIndex + 1}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </header>

        <div className="relative mt-5 flex flex-1 items-center">
          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <m.div
              key={chapter.id}
              custom={direction}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: direction * 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: direction * -28 }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="w-full"
            >
              <chapter.Component />
            </m.div>
          </AnimatePresence>
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--surface-border)] pt-4">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={isFirst}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[color:var(--text-2)] transition-colors hover:text-[color:var(--text-1)] disabled:opacity-30"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[color:var(--text-3)] transition-colors hover:text-[color:var(--text-1)]"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              Skip tour
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-[color:var(--primary-fg)]"
                style={{
                  background:
                    "linear-gradient(135deg, var(--primary-from), var(--primary-via) 55%, var(--primary-to))"
                }}
              >
                Build my study profile
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goTo(index + 1)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-[color:var(--primary-fg)]"
                style={{
                  background:
                    "linear-gradient(135deg, var(--primary-from), var(--primary-via) 55%, var(--primary-to))"
                }}
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </section>
  );
}
