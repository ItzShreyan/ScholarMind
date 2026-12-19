import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionFiles, getUserPreferences, getUserSessions } from "@/lib/db/queries";
import { StudyWorkspace } from "@/components/dashboard/StudyWorkspace";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { getSiteSettings } from "@/lib/site-settings";
import { getOnboardingForUser, hasCompletedOnboarding } from "@/lib/onboarding";

export default async function WorkspaceSessionPage({
  params
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth");
  if (!(await hasCompletedOnboarding(user.id, supabase))) redirect("/onboarding");

  const sessions = await getUserSessions(user.id, supabase);
  const hasSession = sessions.some((session) => session.id === sessionId);
  if (!hasSession) redirect("/studio");

  const [files, siteSettings, onboarding, userPreferences] = await Promise.all([
    getSessionFiles(sessionId, user.id, supabase),
    getSiteSettings(supabase),
    getOnboardingForUser(user.id, supabase),
    getUserPreferences(user.id, supabase)
  ]);

  return (
    <>
      <DashboardHeader
        email={user.email}
        firstName={typeof user.user_metadata?.first_name === "string" ? user.user_metadata.first_name : undefined}
      />
      <StudyWorkspace
        sessions={sessions.map((s) => ({ id: s.id, title: s.title }))}
        initialSessionId={sessionId}
        siteSettings={siteSettings}
        onboarding={onboarding}
        userPreferences={userPreferences}
        initialFiles={files.map((f) => ({
          id: f.id,
          file_name: f.file_name,
          extracted_text: f.extracted_text,
          file_type: f.file_type,
          storage_path: f.storage_path,
          source_enabled: f.source_enabled,
          extraction_status: (f as { extraction_status?: "pending" | "processing" | "ready" | "partial" | "failed" }).extraction_status,
          extraction_error: (f as { extraction_error?: string | null }).extraction_error ?? undefined
        }))}
      />
    </>
  );
}
