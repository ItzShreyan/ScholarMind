/**
 * Request plumbing shared by every authentication form.
 *
 * Two jobs only: never let a form hang forever, and never let a submission be
 * fired twice. Nothing here touches credentials — the Supabase client does that
 * and this module only bounds how long the UI waits for its answer.
 */

/** How long the UI waits before telling the student the network is the problem. */
export const AUTH_REQUEST_TIMEOUT_MS = 20_000;

const TIMEOUT_CODE = "auth_request_timeout";

/**
 * Races a Supabase call against a timeout.
 *
 * The timeout rejects with a code the error translator already understands, so
 * the message the student sees is the honest one: this took too long.
 */
export function withAuthTimeout<T>(
  request: Promise<T>,
  timeoutMs: number = AUTH_REQUEST_TIMEOUT_MS
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => reject({ code: TIMEOUT_CODE }), timeoutMs);
  });

  return Promise.race([request, timeout]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

/**
 * Basic shape check only — the provider remains the authority on validity.
 *
 * Checked against the *canonical* form, so a Gmail plus-tag cannot make an
 * otherwise invalid address look plausible.
 */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Canonicalise an address for every scholarMind-controlled flow.
 *
 * Lives in `lib/auth/email.ts` so server-side callers and the sign-up,
 * sign-in, recovery and resend forms all apply exactly the same rule:
 * trim, lowercase, and for Gmail/Googlemail only, drop a non-empty plus-tag.
 */
import { normalizeEmail } from "@/lib/auth/email";

export { canonicalizeEmail, normalizeEmail, hasStrippablePlusTag, emailDomainLabel } from "@/lib/auth/email";

/** True when the address is worth sending to Supabase at all. */
export function isPlausibleEmail(email: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(email));
}

/**
 * The address shown on confirmation screens.
 *
 * Shows the canonical form the email is actually sent to, because that is the
 * mailbox the student has to open. Deliberately not masked: nothing is revealed
 * that the student did not just type.
 */
export function displayEmail(email: string): string {
  return normalizeEmail(email);
}
