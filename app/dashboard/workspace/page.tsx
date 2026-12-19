import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionFiles, getUserPreferences, getUserSessions } from "@/lib/db/queries";
import { StudyWorkspace } from "@/components/dashboard/StudyWorkspace";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { getSiteSettings } from "@/lib/site-settings";
import { getOnboardingForUser, hasCompletedOnboarding } from "@/lib/onboarding";

export default async function WorkspacePage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth");
  if (!(await hasCompletedOnboarding(user.id, supabase))) redirect("/onboarding");

  let sessions = await getUserSessions(user.id, supabase);
  if (!sessions.length) {
    const { data } = await supabase
      .from("study_sessions")
      .insert([{ user_id: user.id, title: "My First Studio" }])
      .select("*")
      .single();
    sessions = data ? [data] : [];
  }

  const activeSessionId = sessions[0]?.id || null;
  const [files, siteSettings, onboarding, userPreferences] = await Promise.all([
    activeSessionId ? getSessionFiles(activeSessionId, user.id, supabase) : Promise.resolve([]),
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
        initialSessionId={activeSessionId}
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
