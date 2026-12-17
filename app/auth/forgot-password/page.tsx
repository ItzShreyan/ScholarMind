import type { Metadata } from "next";
import { AuthExperience } from "@/components/auth/AuthExperience";
import { readNextPath } from "@/components/auth/lib/auth-view-routes";

/**
 * Requesting a recovery link.
 *
 * Server-rendered shell, client form. Nothing here is sensitive: the form itself
 * decides what to send, and the provider decides whether an email goes out.
 */

export const metadata: Metadata = {
  title: "Reset your password",
  description: "Request a ScholarMind password reset link.",
  robots: { index: false, follow: false }
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function readParam(params: Record<string, string | string[] | undefined>, key: string): string | null {
  const value = params[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export default async function ForgotPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const nextPath = readNextPath(readParam(params, "next"));

  return <AuthExperience initialView="forgot-password" nextPath={nextPath} />;
}
