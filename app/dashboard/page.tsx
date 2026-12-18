import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadLearningOverview } from "@/lib/learning/analytics";
import { greetingForNow } from "@/lib/learning/greeting";
import { getOnboardingForUser } from "@/lib/onboarding";
import { DashboardExperience } from "@/components/dashboard/DashboardExperience";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your ScholarMind learning world, study statistics and recent studios.",
  robots: { index: false, follow: false }
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth");

  const onboarding = await getOnboardingForUser(user.id, supabase);

  /*
   * A student who has not finished the study profile goes through the
   * first-run experience, which plays the introduction and the showcase before
   * the offline questionnaire. This is the gate that stops a new account
   * landing on a half-empty dashboard.
   */
  if (!onboarding?.completed_at) {
    redirect("/onboarding");
  }

  const overview = await loadLearningOverview(supabase, user.id);

  const rawFirstName = user.user_metadata?.first_name;
  const firstName =
    typeof rawFirstName === "string" && rawFirstName.trim() ? rawFirstName.trim() : undefined;

  /*
   * `first_launch_completed_at === null` means the account exists and has a
   * completed profile, but has not seen the one-time dashboard opening yet.
   * If the column is missing (migration not applied) the value is `undefined`,
   * which is treated as already introduced so existing accounts are never
   * forced through the sequence.
   */
  const firstLaunch = onboarding.first_launch_completed_at === null;

  return (
    <DashboardExperience
      email={user.email}
      firstName={firstName}
      greeting={greetingForNow()}
      overview={overview}
      firstLaunch={firstLaunch}
    />
  );
}
