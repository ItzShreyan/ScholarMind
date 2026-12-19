/**
 * Conservative 18+ adult-content filtering for built-in browser search and
 * page imports.
 *
 * Explicitly preserves legitimate educational, medical, biological, and
 * anatomical topics (for example human reproduction, breast cancer,
 * sex-linked inheritance, puberty, gametes, mitosis, meiosis).
 *
 * Note: No client-side or URL/domain filter can guarantee catching every
 * possible adult website. SafeSearch is enforced upstream on every search
 * provider alongside these checks.
 */

export const ADULT_BLOCK_MESSAGE =
  "ScholarMind blocked explicit adult content from this search or link. Educational, medical, and biology topics remain allowed.";

const ADULT_TLDS = [".xxx", ".porn", ".sex", ".adult", ".cam", ".sexy"];

const ADULT_DOMAINS = [
  "pornhub.com",
  "xvideos.com",
  "xnxx.com",
  "redtube.com",
  "xhamster.com",
  "youporn.com",
  "brazzers.com",
  "spankbang.com",
  "eporner.com",
  "tube8.com",
  "youjizz.com",
  "beeg.com",
  "chaturbate.com",
  "stripchat.com",
  "bongacams.com",
  "cam4.com",
  "myfreecams.com",
  "livejasmin.com",
  "onlyfans.com",
  "fansly.com",
  "rule34.xxx",
  "nhentai.net",
  "e-hentai.org",
  "exhentai.org",
  "hanime.tv",
  "hentaihaven.xxx",
  "literotica.com",
  "motherless.com",
  "efukt.com",
  "tnaflix.com",
  "drtuber.com",
  "sunporno.com",
  "ixxx.com",
  "porntrex.com",
  "hqporner.com",
  "bangbros.com",
  "realitykings.com",
  "naughtyamerica.com"
];

/**
 * Queries or titles matching these clear educational/medical patterns are
 * exempted from broad keyword triggers so legitimate biology/health study is
 * never blocked. Explicit pornographic terms remain blocked even alongside
 * educational words.
 */
const EDUCATIONAL_ALLOW_PATTERN =
  /\b(?:human reproduction|reproductive system|reproductive biology|reproductive health|breast cancer|prostate cancer|cervical cancer|ovarian cancer|testicular cancer|sex[- ]linked|sex chromosome|sex determination|sexual selection|sex education|sexual health|anatomy|anatomical|physiology|puberty|gamete|spermatogenesis|oogenesis|menstrual cycle|fertilization|fertilisation|embryology|mitosis|meiosis|endocrine|obstetrics|gynecology|gynaecology|urology|pathology|histology|sexually transmitted|sti\b|std\b|contraception|textbook|biology|medical|clinical|pubmed|nih\.gov|nhs\.uk|who\.int|openstax|khanacademy|britannica)\b/i;

/**
 * Always-explicit terms that have no ordinary K-12 / university study use.
 */
const EXPLICIT_QUERY_PATTERN =
  /\b(?:porn|porno|pornography|pornhub|xvideos|xnxx|redtube|xhamster|youporn|hentai|nsfw|xxx|rule34|nhentai|chaturbate|stripchat|camgirl|camwhore|onlyfans|fansly|escort service|nude pics|nude photos|naked pics|naked girls|hardcore sex|blowjob|handjob|milf|bdsm porn|explicit erotica|sex tape|sex video|adult video|adult tube|free porn|watch porn)\b/i;

/**
 * Explicit URL path / query tokens. Kept focused to avoid blocking words like
 * "sussex", "essex", "middlesex", "sextant", or "bisector".
 */
const EXPLICIT_PATH_PATTERN =
  /(?:^|[\/._?&=-])(?:porn|porno|pornography|hentai|nsfw|xxx|rule34|camgirl|escort-services|onlyfans|chaturbate|xvideos|xnxx|xhamster|redtube|spankbang|eporner)(?:[\/._?&=-]|$)/i;

/**
 * HTML meta markers commonly published by adult websites (RTA label & rating).
 */
const ADULT_HTML_META_PATTERNS = [
  /RTA-5042-1996-1400-1577-RTA/i,
  /<meta[^>]+name=["']rating["'][^>]+content=["'](?:adult|mature|restricted|18\+|rta-5042-1996-1400-1577-rta)["']/i,
  /<meta[^>]+content=["'](?:adult|mature|restricted|18\+|rta-5042-1996-1400-1577-rta)["'][^>]+name=["']rating["']/i
];

function extractHostname(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function isAdultQuery(query: string): boolean {
  const normalized = query.trim();
  if (!normalized) return false;
  if (EXPLICIT_QUERY_PATTERN.test(normalized)) return true;
  if (EDUCATIONAL_ALLOW_PATTERN.test(normalized)) return false;
  return false;
}

export function isAdultUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const host = extractHostname(trimmed);
  if (!host) return false;

  if (ADULT_TLDS.some((tld) => host.endsWith(tld))) {
    return true;
  }

  if (ADULT_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    const pathAndQuery = `${parsed.pathname}${parsed.search}`.toLowerCase();
    if (EXPLICIT_PATH_PATTERN.test(pathAndQuery)) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export function isAdultHtmlContent(html: string): boolean {
  if (!html) return false;
  // Scan only the document head / first 16 KB for performance.
  const headSlice = html.slice(0, 16384);
  return ADULT_HTML_META_PATTERNS.some((pattern) => pattern.test(headSlice));
}

export function isAdultResult(result: { title?: string; url: string; snippet?: string }): boolean {
  if (isAdultUrl(result.url)) return true;
  const text = `${result.title ?? ""} ${result.snippet ?? ""}`.trim();
  if (!text) return false;
  if (EXPLICIT_QUERY_PATTERN.test(text)) {
    // Allow academic/news discussions of anti-pornography policy or online safety?
    // Keep explicit pornographic terms filtered in search results for student safety.
    return true;
  }
  return false;
}
