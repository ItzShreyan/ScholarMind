import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isHostOwner } from "@/lib/host";
import { getProviderHealthSnapshot } from "@/lib/ai/providers/health";
import { getOpenRouterKeys } from "@/lib/ai/openrouter-keys";
import { CHAT_MODELS, TIER_FALLBACKS, VISION_MODEL } from "@/lib/ai/models";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isHostOwner(user.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const dbStart = Date.now();
  const dbCheck = await supabase.from("study_site_settings").select("id").limit(1);
  const dbLatencyMs = Date.now() - dbStart;

  let diagnostics = {
    recentProviderErrors: [] as unknown[],
    failedJobs: [] as unknown[],
    extractionFailures: [] as unknown[],
    slowBrowserRequests: [] as unknown[]
  };
  let diagnosticsSource: "rpc" | "unavailable" = "unavailable";

  try {
    const { data, error } = await supabase.rpc("get_host_diagnostics");
    if (!error && data && typeof data === "object") {
      diagnostics = data as typeof diagnostics;
      diagnosticsSource = "rpc";
    }
  } catch {
    // RPC not applied yet.
  }

  // Strictly boolean presence checks — NEVER return secret values or lengths.
  const envPresence = [
    { name: "NEXT_PUBLIC_SUPABASE_URL", present: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) },
    { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", present: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) },
    { name: "SUPABASE_SERVICE_ROLE_KEY", present: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) },
    { name: "OPENROUTER_API_KEY", present: getOpenRouterKeys().length > 0 },
    { name: "GEMINI_API_KEY", present: Boolean(process.env.GEMINI_API_KEY?.trim()) },
    { name: "GROQ_API_KEY", present: Boolean(process.env.GROQ_API_KEY?.trim()) },
    { name: "GOOGLE_SEARCH_API_KEY", present: Boolean(process.env.GOOGLE_SEARCH_API_KEY?.trim()) },
    { name: "ARCJET_KEY", present: Boolean(process.env.ARCJET_KEY?.trim()) },
    { name: "ADMIN_EMAILS", present: Boolean(process.env.ADMIN_EMAILS?.trim()) },
    { name: "AUTH_GMAIL_PLUS_PRESERVE_ADDRESSES", present: Boolean(process.env.AUTH_GMAIL_PLUS_PRESERVE_ADDRESSES?.trim()) }
  ];

  return NextResponse.json({
    db: {
      connected: !dbCheck.error,
      latencyMs: dbLatencyMs,
      error: dbCheck.error ? dbCheck.error.message.slice(0, 120) : null
    },
    provider: {
      openRouterKeyCount: getOpenRouterKeys().length,
      cooldowns: getProviderHealthSnapshot(),
      routing: {
        pro: CHAT_MODELS.pro.id,
        flash: CHAT_MODELS.flash.id,
        vision: VISION_MODEL.id,
        fallbacks: TIER_FALLBACKS
      }
    },
    envPresence,
    deployment: {
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || "development",
      commitRef: process.env.COMMIT_REF || process.env.VERCEL_GIT_COMMIT_SHA || null,
      context: process.env.CONTEXT || null
    },
    diagnosticsSource,
    diagnostics
  });
}
