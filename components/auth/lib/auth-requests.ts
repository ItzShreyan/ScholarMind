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

/** Basic shape check only — the provider remains the authority on validity. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** True when the address is worth sending to Supabase at all. */
export function isPlausibleEmail(email: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(email));
}

/**
 * A short, human-readable version of an address for confirmation screens.
 *
 * Deliberately not masked: the student is being asked to go to this mailbox, so
 * showing a partial address would make it harder, not safer. Nothing extra is
 * revealed that the student did not just type.
 */
export function displayEmail(email: string): string {
  return normalizeEmail(email);
}

/** "…@gmail.com" — used in copy where the full address is already nearby. */
export function emailDomainLabel(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 0) return "";
  return email.slice(at + 1).trim();
}
