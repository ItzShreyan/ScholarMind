"use client";

import { useState } from "react";
import { CheckCircle2, CircleSlash, LoaderCircle, RefreshCw, X } from "lucide-react";
import { jobStageLabel, jobTitle, type GenerationJob } from "@/lib/generation-jobs/jobs";

/**
 * The generation activity area for the Study Workspace.
 *
 * Lists the current and recent jobs with real statuses. A job lives in the
 * database, so closing the panel or leaving the page does not stop it — this
 * list simply reflects the row when the student comes back.
 */
export function StudioGenerationQueue({
  jobs,
  onOpenResult,
  onRetry,
  onCancel
}: {
  jobs: GenerationJob[];
  onOpenResult: (job: GenerationJob) => void;
  onRetry: (jobId: string) => void;
  onCancel: (jobId: string) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  if (!jobs.length) return null;

  const activeCount = jobs.filter((job) => job.status === "queued" || job.status === "running").length;

  return (
    <section
      aria-label="Generation activity"
      className="rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-3)]">
          Generation activity{activeCount ? ` · ${activeCount} running` : ""}
        </p>
        <button
          type="button"
          onClick={() => setCollapsed((current) => !current)}
          aria-label={collapsed ? "Show generation activity" : "Hide generation activity"}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[color:var(--text-3)] transition-colors hover:bg-[color:var(--surface-2)] hover:text-[color:var(--text-1)]"
        >
          {collapsed ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
      </div>

      {collapsed ? null : (
        <ul className="mt-2 space-y-2">
          {jobs.slice(0, 6).map((job) => {
            const running = job.status === "running" || job.status === "queued";
            return (
              <li
                key={job.id}
                className="rounded-xl border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-3 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--text-1)]">
                      {jobTitle(job)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[color:var(--text-3)]">
                      {jobStageLabel(job)}
                      {job.status === "failed" && job.errorMessage ? ` — ${job.errorMessage}` : ""}
                    </p>
                  </div>
                  {running ? (
                    <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-[var(--accent-sky)]" aria-hidden="true" />
                  ) : job.status === "completed" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-mint)]" aria-hidden="true" />
                  ) : (
                    <CircleSlash className="h-4 w-4 shrink-0 text-[color:var(--text-3)]" aria-hidden="true" />
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {job.status === "completed" ? (
                    <button
                      type="button"
                      onClick={() => onOpenResult(job)}
                      className="rounded-full bg-[color:var(--surface-3)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--accent-gold)] transition-colors hover:brightness-110"
                    >
                      Open result
                    </button>
                  ) : null}

                  {job.status === "failed" ? (
                    <button
                      type="button"
                      onClick={() => onRetry(job.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-3)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--text-1)] transition-colors hover:brightness-110"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Retry
                    </button>
                  ) : null}

                  {running ? (
                    <button
                      type="button"
                      onClick={() => onCancel(job.id)}
                      className="rounded-full px-2.5 py-1 text-[11px] font-medium text-[color:var(--text-3)] transition-colors hover:text-[color:var(--accent-coral)]"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
