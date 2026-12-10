import { NextResponse } from "next/server";
import { logAuthFailure } from "@/lib/auth/error-messages";
import { createClient } from "@/lib/supabase/server";
import { getSafeRedirect } from "@/lib/security/mind-security";

/**
 * The single place a Supabase link is exchanged for a session.
 *
 * Email confirmation and password recovery both come back here with a PKCE
 * `code`. Only after `exchangeCodeForSession` succeeds does the student get a
 * session — which is what lets the verification screen open the vault honestly.
 *
 * Failures are routed to the screen that can actually help:
 *   - a failed confirmation goes to the verification screen's failure state
 *   - a failed recovery goes to the reset screen, which reports the expired link
 *   - anything else goes to sign-in with an error flag
 *
 * The error flag is a flag, never text. Nothing from the provider's message is
 * ever reflected into a URL, so a crafted link cannot write copy into the page.
 */

const VERIFY_PREFIX = "/auth/verify";
const RESET_PREFIX = "/auth/reset-password";

function failureDestination(next: string): string {
  if (next.startsWith(VERIFY_PREFIX)) return `${VERIFY_PREFIX}?status=error`;
  if (next.startsWith(RESET_PREFIX)) return `${RESET_PREFIX}?status=expired`;
  return "/auth?error=callback_failed";
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = getSafeRedirect(requestUrl.searchParams.get("next"), "/dashboard");
  const providerError = requestUrl.searchParams.get("error");
  const providerDescription = requestUrl.searchParams.get("error_description");

  const fail = (detail: unknown) => {
    logAuthFailure("callback", detail);
    return NextResponse.redirect(new URL(failureDestination(next), requestUrl.origin));
  };

  if (providerError) {
    return fail({ code: providerError, message: providerDescription || providerError });
  }

  if (!code) {
    return fail({ code: "missing_auth_code" });
  }

  try {
    const supabase = await createClient();
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) return fail(exchangeError);
  } catch (exchangeError) {
    return fail(exchangeError);
  }

  return NextResponse.redirect(new URL(next, requestUrl.origin));
}
