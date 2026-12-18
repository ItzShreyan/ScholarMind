/**
 * Provider / model health and cooldown state.
 *
 * Kept in module memory on purpose: this is a latency-saving hint, not a
 * source of truth. If the process restarts, the worst case is one extra
 * failed request, which is far better than a database round-trip on every
 * generation call. A provider that just returned 503 should not be asked
 * again for the next thirty seconds — that is the whole mechanism.
 *
 * No health checks are performed here. A cooldown simply expires on its own,
 * so health never becomes a source of request latency.
 */

import type { ProviderFailureClass } from "@/lib/ai/providers/error-class";
import { cooldownMsFor } from "@/lib/ai/providers/error-class";

type HealthEntry = {
  until: number;
  failure: ProviderFailureClass;
  reason: string;
  recordedAt: number;
};

const store = new Map<string, HealthEntry>();

function keyFor(provider: string, model?: string) {
  return model ? `${provider}:${model}` : provider;
}

/** True while the provider/model is inside a cooldown window. */
export function isCoolingDown(provider: string, model?: string): boolean {
  const entry = store.get(keyFor(provider, model));
  if (!entry) return false;
  if (entry.until <= Date.now()) {
    store.delete(keyFor(provider, model));
    return false;
  }
  return true;
}

/** The entry still in force, if any — used for logging what was skipped. */
export function getCooldown(provider: string, model?: string): HealthEntry | null {
  const key = keyFor(provider, model);
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.until <= Date.now()) {
    store.delete(key);
    return null;
  }
  return entry;
}

export function recordProviderFailure(
  provider: string,
  failure: ProviderFailureClass,
  options?: { model?: string; reason?: string; retryAfterMs?: number | null }
) {
  const ms = cooldownMsFor(failure, options?.retryAfterMs);
  if (ms <= 0) return;
  const key = keyFor(provider, options?.model);
  const now = Date.now();
  const existing = store.get(key);
  const until = now + ms;

  // Never shorten an existing, longer cooldown.
  if (existing && existing.until > until) return;

  store.set(key, {
    until,
    failure,
    reason: (options?.reason || failure).slice(0, 160),
    recordedAt: now
  });
}

export function recordProviderSuccess(provider: string, model?: string) {
  store.delete(keyFor(provider, model));
}

/** Test hook: clear all cooldowns between cases. */
export function resetProviderHealth() {
  store.clear();
}

/** Safe snapshot for diagnostics endpoints and logs — no secrets. */
export function getProviderHealthSnapshot(): Array<{
  key: string;
  failure: ProviderFailureClass;
  reason: string;
  expiresInMs: number;
}> {
  const now = Date.now();
  return Array.from(store.entries())
    .filter(([, entry]) => entry.until > now)
    .map(([key, entry]) => ({
      key,
      failure: entry.failure,
      reason: entry.reason,
      expiresInMs: entry.until - now
    }));
}
