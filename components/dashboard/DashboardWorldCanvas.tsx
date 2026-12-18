"use client";

import * as React from "react";
import { LearningWorldDashboardScene } from "@/components/world/dashboard/LearningWorldDashboardScene";
import { supportsWebGL } from "@/components/world/landing/worldPerformance";
import type {
  DashboardLandmarkId,
  DashboardSceneOptions
} from "@/components/world/dashboard/dashboardWorldTypes";
import {
  DASHBOARD_LANDMARKS,
  type DashboardLandmarkDescriptor
} from "@/components/world/dashboard/dashboardWorldLabels";
import type { WorldLandmarkStat } from "@/components/dashboard/dashboardWorldStats";

/**
 * The dashboard campus canvas and its projected DOM labels.
 *
 * This module is the only dashboard file that imports three.js, and it is
 * loaded through `next/dynamic` with `ssr: false`, so the renderer never enters
 * the server bundle or the initial client chunk.
 *
 * React does not drive the animation. The scene writes label transforms straight
 * onto the DOM each frame and reports hover/selection changes through callbacks,
 * so there is no per-frame state update anywhere in this component.
 */

export type DashboardWorldCanvasProps = {
  stats: Record<DashboardLandmarkId, WorldLandmarkStat>;
  activity: Record<DashboardLandmarkId, number>;
  activeId: DashboardLandmarkId | null;
  onActiveChange: (id: DashboardLandmarkId | null) => void;
  onHoverChange?: (id: DashboardLandmarkId | null) => void;
  onFailure: (reason: string) => void;
  onReady?: () => void;
  /** When true the opening fly-in plays once the scene is live. */
  playIntro?: boolean;
  introDurationSeconds?: number;
  onIntroProgress?: (progress: number) => void;
  onIntroComplete?: () => void;
  /** Hide the floating labels (used by the full-screen welcome sequence). */
  showLabels?: boolean;
  interactive?: boolean;
};

const INITIAL_LABEL_STYLE: React.CSSProperties = {
  opacity: 0,
  visibility: "hidden"
};

export function DashboardWorldCanvas({
  stats,
  activity,
  activeId,
  onActiveChange,
  onHoverChange,
  onFailure,
  onReady,
  playIntro = false,
  introDurationSeconds,
  onIntroProgress,
  onIntroComplete,
  showLabels = true,
  interactive = true
}: DashboardWorldCanvasProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const sceneRef = React.useRef<LearningWorldDashboardScene | null>(null);
  const labelRefs = React.useRef<Partial<Record<DashboardLandmarkId, HTMLDivElement | null>>>({});
  const [hoveredId, setHoveredId] = React.useState<DashboardLandmarkId | null>(null);

  // Keep the latest callbacks reachable from the scene without rebuilding it.
  const callbackRef = React.useRef({ onActiveChange, onHoverChange, onFailure, onReady, onIntroProgress, onIntroComplete, interactive });
  callbackRef.current = { onActiveChange, onHoverChange, onFailure, onReady, onIntroProgress, onIntroComplete, interactive };

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    if (!supportsWebGL()) {
      onFailure("This device cannot display the 3D learning world.");
      return;
    }

    const options: DashboardSceneOptions = {
      onReady: () => callbackRef.current.onReady?.(),
      onFailure: (reason) => callbackRef.current.onFailure(reason),
      onHover: (id) => {
        setHoveredId(id);
        callbackRef.current.onHoverChange?.(id);
      },
      onSelect: (id) => {
        if (!callbackRef.current.interactive) return;
        callbackRef.current.onActiveChange(id);
      },
      onIntroProgress: (progress) => callbackRef.current.onIntroProgress?.(progress),
      onIntroComplete: () => callbackRef.current.onIntroComplete?.()
    };

    let scene: LearningWorldDashboardScene;
    try {
      scene = new LearningWorldDashboardScene(canvas, container, options);
    } catch (error) {
      onFailure(error instanceof Error ? error.message : "The learning world could not start.");
      return;
    }

    sceneRef.current = scene;

    DASHBOARD_LANDMARKS.forEach((landmark) => {
      if (!showLabels) return;
      scene.registerLabel(landmark.id, labelRefs.current[landmark.id] ?? null);
    });

    Object.entries(activity).forEach(([id, value]) => {
      scene.setActivity(id as DashboardLandmarkId, value);
    });

    if (playIntro) {
      scene.playIntro(introDurationSeconds);
    }

    scene.start();

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => scene.setReducedMotion(media.matches);
    media.addEventListener("change", onMotionChange);

    return () => {
      media.removeEventListener("change", onMotionChange);
      scene.dispose();
      sceneRef.current = null;
    };
    // The scene is built once. Data updates flow through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    sceneRef.current?.setFocus(interactive ? activeId : null);
  }, [activeId, interactive]);

  React.useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    (Object.keys(activity) as DashboardLandmarkId[]).forEach((id) => {
      scene.setActivity(id, activity[id] ?? 0);
    });
  }, [activity]);

  const isHighlighted = (id: DashboardLandmarkId) => activeId === id || hoveredId === id;

  return (
    <div ref={containerRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-manipulation"
        aria-hidden="true"
        role="presentation"
      />

      {showLabels ? (
        <div className="pointer-events-none absolute inset-0">
          {DASHBOARD_LANDMARKS.map((landmark) => (
            <ProjectedLabel
              key={landmark.id}
              landmark={landmark}
              stat={stats[landmark.id]}
              highlighted={isHighlighted(landmark.id)}
              interactive={interactive}
              styleRef={(element) => {
                labelRefs.current[landmark.id] = element;
                sceneRef.current?.registerLabel(landmark.id, element);
              }}
              onSelect={() => {
                if (!interactive) return;
                onActiveChange(landmark.id);
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ProjectedLabel({
  landmark,
  stat,
  highlighted,
  interactive,
  styleRef,
  onSelect
}: {
  landmark: DashboardLandmarkDescriptor;
  stat: WorldLandmarkStat | undefined;
  highlighted: boolean;
  interactive: boolean;
  styleRef: (element: HTMLDivElement | null) => void;
  onSelect: () => void;
}) {
  return (
    <div
      ref={styleRef}
      className="absolute left-0 top-0 will-change-transform"
      style={INITIAL_LABEL_STYLE}
    >
      <button
        type="button"
        onClick={onSelect}
        disabled={!interactive}
        aria-label={`${landmark.name}: ${landmark.description}${stat ? `. ${stat.text}` : ""}`}
        aria-pressed={highlighted}
        className={`group inline-flex -translate-y-1 items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-left backdrop-blur-sm transition-colors duration-200 sm:px-3 ${
          highlighted
            ? "border-[rgba(233,206,154,0.65)] bg-[rgba(8,13,18,0.94)]"
            : "border-[rgba(243,240,233,0.16)] bg-[rgba(8,13,18,0.72)] hover:border-[rgba(233,206,154,0.5)]"
        } ${interactive ? "pointer-events-auto cursor-pointer" : "pointer-events-none"}`}
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{
            background: landmark.accentHex,
            boxShadow: highlighted ? `0 0 10px ${landmark.accentHex}` : "none"
          }}
        />
        <span className="flex flex-col leading-tight">
          <span className="text-[11px] font-semibold text-[color:var(--text-1)] sm:text-xs">
            {landmark.name}
          </span>
          {stat ? (
            <span className="hidden text-[10px] text-[color:var(--text-3)] sm:block">{stat.text}</span>
          ) : null}
        </span>
      </button>
    </div>
  );
}
