import type { Metadata } from "next";
import { AuthExperience } from "@/components/auth/AuthExperience";
import { readNextPath } from "@/components/auth/lib/auth-view-routes";
import type { AuthView } from "@/components/auth/lib/auth-types";

/**
 * Setting a new password.
 *
 * The recovery link lands here through the callback route, so by the time this
 * renders there is a real session from the provider — or there is not, in which
 * case the form itself reports an expired link rather than pretending.
 *
 * The confirmed state is shown only after the update request succeeds, and the
 * form reports that back to the orchestrator, which switches the view.
 */

export const metadata: Metadata = {
  title: "Create a new password",
  description: "Choose a new password for your ScholarMind account.",
  robots: { index: false, follow: false }
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function readParam(params: Record<string, string | string[] | undefined>, key: string): string | null {
  const value = params[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const nextPath = readNextPath(readParam(params, "next"));
  const status = readParam(params, "status");

  const initialView: AuthView = status === "done" ? "reset-success" : "reset-password";

  return <AuthExperience initialView={initialView} nextPath={nextPath} />;
}
