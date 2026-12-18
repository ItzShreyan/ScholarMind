/**
 * Small fetch helpers shared by every provider.
 *
 * The timeout is our own AbortController, but the caller may also pass a
 * signal (a user pressing Stop). When it does, both must be able to abort the
 * request — otherwise stopping a slow stream would leave the upstream call
 * running until the timeout.
 */

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Bounded exponential backoff with jitter. `attempt` is 0-based. */
export function backoffMs(attempt: number, baseMs = 300, capMs = 4_000): number {
  const exponential = Math.min(capMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(exponential * 0.25)));
  return exponential + jitter;
}

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  // Forward the caller's cancellation signal, if any.
  const external = options.signal;
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timer);
    if (external) external.removeEventListener("abort", onExternalAbort);
  }
}

export async function retries<T>(
  fn: (attempt: number) => Promise<T>,
  attempts = 2
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn(i);
    } catch (error) {
      lastError = error;
      if (i === attempts - 1) break;
      await sleep(backoffMs(i));
    }
  }
  throw lastError;
}
