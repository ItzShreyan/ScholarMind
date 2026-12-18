import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { DASHBOARD_LANDMARKS } from "@/components/world/dashboard/dashboardWorldLabels";
import type { DashboardLandmarkId } from "@/components/world/dashboard/dashboardWorldTypes";
import type { WorldLandmarkStat } from "@/components/dashboard/dashboardWorldStats";

/**
 * The dashboard world when WebGL is unavailable.
 *
 * A designed static version of the campus — not a blank box and not a fake
 * screenshot: the island silhouette with its five buildings, and the same real
 * destinations and statistics as the live scene.
 */
export function DashboardWorldFallback({
  stats,
  reason
}: {
  stats: Record<DashboardLandmarkId, WorldLandmarkStat>;
  reason?: string;
}) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 42%, rgba(220,165,102,0.16), transparent 62%), radial-gradient(ellipse 90% 70% at 50% 105%, rgba(136,183,206,0.16), transparent 70%), linear-gradient(180deg, #0b131b 0%, #080d12 70%)"
        }}
      />

      <svg
        viewBox="0 0 800 380"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <ellipse cx="400" cy="300" rx="330" ry="96" fill="rgba(23,35,45,0.9)" />
        <ellipse cx="400" cy="286" rx="300" ry="80" fill="rgba(31,45,56,0.9)" />
        <ellipse cx="400" cy="272" rx="268" ry="66" fill="rgba(16,25,34,0.95)" />
        {/* Learning hub: hexagonal, centre */}
        <polygon
          points="400,150 448,178 448,228 400,256 352,228 352,178"
          fill="rgba(233,206,154,0.28)"
          stroke="rgba(233,206,154,0.7)"
          strokeWidth="2"
        />
        <polygon points="400,118 436,160 364,160" fill="rgba(220,165,102,0.5)" />
        {/* Library: domed round building */}
        <path d="M190 268 Q190 232 228 226 Q266 232 266 268 Z" fill="rgba(233,206,154,0.3)" stroke="rgba(233,206,154,0.55)" strokeWidth="2" />
        <circle cx="228" cy="222" r="7" fill="rgba(233,206,154,0.8)" />
        {/* Observatory: drummed dome with telescope */}
        <path d="M560 268 Q560 236 592 230 Q624 236 624 268 Z" fill="rgba(136,183,206,0.32)" stroke="rgba(136,183,206,0.65)" strokeWidth="2" />
        <line x1="592" y1="232" x2="626" y2="190" stroke="rgba(136,183,206,0.7)" strokeWidth="3" strokeLinecap="round" />
        {/* Practice hall: amphitheatre rings */}
        <ellipse cx="600" cy="290" rx="58" ry="20" fill="none" stroke="rgba(143,194,172,0.55)" strokeWidth="3" />
        <ellipse cx="600" cy="290" rx="34" ry="12" fill="rgba(143,194,172,0.35)" />
        {/* Revision garden: stepped terraces */}
        <rect x="188" y="264" width="86" height="12" rx="4" fill="rgba(143,194,172,0.28)" stroke="rgba(143,194,172,0.5)" />
        <rect x="204" y="280" width="56" height="10" rx="4" fill="rgba(143,194,172,0.22)" stroke="rgba(143,194,172,0.4)" />
      </svg>

      <div className="absolute inset-0 flex flex-col justify-end gap-2 p-3 sm:p-4">
        <p className="rounded-full bg-[rgba(8,13,18,0.8)] px-3 py-1 text-[10px] text-[color:var(--text-3)] backdrop-blur-sm sm:text-[11px]">
          {reason ? `${reason} Your places are still one tap away.` : "Your places are one tap away."}
        </p>
        <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
          {DASHBOARD_LANDMARKS.map((landmark) => {
            const stat = stats[landmark.id];
            return (
              <li key={landmark.id} className="sm:contents">
                <Link
                  href={landmark.href}
                  className={`flex min-h-11 flex-col justify-center rounded-[14px] border px-2.5 py-1.5 transition-colors hover:border-[rgba(233,206,154,0.55)] ${
                    landmark.id === "hub" ? "col-span-2 sm:col-span-1" : ""
                  }`}
                  style={{
                    borderColor: "rgba(243,240,233,0.14)",
                    background: "rgba(8,13,18,0.8)"
                  }}
                >
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--text-1)]">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: landmark.accentHex }}
                    />
                    {landmark.name}
                    <ArrowUpRight className="ml-auto h-3 w-3 opacity-60" aria-hidden="true" />
                  </span>
                  {stat ? (
                    <span className="mt-0.5 truncate text-[10px] text-[color:var(--text-3)]">{stat.text}</span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
