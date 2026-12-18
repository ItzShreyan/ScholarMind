"use client";

import * as React from "react";
import { m, useReducedMotion } from "framer-motion";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { DashboardWorld } from "@/components/dashboard/DashboardWorld";
import { ContinueStudyingCard } from "@/components/dashboard/ContinueStudyingCard";
import { WeeklyActivityChart } from "@/components/dashboard/WeeklyActivityChart";
import { StudyStatsGrid } from "@/components/dashboard/StudyStatsGrid";
import { RecentStudiesList } from "@/components/dashboard/RecentStudiesList";
import { RevisionPanel } from "@/components/dashboard/RevisionPanel";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { StudyMaterialsPanel } from "@/components/dashboard/StudyMaterialsPanel";
import { MobileBottomNav } from "@/components/dashboard/MobileBottomNav";
import { DashboardRevealOverlay } from "@/components/dashboard/DashboardRevealOverlay";
import { FocusMusicDock } from "@/components/dashboard/FocusMusicDock";
import { completeFirstLaunch } from "@/app/actions/first-launch";
import type { LearningOverview } from "@/lib/learning/types";

/**
 * The authenticated dashboard experience.
 *
 * One client tree so the one-time opening sequence can coordinate the world
 * (a single three.js canvas, never remounted between reveal and dashboard) with
 * the interface that fades in around it. The header and mobile bottom nav are
 * rendered in here so the desktop and mobile compositions stay consistent.
 */
type DashboardExperienceProps = {
  email?: string;
  firstName?: string;
  greeting: "Morning" | "Afternoon" | "Evening";
  overview: LearningOverview;
  /** True only for a new student who has completed the questionnaire. */
  firstLaunch: boolean;
};

export function DashboardExperience({
  email,
  firstName,
  greeting,
  overview,
  firstLaunch
}: DashboardExperienceProps) {
  const [revealing, setRevealing] = React.useState(firstLaunch);
  const [introProgress, setIntroProgress] = React.useState(firstLaunch ? 0 : 1);
  const persistedRef = React.useRef(false);
  const reduced = useReducedMotion();

  const finishReveal = React.useCallback(() => {
    setRevealing(false);
    setIntroProgress(1);
  }, []);

  // Reduced motion: skip the fly-in, but still record completion.
  React.useEffect(() => {
    if (!revealing) return;
    if (reduced || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      finishReveal();
    }
  }, [finishReveal, reduced, revealing]);

  // Persist completion (server-side) as soon as the reveal ends or is skipped.
  React.useEffect(() => {
    if (revealing || !firstLaunch || persistedRef.current) return;
    persistedRef.current = true;
    void completeFirstLaunch();
  }, [firstLaunch, revealing]);

  const displayName = firstName?.trim() || "there";
  const continueStudio = overview.continueStudio;

  const reveal = !reduced
    ? {
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 }
      }
    : undefined;

  return (
    <div className="min-h-screen">
      {revealing ? null : (
        <m.div {...(reveal ?? {})} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <DashboardHeader email={email} firstName={firstName} mobileNavigation="none" />
        </m.div>
      )}

      <main
        id="learning-world"
        className="mx-auto w-full max-w-[1440px] px-3 pb-28 pt-4 sm:px-5 lg:px-8 lg:pb-10"
      >
        {revealing ? null : (
          <m.header
            {...(reveal ?? {})}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
            className="mb-4"
          >
            <p className="label text-[color:var(--accent-gold)]">Your learning world</p>
            <h1 className="mt-1.5 font-display text-[30px] font-semibold leading-tight text-[color:var(--text-1)] sm:text-4xl">
              {greeting}, {displayName}.
            </h1>
            <p className="mt-1 text-sm text-[color:var(--text-2)]">{"Let's make today's study count."}</p>
          </m.header>
        )}

        {/* The 3D world — the centrepiece. */}
        <m.div
          {...(reveal ?? {})}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: revealing ? 0 : 0.08 }}
        >
          <DashboardWorld
            overview={overview}
            playIntro={revealing}
            stageClassName={
              revealing
                ? "h-[64svh] sm:h-[70svh]"
                : "h-[300px] sm:h-[380px] lg:h-[clamp(430px,46vh,560px)]"
            }
            showLabels={!revealing}
            hideControls={revealing}
            onIntroProgress={setIntroProgress}
            onIntroComplete={finishReveal}
          />
        </m.div>

        {revealing ? null : (
          <div className="mt-6 space-y-6 lg:mt-7 lg:space-y-7">
            {/* Continue studying + weekly activity */}
            <div className="grid gap-5 lg:grid-cols-[1.12fr_0.88fr]">
              <m.div {...(reveal ?? {})} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}>
                <ContinueStudyingCard studio={continueStudio} studioCount={overview.studios.length} />
              </m.div>
              <m.section
                {...(reveal ?? {})}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.16 }}
                className="rounded-[26px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-5 sm:p-6"
              >
                <WeeklyActivityChart days={overview.activityByDay} weekActionCount={overview.weekActionCount} />
              </m.section>
            </div>

            {/* Real study statistics */}
            <m.div {...(reveal ?? {})} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.22 }}>
              <StudyStatsGrid overview={overview} />
            </m.div>

            {/* Recent studies + revision */}
            <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr]">
              <m.div {...(reveal ?? {})} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.28 }}>
                <RecentStudiesList studios={overview.studios} activeStudioId={continueStudio?.id ?? null} />
              </m.div>
              <m.section
                {...(reveal ?? {})}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.34 }}
                className="rounded-[26px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-5 sm:p-6"
              >
                <RevisionPanel review={overview.review} />
              </m.section>
            </div>

            {/* Quick actions + recent materials */}
            <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr]">
              <m.div {...(reveal ?? {})} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.4 }}>
                <QuickActions studioCount={overview.studios.length} />
              </m.div>
              <m.section
                {...(reveal ?? {})}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.46 }}
                className="rounded-[26px] border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-5 sm:p-6"
              >
                <StudyMaterialsPanel materials={overview.recentMaterials} />
              </m.section>
            </div>
          </div>
        )}
      </main>

      {revealing ? (
        <DashboardRevealOverlay firstName={firstName} progress={introProgress} onSkip={finishReveal} />
      ) : (
        <>
          <MobileBottomNav />
          <FocusMusicDock />
        </>
      )}
    </div>
  );
}
