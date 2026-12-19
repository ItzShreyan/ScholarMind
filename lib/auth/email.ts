/**
 * Email canonicalisation & display policy for ScholarMind.
 *
 * General rule:
 *   trim → lowercase → for Gmail/Googlemail only, drop a non-empty "+tag"
 *   suffix so `alexsmith+123@gmail.com` maps to `alexsmith@gmail.com`.
 *
 * Configurable exception:
 *   Base Gmail addresses listed in `AUTH_GMAIL_PLUS_PRESERVE_ADDRESSES`
 *   (or its public non-secret mirror `NEXT_PUBLIC_AUTH_GMAIL_PLUS_PRESERVE_ADDRESSES`)
 *   keep their full plus-tagged address verbatim — e.g.:
 *     shreyanmadi+41231289129@gmail.com → shreyanmadi+41231289129@gmail.com
 *
 * Deliberately NOT done:
 *   - dots are not removed from Gmail addresses.
 *   - plus-addressing is never stripped for Outlook, Hotmail, Yahoo, iCloud,
 *     school or custom domains.
 *   - Google OAuth identity is never rewritten.
 */

const PLUS_TAG_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

const DEFAULT_PRESERVE_ADDRESSES = ["shreyanmadi@gmail.com"];

function parsePreserveList(raw?: string): Set<string> {
  const entries = (raw ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const set = new Set<string>();
  for (const entry of entries) {
    set.add(entry);
    const at = entry.lastIndexOf("@");
    if (at > 0) {
      const local = entry.slice(0, at);
      const domain = entry.slice(at + 1);
      if (domain === "googlemail.com") set.add(`${local}@gmail.com`);
      if (domain === "gmail.com") set.add(`${local}@googlemail.com`);
    }
  }
  return set;
}

export function getPreservedGmailBaseAddresses(override?: string[]): Set<string> {
  if (override) {
    return parsePreserveList(override.join(","));
  }
  const envRaw =
    (typeof process !== "undefined" &&
      (process.env?.AUTH_GMAIL_PLUS_PRESERVE_ADDRESSES ||
        process.env?.NEXT_PUBLIC_AUTH_GMAIL_PLUS_PRESERVE_ADDRESSES)) ||
    DEFAULT_PRESERVE_ADDRESSES.join(",");
  return parsePreserveList(envRaw);
}

/**
 * Canonical form of an address for account lookup and creation.
 * Safe on malformed input: returned trimmed and lowercased, unchanged.
 */
export function canonicalizeEmail(email: string, preserveOverride?: string[]): string {
  const normalized = email.trim().toLowerCase();

  const separator = normalized.lastIndexOf("@");
  if (separator <= 0 || separator === normalized.length - 1) return normalized;

  const localPart = normalized.slice(0, separator);
  const domain = normalized.slice(separator + 1);

  if (!PLUS_TAG_DOMAINS.has(domain)) return normalized;

  const plusIndex = localPart.indexOf("+");
  // No tag, leading plus ("+tag@gmail.com"), or empty tag ("alex+@gmail.com"): leave alone.
  if (plusIndex <= 0 || plusIndex === localPart.length - 1) return normalized;

  const baseAddress = `${localPart.slice(0, plusIndex)}@${domain}`;
  const preserveList = getPreservedGmailBaseAddresses(preserveOverride);
  if (preserveList.has(baseAddress)) {
    return normalized;
  }

  return baseAddress;
}

/**
 * Address shown on verification and confirmation screens.
 * Matches the exact mailbox targeted by Supabase so display never diverges
 * from the mailbox that receives the verification link.
 */
export function displayAuthEmail(email: string, preserveOverride?: string[]): string {
  return canonicalizeEmail(email, preserveOverride);
}

/** Alias kept for auth helpers that already imported `normalizeEmail`. */
export const normalizeEmail = canonicalizeEmail;

/** True when the input carries a Gmail plus-tag that canonicalisation removes. */
export function hasStrippablePlusTag(email: string, preserveOverride?: string[]): boolean {
  const normalized = email.trim().toLowerCase();
  return canonicalizeEmail(normalized, preserveOverride) !== normalized;
}

/** True when a Gmail plus-tag is intentionally preserved by policy. */
export function isPreservedGmailAlias(email: string, preserveOverride?: string[]): boolean {
  const normalized = email.trim().toLowerCase();
  const separator = normalized.lastIndexOf("@");
  if (separator <= 0 || separator === normalized.length - 1) return false;
  const localPart = normalized.slice(0, separator);
  const domain = normalized.slice(separator + 1);
  if (!PLUS_TAG_DOMAINS.has(domain)) return false;
  const plusIndex = localPart.indexOf("+");
  if (plusIndex <= 0 || plusIndex === localPart.length - 1) return false;
  const baseAddress = `${localPart.slice(0, plusIndex)}@${domain}`;
  return getPreservedGmailBaseAddresses(preserveOverride).has(baseAddress);
}

/** "…@gmail.com" — the domain part of a trimmed, lowercased address. */
export function emailDomainLabel(email: string): string {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  return at < 0 ? "" : normalized.slice(at + 1);
}
