import type { Metadata } from "next";
import { AuthExperience } from "@/components/auth/AuthExperience";
import { readNextPath } from "@/components/auth/lib/auth-view-routes";
import type { AuthView } from "@/components/auth/lib/auth-types";
import { createClient } from "@/lib/supabase/server";
import { hasCompletedOnboarding } from "@/lib/onboarding";

/**
 * Confirmation landing screen.
 *
 * The decision to unlock the gate is made purely on the server by confirming
 * both an authenticated Supabase user AND a real `email_confirmed_at`
 * timestamp. Query parameters can never trigger the success sequence.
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
  const requestedNext = readNextPath(readParam(params, "next"));

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  const isConfirmed = Boolean(user && user.email_confirmed_at);

  let initialView: AuthView;
  let resolvedDestination = requestedNext;
  let needsOnboarding = false;

  if (isConfirmed && user) {
    initialView = "verification-pending";
    const onboarded = await hasCompletedOnboarding(user.id, supabase).catch(() => true);
    needsOnboarding = !onboarded;
    resolvedDestination = needsOnboarding ? "/onboarding" : requestedNext;
  } else if (status === "error") {
    initialView = "verification-error";
  } else {
    initialView = "verification-error";
  }

  return (
    <AuthExperience
      initialView={initialView}
      nextPath={resolvedDestination}
      sessionUser={
        isConfirmed && user
          ? {
              firstName: readFirstName(user.user_metadata),
              needsOnboarding
            }
          : null
      }
      initialEmail={user?.email ?? null}
    />
  );
}
