/**
 * The five places of the learning world, described for the dashboard.
 *
 * Every destination here is a verified route in this repository, and each
 * building exposes an ordinary accessible link to it — the canvas is never the
 * only way to reach a feature.
 */

import type { DashboardLandmarkId } from "@/components/world/dashboard/dashboardWorldTypes";

export type DashboardLandmarkDescriptor = {
  id: DashboardLandmarkId;
  /** Short building name. */
  name: string;
  /** One-line explanation of what lives here. */
  description: string;
  href: string;
  /** Accessible call-to-action label for screen readers. */
  enterLabel: string;
  /** CSS custom property for accent colouring, matching the 3D accent light. */
  accentToken: string;
  accentHex: string;
};

export const DASHBOARD_LANDMARKS: readonly DashboardLandmarkDescriptor[] = [
  {
    id: "hub",
    name: "Learning hub",
    description: "Your central home and learning overview.",
    href: "/dashboard",
    enterLabel: "Go to the dashboard overview",
    accentToken: "var(--accent-gold)",
    accentHex: "#E9CE9A"
  },
  {
    id: "library",
    name: "Library",
    description: "Files, notes and study materials.",
    href: "/studio",
    enterLabel: "Open your study library",
    accentToken: "var(--accent-gold)",
    accentHex: "#DCA566"
  },
  {
    id: "observatory",
    name: "Observatory",
    description: "AI tutoring and concept understanding.",
    // The real tutor lives in the Studio workspace's chat tab.
    href: "/studio?tab=chat",
    enterLabel: "Open the AI tutor in your studio",
    accentToken: "var(--accent-sky)",
    accentHex: "#88B7CE"
  },
  {
    id: "practice",
    name: "Practice hall",
    description: "Quizzes, flashcards and exam practice.",
    // Opens the real quiz tool inside the Studio workspace.
    href: "/studio?tab=tools&tool=quiz",
    enterLabel: "Open quiz practice in your studio",
    accentToken: "var(--accent-mint)",
    accentHex: "#8FC2AC"
  },
  {
    id: "garden",
    name: "Revision garden",
    description: "Spaced repetition and revision planning.",
    // The spaced-repetition queue lives at /review.
    href: "/review",
    enterLabel: "Open your spaced-repetition reviews",
    accentToken: "var(--accent-mint)",
    accentHex: "#8FC2AC"
  }
] as const;

export function getDashboardLandmark(id: DashboardLandmarkId): DashboardLandmarkDescriptor {
  return DASHBOARD_LANDMARKS.find((landmark) => landmark.id === id) ?? DASHBOARD_LANDMARKS[0];
}

/** Cards shown in the visible, non-3D fallback and the keyboard nav. */
export const DASHBOARD_LANDMARK_ORDER: readonly DashboardLandmarkId[] = [
  "hub",
  "library",
  "observatory",
  "practice",
  "garden"
];
