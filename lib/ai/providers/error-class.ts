/**
 * Provider error classification.
 *
 * A provider failure is not one thing. A 429 means "slow down and try
 * elsewhere", a 401 means "this key is wrong", a 404 means "this model does
 * not exist", and a 503 `content safety screening is temporarily unavailable`
 * is an upstream outage that no amount of key rotation will fix. Treating them
 * all as "retry the next key" — which is what the old code did — turned a
 * temporary rate limit into a ten-key stampede and a missing key into several
 * wasted seconds.
 *
 * Everything here is pure and dependency-free so it can be unit-tested with
 * plain mocks and never reaches a network from the test suite.
 */

export type ProviderFailureClass =
  | "auth"        // 401 / 403 — the key itself is rejected
  | "credits"     // 402 — account out of credit or key budget exhausted
  | "rate_limit"  // 429 — slow down, respect Retry-After
  | "not_found"   // 404 — model id or endpoint does not exist
  | "bad_request" // 400 — the request payload or model is incompatible
  | "server"      // 500 / 502 — transient upstream error
  | "unavailable" // 503 — upstream outage or screening unavailable
  | "timeout"     // our own abort
  | "network"     // fetch threw before a response
  | "empty"       // 200 but no usable content
  | "unknown";

export type ClassifiedError = {
  failure: ProviderFailureClass;
  status: number | null;
  /** Short, safe summary for server logs. Never shown to the student. */
  detail: string;
  /** Milliseconds to wait before retrying, if the provider told us. */
  retryAfterMs: number | null;
  /** Should the same request be retried on a different key? */
  rotateKey: boolean;
  /** Should the same request be retried at all (bounded)? */
  retryable: boolean;
  /** Should this model be cooled down so we do not keep asking it? */
  cooldown: boolean;
  /** True when the error is a temporary outage rather than a config fault. */
  temporary: boolean;
};

const RATE_LIMIT_HINT = /\b(rate[- ]?limit|too many requests|429)\b/i;
const CONTENT_SCREENING_HINT = /content safety screening/i;
const MODEL_GONE_HINT = /no endpoints found|model.*(not found|does not exist|unavailable)|unknown model|invalid model/i;
const AUTH_HINT = /\b(invalid api key|unauthorized|authentication|invalid.?token|no auth credentials|missing .*api.?key)\b/i;

/** Pull a Retry-After header (seconds or HTTP date) into milliseconds. */
export function parseRetryAfter(headerValue: string | null | undefined): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    // Cap at 60s: waiting longer than that on an interactive request is worse
    // than falling back to another model right away.
    return Math.min(seconds * 1000, 60_000);
  }

  const date = Date.parse(trimmed);
  if (!Number.isNaN(date)) {
    const delta = date - Date.now();
    return delta > 0 ? Math.min(delta, 60_000) : 0;
  }

  return null;
}

function classifyStatus(status: number): ProviderFailureClass {
  if (status === 400) return "bad_request";
  if (status === 401 || status === 403) return "auth";
  if (status === 402) return "credits";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limit";
  if (status === 503) return "unavailable";
  if (status >= 500) return "server";
  return "unknown";
}

export function classifyProviderFailure(input: {
  status?: number | null;
  detail?: string;
  retryAfter?: string | null;
  aborted?: boolean;
  isNetwork?: boolean;
  isEmpty?: boolean;
  isTimeoutMessage?: boolean;
}): ClassifiedError {
  const status = typeof input.status === "number" ? input.status : null;
  const rawDetail = (input.detail || "").trim();
  const detail = rawDetail.length > 240 ? `${rawDetail.slice(0, 240)}…` : rawDetail;
  const retryAfterMs = parseRetryAfter(input.retryAfter);

  if (input.isEmpty) {
    return {
      failure: "empty",
      status,
      detail: detail || "Provider returned an empty response",
      retryAfterMs,
      rotateKey: false,
      retryable: true,
      cooldown: false,
      temporary: true
    };
  }

  if (input.aborted || input.isTimeoutMessage) {
    return {
      failure: "timeout",
      status,
      detail: detail || "Request timed out",
      retryAfterMs,
      rotateKey: false,
      retryable: true,
      cooldown: false,
      temporary: true
    };
  }

  if (input.isNetwork) {
    return {
      failure: "network",
      status,
      detail: detail || "Network error",
      retryAfterMs,
      rotateKey: false,
      retryable: true,
      cooldown: false,
      temporary: true
    };
  }

  let failure: ProviderFailureClass = status !== null ? classifyStatus(status) : "unknown";

  // Status codes can be misleading. Patch up the obvious cases using the body:
  // OpenRouter returns 503 for "content safety screening is temporarily
  // unavailable" (an outage) and 404 for a withdrawn model, but a body-level
  // message can also disambiguate a 401 that is really a rate limit.
  if (RATE_LIMIT_HINT.test(rawDetail) && status !== 402) {
    failure = "rate_limit";
  } else if (CONTENT_SCREENING_HINT.test(rawDetail)) {
    failure = "unavailable";
  } else if (MODEL_GONE_HINT.test(rawDetail) && status !== 429) {
    failure = "not_found";
  } else if (failure === "unknown" && AUTH_HINT.test(rawDetail)) {
    failure = "auth";
  }

  switch (failure) {
    case "auth":
      return { failure, status, detail, retryAfterMs, rotateKey: true, retryable: true, cooldown: false, temporary: false };
    case "credits":
      return { failure, status, detail, retryAfterMs, rotateKey: true, retryable: true, cooldown: false, temporary: false };
    case "rate_limit":
      return { failure, status, detail, retryAfterMs, rotateKey: true, retryable: true, cooldown: true, temporary: true };
    case "not_found":
      return { failure, status, detail, retryAfterMs, rotateKey: false, retryable: true, cooldown: true, temporary: false };
    case "bad_request":
      return { failure, status, detail, retryAfterMs, rotateKey: false, retryable: false, cooldown: true, temporary: false };
    case "unavailable":
      return { failure, status, detail, retryAfterMs, rotateKey: false, retryable: true, cooldown: true, temporary: true };
    case "server":
      return { failure, status, detail, retryAfterMs, rotateKey: false, retryable: true, cooldown: true, temporary: true };
    default:
      return { failure, status, detail, retryAfterMs, rotateKey: false, retryable: true, cooldown: false, temporary: true };
  }
}

/** Classify a thrown error from `fetch` or our own AbortController. */
export function classifyThrownError(error: unknown): ClassifiedError {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const name = error instanceof Error ? error.name : "";
  const isAbort = name === "AbortError" || /aborted|timed out/i.test(message);
  const isNetwork = /fetch failed|network|ECONN|ENOTFOUND|EAI_AGAIN|socket/i.test(message);

  return classifyProviderFailure({
    detail: message || "Provider request failed",
    aborted: isAbort,
    isNetwork: !isAbort && isNetwork
  });
}

/**
 * The message a student is allowed to see.
 *
 * Deliberately generic: it names the situation ("taking longer than usual",
 * "could not reach a provider") without leaking a provider's raw JSON, HTTP
 * status or key-specific wording. Server logs keep the detail.
 */
export function studentFacingFailure(failure: ProviderFailureClass): {
  code: string;
  message: string;
  httpStatus: number;
} {
  switch (failure) {
    case "rate_limit":
      return {
        code: "ai_rate_limited",
        message: "The tutor is busy right now. Wait a moment and try again — it usually clears within seconds.",
        httpStatus: 503
      };
    case "credits":
      return {
        code: "ai_quota",
        message: "The AI service needs attention before it can answer. Try again shortly.",
        httpStatus: 503
      };
    case "auth":
      return {
        code: "ai_unavailable",
        message: "ScholarMind could not reach an AI provider right now. Your message is saved — you can retry without retyping it.",
        httpStatus: 503
      };
    case "timeout":
      return {
        code: "ai_timeout",
        message: "The tutor is taking longer than usual. Try again, or retry with the other model.",
        httpStatus: 504
      };
    case "unavailable":
    case "server":
    case "network":
    case "empty":
    case "not_found":
    case "bad_request":
    case "unknown":
    default:
      return {
        code: "ai_unavailable",
        message: "ScholarMind could not reach an AI provider right now. Your message is saved — you can retry without retyping it.",
        httpStatus: 503
      };
  }
}

/** Cooldown length for a model that just failed, by failure class. */
export function cooldownMsFor(failure: ProviderFailureClass, retryAfterMs?: number | null): number {
  if (failure === "rate_limit") return retryAfterMs && retryAfterMs > 0 ? retryAfterMs : 20_000;
  if (failure === "unavailable") return retryAfterMs && retryAfterMs > 0 ? retryAfterMs : 30_000;
  if (failure === "server") return 8_000;
  if (failure === "not_found" || failure === "bad_request") return 5 * 60_000;
  if (failure === "empty") return 2_000;
  return 5_000;
}

/** An Error a provider can throw with its HTTP status attached, so callers
 *  classify it accurately instead of scraping the message. */
export type ProviderHttpError = Error & { status?: number; retryAfter?: string | null };

export function providerHttpError(message: string, status?: number, retryAfter?: string | null): ProviderHttpError {
  const error = new Error(message) as ProviderHttpError;
  if (typeof status === "number") error.status = status;
  if (retryAfter) error.retryAfter = retryAfter;
  return error;
}

/** Best-effort status code off an arbitrary thrown value. */
export function statusFromError(error: unknown): number | null {
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number") return status;
  }
  return null;
}
