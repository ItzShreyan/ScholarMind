import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { Container } from "@/components/ui/Container";
import { SettingsPanel } from "@/components/settings/SettingsPanel";
import { getUserPreferences } from "@/lib/db/queries";
import { getOnboardingForUser } from "@/lib/onboarding";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth");

  const [preferences, onboarding] = await Promise.all([
    getUserPreferences(user.id, supabase),
    getOnboardingForUser(user.id, supabase)
  ]);

  // A student who has not finished their study profile goes through the
  // first-run experience, the same as on /dashboard and /studio.
  if (!onboarding?.completed_at) redirect("/onboarding");

  return (
    <>
      <DashboardHeader email={user.email} />
      <Container className="py-6">
        <SettingsPanel email={user.email} initialPreferences={preferences} initialOnboarding={onboarding} />
      </Container>
    </>
  );
}
