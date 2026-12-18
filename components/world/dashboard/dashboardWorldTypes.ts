/**
 * Types and descriptors for the dashboard's interactive learning campus.
 *
 * The dashboard world reuses the public landing campus geometry, lighting and
 * particles, but it is a different interaction: no scroll timeline, a fixed
 * wide establishing view, and hover/click on individual buildings. These types
 * describe that mode without duplicating anything from the landing engine.
 */

import type { WorldLandmarkId } from "@/components/world/landing/worldTypes";

export type DashboardLandmarkId = WorldLandmarkId;

/** One camera framing: where the camera sits, where it looks, its FOV. */
export type CameraPose = {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
};

/** Where a landmark projects on screen this frame, in container pixels. */
export type ProjectedAnchor = {
  id: DashboardLandmarkId;
  x: number;
  y: number;
  /** False when behind the camera or outside the container. */
  onScreen: boolean;
};

export type DashboardSceneOptions = {
  onReady?: () => void;
  onFailure?: (reason: string) => void;
  /** Fires only when the hovered landmark actually changes. */
  onHover?: (id: DashboardLandmarkId | null) => void;
  /** A click or tap resolved to a landmark. */
  onSelect?: (id: DashboardLandmarkId) => void;
  /** 0–1 while the opening fly-in plays. */
  onIntroProgress?: (progress: number) => void;
  onIntroComplete?: () => void;
};

export type DashboardLandmarkStats = Partial<Record<DashboardLandmarkId, number>>;
