"use client";

import { memo } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import type { ToolResultBlockData } from "@/lib/ai/response-blocks";
import { useBlockAction } from "@/components/dashboard/chat-blocks/BlockActionContext";

export const ToolResultBlock = memo(function ToolResultBlock({ data }: { data: ToolResultBlockData }) {
  const onAction = useBlockAction();
  const isActive = data.status === "queued" || data.status === "running";
  const isFailed = data.status === "failed";
  const isDone = data.status === "completed";

  const statusLabel = isActive
    ? "Generating…"
    : isFailed
      ? "Needs attention"
      : "Ready";

  return (
    <div className="my-3 rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4 text-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              isFailed
                ? "bg-rose-500/15 text-rose-400"
                : isDone
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-sky-500/15 text-sky-400"
            }`}
          >
            {isActive ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isFailed ? (
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-[color:var(--text-1)]">{data.title}</p>
            <p className="mt-0.5 text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--text-3)]">
              {data.action.replace(/_/g, " ")} · {statusLabel}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isFailed
              ? "bg-rose-500/15 text-rose-400"
              : isDone
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-sky-500/15 text-sky-400"
          }`}
        >
          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
          {statusLabel}
        </span>
      </div>

      {data.summary ? (
        <p className="mt-2.5 text-xs leading-relaxed text-[color:var(--text-2)]">{data.summary}</p>
      ) : null}

      {onAction ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {isDone && (data.resultId || data.jobId) ? (
            <button
              type="button"
              onClick={() =>
                onAction(
                  `__open_tool_result__:${JSON.stringify({
                    jobId: data.jobId,
                    resultId: data.resultId,
                    action: data.action
                  })}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--surface-3)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--accent-gold)] transition hover:brightness-110"
            >
              Open saved result
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}

          {isActive ? (
            <button
              type="button"
              onClick={() => onAction("__view_generation_queue__")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] px-3 py-1.5 text-[11px] font-medium text-[color:var(--text-1)] transition hover:brightness-110"
            >
              View in Studio Workspace
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}

          {isFailed && data.jobId ? (
            <button
              type="button"
              onClick={() => onAction(`__retry_generation_job__:${data.jobId}`)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--surface-3)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--text-1)] transition hover:brightness-110"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Retry in Workspace
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});
