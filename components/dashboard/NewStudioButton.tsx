"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus } from "lucide-react";

/**
 * Creates a studio through the existing `/api/sessions` endpoint and opens it.
 *
 * Same request the studio shelf already makes — this is a second door to the
 * same action for the dashboard quick actions, not a parallel implementation.
 */
export function NewStudioButton({
  nextIndex,
  className,
  label = "New studio"
}: {
  nextIndex: number;
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  const [creating, setCreating] = React.useState(false);
  const [error, setError] = React.useState("");

  const create = async () => {
    if (creating) return;
    setCreating(true);
    setError("");

    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: `Studio ${nextIndex + 1}` })
      });
      const json = await response.json();

      if (!response.ok || !json?.id) {
        throw new Error(typeof json?.error === "string" ? json.error : "Unable to create a studio.");
      }

      router.push(`/dashboard/workspace/${json.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create a studio.");
      setCreating(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={create}
        disabled={creating}
        className={
          className ??
          "inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-transform hover:translate-x-0.5 disabled:opacity-60"
        }
        style={
          className
            ? undefined
            : {
                background:
                  "linear-gradient(135deg, var(--primary-from), var(--primary-via) 55%, var(--primary-to))",
                color: "var(--primary-fg)"
              }
        }
      >
        {creating ? (
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {creating ? "Creating…" : label}
      </button>
      {error ? (
        <span role="alert" className="text-[11px] text-[color:var(--danger)]">
          {error}
        </span>
      ) : null}
    </span>
  );
}
