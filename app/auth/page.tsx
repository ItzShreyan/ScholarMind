import type { Metadata } from "next";
import { AuthExperience } from "@/components/auth/AuthExperience";
import { readNextPath } from "@/components/auth/lib/auth-view-routes";
import type { AuthView } from "@/components/auth/lib/auth-types";

/**
 * The gateway.
 *
 * A server component so the destination can be read from the URL once, and so
 * the page ships no client-side parsing of query strings. It makes no auth
 * decision of its own: middleware already sends signed-in students to the
 * dashboard, and this page cannot grant anything.
 *
 * The `error` search parameter is treated as a flag, never as text. The message
 * shown is written here, so a crafted link cannot put its own words on the
 * ScholarMind sign-in screen.
 */

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to ScholarMind to reach your study workspace, quizzes, flashcards and revision plans.",
  robots: { index: false, follow: false }
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function readParam(params: Record<string, string | string[] | undefined>, key: string): string | null {
  const value = params[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export default async function AuthPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const mode = readParam(params, "mode");
  const nextPath = readNextPath(readParam(params, "next"));
  const errorFlag = readParam(params, "error");

  const initialView: AuthView = mode === "signup" ? "signup" : "signin";

  const initialError = errorFlag
    ? "We could not finish that sign-in link. It may have expired or already been used — sign in again to continue."
    : null;

  return (
    <AuthExperience
      initialView={initialView}
      nextPath={nextPath}
      initialError={initialError}
    />
  );
}
