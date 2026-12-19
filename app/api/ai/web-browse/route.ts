import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertSafeUrl } from "@/lib/security/ssrf-guard";
import { ADULT_BLOCK_MESSAGE, isAdultHtmlContent, isAdultUrl } from "@/lib/sources/adult-filter";
import { getSiteSettings } from "@/lib/site-settings";
import { pageTextCache } from "@/lib/sources/fetch-cache";

export const runtime = "nodejs";
export const maxDuration = 30;

/** One deadline for the whole browse, so the route cannot outlive its caller. */
const BROWSE_BUDGET_MS = 12000;
const MAX_REDIRECTS = 5;
const MIN_HTML_CHARS = 100;

type BrowseSuccess =
  | { kind: "ok"; title: string; content: string; contentType: string; finalUrl: string }
  | { kind: "blocked"; reason: string }
  | { kind: "empty" };

/**
 * Fetch a URL and follow redirects by hand.
 *
 * `redirect: "manual"` was used before, which meant every redirect (http→https,
 * a trailing slash, a canonical host) came back as a 3xx that is not `ok` — so
 * the direct strategy quietly failed on most real links. Following hops here
 * lets us run the SSRF guard on each hop, which is the part that actually
 * matters.
 */
async function fetchFollowingRedirects(
  url: string,
  signal: AbortSignal
): Promise<{ response: Response; finalUrl: string } | { blocked: string } | null> {
  let current = url;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (isAdultUrl(current)) {
      return { blocked: ADULT_BLOCK_MESSAGE };
    }
    try {
      await assertSafeUrl(current);
    } catch (error) {
      return { blocked: error instanceof Error ? error.message : "That URL is not allowed." };
    }

    const response = await fetch(current, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 ScholarMind/1.0",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-GB,en;q=0.9"
      },
      redirect: "manual",
      signal
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return null;
      current = new URL(location, current).toString();
      continue;
    }

    return { response, finalUrl: current };
  }

  return null;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<form[\s\S]*?<\/form>/gi, " ")
    .replace(/<button[\s\S]*?<\/button>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&/gi, "&")
    .replace(/</gi, "<")
    .replace(/>/gi, ">")
    .replace(/"/gi, '"')
    .replace(/'/gi, "'")
    .replace(/&#\d+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clipText(text: string, maxChars = 12000): string {
  return text.length > maxChars ? text.slice(0, maxChars).trim() + "..." : text;
}

function extractTitle(html: string, url: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (match) return stripHtml(match[1]).trim() || url;
  return url;
}

async function readWithReadability(html: string, url: string): Promise<string> {
  const [{ Readability }, { JSDOM }] = await Promise.all([import("@mozilla/readability"), import("jsdom")]);
  const dom = new JSDOM(html, { url });
  const article = new Readability(dom.window.document).parse();
  return (article?.textContent || "").replace(/\s+/g, " ").trim();
}

/** The reader service takes the original URL; build it with the real scheme. */
function readerUrlFor(url: string): string {
  return `https://r.jina.ai/${url}`;
}

async function browseDirect(url: string, signal: AbortSignal): Promise<BrowseSuccess> {
  const followed = await fetchFollowingRedirects(url, signal);
  if (!followed) return { kind: "empty" };
  if ("blocked" in followed) return { kind: "blocked", reason: followed.blocked };

  const { response, finalUrl } = followed;
  if (!response.ok) return { kind: "empty" };

  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("text/plain") || contentType.includes("application/json")) {
    const text = (await response.text()).replace(/\s+/g, " ").trim();
    if (text.length < MIN_HTML_CHARS) return { kind: "empty" };
    return { kind: "ok", title: finalUrl, content: clipText(text, 15000), contentType, finalUrl };
  }

  const html = await response.text();
  if (isAdultHtmlContent(html)) {
    return { kind: "blocked", reason: ADULT_BLOCK_MESSAGE };
  }
  const title = extractTitle(html, finalUrl);

  try {
    const readable = await readWithReadability(html, finalUrl);
    if (readable.length > 200) {
      return { kind: "ok", title, content: clipText(readable, 15000), contentType, finalUrl };
    }
  } catch {
    // Fall back to a plain strip below.
  }

  const stripped = stripHtml(html);
  if (stripped.length > MIN_HTML_CHARS) {
    return { kind: "ok", title, content: clipText(stripped, 15000), contentType, finalUrl };
  }

  return { kind: "empty" };
}

async function browseViaReader(url: string, signal: AbortSignal): Promise<BrowseSuccess> {
  const response = await fetch(readerUrlFor(url), {
    headers: { Accept: "text/plain", "User-Agent": "ScholarMind/1.0 (+https://scholarmind.app)" },
    signal
  });
  if (!response.ok) return { kind: "empty" };

  const clean = (await response.text()).replace(/\s+/g, " ").trim();
  if (clean.length <= MIN_HTML_CHARS) return { kind: "empty" };
  return { kind: "ok", title: url, content: clipText(clean, 15000), contentType: "text/plain", finalUrl: url };
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const siteSettings = await getSiteSettings(supabase);
    if (!siteSettings.featureFlags.webSearch) {
      return NextResponse.json(
        { error: "Web browsing is temporarily paused by the site owner.", code: "feature_disabled" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as { url?: string };
    const targetUrl = body?.url?.trim();
    if (!targetUrl) {
      return NextResponse.json({ error: "URL is required." }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(targetUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return NextResponse.json({ error: "Only http and https URLs are supported." }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid URL provided." }, { status: 400 });
    }

    if (isAdultUrl(parsed.toString())) {
      return NextResponse.json({ error: ADULT_BLOCK_MESSAGE }, { status: 403 });
    }

    // Validate the initial URL before consulting the cache, so an unsafe URL is
    // never answered from a previous allowed fetch.
    try {
      await assertSafeUrl(parsed.toString());
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "That URL is not allowed." },
        { status: 400 }
      );
    }

    const cacheKey = `browse:${parsed.toString()}`;
    const cached = pageTextCache.get(cacheKey);
    if (cached) {
      const parsedCached = JSON.parse(cached) as { title: string; content: string; contentType: string; url: string };
      return NextResponse.json({
        ...parsedCached,
        cached: true,
        elapsedMs: Date.now() - startedAt
      });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), BROWSE_BUDGET_MS);

    try {
      let outcome = await browseDirect(parsed.toString(), controller.signal).catch(() => ({ kind: "empty" }) as BrowseSuccess);

      if (outcome.kind === "blocked") {
        return NextResponse.json({ error: outcome.reason }, { status: 400 });
      }

      if (outcome.kind === "empty" && !controller.signal.aborted) {
        outcome = await browseViaReader(parsed.toString(), controller.signal).catch(() => ({ kind: "empty" }) as BrowseSuccess);
      }

      if (outcome.kind !== "ok") {
        return NextResponse.json({
          title: parsed.hostname,
          url: parsed.toString(),
          content: "",
          warning: "Could not extract content from this page. It may be blocked or require JavaScript."
        });
      }

      const payload = {
        title: outcome.title,
        url: outcome.finalUrl,
        content_type: outcome.contentType,
        content: outcome.content
      };

      pageTextCache.set(cacheKey, JSON.stringify(payload));

      return NextResponse.json({ ...payload, cached: false, elapsedMs: Date.now() - startedAt });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to browse URL." },
      { status: 500 }
    );
  }
}
