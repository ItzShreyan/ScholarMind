import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import type { RecentMaterial } from "@/lib/learning/types";

/**
 * Recently generated study material from `study_tool_results` — summaries,
 * notes, quizzes, flashcard sets. Each row links back to the studio it was
 * generated in.
 */
export function StudyMaterialsPanel({ materials }: { materials: RecentMaterial[] }) {
  return (
    <section aria-labelledby="materials-heading">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="label text-[color:var(--accent-sky)]">Study materials</p>
          <h2 id="materials-heading" className="mt-1.5 font-display text-lg font-semibold text-[color:var(--text-1)]">
            Recently generated
          </h2>
        </div>
      </div>

      {materials.length === 0 ? (
        <p className="mt-3 text-xs leading-6 text-[color:var(--text-2)]">
          Summaries, notes and quiz sets you generate in a studio will be listed here for quick return.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-[color:var(--surface-border)]">
          {materials.map((material) => (
            <li key={material.id}>
              <Link
                href={
                  material.sessionId
                    ? `/dashboard/workspace/${material.sessionId}`
                    : "/studio"
                }
                className="group flex min-h-[48px] items-center gap-2.5 py-2.5"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-[color:var(--accent-sky)]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-[color:var(--text-1)]">{material.title}</span>
                  <span className="block text-[11px] text-[color:var(--text-3)]">
                    {material.label || material.action.replace(/_/g, " ")}
                  </span>
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-[color:var(--text-3)] opacity-50 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
