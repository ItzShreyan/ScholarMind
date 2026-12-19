import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { extractWebSourceText } from "@/lib/sources/web";
import { formatSupabaseSetupError } from "@/lib/supabase/setup";

export const runtime = "nodejs";
export const maxDuration = 60;

const schema = z.object({
  sessionId: z.string().min(1),
  title: z.string().min(2).max(180),
  url: z.string().url(),
  snippet: z.string().optional(),
  source: z.string().optional(),
  trustLabel: z.string().optional()
});

import { assertSafeUrl } from "@/lib/security/ssrf-guard";
import { ADULT_BLOCK_MESSAGE, isAdultUrl } from "@/lib/sources/adult-filter";
import { getSiteSettings } from "@/lib/site-settings";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const siteSettings = await getSiteSettings(supabase);
    if (!siteSettings.featureFlags.webSearch) {
      return NextResponse.json(
        { error: "Web source importing is temporarily paused by the site owner.", code: "feature_disabled" },
        { status: 403 }
      );
    }

    const body = schema.parse(await req.json());

    const { data: session, error: sessionError } = await supabase
      .from("study_sessions")
      .select("id")
      .eq("id", body.sessionId)
      .eq("user_id", user.id)
      .single();

    if (sessionError || !session) {
      throw new Error("Open or create a studio before importing web sources.");
    }

    if (isAdultUrl(body.url)) {
      return NextResponse.json({ error: ADULT_BLOCK_MESSAGE }, { status: 403 });
    }
    await assertSafeUrl(body.url);
    const extractedText = await extractWebSourceText(body);
    if (
      extractedText.length < 120 ||
      /could not be fully parsed|import a clearer article/i.test(extractedText)
    ) {
      throw new Error("This web source did not provide enough readable study text. Try a clearer article, PDF, or uploaded source.");
    }

    const sourceName = body.source ? `${body.title} (${body.source})` : body.title;

    const { data: insertedFile, error: insertError } = await supabase
      .from("study_files")
      .insert([
        {
          session_id: body.sessionId,
          user_id: user.id,
          file_name: sourceName,
          file_type: "text/web",
          storage_path: `inline://web/${user.id}/${body.sessionId}/${Date.now()}`,
          extracted_text: `Source URL: ${body.url}\n\n${extractedText}`,
          source_enabled: true
        }
      ])
      .select("*")
      .single();

    if (insertError) {
      throw insertError;
    }

    const { data: savedFiles, error: fetchError } = await supabase
      .from("study_files")
      .select("*")
      .eq("user_id", user.id)
      .eq("session_id", body.sessionId)
      .order("created_at", { ascending: false });

    if (fetchError) {
      throw fetchError;
    }

    try {
      await supabase.from("study_site_events").insert({
        visitor_key: user.id,
        user_id: user.id,
        event_type: "source_import",
        page: `/dashboard/workspace/${body.sessionId}`,
        feature: body.source ?? "web",
        metadata: {
          title: body.title,
          url: body.url
        }
      });
    } catch {
      // Source imports should still succeed when telemetry is unavailable.
    }

    return NextResponse.json({
      file: insertedFile,
      files: savedFiles ?? [insertedFile]
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: formatSupabaseSetupError((error as Error).message || "Unable to import the web source.")
      },
      { status: 400 }
    );
  }
}
