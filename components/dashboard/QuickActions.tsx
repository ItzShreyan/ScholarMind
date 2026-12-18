import Link from "next/link";
import { FileQuestion, Layers, MessageSquare, CalendarRange } from "lucide-react";
import { NewStudioButton } from "@/components/dashboard/NewStudioButton";

/**
 * Quick actions. Every one of these opens a real destination that already
 * exists in the app — no decorative buttons.
 */
const ACTIONS = [
  {
    // Opens the real quiz generator inside the Studio workspace.
    href: "/studio?tab=tools&tool=quiz",
    label: "New quiz",
    hint: "Practice questions",
    Icon: FileQuestion,
    color: "var(--accent-mint)"
  },
  {
    // The tutor is the Studio workspace's chat tab.
    href: "/studio?tab=chat",
    label: "Ask the tutor",
    hint: "Explained step by step",
    Icon: MessageSquare,
    color: "var(--accent-sky)"
  },
  {
    href: "/studio?tab=tools&tool=flashcards",
    label: "Create flashcards",
    hint: "Active recall",
    Icon: Layers,
    color: "var(--accent-gold)"
  },
  {
    // Real spaced-repetition queue.
    href: "/review",
    label: "Open revision",
    hint: "Review cards due today",
    Icon: CalendarRange,
    color: "var(--accent-mint)"
  }
] as const;

export function QuickActions({ studioCount }: { studioCount: number }) {
  return (
    <section aria-labelledby="quick-actions-heading">
      <p className="label text-[color:var(--accent-gold)]">Quick actions</p>
      <h2 id="quick-actions-heading" className="mt-1.5 font-display text-lg font-semibold text-[color:var(--text-1)]">
        Start something
      </h2>

      <div className="mt-3 flex flex-wrap gap-2">
        <NewStudioButton
          nextIndex={studioCount}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[rgba(233,206,154,0.45)] bg-[rgba(233,206,154,0.1)] px-4 text-xs font-semibold text-[color:var(--text-1)] transition-colors hover:bg-[rgba(233,206,154,0.18)] disabled:opacity-60"
        />
        {ACTIONS.map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] px-4 text-xs font-semibold text-[color:var(--text-1)] transition-colors hover:border-[rgba(243,240,233,0.28)]"
          >
            <action.Icon className="h-4 w-4" style={{ color: action.color }} aria-hidden="true" />
            <span className="flex flex-col leading-tight">
              <span>{action.label}</span>
              <span className="hidden text-[10px] font-normal text-[color:var(--text-3)] sm:block">
                {action.hint}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
