import { getFileExtension, isImageDocument, isPdfDocument } from "@/lib/documents/formats";
import { cleanStudySourceText } from "@/lib/documents/clean";
import { assertSafeUrl } from "@/lib/security/ssrf-guard";
import {
  ADULT_BLOCK_MESSAGE,
  isAdultHtmlContent,
  isAdultQuery,
  isAdultResult,
  isAdultUrl
} from "@/lib/sources/adult-filter";
import { pageTextCache, searchResultCache } from "@/lib/sources/fetch-cache";

export type SourceSearchEngine = "scholar" | "google" | "duckduckgo";

type WebSourceResult = {
  id: string;
  title: string;
  url: string;
  snippet: string;
  source: string;
  trustLabel: string;
};

type SearchWebSourcesResult = {
  results: WebSourceResult[];
  warning?: string;
};

const trustedLearningHosts = [
  "openstax.org",
  "khanacademy.org",
  "bbc.co.uk",
  "bbc.com",
  "britannica.com",
  "ck12.org",
  "mathcentre.ac.uk",
  "mathsisfun.com",
  "nasa.gov",
  "ncbi.nlm.nih.gov",
  "physicsclassroom.com",
  "nationalgeographic.com",
  "cambridge.org"
];

async function getReadabilityTools() {
  const [{ Readability }, { JSDOM }] = await Promise.all([import("@mozilla/readability"), import("jsdom")]);
  return { Readability, JSDOM };
}

function normalizeWhitespace(text: string) {
  return text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/\s+/g, " ").trim();
}

function clipText(text: string, limit: number) {
  return text.length > limit ? `${text.slice(0, limit).trim()}...` : text;
}

async function readJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    const text = await response.text();
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

function stripHtml(text: string) {
  return text
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<pre[\s\S]*?<\/pre>/gi, " ")
    .replace(/<code[\s\S]*?<\/code>/gi, " ")
    .replace(/<(nav|header|footer|aside|form|button)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripJats(text?: string) {
  return normalizeWhitespace(stripHtml(text || ""));
}

function hostnameFrom(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function hostMatchesTrustedList(host: string) {
  return trustedLearningHosts.some((trustedHost) => host === trustedHost || host.endsWith(`.${trustedHost}`));
}

function trustLabelFor(url: string, source?: string) {
  const host = hostnameFrom(url);
  const sourceText = (source || "").toLowerCase();

  if (
    host.endsWith(".edu") ||
    host.endsWith(".gov") ||
    host.includes("wikipedia.org") ||
    host.includes("nih.gov") ||
    host.includes("ncbi.nlm.nih.gov") ||
    hostMatchesTrustedList(host)
  ) {
    return "Verified";
  }

  if (
    host.includes("arxiv.org") ||
    host.includes("semanticscholar.org") ||
    host.includes("doi.org") ||
    host.includes("crossref.org") ||
    sourceText.includes("openalex") ||
    sourceText.includes("crossref")
  ) {
    return "Scholar";
  }

  if (sourceText.includes("wikipedia") || host.endsWith(".org")) {
    return "Trusted";
  }

  return "Web";
}

function makeId(value: string) {
  return Buffer.from(value).toString("base64url").slice(0, 96);
}

function queryTerms(query: string) {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length >= 3)
    .filter((term) => !["with", "that", "from", "your", "this", "notes", "study", "guide", "topic"].includes(term));
}

function scoreResult(result: WebSourceResult, query: string) {
  const haystack = `${result.title} ${result.snippet} ${result.source} ${hostnameFrom(result.url)}`.toLowerCase();
  const terms = queryTerms(query);
  const normalizedQuery = normalizeWhitespace(query).toLowerCase();
  let score = 0;

  terms.forEach((term) => {
    if (haystack.includes(term)) score += 2;
    if (result.title.toLowerCase().includes(term)) score += 3;
    if (result.snippet.toLowerCase().includes(term)) score += 2;
  });

  if (normalizedQuery && result.title.toLowerCase().includes(normalizedQuery)) score += 10;
  if (normalizedQuery && result.snippet.toLowerCase().includes(normalizedQuery)) score += 6;

  if (/\.pdf($|\?)/i.test(result.url)) score += 2;
  if (hostMatchesTrustedList(hostnameFrom(result.url))) score += 4;
  if (result.trustLabel === "Verified") score += 5;
  if (result.trustLabel === "Scholar") score += 4;
  if (result.source.toLowerCase().includes("wikipedia")) score += 1;
  if (!result.url.startsWith("http")) score -= 4;
  if (result.snippet.trim().length < 60) score -= 2;

  return score;
}

function uniqueResults(results: WebSourceResult[], query: string) {
  const seen = new Set<string>();

  return results
    .filter((result) => {
      const key = result.url;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => scoreResult(b, query) - scoreResult(a, query));
}

function cleanReadableText(text: string) {
  const articleOnly = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]{1,160}`/g, " ")
    .replace(/\[([^\]]{1,160})\]\((?:https?:\/\/|www\.)[^)]+\)/gi, "$1")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\bwww\.\S+/gi, " ")
    .replace(/\b(?:cookie policy|privacy policy|terms of use|subscribe|sign in|log in|advertisement|share this|follow us)\b/gi, " ")
    .replace(/\b(?:javascript|function|const|let|var|document\.|window\.|import\s+|export\s+)\b[^\n.]{0,220}/gi, " ");

  return normalizeWhitespace(cleanStudySourceText(articleOnly));
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 15000) {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs)
  });
}

function unwrapDuckDuckGoRedirect(href: string): string {
  try {
    const absolute = href.startsWith("//")
      ? `https:${href}`
      : href.startsWith("/")
        ? `https://duckduckgo.com${href}`
        : href;
    const parsed = new URL(absolute);
    const uddg = parsed.searchParams.get("uddg");
    return uddg ? decodeURIComponent(uddg) : absolute;
  } catch {
    return href;
  }
}

async function fetchDuckDuckGoResults(query: string): Promise<WebSourceResult[]> {
  // kp=1 enables DuckDuckGo strict SafeSearch.
  const response = await fetchWithTimeout(
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kp=1`,
    {
      headers: {
        "User-Agent": "ScholarMind/1.0 (+https://scholarmind.app)"
      },
      next: { revalidate: 60 * 30 }
    },
    8000
  );

  if (!response.ok) {
    return [];
  }

  const html = await response.text();

  // Resilient splitter: split around each result container so markup changes in
  // nested closing </div> tags never silently drop all results.
  const results: WebSourceResult[] = [];
  const chunks = html.split(/<div[^>]*class="[^"]*\bresult__body\b[^"]*"[^>]*>/i).slice(1);
  const blocks =
    chunks.length > 0
      ? chunks
      : html.split(/<div[^>]*class="[^"]*\bresults_links\b[^"]*"[^>]*>/i).slice(1);

  for (const block of blocks) {
    const linkMatch = block.match(/<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const snippetMatch =
      block.match(/<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/i) ??
      block.match(/<div[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/i);

    const url = unwrapDuckDuckGoRedirect(linkMatch?.[1] || "");
    const rawTitle = linkMatch?.[2] || "";
    const rawSnippet = snippetMatch?.[1] || "";

    if (!url || !/^https?:\/\//i.test(url)) continue;

    const candidate: WebSourceResult = {
      id: makeId(url),
      title: clipText(normalizeWhitespace(stripHtml(rawTitle)), 120),
      url,
      snippet: clipText(normalizeWhitespace(stripHtml(rawSnippet)), 280),
      source: hostnameFrom(url),
      trustLabel: trustLabelFor(url)
    };

    if (!isAdultResult(candidate)) {
      results.push(candidate);
    }
  }

  // Final anchor-level fallback in case DuckDuckGo changes container classes.
  if (!results.length) {
    const linkRegex = /<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(html)) !== null && results.length < 16) {
      const url = unwrapDuckDuckGoRedirect(match[1] || "");
      if (!url || !/^https?:\/\//i.test(url)) continue;
      const candidate: WebSourceResult = {
        id: makeId(url),
        title: clipText(normalizeWhitespace(stripHtml(match[2] || "")), 120),
        url,
        snippet: `Web result from ${hostnameFrom(url)}.`,
        source: hostnameFrom(url),
        trustLabel: trustLabelFor(url)
      };
      if (!isAdultResult(candidate)) results.push(candidate);
    }
  }

  return results.slice(0, 16);
}

async function fetchWikipediaResults(query: string): Promise<WebSourceResult[]> {
  const response = await fetchWithTimeout(
    `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=8&namespace=0&format=json`,
    {
      headers: { Accept: "application/json" },
      next: { revalidate: 60 * 30 }
    },
    6000
  );

  if (!response.ok) {
    return [];
  }

  const data = await readJsonSafely<[string, string[], string[], string[]]>(response);
  if (!data) {
    return [];
  }
  const titles = Array.isArray(data[1]) ? data[1] : [];
  const urls = Array.isArray(data[3]) ? data[3] : [];

  const summaries = await Promise.all(
    titles.slice(0, 8).map(async (title) => {
      try {
        const summaryResponse = await fetchWithTimeout(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
          {
            headers: { Accept: "application/json" },
            next: { revalidate: 60 * 30 }
          },
          4000
        );

        if (!summaryResponse.ok) {
          return "";
        }

        const summary = await readJsonSafely<{ extract?: string }>(summaryResponse);
        return normalizeWhitespace(summary?.extract || "");
      } catch {
        return "";
      }
    })
  );

  return urls.slice(0, 8).map((url, index) => ({
    id: makeId(url),
    title: titles[index] || hostnameFrom(url),
    url,
    snippet: clipText(summaries[index] || `Wikipedia article for ${titles[index] || query}.`, 280),
    source: "Wikipedia",
    trustLabel: trustLabelFor(url, "Wikipedia")
  }));
}

async function fetchOpenAlexResults(query: string): Promise<WebSourceResult[]> {
  const response = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=10`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "ScholarMind/1.0 (mailto:hello@scholarmind.app)"
    },
    next: { revalidate: 60 * 30 }
  });

  if (!response.ok) {
    return [];
  }

  const data = await readJsonSafely<{
    results?: Array<{
      id?: string;
      doi?: string;
      display_name?: string;
      publication_year?: number;
      primary_location?: { landing_page_url?: string; pdf_url?: string; source?: { display_name?: string } };
      abstract_inverted_index?: Record<string, number[]>;
    }>;
  }>(response);

  if (!data) {
    return [];
  }

  return (data.results ?? []).map((item) => {
    const url = item.primary_location?.pdf_url || item.primary_location?.landing_page_url || item.doi || item.id || "";
    const abstract =
      item.abstract_inverted_index
        ? Object.entries(item.abstract_inverted_index)
            .flatMap(([word, positions]) => positions.map((position) => [position, word] as const))
            .sort((a, b) => a[0] - b[0])
            .map((entry) => entry[1])
            .join(" ")
        : "";

    return {
      id: makeId(url || item.display_name || ""),
      title: item.display_name || "OpenAlex result",
      url,
      snippet: clipText(normalizeWhitespace(abstract || `${item.display_name || ""} (${item.publication_year || "n.d."})`), 280),
      source: item.primary_location?.source?.display_name || "OpenAlex",
      trustLabel: trustLabelFor(url, "OpenAlex")
    };
  });
}

async function fetchCrossrefResults(query: string): Promise<WebSourceResult[]> {
  const response = await fetch(
    `https://api.crossref.org/works?rows=10&query.title=${encodeURIComponent(query)}&select=title,DOI,URL,publisher,abstract,link`,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "ScholarMind/1.0 (mailto:hello@scholarmind.app)"
      },
      next: { revalidate: 60 * 30 }
    }
  );

  if (!response.ok) {
    return [];
  }

  const data = await readJsonSafely<{
    message?: {
      items?: Array<{
        title?: string[];
        DOI?: string;
        URL?: string;
        publisher?: string;
        abstract?: string;
        link?: Array<{ URL?: string; "content-type"?: string }>;
      }>;
    };
  }>(response);

  if (!data) {
    return [];
  }

  return (data.message?.items ?? []).map((item) => {
    const pdfLink = item.link?.find((link) => (link["content-type"] || "").includes("pdf"))?.URL;
    const url = pdfLink || item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : "");
    const title = item.title?.[0] || item.publisher || "Crossref result";

    return {
      id: makeId(url || title),
      title,
      url,
      snippet: clipText(stripJats(item.abstract) || `${title} from ${item.publisher || "Crossref"}.`, 280),
      source: item.publisher || "Crossref",
      trustLabel: trustLabelFor(url, "Crossref")
    };
  });
}

async function fetchSemanticScholarResults(query: string): Promise<WebSourceResult[]> {
  const response = await fetch(
    `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=10&fields=title,abstract,url,venue,openAccessPdf,year`,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "ScholarMind/1.0 (mailto:hello@scholarmind.app)"
      },
      next: { revalidate: 60 * 30 }
    }
  );

  if (!response.ok) {
    return [];
  }

  const data = await readJsonSafely<{
    data?: Array<{
      title?: string;
      abstract?: string;
      url?: string;
      venue?: string;
      year?: number;
      openAccessPdf?: { url?: string };
    }>;
  }>(response);

  if (!data) {
    return [];
  }

  return (data.data ?? []).map((item) => {
    const url = item.openAccessPdf?.url || item.url || "";
    const title = item.title || "Semantic Scholar result";
    const snippet = item.abstract || `${title}${item.year ? ` (${item.year})` : ""}`;

    return {
      id: makeId(url || title),
      title,
      url,
      snippet: clipText(normalizeWhitespace(snippet), 280),
      source: item.venue || "Semantic Scholar",
      trustLabel: trustLabelFor(url, "Semantic Scholar")
    };
  });
}

function readXmlTag(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? normalizeWhitespace(stripHtml(match[1])) : "";
}

async function fetchArxivResults(query: string): Promise<WebSourceResult[]> {
  const response = await fetch(
    `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=8`,
    {
      headers: {
        Accept: "application/atom+xml",
        "User-Agent": "ScholarMind/1.0 (mailto:hello@scholarmind.app)"
      },
      next: { revalidate: 60 * 30 }
    }
  );

  if (!response.ok) {
    return [];
  }

  const xml = await response.text();
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];

  return entries.map((entry) => {
    const title = readXmlTag(entry, "title") || "arXiv paper";
    const summary = readXmlTag(entry, "summary");
    const pdfLink =
      entry.match(/<link[^>]+title="pdf"[^>]+href="([^"]+)"/i)?.[1] ||
      entry.match(/<id>([^<]+)<\/id>/i)?.[1] ||
      "";

    return {
      id: makeId(pdfLink || title),
      title,
      url: pdfLink,
      snippet: clipText(summary, 280),
      source: "arXiv",
      trustLabel: "Scholar"
    };
  });
}

async function fetchBingRssResults(query: string): Promise<WebSourceResult[]> {
  // adlt=strict enforces Bing SafeSearch.
  const response = await fetch(`https://www.bing.com/search?format=rss&adlt=strict&q=${encodeURIComponent(query)}`, {
    headers: { Accept: "application/rss+xml" },
    next: { revalidate: 60 * 30 }
  });

  if (!response.ok) {
    return [];
  }

  const xml = await response.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];

  return items.slice(0, 16).map((item) => {
    const title = readXmlTag(item, "title");
    const url = readXmlTag(item, "link");
    const snippet = readXmlTag(item, "description");

    return {
      id: makeId(url || title),
      title: title || hostnameFrom(url),
      url,
      snippet: clipText(snippet || `Web result from ${hostnameFrom(url)}.`, 280),
      source: hostnameFrom(url),
      trustLabel: trustLabelFor(url)
    };
  });
}

async function fetchTrustedLearningResults(query: string): Promise<WebSourceResult[]> {
  const siteFilters = trustedLearningHosts.map((host) => `site:${host}`).join(" OR ");
  const results = await fetchBingRssResults(`${query} (${siteFilters})`);
  return results.filter((result) => hostMatchesTrustedList(hostnameFrom(result.url))).slice(0, 12);
}

async function fetchGoogleResults(query: string): Promise<{ results: WebSourceResult[]; warning?: string }> {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY;
  const cx = process.env.GOOGLE_SEARCH_CX;

  if (apiKey && cx) {
    // safe=active enforces Google Custom Search SafeSearch.
    const response = await fetch(
      `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(apiKey)}&cx=${encodeURIComponent(cx)}&safe=active&q=${encodeURIComponent(query)}&num=10`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 60 * 30 }
      }
    );

    if (response.ok) {
      const data = await readJsonSafely<{
        items?: Array<{ title?: string; link?: string; snippet?: string; displayLink?: string }>;
      }>(response);

      if (!data) {
        throw new Error("Google search returned an unreadable response.");
      }

      return {
        results: (data.items ?? []).map((item) => ({
          id: makeId(item.link || item.title || ""),
          title: item.title || hostnameFrom(item.link || ""),
          url: item.link || "",
          snippet: clipText(normalizeWhitespace(item.snippet || ""), 280),
          source: item.displayLink || hostnameFrom(item.link || ""),
          trustLabel: trustLabelFor(item.link || "", item.displayLink)
        })),
        warning: "Google web results can include pages that are not verified. Double-check them before revising from them."
      };
    }
  }

  return {
    results: await fetchBingRssResults(query),
    warning:
      "Google mode is using an open-web fallback until Google Custom Search keys are configured, so double-check the source quality."
  };
}

async function fetchReadablePreview(url: string) {
  // Preview text is re-fetched for the same URL across a re-rank and a repeat
  // search, so it is memoised for a few minutes.
  const cacheKey = `preview:${url}`;
  const cached = pageTextCache.get(cacheKey);
  if (cached !== undefined) return cached;

  try {
    const response = await fetchWithTimeout(
      url,
      {
        headers: {
          Accept: "text/html,application/json,text/plain;q=0.9,*/*;q=0.8",
          "User-Agent": "ScholarMind/1.0 (+https://scholarmind.app)"
        },
        redirect: "follow"
      },
      4500
    );

    if (response.ok) {
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const value = clipText(normalizeWhitespace(JSON.stringify(await response.json())), 900);
        pageTextCache.set(cacheKey, value);
        return value;
      }

      if (contentType.includes("text/html")) {
        const { Readability, JSDOM } = await getReadabilityTools();
        const html = await response.text();
        const dom = new JSDOM(html, { url });
        const article = new Readability(dom.window.document).parse();
        const readable = cleanReadableText(article?.textContent || stripHtml(html));
        const value = clipText(readable, 900);
        if (value) pageTextCache.set(cacheKey, value);
        return value;
      }

      if (contentType.includes("text/plain")) {
        const value = clipText(normalizeWhitespace(await response.text()), 900);
        pageTextCache.set(cacheKey, value);
        return value;
      }
    }
  } catch {
    // Fall through to the reader service.
  }

  try {
    // Keep the original scheme. `http://` was hard-coded here, which made the
    // reader service bounce every https URL through an extra redirect.
    const readerUrl = `https://r.jina.ai/${url}`;
    const response = await fetchWithTimeout(
      readerUrl,
      {
        headers: {
          Accept: "text/plain",
          "User-Agent": "ScholarMind/1.0 (+https://scholarmind.app)"
        }
      },
      5000
    );

    if (!response.ok) return "";
    const value = clipText(cleanReadableText(await response.text()), 900);
    if (value) pageTextCache.set(cacheKey, value);
    return value;
  } catch {
    return "";
  }
}

/** Total wall-clock budget for enriching snippets with page previews. */
const PREVIEW_BUDGET_MS = 3500;
/** Only the top few results are worth a full page fetch. */
const PREVIEW_CANDIDATE_LIMIT = 4;

async function rerankWithPreview(results: WebSourceResult[], query: string, limit = 36) {
  const base = uniqueResults(results, query);
  const candidates = base.slice(0, Math.min(limit, PREVIEW_CANDIDATE_LIMIT));

  // The old code fetched up to ten previews with a 10s timeout each, so a
  // single slow host could stall the whole search past research's 9s deadline.
  // Now: four candidates, one shared budget, and whatever arrives in time is
  // used — the rest keep their existing snippet.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PREVIEW_BUDGET_MS);
  });

  const enrichmentPromise = Promise.all(
    candidates.map(async (result) => {
      const preview = await fetchReadablePreview(result.url);
      const merged = preview && preview.length > result.snippet.length + 60 ? preview : result.snippet;
      return { ...result, snippet: clipText(merged, 320) };
    })
  ).catch(() => candidates);

  try {
    const enriched = (await Promise.race([enrichmentPromise, budget])) ?? candidates;
    const remaining = base.slice(candidates.length, limit);
    return uniqueResults([...enriched, ...remaining], query).slice(0, limit);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function searchScholarSources(query: string): Promise<WebSourceResult[]> {
  const settled = await Promise.allSettled([
    fetchTrustedLearningResults(query),
    fetchDuckDuckGoResults(query),
    fetchSemanticScholarResults(query),
    fetchOpenAlexResults(query),
    fetchCrossrefResults(query),
    fetchArxivResults(query),
    fetchWikipediaResults(query)
  ]);

  const [
    trustedLearningResults,
    duckDuckGoResults,
    semanticScholarResults,
    openAlexResults,
    crossrefResults,
    arxivResults,
    wikipediaResults
  ] = settled.map((result) => (result.status === "fulfilled" ? result.value : []));

  const combined = [
    ...trustedLearningResults,
    ...semanticScholarResults,
    ...openAlexResults,
    ...crossrefResults,
    ...arxivResults,
    ...wikipediaResults,
    ...duckDuckGoResults
  ].filter((result) => !isAdultResult(result));

  return rerankWithPreview(combined, query);
}

export async function searchWebSources(
  query: string,
  engine: SourceSearchEngine = "scholar"
): Promise<SearchWebSourcesResult> {
  const normalizedQuery = normalizeWhitespace(query).slice(0, 120);

  if (!normalizedQuery) {
    return {
      results: [],
      warning: "Type a clearer topic, chapter, or question first."
    };
  }

  if (isAdultQuery(normalizedQuery)) {
    return {
      results: [],
      warning: ADULT_BLOCK_MESSAGE
    };
  }

  // The same question is asked repeatedly in a session (a retry, a follow-up
  // in the same thread, the student pressing search again). A five-minute
  // cache turns each of those from a 4–9s fan-out into a local hit.
  const cacheKey = `search:safe:${engine}:${normalizedQuery.toLowerCase()}`;
  const cached = searchResultCache.get(cacheKey) as SearchWebSourcesResult | undefined;
  if (cached) return cached;

  const filterSafe = (items: WebSourceResult[]) => items.filter((item) => !isAdultResult(item));

  try {
    if (engine === "scholar") {
      const results = filterSafe(await searchScholarSources(normalizedQuery));
      if (results.length) {
        const value: SearchWebSourcesResult = {
          results,
          warning:
            "Scholar mode combines academic papers, trusted learning sites, and SafeSearch-filtered web results. Always double-check a source before relying on it."
        };
        searchResultCache.set(cacheKey, value);
        return value;
      }
    }

    if (engine === "google") {
      const googleResults = await fetchGoogleResults(normalizedQuery);
      const reranked = filterSafe(await rerankWithPreview(googleResults.results, normalizedQuery));
      if (reranked.length) {
        const value: SearchWebSourcesResult = {
          results: reranked,
          warning: googleResults.warning
        };
        searchResultCache.set(cacheKey, value);
        return value;
      }
    }

    const [duckResults, wikipediaResults] = await Promise.all([
      fetchDuckDuckGoResults(normalizedQuery),
      fetchWikipediaResults(normalizedQuery)
    ]);

    const fallbackResults = filterSafe(
      await rerankWithPreview([...duckResults, ...wikipediaResults], normalizedQuery)
    );
    const value: SearchWebSourcesResult = {
      results: fallbackResults,
      warning:
        engine === "duckduckgo"
          ? "DuckDuckGo web results are SafeSearch-filtered and helpful for quick context, but not every page is verified."
          : "The preferred search source came back thin, so ScholarMind widened the search. Double-check open-web results before relying on them."
    };
    if (fallbackResults.length) searchResultCache.set(cacheKey, value);
    return value;
  } catch {
    const [duckResults, wikipediaResults] = await Promise.allSettled([
      fetchDuckDuckGoResults(normalizedQuery),
      fetchWikipediaResults(normalizedQuery)
    ]);
    const safeDuck = duckResults.status === "fulfilled" ? duckResults.value : [];
    const safeWiki = wikipediaResults.status === "fulfilled" ? wikipediaResults.value : [];

    return {
      results: filterSafe(await rerankWithPreview([...safeDuck, ...safeWiki], normalizedQuery)),
      warning:
        "Some source providers failed during the search, so ScholarMind fell back to a broader SafeSearch-filtered web search. Double-check the imported source before revising from it."
    };
  }
}

const MAX_SOURCE_REDIRECTS = 5;

async function fetchSafeFollowingRedirects(
  initialUrl: string,
  headers: Record<string, string>,
  timeoutMs = 15000
): Promise<{ response: Response; finalUrl: string }> {
  let current = initialUrl;

  for (let hop = 0; hop <= MAX_SOURCE_REDIRECTS; hop += 1) {
    if (isAdultUrl(current)) {
      throw new Error(ADULT_BLOCK_MESSAGE);
    }
    await assertSafeUrl(current);

    const response = await fetchWithTimeout(
      current,
      {
        headers,
        redirect: "manual"
      },
      timeoutMs
    );

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(`Unable to follow redirect from ${hostnameFrom(current)}.`);
      }
      current = new URL(location, current).toString();
      continue;
    }

    return { response, finalUrl: current };
  }

  throw new Error(`Too many redirects while opening ${hostnameFrom(initialUrl)}.`);
}

async function fetchRemoteBinary(url: string) {
  const { response, finalUrl } = await fetchSafeFollowingRedirects(url, {
    Accept: "application/pdf,image/*,application/octet-stream;q=0.9,*/*;q=0.8",
    "User-Agent": "ScholarMind/1.0 (+https://scholarmind.app)"
  });

  if (!response.ok) {
    throw new Error(`Unable to open ${hostnameFrom(finalUrl)} right now.`);
  }

  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") || ""
  };
}

async function extractReadableArticleText(url: string) {
  const { response, finalUrl } = await fetchSafeFollowingRedirects(url, {
    Accept: "text/html,application/json,text/plain;q=0.9,*/*;q=0.8",
    "User-Agent": "ScholarMind/1.0 (+https://scholarmind.app)"
  });

  if (!response.ok) {
    throw new Error(`Unable to open ${hostnameFrom(finalUrl)} right now.`);
  }

  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return cleanReadableText(JSON.stringify(await response.json(), null, 2));
  }

  if (contentType.includes("text/plain")) {
    return cleanReadableText(await response.text());
  }

  const html = await response.text();
  if (isAdultHtmlContent(html)) {
    throw new Error(ADULT_BLOCK_MESSAGE);
  }
  const { Readability, JSDOM } = await getReadabilityTools();
  const dom = new JSDOM(html, { url: finalUrl });
  const article = new Readability(dom.window.document).parse();
  const readable = cleanReadableText(article?.textContent || "");
  const fallback = cleanReadableText(stripHtml(html));
  return readable.length > 240 ? readable : fallback;
}

export async function extractWebSourceText({
  title,
  url,
  snippet
}: {
  title: string;
  url: string;
  snippet?: string;
}) {
  const extension = getFileExtension(url);

  try {
    if (isPdfDocument(`remote.${extension || "pdf"}`) || isImageDocument(`remote.${extension || "png"}`)) {
      const { buffer, contentType } = await fetchRemoteBinary(url);
      const { extractBufferContent } = await import("@/lib/documents/parser");
      const extraction = await extractBufferContent({
        buffer,
        fileName: `${title}.${extension || (contentType.includes("pdf") ? "pdf" : "png")}`,
        fileType: contentType
      });

      if (extraction.readable) {
        return clipText(extraction.text, 32000);
      }
    }

    const readableText = await extractReadableArticleText(url);
    if (readableText.length >= 120) {
      return clipText(readableText, 32000);
    }
  } catch {
    // Fall through to backups below.
  }

  try {
    const readerUrl = `https://r.jina.ai/${url}`;
    const response = await fetchWithTimeout(
      readerUrl,
      {
        headers: {
          Accept: "text/plain",
          "User-Agent": "ScholarMind/1.0 (+https://scholarmind.app)"
        }
      },
      12000
    );

    if (response.ok) {
      const text = cleanReadableText(await response.text());
      if (text.length >= 120) {
        return clipText(text, 32000);
      }
    }
  } catch {
    // Fall through to the snippet fallback below.
  }

  const snippetFallback = cleanReadableText(snippet || "");
  if (snippetFallback.length >= 40) {
    return clipText(snippetFallback, 32000);
  }

  return clipText(
    cleanReadableText(
      [
        title,
        "This web source could not be fully parsed. Open the preview and import a clearer article or PDF if needed."
      ].join("\n")
    ),
    32000
  );
}
