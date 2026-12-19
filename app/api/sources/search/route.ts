import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { searchWebSources } from "@/lib/sources/web";
import { ADULT_BLOCK_MESSAGE, isAdultQuery } from "@/lib/sources/adult-filter";
import { getSiteSettings } from "@/lib/site-settings";

export const runtime = "nodejs";
export const maxDuration = 60;

const schema = z.object({
  query: z.string().min(2).max(120),
  engine: z.enum(["scholar", "google", "duckduckgo"]).default("scholar")
});

export async function POST(req: Request) {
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
      { error: "Web search is temporarily paused by the site owner.", code: "feature_disabled" },
      { status: 403 }
    );
  }

  try {
    const body = schema.parse(await req.json());
    if (isAdultQuery(body.query)) {
      return NextResponse.json({ results: [], warning: ADULT_BLOCK_MESSAGE });
    }
    const results = await searchWebSources(body.query, body.engine);
    try {
      await supabase.from("study_site_events").insert({
        visitor_key: user.id,
        user_id: user.id,
        event_type: "source_search",
        page: "/dashboard",
        feature: body.engine,
        metadata: {
          query: body.query,
          resultCount: results.results.length
        }
      });
    } catch {
      // Search should still work even if telemetry storage is unavailable.
    }
    return NextResponse.json(results);
  } catch (error) {
    return NextResponse.json(
      {
        error: (error as Error).message || "Unable to search the web right now."
      },
      { status: 400 }
    );
  }
}
