import * as THREE from "three";
import {
  buildKnowledgeParticles,
  type KnowledgeParticleSystem
} from "@/components/world/landing/buildKnowledgeParticles";
import { buildLandingCampus, type CampusBuild } from "@/components/world/landing/buildLandingCampus";
import { buildWorldEnvironment, type EnvironmentBuild } from "@/components/world/landing/buildWorldEnvironment";
import { buildWorldLighting, type WorldLighting } from "@/components/world/landing/buildWorldLighting";
import {
  createBuildContext,
  disposeBuildContext,
  type BuildContext
} from "@/components/world/landing/worldGeometry";
import {
  createWorldMaterials,
  getLearningWorldColors,
  type LearningWorldColors,
  type WorldMaterials
} from "@/components/world/landing/worldMaterials";
import { getWorldQuality, prefersReducedMotion, type WorldQuality } from "@/components/world/landing/worldPerformance";
import { clamp, damp, easeOutCubic } from "@/components/world/landing/worldMath";
import {
  DASHBOARD_OVERVIEW_POSE,
  fromOrbital,
  poseForFocus,
  sampleIntroPose,
  shortestAngleDelta,
  toOrbital,
  type OrbitalCoords
} from "@/components/world/dashboard/dashboardCamera";
import {
  pickLandmarkAt,
  pickRadiusForWidth,
  TAP_SLOP_PX
} from "@/components/world/dashboard/dashboardInteractions";
import type {
  CameraPose,
  DashboardLandmarkId,
  DashboardSceneOptions,
  ProjectedAnchor
} from "@/components/world/dashboard/dashboardWorldTypes";

/**
 * The dashboard learning world.
 *
 * Same campus, same lighting, same knowledge particles as the public landing
 * page — built from the same modules, so there is one world and not two — but
 * a different camera mode:
 *
 *   - a fixed, wide establishing shot with the whole island in view
 *   - hover and select a building to orbit the camera round to it
 *   - a return-to-overview control, and keyboard access via DOM buttons
 *
 * Performance rules (same as the landing scene):
 *   - nothing is allocated in the frame loop
 *   - rendering stops when the tab is hidden or the canvas is scrolled away
 *   - device pixel ratio and scene detail come from one quality profile
 *   - `dispose()` releases every geometry, material, listener and buffer
 */

const LANDMARK_IDS: readonly DashboardLandmarkId[] = [
  "hub",
  "library",
  "observatory",
  "practice",
  "garden"
];

/** Constant stage — the dashboard lives in the warm evening palette. */
const WORLD_STAGE = 0.55;
const FOG_COLOR = "#101922";
const BASE_EXPOSURE = 1.12;
const INTRO_EXPOSURE_START = 0.28;
const INTRO_DURATION_SECONDS = 4.6;
/** Resting glow per building before hover/focus or activity is applied. */
const BASE_EMPHASIS: Record<DashboardLandmarkId, number> = {
  hub: 0.55,
  library: 0.22,
  observatory: 0.26,
  practice: 0.24,
  garden: 0.2
};
const NARROW_BREAKPOINT = 720;
const NARROW_FOV_BOOST = 8;
const NARROW_DISTANCE_PULLBACK = 1.12;

type IntroState = {
  active: boolean;
  elapsed: number;
  duration: number;
  lastReported: number;
};

export class LearningWorldDashboardScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly options: DashboardSceneOptions;
  private readonly quality: WorldQuality;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly clock = new THREE.Clock();

  private readonly materials: WorldMaterials;
  private readonly buildContext: BuildContext;
  private readonly environment: EnvironmentBuild;
  private readonly campus: CampusBuild;
  private readonly particles: KnowledgeParticleSystem;
  private readonly lighting: WorldLighting;
  private readonly worldColors: LearningWorldColors;

  private readonly labels = new Map<DashboardLandmarkId, HTMLElement>();
  private readonly screenAnchors: ProjectedAnchor[] = LANDMARK_IDS.map((id) => ({
    id,
    x: 0,
    y: 0,
    onScreen: false
  }));
  private readonly emphasis: Record<DashboardLandmarkId, number> = {
    hub: 0,
    library: 0,
    observatory: 0,
    practice: 0,
    garden: 0
  };
  private readonly activity: Record<DashboardLandmarkId, number> = {
    hub: 0,
    library: 0,
    observatory: 0,
    practice: 0,
    garden: 0
  };

  /* Camera state — orbital around the hub so transitions never clip buildings. */
  private readonly orbital: OrbitalCoords = { radius: 0, azimuth: 0, elevation: 0 };
  private readonly desiredOrbital: OrbitalCoords = { radius: 0, azimuth: 0, elevation: 0 };
  private readonly currentTarget = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly introPosition: [number, number, number] = [0, 0, 0];
  private readonly introTarget: [number, number, number] = [0, 0, 0];
  private readonly orbitScratch: [number, number, number] = [0, 0, 0];
  private currentFov = DASHBOARD_OVERVIEW_POSE.fov;
  private narrow = false;

  private readonly projected = new THREE.Vector3();

  private focus: DashboardLandmarkId | null = null;
  private hovered: DashboardLandmarkId | null = null;

  private pointerPixelX = 0;
  private pointerPixelY = 0;
  private pointerNdcX = 0;
  private pointerNdcY = 0;
  private pointerActive = false;
  private pointerSmoothedX = 0;
  private pointerSmoothedY = 0;
  private pointerDown = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDownAt = 0;
  private pointerId = -1;

  private intro: IntroState = {
    active: false,
    elapsed: 0,
    duration: INTRO_DURATION_SECONDS,
    lastReported: -1
  };

  private animationFrame = 0;
  private running = false;
  private ready = false;
  private disposed = false;
  private visible = true;
  private contextLost = false;
  private reducedMotion = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;

  constructor(canvas: HTMLCanvasElement, container: HTMLElement, options: DashboardSceneOptions = {}) {
    this.canvas = canvas;
    this.container = container;
    this.options = options;
    this.quality = getWorldQuality();
    this.reducedMotion = prefersReducedMotion();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false
    });

    this.renderer.setClearAlpha(0);
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = BASE_EXPOSURE;
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(new THREE.Color(FOG_COLOR), 24, 82);

    this.camera = new THREE.PerspectiveCamera(DASHBOARD_OVERVIEW_POSE.fov, 1, 0.1, 220);
    this.worldColors = getLearningWorldColors(WORLD_STAGE);

    this.materials = createWorldMaterials({ allowTransmission: this.quality.allowTransmission });
    this.buildContext = createBuildContext(this.materials);

    this.environment = buildWorldEnvironment(this.buildContext, this.quality);
    this.campus = buildLandingCampus(this.buildContext);
    this.lighting = buildWorldLighting(this.quality);
    this.particles = buildKnowledgeParticles({
      count: this.quality.particleCount,
      allowTransmission: this.quality.allowTransmission,
      reducedMotion: this.reducedMotion
    });

    this.scene.add(this.environment.group);
    this.scene.add(this.campus.group);
    this.scene.add(this.particles.group);
    this.scene.add(this.lighting.group);

    this.bindEvents();
    this.resize();
    this.seedCameraFromPose(DASHBOARD_OVERVIEW_POSE);
    this.applyOrbitalCamera(1);
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */

  registerLabel(id: DashboardLandmarkId, element: HTMLElement | null) {
    if (element) this.labels.set(id, element);
    else this.labels.delete(id);
  }

  setFocus(id: DashboardLandmarkId | null) {
    if (this.intro.active) return;
    this.focus = id;
  }

  /** 0–1 subtle illumination for a building, derived from real student data. */
  setActivity(id: DashboardLandmarkId, value: number) {
    this.activity[id] = clamp(value, 0, 1);
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced;
  }

  /** Begins the one-time opening fly-in. Ignored if already running. */
  playIntro(durationSeconds: number = INTRO_DURATION_SECONDS) {
    if (this.disposed) return;
    this.intro = {
      active: true,
      elapsed: 0,
      duration: Math.max(1.2, durationSeconds),
      lastReported: -1
    };
    this.renderer.toneMappingExposure = INTRO_EXPOSURE_START;
    this.particles.startEntrance();
    this.options.onIntroProgress?.(0);
  }

  start() {
    if (this.running || this.disposed) return;

    this.running = true;
    this.clock.getDelta();
    this.animationFrame = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
  }

  resize() {
    const width = this.container.clientWidth || this.canvas.clientWidth || 1;
    const height = this.container.clientHeight || this.canvas.clientHeight || 1;

    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.setSize(width, height, false);

    this.narrow = width < NARROW_BREAKPOINT;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    if (this.disposed) return;

    this.disposed = true;
    this.stop();
    this.unbindEvents();

    this.particles.dispose();
    this.campus.dispose();
    disposeBuildContext(this.buildContext);
    this.materials.dispose();
    this.lighting.dispose();

    this.scene.clear();
    this.labels.clear();

    this.renderer.dispose();
    this.renderer.domElement.width = 0;
    this.renderer.domElement.height = 0;
  }
/* ------------------------------------------------------------------ */
  /* Frame                                                              */
  /* ------------------------------------------------------------------ */

  private tick = () => {
    if (!this.running || this.disposed || this.contextLost) return;

    this.animationFrame = requestAnimationFrame(this.tick);

    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.updateCamera(delta, elapsed);
    this.updateWorld(delta, elapsed);
    this.render();
    this.updateLabels();

    if (!this.ready) {
      this.ready = true;
      this.options.onReady?.();
    }
  };

  private updateCamera(delta: number, elapsed: number) {
    if (this.intro.active) {
      this.updateIntroCamera(delta);
      return;
    }

    const pose = poseForFocus(this.focus);
    this.computeDesired(pose);

    const response = this.reducedMotion ? 14 : 4.2;
    const alpha = damp(delta, response);

    this.orbital.radius += (this.desiredOrbital.radius - this.orbital.radius) * alpha;
    this.orbital.azimuth += shortestAngleDelta(this.orbital.azimuth, this.desiredOrbital.azimuth) * alpha;
    this.orbital.elevation += (this.desiredOrbital.elevation - this.orbital.elevation) * alpha;

    this.desiredTarget.set(pose.target[0], pose.target[1], pose.target[2]);
    this.currentTarget.lerp(this.desiredTarget, alpha);

    const desiredFov = pose.fov + (this.narrow ? NARROW_FOV_BOOST : 0);
    this.currentFov += (desiredFov - this.currentFov) * alpha;

    const parallaxAmount = this.reducedMotion ? 0 : 1;
    if (this.pointerActive && parallaxAmount) {
      this.pointerSmoothedX += (this.pointerNdcX - this.pointerSmoothedX) * damp(delta, 3);
      this.pointerSmoothedY += (this.pointerNdcY - this.pointerSmoothedY) * damp(delta, 3);
    } else {
      this.pointerSmoothedX += (0 - this.pointerSmoothedX) * damp(delta, 2);
      this.pointerSmoothedY += (0 - this.pointerSmoothedY) * damp(delta, 2);
    }

    const driftAzimuth = Math.sin(elapsed * 0.12) * 0.03 * parallaxAmount;
    const driftElevation = Math.sin(elapsed * 0.09 + 1.3) * 0.015 * parallaxAmount;

    effectiveOrbital.radius = this.orbital.radius;
    effectiveOrbital.azimuth =
      this.orbital.azimuth + driftAzimuth + this.pointerSmoothedX * 0.05 * parallaxAmount;
    effectiveOrbital.elevation = clamp(
      this.orbital.elevation + driftElevation - this.pointerSmoothedY * 0.025 * parallaxAmount,
      0.12,
      1.25
    );

    fromOrbital(effectiveOrbital, this.orbitScratch);
    this.camera.position.set(this.orbitScratch[0], this.orbitScratch[1], this.orbitScratch[2]);
    this.camera.lookAt(this.currentTarget);

    if (Math.abs(this.camera.fov - this.currentFov) > 0.02) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private computeDesired(pose: CameraPose) {
    toOrbital(pose.position, this.desiredOrbital);
    if (this.narrow) this.desiredOrbital.radius *= NARROW_DISTANCE_PULLBACK;
  }

  private seedCameraFromPose(pose: CameraPose) {
    this.computeDesired(pose);
    this.orbital.radius = this.desiredOrbital.radius;
    this.orbital.azimuth = this.desiredOrbital.azimuth;
    this.orbital.elevation = this.desiredOrbital.elevation;
    this.currentTarget.set(pose.target[0], pose.target[1], pose.target[2]);
    this.desiredTarget.copy(this.currentTarget);
    this.currentFov = pose.fov + (this.narrow ? NARROW_FOV_BOOST : 0);
  }

  private applyOrbitalCamera(fovBlend: number) {
    fromOrbital(this.orbital, this.orbitScratch);
    this.camera.position.set(this.orbitScratch[0], this.orbitScratch[1], this.orbitScratch[2]);
    this.camera.lookAt(this.currentTarget);
    this.camera.fov = this.currentFov * fovBlend;
    this.camera.updateProjectionMatrix();
  }

  private updateIntroCamera(delta: number) {
    this.intro.elapsed += delta;
    const raw = clamp(this.intro.elapsed / this.intro.duration, 0, 1);
    const fov = sampleIntroPose(raw, this.introPosition, this.introTarget);

    this.camera.position.set(this.introPosition[0], this.introPosition[1], this.introPosition[2]);
    this.camera.lookAt(this.introTarget[0], this.introTarget[1], this.introTarget[2]);

    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    const reveal = easeOutCubic(raw);
    this.renderer.toneMappingExposure =
      INTRO_EXPOSURE_START + (BASE_EXPOSURE - INTRO_EXPOSURE_START) * reveal;

    if (raw - this.intro.lastReported >= 0.02 || raw >= 1) {
      this.intro.lastReported = raw;
      this.options.onIntroProgress?.(raw);
    }

    if (raw >= 1) {
      this.intro.active = false;
      this.focus = null;
      this.renderer.toneMappingExposure = BASE_EXPOSURE;
      this.seedCameraFromPose(DASHBOARD_OVERVIEW_POSE);
      this.options.onIntroComplete?.();
    }
  }

  private updateWorld(delta: number, elapsed: number) {
    this.materials.applyPalette(this.worldColors, 0.85);
    this.lighting.apply(WORLD_STAGE, this.worldColors);
    this.lighting.update(delta, elapsed);

    const introRamp = this.intro.active
      ? easeOutCubic(clamp(this.intro.elapsed / this.intro.duration, 0, 1))
      : 1;

    for (const id of LANDMARK_IDS) {
      let target: number;

      if (this.focus === id) target = 1;
      else if (this.hovered === id) target = 0.92;
      else target = BASE_EMPHASIS[id] + this.activity[id] * 0.38;

      target = clamp(target, 0, 1) * introRamp;

      // During the opening, the hub lights first and the rest follow it in.
      if (this.intro.active) {
        target = id === "hub" ? introRamp : Math.min(target, introRamp * 0.8);
      }

      this.emphasis[id] += (target - this.emphasis[id]) * damp(delta, 6);
      this.campus.setEmphasis(id, this.emphasis[id]);
    }

    this.environment.update(delta, elapsed);
    this.campus.update(delta, elapsed);
    this.particles.update(delta, elapsed, WORLD_STAGE, this.camera);
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  private updateLabels() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;

    for (let index = 0; index < LANDMARK_IDS.length; index += 1) {
      const id = LANDMARK_IDS[index];
      const rig = this.campus.landmarks[id];
      const anchor = this.screenAnchors[index];

      if (!rig) {
        anchor.onScreen = false;
        continue;
      }

      this.projected.copy(rig.anchor).project(this.camera);

      const behind = this.projected.z > 1;
      const x = (this.projected.x * 0.5 + 0.5) * width;
      const y = (-this.projected.y * 0.5 + 0.5) * height;
      const onScreen = !behind && x > -80 && x < width + 80 && y > -40 && y < height + 110;

      anchor.x = x;
      anchor.y = y;
      anchor.onScreen = onScreen;

      const element = this.labels.get(id);
      if (!element) continue;

      element.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
      element.style.opacity = onScreen ? "1" : "0";
      element.style.visibility = onScreen ? "visible" : "hidden";
    }
  }
/* ------------------------------------------------------------------ */
  /* Pointer picking and events                                         */
  /* ------------------------------------------------------------------ */

  private updateHoverFromPointer() {
    const width = this.container.clientWidth || 1;
    const hit = pickLandmarkAt(
      this.pointerPixelX,
      this.pointerPixelY,
      this.screenAnchors,
      pickRadiusForWidth(width)
    );
    this.setHovered(hit);
  }

  private setHovered(id: DashboardLandmarkId | null) {
    if (this.hovered === id) return;
    this.hovered = id;
    this.canvas.style.cursor = id ? "pointer" : "default";
    this.options.onHover?.(id);
  }

  private onPointerMove = (event: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    this.pointerPixelX = event.clientX - rect.left;
    this.pointerPixelY = event.clientY - rect.top;
    this.pointerNdcX = (this.pointerPixelX / rect.width) * 2 - 1;
    this.pointerNdcY = -((this.pointerPixelY / rect.height) * 2 - 1);
    this.pointerActive = true;

    if (event.pointerType === "mouse") {
      this.updateHoverFromPointer();
    }
  };

  private onPointerLeave = () => {
    this.pointerActive = false;
    if (!this.pointerDown) this.setHovered(null);
  };

  private onPointerDown = (event: PointerEvent) => {
    this.pointerDown = true;
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
    this.pointerDownAt = performance.now();
    this.pointerId = event.pointerId;
  };

  private onPointerUp = (event: PointerEvent) => {
    if (!this.pointerDown) return;
    this.pointerDown = false;

    if (event.pointerId !== this.pointerId) return;

    const moved = Math.hypot(event.clientX - this.pointerDownX, event.clientY - this.pointerDownY);
    const elapsed = performance.now() - this.pointerDownAt;
    if (moved > TAP_SLOP_PX || elapsed > 700) return;

    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    this.pointerPixelX = event.clientX - rect.left;
    this.pointerPixelY = event.clientY - rect.top;
    this.updateHoverFromPointer();

    const hit = pickLandmarkAt(
      this.pointerPixelX,
      this.pointerPixelY,
      this.screenAnchors,
      pickRadiusForWidth(rect.width)
    );

    if (hit) this.options.onSelect?.(hit);
  };

  private onPointerCancel = () => {
    this.pointerDown = false;
    this.pointerId = -1;
  };

  private onVisibilityChange = () => {
    if (document.hidden) this.stop();
    else if (this.visible) this.start();
  };

  private onContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    this.stop();
    this.options.onFailure?.("The graphics context was lost.");
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.start();
  };

  private bindEvents() {
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerCancel);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }

    if (typeof IntersectionObserver !== "undefined") {
      this.intersectionObserver = new IntersectionObserver(
        ([entry]) => {
          this.visible = entry.isIntersecting;
          if (this.visible && !document.hidden) this.start();
          else this.stop();
        },
        { threshold: 0.01 }
      );
      this.intersectionObserver.observe(this.canvas);
    }
  }

  private unbindEvents() {
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;
  }
}

/* -------------------------------------------------------------------------- */
/* Module-scope scratch (never reallocated inside the frame loop)             */
/* -------------------------------------------------------------------------- */

const effectiveOrbital: OrbitalCoords = { radius: 0, azimuth: 0, elevation: 0 };
