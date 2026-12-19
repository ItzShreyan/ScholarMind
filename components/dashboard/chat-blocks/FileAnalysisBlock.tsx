"use client";

import { AlertTriangle, FileText, CheckCircle2 } from "lucide-react";
import type { FileAnalysisBlockData } from "@/lib/ai/response-blocks";

export function FileAnalysisBlock({ data }: { data: FileAnalysisBlockData }) {
  return (
    <div className="my-3 rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-[var(--accent-sky)]" />
          <p className="truncate font-semibold text-[color:var(--text-1)]">{data.fileName}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            data.status === "failed"
              ? "bg-rose-500/15 text-rose-400"
              : data.status === "partial"
                ? "bg-amber-500/15 text-amber-400"
                : "bg-emerald-500/15 text-emerald-400"
          }`}
        >
          {data.status === "ready" ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
          {data.status}
        </span>
      </div>

      {data.warning ? (
        <p className="mt-2 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-300">{data.warning}</p>
      ) : null}

      {data.facts.length ? (
        <ul className="mt-2 list-disc space-y-1 pl-4 text-[color:var(--text-2)]">
          {data.facts.map((fact, idx) => (
            <li key={idx}>{fact}</li>
          ))}
        </ul>
      ) : null}

      {data.observations?.length ? (
        <div className="mt-2 border-t border-[color:var(--surface-border)] pt-2">
          <p className="font-semibold text-[color:var(--text-3)]">Observations</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[color:var(--text-2)]">
            {data.observations.map((obs, idx) => (
              <li key={idx}>{obs}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
