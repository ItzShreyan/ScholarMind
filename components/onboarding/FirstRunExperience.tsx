"use client";

import * as React from "react";
import { SkipForward, Volume2, VolumeX } from "lucide-react";
import { WelcomeCinematic } from "@/components/onboarding/WelcomeCinematic";
import { ProductShowcase } from "@/components/onboarding/ProductShowcase";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import {
  CinematicSoundEngine,
  readSoundPreference,
  writeSoundPreference
} from "@/lib/audio/cinematic-sound";

type Stage = "welcome" | "showcase" | "profile";

/**
 * The complete first-run journey for a genuinely new student:
 *
 *   1. Welcome cinematic (the real 3D campus rising from darkness)
 *   2. Interactive product showcase (four chapters)
 *   3. The existing study-profile questionnaire (redesigned, same data)
 *   4. Redirect to /dashboard, where the one-time opening animation plays
 *
 * Sound always starts muted. `Enable sound` opts in from a real user gesture;
 * the choice is remembered. Reduced motion users can skip straight through.
 */
export function FirstRunExperience() {
  const [stage, setStage] = React.useState<Stage>("welcome");
  const [soundOn, setSoundOn] = React.useState(false);
  const engineRef = React.useRef<CinematicSoundEngine | null>(null);

  React.useEffect(() => {
    engineRef.current = new CinematicSoundEngine();
    // Reading the preference confirms storage availability; audio still waits
    // for an explicit gesture before it can ever start.
    readSoundPreference();
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, [stage]);

  const playSound = React.useCallback((name: Parameters<CinematicSoundEngine["play"]>[0]) => {
    engineRef.current?.play(name);
  }, []);

  const enableSound = () => {
    const enabled = engineRef.current?.enable() ?? false;
    if (!enabled) return;
    setSoundOn(true);
    writeSoundPreference("on");
    playSound("swell");
  };

  const disableSound = () => {
    engineRef.current?.disable();
    setSoundOn(false);
    writeSoundPreference("off");
  };

  const goToShowcase = () => setStage("showcase");
  const goToProfile = () => {
    playSound("complete");
    setStage("profile");
  };

  return (
    <>
      {stage === "welcome" ? (
        <WelcomeCinematic onComplete={goToShowcase} onSound={playSound} />
      ) : null}

      {stage === "showcase" ? (
        <ProductShowcase onComplete={goToProfile} onChapterChange={() => playSound("page")} />
      ) : null}

      {stage === "profile" ? <OnboardingWizard /> : null}

      {stage !== "profile" ? (
        <div className="fixed right-3 top-3 z-50 flex items-center gap-2 sm:right-5 sm:top-5">
          <button
            type="button"
            onClick={soundOn ? disableSound : enableSound}
            aria-pressed={soundOn}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[rgba(243,240,233,0.2)] bg-[rgba(8,13,18,0.78)] px-3.5 text-[11px] font-semibold text-[color:var(--text-2)] backdrop-blur-sm transition-colors hover:border-[rgba(233,206,154,0.55)] hover:text-[color:var(--text-1)]"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 text-[color:var(--accent-gold)]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {soundOn ? "Sound on" : "Enable sound"}
          </button>

          {stage === "welcome" ? (
            <button
              type="button"
              onClick={goToShowcase}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[rgba(243,240,233,0.16)] bg-[rgba(8,13,18,0.7)] px-3.5 text-[11px] font-semibold text-[color:var(--text-2)] backdrop-blur-sm transition-colors hover:border-[rgba(243,240,233,0.3)] hover:text-[color:var(--text-1)]"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              Skip introduction
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
