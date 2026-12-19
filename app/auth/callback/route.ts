import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { logAuthFailure } from "@/lib/auth/error-messages";
import { createClient } from "@/lib/supabase/server";
import { getSafeRedirect } from "@/lib/security/mind-security";
import { hasCompletedOnboarding } from "@/lib/onboarding";

/**
 * Single callback endpoint where Supabase links are exchanged for a session.
 *
 * Supports:
 *   1. PKCE `?code=...` (`exchangeCodeForSession`)
 *   2. Token-hash `?token_hash=...&type=...` (`verifyOtp`)
 *
 * Never trusts query flags as proof of verification: always confirms the user
 * with Supabase server-side and preserves the first-time onboarding requirement.
 */

const VERIFY_PREFIX = "/auth/verify";
const RESET_PREFIX = "/auth/reset-password";
const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "email",
  "invite",
  "magiclink",
  "recovery",
  "email_change"
]);

function failureDestination(next: string): string {
  if (next.startsWith(VERIFY_PREFIX)) return `${VERIFY_PREFIX}?status=error`;
  if (next.startsWith(RESET_PREFIX)) return `${RESET_PREFIX}?status=expired`;
  return "/auth?error=callback_failed";
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const rawType = requestUrl.searchParams.get("type");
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

  try {
    const supabase = await createClient();

    if (code) {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) return fail(exchangeError);
    } else if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
      const { error: otpError } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType as EmailOtpType
      });
      if (otpError) return fail(otpError);
    } else {
      return fail({ code: "missing_auth_code" });
    }

    const {
      data: { user },
      error: userError
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return fail(userError ?? { code: "session_missing" });
    }

    // Password recovery goes straight to the reset screen.
    if (next.startsWith(RESET_PREFIX)) {
      return NextResponse.redirect(new URL(next, requestUrl.origin));
    }

    // Email confirmation routes to /auth/verify where the server re-checks
    // `email_confirmed_at` and plays the gate-unlocking sequence.
    if (next.startsWith(VERIFY_PREFIX)) {
      return NextResponse.redirect(new URL(next, requestUrl.origin));
    }

    // For OAuth / direct sign-in callbacks, honour first-time onboarding.
    const onboarded = await hasCompletedOnboarding(user.id, supabase).catch(() => true);
    if (!onboarded) {
      return NextResponse.redirect(new URL("/onboarding", requestUrl.origin));
    }

    return NextResponse.redirect(new URL(next, requestUrl.origin));
  } catch (exchangeError) {
    return fail(exchangeError);
  }
}
