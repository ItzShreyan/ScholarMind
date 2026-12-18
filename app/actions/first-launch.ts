"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/**
 * Marks the one-time introduction + dashboard reveal as seen for the signed-in
 * student.
 *
 * - The user comes from the verified Supabase session, never from the client.
 * - `is("first_launch_completed_at", null)` keeps the first timestamp: a later
 *   call can never overwrite when the student first saw the world.
 * - If the learning-world migration has not been applied yet the column is
 *   missing; that is reported as success so the client does not retry forever.
 */
export async function completeFirstLaunch(): Promise<{ ok: boolean }> {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) return { ok: false };

    const { error } = await supabase
      .from("study_user_onboarding")
      .update({ first_launch_completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("first_launch_completed_at", null);

    if (error) {
      if (/first_launch_completed_at/i.test(error.message || "")) {
        return { ok: true };
      }
      return { ok: false };
    }

    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
