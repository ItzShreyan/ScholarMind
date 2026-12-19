import { redirect } from "next/navigation";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { HostPanel } from "@/components/host/HostPanel";
import { isHostOwner } from "@/lib/host";
import { getSiteSettings } from "@/lib/site-settings";
import { createClient } from "@/lib/supabase/server";

export default async function HostPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth");
  if (!isHostOwner(user.email)) redirect("/dashboard");

  const [settingsResponse, onboardingResponse] = await Promise.all([
    getSiteSettings(supabase),
    supabase
      .from("study_user_onboarding")
      .select("discovery_source, education_level, country, curriculum_stage, subjects, learning_style, goal, completed_at")
  ]);

  return (
    <>
      <DashboardHeader email={user.email} />
      <HostPanel
        initialSettings={settingsResponse}
        initialOnboarding={onboardingResponse.data ?? []}
      />
    </>
  );
}
