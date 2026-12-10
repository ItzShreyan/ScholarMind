import type { Metadata } from "next";
import { AuthExperience } from "@/components/auth/AuthExperience";
import { readNextPath } from "@/components/auth/lib/auth-view-routes";
import type { AuthView } from "@/components/auth/lib/auth-types";
import { createClient } from "@/lib/supabase/server";

/**
 * The confirmation landing screen.
 *
 * This page is where the vault is allowed to open, and it is the only place
 * that decides so. The decision is made on the server with Supabase: a session
 * that the provider actually issued means the emailed link was consumed and the
 * address is confirmed. Nothing on the client can produce that state.
 *
 * Without a session, the page shows the recoverable failure screen rather than
 * a fake success — Supabase will not hand out a session to an unverified user.
 */

export const metadata: Metadata = {
  title: "Verify your email",
  description: "Confirm your ScholarMind email address to unlock your learning world.",
  robots: { index: false, follow: false }
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function readParam(params: Record<string, string | string[] | undefined>, key: string): string | null {
  const value = params[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

function readFirstName(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const candidate = (metadata as Record<string, unknown>).first_name;
  return typeof candidate === "string" && candidate.trim() ? candidate.trim() : null;
}

export default async function VerifyPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const status = readParam(params, "status");
  const nextPath = readNextPath(readParam(params, "next"));

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  let initialView: AuthView;
  if (user) {
    initialView = "verification-pending";
  } else if (status === "error") {
    initialView = "verification-error";
  } else {
    // No session and no explicit failure: the link was not usable. Showing the
    // pending screen here would tell the student to wait for something that has
    // already failed.
    initialView = "verification-error";
  }

  return (
    <AuthExperience
      initialView={initialView}
      nextPath={nextPath}
      sessionUser={user ? { firstName: readFirstName(user.user_metadata) } : null}
    />
  );
}
