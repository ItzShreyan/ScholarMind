import type { AuthView } from "./auth-types";

/**
 * The mapping between an authentication view and the URL that shows it.
 *
 * Sign-in and sign-up share `/auth` — they are two faces of one screen and are
 * switched in place, never reloaded. Everything else has its own address so it
 * can be linked to, refreshed and reached from an email.
 *
 * Every path here is local and constant. No path is ever built from user input,
 * which is what keeps the redirect surface closed.
 */

export const AUTH_PATHS = {
  signin: "/auth",
  signup: "/auth?mode=signup",
  "forgot-password": "/auth/forgot-password",
  "verification-pending": "/auth/verify",
  "verification-error": "/auth/verify?status=error",
  "reset-password": "/auth/reset-password",
  "reset-success": "/auth/reset-password?status=done"
} as const satisfies Record<AuthView, string>;

/** Where a student lands after a confirmed email, before entering the app. */
export const VERIFICATION_SUCCESS_PATH = "/auth/verify?status=confirmed";

/** Where a confirmed recovery link lands. */
export const PASSWORD_RESET_PATH = "/auth/reset-password";

/** The authenticated destination after a successful unlock. */
export const DEFAULT_POST_AUTH_PATH = "/dashboard";

export function pathForView(view: AuthView): string {
  return AUTH_PATHS[view];
}

/**
 * Builds the Supabase `redirectTo` for a flow.
 *
 * Always the project's own callback route, with the real destination carried in
 * `next`. The callback is what exchanges the code and sets cookies, so no
 * confirmation or recovery ever lands on a client-only route.
 */
export function buildCallbackUrl(origin: string, next: string): string {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("next", next);
  return url.toString();
}

/**
 * Reads the post-authentication destination from a query string.
 *
 * Only same-origin absolute paths are accepted, and `//host` style values are
 * rejected so a crafted link cannot bounce a student off-site after sign-in.
 */
export function readNextPath(raw: string | null | undefined, fallback = DEFAULT_POST_AUTH_PATH): string {
  if (!raw) return fallback;
  if (!raw.startsWith("/")) return fallback;
  if (raw.startsWith("//")) return fallback;
  if (raw.includes("\\")) return fallback;
  return raw;
}

/** True when the address is one of our own auth screens. */
export function isAuthPath(path: string): boolean {
  return path === "/auth" || path.startsWith("/auth/");
}
