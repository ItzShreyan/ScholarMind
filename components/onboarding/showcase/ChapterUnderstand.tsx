import { BookOpenCheck, FileText, MessageSquare, Sparkles } from "lucide-react";

/**
 * Showcase chapter 2 — Understand.
 *
 * A preview of a grounded tutor answer: the reply cites the uploaded source it
 * came from, and the explanation is broken into steps.
 */
export function ChapterUnderstand() {
  return (
    <div className="grid items-center gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="panel order-2 rounded-[26px] p-4 sm:p-5 lg:order-1">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-3)]">
          <MessageSquare className="h-3.5 w-3.5 text-[color:var(--accent-sky)]" aria-hidden="true" />
          AI tutor · Explain
        </div>

        <div className="mt-3 ml-auto max-w-[85%] rounded-[16px] rounded-br-[6px] bg-[rgba(136,183,206,0.16)] px-3.5 py-2.5 text-xs leading-5 text-[color:var(--text-1)]">
          Why does a resultant force cause acceleration rather than constant speed?
        </div>

        <div className="mt-3 max-w-[92%] rounded-[16px] rounded-bl-[6px] border border-[color:var(--surface-border)] bg-white/4 px-3.5 py-3 text-xs leading-5 text-[color:var(--text-2)]">
          <p>
            <strong className="text-[color:var(--text-1)]">Step 1.</strong> Forces balance → no
            acceleration, so speed and direction stay the same.
          </p>
          <p className="mt-2">
            <strong className="text-[color:var(--text-1)]">Step 2.</strong> A resultant force means
            the forces do not balance, so velocity must change.
          </p>
          <p className="mt-2">
            <strong className="text-[color:var(--text-1)]">Step 3.</strong>{" "}
            <span className="rounded bg-[rgba(136,183,206,0.14)] px-1 text-[color:var(--accent-sky)]">
              F = m a
            </span>{" "}
            — the acceleration is in the same direction as the resultant force.
          </p>
          <p className="mt-3 flex items-center gap-1.5 text-[10px] text-[color:var(--text-3)]">
            <FileText className="h-3 w-3" aria-hidden="true" />
            Grounded in: Forces notes.pdf
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 rounded-[14px] border border-[color:var(--surface-border)] px-3 py-2 text-[11px] text-[color:var(--text-3)]">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-[color:var(--accent-gold)]" aria-hidden="true" />
            AI Notes · Summary · Concepts
          </span>
          <span>Based on your uploads</span>
        </div>
      </div>

      <div className="order-1 lg:order-2">
        <p className="label text-[color:var(--accent-sky)]">Chapter 2 · Understand</p>
        <h2 className="display-section mt-3 text-[color:var(--text-1)]">Make difficult ideas clearer.</h2>
        <p className="mt-4 max-w-md text-sm leading-7 text-[color:var(--text-2)]">
          Ask the tutor about your own material and get a step-by-step explanation that points back
          to the source it came from.
        </p>

        <ul className="mt-5 space-y-2.5 text-sm text-[color:var(--text-2)]">
          {[
            "AI tutor answers grounded in your uploaded sources",
            "Step-by-step explanations you can follow and check",
            "AI Notes that turn material into structured revision notes",
            "Summaries and concept exploration for the topics that have not clicked"
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--accent-sky)]" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
