"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AIAction } from "@/lib/studio/types";
import type { GenerationJob } from "@/lib/generation-jobs/jobs";

function isTerminal(status: GenerationJob["status"]) {
  return status === "completed" || status === "failed" || status === "cancelled";
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeIdempotencyKey(action: AIAction) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${action}-${crypto.randomUUID()}`;
  }
  return `${action}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export type CreateJobOptions = {
  action: AIAction;
  focus?: string;
  count?: number;
  difficulty?: "foundation" | "exam";
  examMode?: "full" | "practice";
};

/**
 * Durable generation jobs for one studio.
 *
 * Creating a job is one POST. A "runner" loop then hits the job's GET
 * endpoint until it reaches a terminal state — that GET is what actually
 * claims and runs the work server-side. Because the state lives in the
 * database, closing the panel or refreshing the page does not lose a job: on
 * load, any queued/running job is picked back up by the same runner loop.
 */
export function useStudioGenerationJobs(sessionId: string | null) {
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [loading, setLoading] = useState(false);
  const sessionRef = useRef<string | null>(sessionId);
  const runningRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const upsert = useCallback((job: GenerationJob) => {
    setJobs((current) => {
      const exists = current.some((item) => item.id === job.id);
      const next = exists ? current.map((item) => (item.id === job.id ? job : item)) : [job, ...current];
      return next.slice(0, 12);
    });
  }, []);

  const runUntilDone = useCallback(
    async (jobId: string) => {
      if (runningRef.current.has(jobId)) return;
      runningRef.current.add(jobId);
      try {
        // Bound the loop so a stuck job can never spin forever.
        for (let attempt = 0; attempt < 60; attempt++) {
          if (!mountedRef.current) return;
          const response = await fetch(`/api/generation-jobs/${jobId}`, { cache: "no-store" });
          const json = await response.json().catch(() => ({}));
          if (json?.job) upsert(json.job as GenerationJob);
          if (!response.ok) return;
          const job = json?.job as GenerationJob | undefined;
          if (!job || isTerminal(job.status)) return;
          // The GET that claimed the job has already done the work by now; a
          // short pause avoids a hot loop if the job is still running.
          await sleep(1200);
        }
      } finally {
        runningRef.current.delete(jobId);
      }
    },
    [upsert]
  );

  const refresh = useCallback(async () => {
    if (!sessionId) {
      setJobs([]);
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`/api/generation-jobs?sessionId=${sessionId}`, { cache: "no-store" });
      const json = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(json.jobs)) {
        setJobs(json.jobs as GenerationJob[]);
        // Resume any job that was left active.
        (json.jobs as GenerationJob[])
          .filter((job) => !isTerminal(job.status))
          .forEach((job) => void runUntilDone(job.id));
      }
    } catch {
      // A failed list load just means the queue is empty for now.
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [runUntilDone, sessionId]);

  useEffect(() => {
    sessionRef.current = sessionId;
    void refresh();
  }, [refresh, sessionId]);

  // While a job is active, poll its status so stage labels update promptly.
  useEffect(() => {
    const active = jobs.filter((job) => !isTerminal(job.status));
    if (!active.length || !sessionId) return;
    const interval = window.setInterval(() => {
      void Promise.all(
        active.map(async (job) => {
          try {
            const response = await fetch(`/api/generation-jobs/${job.id}`, { cache: "no-store" });
            const json = await response.json().catch(() => ({}));
            if (json?.job) upsert(json.job as GenerationJob);
          } catch {
            // Ignore a poll failure; the runner loop owns completion.
          }
        })
      );
    }, 2600);
    return () => window.clearInterval(interval);
  }, [jobs, sessionId, upsert]);

  const createJob = useCallback(
    async (options: CreateJobOptions): Promise<GenerationJob | null> => {
      if (!sessionId) return null;
      try {
        const response = await fetch("/api/generation-jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            action: options.action,
            focus: options.focus,
            count: options.count,
            difficulty: options.difficulty,
            examMode: options.examMode,
            idempotencyKey: makeIdempotencyKey(options.action)
          })
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json.job) return null;
        upsert(json.job as GenerationJob);
        void runUntilDone((json.job as GenerationJob).id);
        return json.job as GenerationJob;
      } catch {
        return null;
      }
    },
    [runUntilDone, sessionId, upsert]
  );

  const retryJob = useCallback(
    async (jobId: string) => {
      try {
        const response = await fetch(`/api/generation-jobs/${jobId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "retry" })
        });
        const json = await response.json().catch(() => ({}));
        if (response.ok && json.job) {
          upsert(json.job as GenerationJob);
          void runUntilDone(jobId);
        }
      } catch {
        // Retrying is best-effort; the student can press it again.
      }
    },
    [runUntilDone, upsert]
  );

  const cancelJob = useCallback(
    async (jobId: string) => {
      try {
        const response = await fetch(`/api/generation-jobs/${jobId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "cancel" })
        });
        const json = await response.json().catch(() => ({}));
        if (response.ok && json.job) upsert(json.job as GenerationJob);
      } catch {
        // Ignore; the next poll reflects the real status.
      }
    },
    [upsert]
  );

  return { jobs, loading, refresh, createJob, retryJob, cancelJob };
}
