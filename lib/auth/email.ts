/**
 * Email canonicalisation for ScholarMind.
 *
 * One rule, applied consistently to every flow the app drives (sign-up,
 * sign-in, password recovery, verification resend and address display):
 *
 *   trim → lowercase → for Gmail only, drop a non-empty "+tag" suffix
 *
 * Gmail (and Googlemail) ignore everything from the first "+" to the "@" when
 * delivering mail, so `alex+2026-study@gmail.com` is the same mailbox as
 * `alex@gmail.com`. Treating them as one account prevents a student creating a
 * second ScholarMind account for the same inbox by appending a tag.
 *
 * Deliberately NOT done:
 *   - dots are not removed from Gmail addresses. `a.b@gmail.com` reaches the
 *     same inbox, but accounts may already exist under the dotted form and
 *     merging identities is not this function's job.
 *   - plus-addressing is preserved for every other domain. Not all providers
 *     support it (and some treat "+" as a different mailbox), so stripping it
 *     anywhere else could silently merge two distinct accounts.
 *
 * This function never touches Google OAuth identity: the provider decides the
 * email it asserts, and that value is used exactly as Supabase stores it.
 */

const PLUS_TAG_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/**
 * Canonical form of an address for account lookup and creation.
 *
 * Safe on malformed input: anything without a usable local part or domain is
 * returned trimmed and lowercased, unchanged.
 */
export function canonicalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();

  const separator = normalized.lastIndexOf("@");
  if (separator <= 0 || separator === normalized.length - 1) return normalized;

  const localPart = normalized.slice(0, separator);
  const domain = normalized.slice(separator + 1);

  if (!PLUS_TAG_DOMAINS.has(domain)) return normalized;

  const plusIndex = localPart.indexOf("+");
  // No tag, the tag is the whole local part ("+tag@gmail.com"), or the tag is
  // empty ("alex+@gmail.com"): nothing to strip, so leave the address alone.
  if (plusIndex <= 0 || plusIndex === localPart.length - 1) return normalized;

  return `${localPart.slice(0, plusIndex)}@${domain}`;
}

/** Alias kept for the auth helpers that already imported `normalizeEmail`. */
export const normalizeEmail = canonicalizeEmail;

/** True when the input carries a Gmail plus-tag that canonicalisation removes. */
export function hasStrippablePlusTag(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return canonicalizeEmail(normalized) !== normalized;
}

/** "…@gmail.com" — the domain part of a trimmed, lowercased address. */
export function emailDomainLabel(email: string): string {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  return at < 0 ? "" : normalized.slice(at + 1);
}
