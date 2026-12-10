"use client";

import { useMemo } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

/**
 * The browser Supabase client, created once per mount.
 *
 * Returns `null` when the project has no credentials configured or when called
 * during server rendering. Callers must handle `null` — the failure mode is an
 * honest "sign-in is unavailable" message, never a fake success.
 *
 * This is the same client factory the rest of the app uses; nothing here
 * re-implements session handling or token storage.
 */
export function useAuthClient(): SupabaseClient | null {
  return useMemo(() => {
    if (typeof window === "undefined") return null;
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
    if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
    return createClient();
  }, []);
}

/**
 * The origin to send Supabase back to.
 *
 * Read at call time rather than module load so it is correct on preview
 * deployments, and it is the browser's own origin — never a value from a query
 * string, which would be an open redirect.
 */
export function currentOrigin(): string {
  return typeof window === "undefined" ? "" : window.location.origin;
}
