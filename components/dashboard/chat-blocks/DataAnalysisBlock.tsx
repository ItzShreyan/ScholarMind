"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import type { DataAnalysisBlockData } from "@/lib/ai/response-blocks";
import { ChartBlock } from "./ChartBlock";

export function DataAnalysisBlock({ data }: { data: DataAnalysisBlockData }) {
  const [view, setView] = useState<"chart" | "table">(data.chart ? "chart" : "table");

  return (
    <div className="my-3 rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-[color:var(--text-1)]">{data.title || "Data Analysis"}</p>
        {data.chart ? (
          <div className="inline-flex rounded-full border border-[color:var(--surface-border)] bg-[color:var(--surface-2)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setView("chart")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                view === "chart" ? "bg-[color:var(--surface-3)] text-[color:var(--text-1)]" : "text-[color:var(--text-3)]"
              }`}
            >
              <BarChart3 className="h-3 w-3" />
              Chart
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                view === "table" ? "bg-[color:var(--surface-3)] text-[color:var(--text-1)]" : "text-[color:var(--text-3)]"
              }`}
            >
              <Table2 className="h-3 w-3" />
              Table
            </button>
          </div>
        ) : null}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[color:var(--text-2)]">{data.summary}</p>

      {view === "chart" && data.chart ? (
        <ChartBlock data={data.chart} />
      ) : (
        <div className="study-table-wrap mt-3" tabIndex={0} role="region" aria-label={data.title || "Data table"}>
          <table>
            <thead>
              <tr>
                {data.columns.map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, idx) => (
                <tr key={idx}>
                  {data.columns.map((_col, cIdx) => (
                    <td key={cIdx}>{row[cIdx] == null ? "—" : String(row[cIdx])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.observations?.length ? (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-3)]">
            Key observations
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[color:var(--text-2)]">
            {data.observations.map((obs, i) => (
              <li key={i}>{obs}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.methodology ? (
        <p className="mt-3 border-t border-[color:var(--surface-border)] pt-2 text-[11px] text-[color:var(--text-3)]">
          <strong className="font-semibold">Methodology:</strong> {data.methodology}
        </p>
      ) : null}
    </div>
  );
}
