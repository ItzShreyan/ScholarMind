import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getStudentUsageSummary } from "@/lib/ai/tokens";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Sign in to view your AI usage." }, { status: 401 });
    }

    const summary = await getStudentUsageSummary(supabase, user.id);
    return NextResponse.json(summary);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Unable to load AI usage right now." },
      { status: 500 }
    );
  }
}
