import { FileText, FolderPlus, Image as ImageIcon, NotebookPen, Plus } from "lucide-react";

/**
 * Showcase chapter 1 — Collect.
 *
 * A faithful preview of the real studio source panel: studios, uploaded files,
 * source toggles and annotations. No invented statistics.
 */
export function ChapterCollect() {
  return (
    <div className="grid items-center gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      <div>
        <p className="label text-[color:var(--accent-gold)]">Chapter 1 · Collect</p>
        <h2 className="display-section mt-3 text-[color:var(--text-1)]">Bring everything together.</h2>
        <p className="mt-4 max-w-md text-sm leading-7 text-[color:var(--text-2)]">
          Create a studio for each class or exam, then drop in the material you already revise from.
          ScholarMind keeps every source with the studio it belongs to.
        </p>

        <ul className="mt-5 space-y-2.5 text-sm text-[color:var(--text-2)]">
          {[
            "Study studios keep each subject separate",
            "Upload PDFs, documents, slide decks, spreadsheets and photos of notes",
            "Toggle which sources the tutor and tools can use",
            "Annotate inside a studio, with sources always in view"
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-gold)]" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="panel rounded-[26px] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[color:var(--text-1)]">
            <NotebookPen className="h-4 w-4 text-[color:var(--accent-gold)]" aria-hidden="true" />
            Physics: Forces & Motion
          </p>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-[color:var(--text-2)]">
            <FolderPlus className="h-3 w-3" aria-hidden="true" /> Studio
          </span>
        </div>

        <div className="mt-4 space-y-2">
          {[
            { name: "Forces notes.pdf", Icon: FileText },
            { name: "Chapter 4 slides.pptx", Icon: FileText },
            { name: "Handwritten summary.jpg", Icon: ImageIcon }
          ].map(({ name, Icon }) => (
            <div
              key={name}
              className="flex items-center justify-between gap-3 rounded-[14px] border border-[color:var(--surface-border)] bg-white/4 px-3 py-2.5"
            >
              <span className="flex min-w-0 items-center gap-2 text-xs text-[color:var(--text-1)]">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[color:var(--accent-sky)]" aria-hidden="true" />
                <span className="truncate">{name}</span>
              </span>
              <span className="h-4 w-7 shrink-0 rounded-full bg-[rgba(143,194,172,0.5)] p-0.5">
                <span className="block h-3 w-3 translate-x-3 rounded-full bg-white" />
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-center gap-1.5 rounded-[14px] border border-dashed border-[color:var(--surface-border)] px-3 py-3 text-xs text-[color:var(--text-3)]">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add a source
        </div>
      </div>
    </div>
  );
}
