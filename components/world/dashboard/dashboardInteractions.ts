/**
 * Pointer picking for the dashboard campus.
 *
 * Picking is done in screen space against the projected anchor of each
 * building, not with a raycaster. Two reasons:
 *
 *   - it costs nothing per pointer move (no scene traversal)
 *   - a building is a big friendly target: the nearest anchor inside a generous
 *     radius wins, which is what makes tapping a building on a phone feel
 *     deliberate instead of fiddly
 *
 * The scene computes the anchors once per frame from the real 3D positions, so
 * the hit area always matches what is on screen.
 */

import type { DashboardLandmarkId, ProjectedAnchor } from "@/components/world/dashboard/dashboardWorldTypes";

export const PICK_RADIUS_DESKTOP = 78;
export const PICK_RADIUS_MOBILE = 58;

/** Maximum pointer movement still treated as a tap rather than a drag. */
export const TAP_SLOP_PX = 9;

export function pickRadiusForWidth(containerWidth: number): number {
  return containerWidth < 768 ? PICK_RADIUS_MOBILE : PICK_RADIUS_DESKTOP;
}

/**
 * Nearest visible anchor to a point, within the radius.
 *
 * Returns null when nothing is close enough, or when the pointer is outside
 * the container. `topInset` excludes a strip at the top (e.g. an axis label)
 * from picking.
 */
export function pickLandmarkAt(
  pointerX: number,
  pointerY: number,
  anchors: readonly ProjectedAnchor[],
  radiusPx: number
): DashboardLandmarkId | null {
  let best: DashboardLandmarkId | null = null;
  let bestDistanceSq = radiusPx * radiusPx;

  for (const anchor of anchors) {
    if (!anchor.onScreen) continue;

    const dx = anchor.x - pointerX;
    const dy = anchor.y - pointerY;
    const distanceSq = dx * dx + dy * dy;

    if (distanceSq <= bestDistanceSq) {
      bestDistanceSq = distanceSq;
      best = anchor.id;
    }
  }

  return best;
}
