/**
 * Dashboard camera framings.
 *
 * The landing page moves the camera along a scroll timeline. The dashboard
 * needs the opposite: one stable establishing shot of the whole island, and a
 * handful of focus shots that the student can move between by hovering or
 * selecting a building.
 *
 * Every focus pose is placed outward from the hub along the line to the
 * building, elevated, and at least 14 units from the island centre — outside
 * the 12-unit plateau — so the camera can never pass through architecture on
 * its way between framings. The scene orbits between them in spherical
 * coordinates around the hub, which makes the transition a graceful sweep
 * around the island rather than a straight chord that clips buildings.
 */

import type { CameraPose, DashboardLandmarkId } from "@/components/world/dashboard/dashboardWorldTypes";

/** Wide establishing shot: whole island visible, hub centred. */
export const DASHBOARD_OVERVIEW_POSE: CameraPose = {
  position: [19.5, 15.0, 25.5],
  target: [0.4, 2.4, 0],
  fov: 38
};

/** Per-building framings. Deliberately consistent in distance and height. */
export const DASHBOARD_FOCUS_POSES: Record<DashboardLandmarkId, CameraPose> = {
  hub: {
    position: [5.4, 5.8, 10.4],
    target: [0, 3.1, 0],
    fov: 36
  },
  library: {
    position: [-12.4, 7.6, 10.6],
    target: [-4.6, 2.8, 3.8],
    fov: 34
  },
  observatory: {
    position: [-14.6, 7.9, -7.6],
    target: [-5.7, 2.8, -2.8],
    fov: 34
  },
  practice: {
    position: [14.2, 7.6, -6.6],
    target: [5.2, 1.8, -2.5],
    fov: 34
  },
  garden: {
    position: [12.6, 7.0, 13.0],
    target: [4.2, 1.4, 4.4],
    fov: 34
  }
};

/* -------------------------------------------------------------------------- */
/* Opening fly-in                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Three key shots for the one-time dashboard opening:
 *   1. far out over the water, the campus small and dark
 *   2. low on the approach walk, heading for the hub entrance
 *   3. at the entrance, the interior light ahead
 * then a final blend to the standard overview so the world settles into its
 * normal interactive state.
 */
export const INTRO_POSES: readonly CameraPose[] = [
  { position: [7.0, 17.0, 35.0], target: [0, 3.0, 0], fov: 36 },
  { position: [0.6, 2.8, 13.2], target: [0, 3.2, 0], fov: 40 },
  { position: [0.0, 2.2, 6.6], target: [0, 2.6, 0], fov: 45 }
];

const INTRO_SEGMENTS = [
  { from: 0, to: 0.42 },
  { from: 0.42, to: 0.72 },
  { from: 0.72, to: 1 }
] as const;

const INTRO_OVERVIEW_BLEND_START = 0.72;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Piecewise-smooth sample of the opening flight path. Writes into `out`. */
export function sampleIntroPose(
  progress: number,
  outPosition: [number, number, number],
  outTarget: [number, number, number]
): number {
  const t = Math.max(0, Math.min(1, progress));

  // Position: far → approach → entrance, then settle to the overview framing.
  if (t <= INTRO_SEGMENTS[0].to) {
    blendPose(INTRO_POSES[0], INTRO_POSES[1], smoothstep(INTRO_SEGMENTS[0].from, INTRO_SEGMENTS[0].to, t), outPosition, outTarget);
    return lerp(INTRO_POSES[0].fov, INTRO_POSES[1].fov, smoothstep(INTRO_SEGMENTS[0].from, INTRO_SEGMENTS[0].to, t));
  }

  if (t <= INTRO_SEGMENTS[1].to) {
    blendPose(INTRO_POSES[1], INTRO_POSES[2], smoothstep(INTRO_SEGMENTS[1].from, INTRO_SEGMENTS[1].to, t), outPosition, outTarget);
    return lerp(INTRO_POSES[1].fov, INTRO_POSES[2].fov, smoothstep(INTRO_SEGMENTS[1].from, INTRO_SEGMENTS[1].to, t));
  }

  const settle = smoothstep(INTRO_OVERVIEW_BLEND_START, 1, t);
  blendPose(INTRO_POSES[2], DASHBOARD_OVERVIEW_POSE, settle, outPosition, outTarget);
  return lerp(INTRO_POSES[2].fov, DASHBOARD_OVERVIEW_POSE.fov, settle);
}

function blendPose(
  from: CameraPose,
  to: CameraPose,
  t: number,
  outPosition: [number, number, number],
  outTarget: [number, number, number]
) {
  outPosition[0] = lerp(from.position[0], to.position[0], t);
  outPosition[1] = lerp(from.position[1], to.position[1], t);
  outPosition[2] = lerp(from.position[2], to.position[2], t);

  outTarget[0] = lerp(from.target[0], to.target[0], t);
  outTarget[1] = lerp(from.target[1], to.target[1], t);
  outTarget[2] = lerp(from.target[2], to.target[2], t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Resolve the pose a given focus state wants. */
export function poseForFocus(focus: DashboardLandmarkId | null): CameraPose {
  return focus ? DASHBOARD_FOCUS_POSES[focus] : DASHBOARD_OVERVIEW_POSE;
}

/** Orbit centre shared with the scene: slightly above the hub's floor. */
export const DASHBOARD_ORBIT_CENTRE: readonly [number, number, number] = [0, 2.6, 0];

export type OrbitalCoords = {
  /** Distance from the orbit centre. */
  radius: number;
  /** Azimuth around Y, radians. */
  azimuth: number;
  /** Elevation above the horizon, radians. */
  elevation: number;
};

/** Convert a world position to orbital coordinates around the hub. */
export function toOrbital(position: readonly [number, number, number], out: OrbitalCoords): OrbitalCoords {
  const dx = position[0] - DASHBOARD_ORBIT_CENTRE[0];
  const dy = position[1] - DASHBOARD_ORBIT_CENTRE[1];
  const dz = position[2] - DASHBOARD_ORBIT_CENTRE[2];

  const radius = Math.max(0.001, Math.sqrt(dx * dx + dy * dy + dz * dz));
  out.radius = radius;
  out.azimuth = Math.atan2(dz, dx);
  out.elevation = Math.asin(Math.max(-1, Math.min(1, dy / radius)));
  return out;
}

/** Write orbital coordinates back into a world position. */
export function fromOrbital(
  orbital: OrbitalCoords,
  out: [number, number, number]
): [number, number, number] {
  const horizontal = Math.cos(orbital.elevation) * orbital.radius;
  out[0] = DASHBOARD_ORBIT_CENTRE[0] + Math.cos(orbital.azimuth) * horizontal;
  out[1] = DASHBOARD_ORBIT_CENTRE[1] + Math.sin(orbital.elevation) * orbital.radius;
  out[2] = DASHBOARD_ORBIT_CENTRE[2] + Math.sin(orbital.azimuth) * horizontal;
  return out;
}

/** Shortest signed angular difference from `a` to `b`, in radians. */
export function shortestAngleDelta(a: number, b: number): number {
  let delta = (b - a) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}
