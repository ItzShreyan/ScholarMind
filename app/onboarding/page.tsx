import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FirstRunExperience } from "@/components/onboarding/FirstRunExperience";
import { getOnboardingForUser } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Welcome to ScholarMind",
  description: "A short introduction to your ScholarMind learning world.",
  robots: { index: false, follow: false }
};

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth?next=/onboarding");

  const onboarding = await getOnboardingForUser(user.id, supabase);
  // Already through onboarding: straight to the dashboard, no repeat intro.
  if (onboarding?.completed_at) redirect("/dashboard");

  return <FirstRunExperience />;
}
