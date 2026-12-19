"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, BookOpen, Check, Sparkles } from "lucide-react";

/**
 * Four-stage cinematic email-verification unlocking transition.
 *
 * Security invariant: rendered ONLY when the server page (`app/auth/verify/page.tsx`)
 * confirmed a real Supabase session with a non-null `email_confirmed_at`.
 *
 * Stages:
 *   1 (0.0s) → Confirmation copy ("Email verified.")
 *   2 (0.9s) → Side panels calm & fade; envelope centers before the gate
 *   3 (1.7s) → Envelope opens, letter rises with checkmark, warm light beam hits
 *              circular gate, bolts retract in sequence, mechanism rotates,
 *              doors part, warm light pours through
 *   4 (3.6s) → Camera moves into the opening showing a dashboard/onboarding
 *              preview card, then navigates to `destination` at 4.9s
 *
 * Respects `prefers-reduced-motion` / `allowMotion === false`: skips timed
 * choreography and presents an immediate "Enter ScholarMind" action.
 */

type Props = {
  destination: string;
  firstName?: string | null;
  needsOnboarding?: boolean;
  allowMotion: boolean;
};

type Stage = 1 | 2 | 3 | 4;

const BOLT_POSITIONS = [
  { x1: 205, y1: 112, x2: 205, y2: 76, dx: 0, dy: -28 },
  { x1: 277, y1: 148, x2: 313, y2: 148, dx: 28, dy: 0 },
  { x1: 205, y1: 224, x2: 205, y2: 260, dx: 0, dy: 28 },
  { x1: 133, y1: 148, x2: 97, y2: 148, dx: -28, dy: 0 }
];

export function VerificationSuccess({
  destination,
  firstName,
  needsOnboarding = false,
  allowMotion
}: Props) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>(1);
  const [skipped, setSkipped] = useState(false);

  const showCinema = allowMotion && !skipped;

  useEffect(() => {
    if (!showCinema) return;

    const t2 = window.setTimeout(() => setStage(2), 850);
    const t3 = window.setTimeout(() => setStage(3), 1650);
    const t4 = window.setTimeout(() => setStage(4), 3550);
    const tGo = window.setTimeout(() => router.replace(destination), 4850);

    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(tGo);
    };
  }, [destination, router, showCinema]);

  const handleSkip = () => {
    setSkipped(true);
    router.replace(destination);
  };

  return (
    <>
      <div className="auth-status auth-status--paper" data-tone="mint" aria-live="polite">
        <span className="auth-status__dot" aria-hidden="true" />
        Email verified
      </div>

      <p className="auth-hint" style={{ marginTop: "0.75rem" }}>
        Your email is confirmed. Your learning world is ready.
      </p>

      <div className="auth-actions">
        <Link className="auth-submit" href={destination}>
          <span className="auth-submit__label">
            {needsOnboarding ? "Start personalising ScholarMind" : "Enter ScholarMind"}
            <ArrowRight size={16} className="auth-submit__arrow" aria-hidden="true" />
          </span>
        </Link>
      </div>

      <AnimatePresence>
        {showCinema && stage >= 2 ? (
          <m.div
            key="verify-cinema"
            className="verify-cinema"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            aria-live="polite"
          >
            <button type="button" className="verify-cinema__skip" onClick={handleSkip}>
              Continue now →
            </button>

            <div className="verify-cinema__stage">
              <m.svg
                viewBox="0 0 410 310"
                className="verify-cinema__gate"
                aria-hidden="true"
                initial={{ scale: 1 }}
                animate={{ scale: stage === 4 ? 1.24 : 1 }}
                transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
              >
                <defs>
                  <radialGradient id="vc-bloom" cx="50%" cy="48%" r="52%">
                    <stop offset="0%" stopColor="#fff3d2" stopOpacity="0.95" />
                    <stop offset="42%" stopColor="#dca566" stopOpacity="0.48" />
                    <stop offset="100%" stopColor="#080d12" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="vc-bronze" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#f0d7a7" />
                    <stop offset="50%" stopColor="#c89452" />
                    <stop offset="100%" stopColor="#855a2c" />
                  </linearGradient>
                  <linearGradient id="vc-beam" x1="0%" y1="100%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="#fff4d6" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#dca566" stopOpacity="0.05" />
                  </linearGradient>
                  <clipPath id="vc-arch-clip">
                    <path d="M 110 262 L 110 148 A 95 95 0 0 1 300 148 L 300 262 Z" />
                  </clipPath>
                </defs>

                {/* Warm sanctuary light behind the gate */}
                <m.circle
                  cx={205}
                  cy={148}
                  r={125}
                  fill="url(#vc-bloom)"
                  initial={{ opacity: 0.15, scale: 0.8 }}
                  animate={{
                    opacity: stage >= 3 ? 1 : 0.25,
                    scale: stage >= 3 ? 1.15 : 0.85
                  }}
                  transition={{ duration: 1.1, delay: stage >= 3 ? 0.65 : 0 }}
                  style={{ transformOrigin: "205px 148px" }}
                />

                {/* Outer stone archway frame */}
                <path
                  d="M 102 266 L 102 148 A 103 103 0 0 1 308 148 L 308 266"
                  fill="none"
                  stroke="rgba(241,237,228,0.22)"
                  strokeWidth="3"
                />

                {/* Parting gateway leaves */}
                <g clipPath="url(#vc-arch-clip)">
                  <m.rect
                    x={108}
                    y={48}
                    width={97}
                    height={216}
                    fill="#101b24"
                    stroke="url(#vc-bronze)"
                    strokeWidth="1.5"
                    initial={{ x: 0 }}
                    animate={{ x: stage >= 3 ? -92 : 0 }}
                    transition={{ duration: 0.95, delay: stage >= 3 ? 0.85 : 0, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <m.rect
                    x={205}
                    y={48}
                    width={97}
                    height={216}
                    fill="#101b24"
                    stroke="url(#vc-bronze)"
                    strokeWidth="1.5"
                    initial={{ x: 0 }}
                    animate={{ x: stage >= 3 ? 92 : 0 }}
                    transition={{ duration: 0.95, delay: stage >= 3 ? 0.85 : 0, ease: [0.22, 1, 0.36, 1] }}
                  />
                </g>

                {/* Sequential locking bolts */}
                {BOLT_POSITIONS.map((bolt, index) => (
                  <m.line
                    key={index}
                    x1={bolt.x1}
                    y1={bolt.y1}
                    x2={bolt.x2}
                    y2={bolt.y2}
                    stroke="url(#vc-bronze)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    initial={{ x: 0, y: 0, opacity: 0.95 }}
                    animate={{
                      x: stage >= 3 ? bolt.dx : 0,
                      y: stage >= 3 ? bolt.dy : 0,
                      opacity: stage >= 3 ? 0 : 0.95
                    }}
                    transition={{
                      duration: 0.42,
                      delay: stage >= 3 ? 0.35 + index * 0.11 : 0,
                      ease: [0.22, 1, 0.36, 1]
                    }}
                  />
                ))}

                {/* Rotating central gate ring mechanism */}
                <m.g
                  initial={{ rotate: 0, opacity: 1, scale: 1 }}
                  animate={{
                    rotate: stage >= 3 ? 135 : 0,
                    opacity: stage >= 3 ? 0 : 1,
                    scale: stage >= 3 ? 0.78 : 1
                  }}
                  transition={{
                    rotate: { duration: 0.85, delay: stage >= 3 ? 0.52 : 0, ease: [0.22, 1, 0.36, 1] },
                    opacity: { duration: 0.35, delay: stage >= 3 ? 0.95 : 0 },
                    scale: { duration: 0.65, delay: stage >= 3 ? 0.75 : 0 }
                  }}
                  style={{ transformOrigin: "205px 148px" }}
                >
                  <circle cx={205} cy={148} r={62} fill="#0b151e" fillOpacity="0.92" stroke="url(#vc-bronze)" strokeWidth="8" />
                  <circle cx={205} cy={148} r={42} fill="none" stroke="rgba(233,206,154,0.4)" strokeWidth="1.5" strokeDasharray="5 6" />
                  {[0, 90, 180, 270].map((angle) => (
                    <line
                      key={angle}
                      x1={205}
                      y1={108}
                      x2={205}
                      y2={132}
                      stroke="#f0d7a7"
                      strokeWidth="3"
                      strokeLinecap="round"
                      transform={`rotate(${angle} 205 148)`}
                    />
                  ))}
                  <circle cx={205} cy={148} r={10} fill="url(#vc-bronze)" />
                </m.g>

                {/* Warm beam travelling from envelope letter into the gate */}
                <m.polygon
                  points="195,244 215,244 240,148 170,148"
                  fill="url(#vc-beam)"
                  initial={{ opacity: 0, scaleY: 0 }}
                  animate={{
                    opacity: stage === 3 ? [0, 0.85, 0] : 0,
                    scaleY: stage >= 3 ? 1 : 0
                  }}
                  transition={{ duration: 0.9, delay: 0.25, ease: "easeOut" }}
                  style={{ transformOrigin: "205px 244px" }}
                />

                {/* Verification envelope + rising letter with centered checkmark */}
                <m.g
                  initial={{ y: 18, opacity: 0, scale: 0.9 }}
                  animate={{
                    y: stage === 2 ? 0 : stage >= 3 ? 6 : 18,
                    opacity: stage === 4 ? 0 : 1,
                    scale: stage === 4 ? 0.85 : 1
                  }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  {/* Envelope body */}
                  <rect x={155} y={222} width={100} height={60} rx={6} fill="#efe7d6" stroke="#c8b99d" strokeWidth="1.2" />

                  {/* Rising verification letter */}
                  <m.g
                    initial={{ y: 0 }}
                    animate={{ y: stage >= 3 ? -32 : 0 }}
                    transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <rect x={166} y={226} width={78} height={50} rx={4} fill="#fffdf8" stroke="#d5c8af" strokeWidth="1" />
                    <m.circle
                      cx={205}
                      cy={246}
                      r={12}
                      fill="#2f6b52"
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: stage >= 3 ? 1 : 0.5, opacity: stage >= 3 ? 1 : 0 }}
                      transition={{ duration: 0.32, delay: 0.18 }}
                      style={{ transformOrigin: "205px 246px" }}
                    />
                    <m.path
                      d="M 199.5 246 L 203.5 250 L 211.5 241.5"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: stage >= 3 ? 1 : 0, opacity: stage >= 3 ? 1 : 0 }}
                      transition={{ duration: 0.3, delay: 0.25 }}
                    />
                  </m.g>

                  {/* Envelope front crease & opening flap */}
                  <path d="M 155 224 L 205 256 L 255 224 L 255 282 L 155 282 Z" fill="#e8decb" />
                  <path d="M 155 282 L 205 254 L 255 282" fill="none" stroke="#c3b497" strokeWidth="1" />
                  <m.path
                    d="M 155 222 L 205 254 L 255 222 Z"
                    fill="#f7f1e3"
                    stroke="#c8b99d"
                    strokeWidth="1"
                    initial={{ scaleY: 1 }}
                    animate={{ scaleY: stage >= 3 ? -0.85 : 1 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: "205px 222px" }}
                  />
                </m.g>
              </m.svg>

              {/* Stage 4: Dashboard / Onboarding preview card revealed through the doorway */}
              <AnimatePresence>
                {stage === 4 ? (
                  <m.div
                    key="preview"
                    className="verify-cinema__preview"
                    initial={{ opacity: 0, scale: 0.88, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#2f6b52]/25 text-[#9bd0b9]">
                      {needsOnboarding ? <Sparkles className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}
                    </span>
                    <p className="text-lg font-semibold text-[#f5f1e8]">
                      {firstName ? `Welcome, ${firstName}` : "Welcome to ScholarMind"}
                    </p>
                    <p className="text-center text-xs text-[#f5f1e8]/70">
                      {needsOnboarding
                        ? "Opening your quick personalisation setup…"
                        : "Entering your learning workspace…"}
                    </p>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8fc2ac]/35 bg-[#8fc2ac]/12 px-3 py-1 text-[11px] font-medium text-[#b4e2ce]">
                      <Check className="h-3.5 w-3.5" />
                      Verified &amp; signed in
                    </span>
                  </m.div>
                ) : null}
              </AnimatePresence>
            </div>

            <m.div
              className="verify-cinema__copy"
              key={`stage-copy-${stage}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <p className="text-xl font-semibold tracking-tight text-[#f5f1e8]">
                {stage === 2
                  ? "Email verified."
                  : stage === 3
                    ? "Unlocking your learning world…"
                    : "You're all set."}
              </p>
              <p className="mt-1 text-sm text-[#f5f1e8]/68">
                {stage === 2
                  ? "Your email is confirmed. Preparing your entrance."
                  : stage === 3
                    ? "Your account has been confirmed by ScholarMind."
                    : needsOnboarding
                      ? "Taking you to your first-time setup."
                      : "Taking you to your dashboard."}
              </p>
            </m.div>
          </m.div>
        ) : null}
      </AnimatePresence>

      <p className="auth-hint" style={{ marginTop: "0.9rem" }}>
        You will stay signed in on this device.
      </p>
    </>
  );
}
