"use client";

import type { ChartBlockData } from "@/lib/ai/response-blocks";

const PALETTE = ["#38bdf8", "#34d399", "#fbbf24", "#f87171", "#a78bfa", "#fb923c"];

export function ChartBlock({ data }: { data: ChartBlockData }) {
  const values = data.data.map((d) => d.value);
  const maxAbs = Math.max(1, ...values.map((v) => Math.abs(v)));
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(0, ...values);
  const span = Math.max(1, maxVal - minVal);
  const total = Math.max(
    1,
    data.data.reduce((sum, d) => sum + Math.max(0, d.value), 0)
  );

  return (
    <div className="my-3 rounded-2xl border border-[color:var(--surface-border)] bg-[color:var(--surface-1)] p-4">
      {data.title ? (
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-2)]">
          {data.title}
        </p>
      ) : null}

      {data.kind === "pie" ? (
        <div className="flex flex-wrap items-center gap-4">
          <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0" role="img" aria-label={data.title || "Pie chart"}>
            {(() => {
              let offset = 0;
              return data.data.map((item, idx) => {
                const pct = Math.max(0, item.value) / total;
                const circumference = 2 * Math.PI * 40;
                const dash = pct * circumference;
                const node = (
                  <circle
                    key={`${item.label}-${idx}`}
                    cx="60"
                    cy="60"
                    r="40"
                    fill="none"
                    stroke={PALETTE[idx % PALETTE.length]}
                    strokeWidth="22"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={-offset}
                    transform="rotate(-90 60 60)"
                  >
                    <title>
                      {item.label}: {item.value}
                      {data.unit ? ` ${data.unit}` : ""}
                    </title>
                  </circle>
                );
                offset += dash;
                return node;
              });
            })()}
          </svg>
          <ul className="space-y-1 text-xs">
            {data.data.map((item, idx) => (
              <li key={`${item.label}-${idx}`} className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                />
                <span className="text-[color:var(--text-2)]">{item.label}</span>
                <span className="font-semibold tabular-nums text-[color:var(--text-1)]">
                  {item.value}
                  {data.unit ? ` ${data.unit}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : data.kind === "line" ? (
        <div className="space-y-2">
          <svg viewBox="0 0 360 128" className="h-32 w-full" role="img" aria-label={data.title || "Line chart"}>
            {(() => {
              const padX = 24;
              const padY = 16;
              const innerW = 360 - padX * 2;
              const innerH = 128 - padY * 2;
              const stepX = data.data.length > 1 ? innerW / (data.data.length - 1) : 0;
              const yFor = (val: number) => padY + innerH - ((val - minVal) / span) * innerH;
              const points = data.data.map((d, i) => ({
                x: data.data.length > 1 ? padX + i * stepX : padX + innerW / 2,
                y: yFor(d.value),
                label: d.label,
                value: d.value
              }));
              const poly = points.map((p) => `${p.x},${p.y}`).join(" ");
              const gridLevels = [0, 0.5, 1].map((t) => padY + innerH * t);
              return (
                <>
                  {gridLevels.map((gy, gIdx) => (
                    <line
                      key={gIdx}
                      x1={padX}
                      y1={gy}
                      x2={360 - padX}
                      y2={gy}
                      stroke="currentColor"
                      strokeOpacity="0.12"
                      strokeDasharray="3 4"
                    />
                  ))}
                  {minVal < 0 ? (
                    <line
                      x1={padX}
                      y1={yFor(0)}
                      x2={360 - padX}
                      y2={yFor(0)}
                      stroke="currentColor"
                      strokeOpacity="0.28"
                    />
                  ) : null}
                  {points.length > 1 ? (
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={poly}
                    />
                  ) : null}
                  {points.map((p, idx) => (
                    <circle key={`${p.label}-${idx}`} cx={p.x} cy={p.y} r="3.5" fill="#38bdf8">
                      <title>
                        {p.label}: {p.value}
                        {data.unit ? ` ${data.unit}` : ""}
                      </title>
                    </circle>
                  ))}
                </>
              );
            })()}
          </svg>
          <div className="flex justify-between text-[10px] text-[color:var(--text-3)]">
            {data.data.map((d, idx) => (
              <span key={`${d.label}-${idx}`} className="truncate px-0.5">
                {d.label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {data.data.map((item, idx) => (
            <div
              key={`${item.label}-${idx}`}
              className="space-y-1"
              title={`${item.label}: ${item.value}${data.unit ? ` ${data.unit}` : ""}`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[color:var(--text-2)]">{item.label}</span>
                <span className="font-semibold tabular-nums text-[color:var(--text-1)]">
                  {item.value}
                  {data.unit ? ` ${data.unit}` : ""}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[color:var(--surface-2)]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(item.value === 0 ? 0 : 4, (Math.abs(item.value) / maxAbs) * 100)}%`,
                    backgroundColor: PALETTE[idx % PALETTE.length]
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
