import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/** Fetch one saved study-tool result by id (used to open a completed job). */
export async function GET(_req: Request, { params }: Params) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const { data, error } = await supabase
      .from("study_tool_results")
      .select("id, action, title, label, preview, output, created_at")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Result not found." }, { status: 404 });

    return NextResponse.json({
      result: {
        id: data.id,
        action: data.action,
        title: data.title,
        label: data.label,
        preview: data.preview,
        output: data.output,
        createdAt: new Date(data.created_at).getTime()
      }
    });
  } catch (error) {
    console.error("tool_result_get_failed", {
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    return NextResponse.json({ error: "Unable to load that result right now." }, { status: 500 });
  }
}
