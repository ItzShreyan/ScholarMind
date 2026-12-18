/**
 * A tiny in-memory TTL cache for source fetching.
 *
 * Search providers and page previews are fetched repeatedly — the same query
 * for the same student, the same preview while re-ranking, the same page when
 * a source is browsed twice. Each of those is a network round-trip at 1–10 s.
 *
 * This cache is deliberately minimal: process memory only, no DB, and entries
 * expire on their own. In a serverless deployment every cold start loses it,
 * which is fine — it only ever saves a repeat fetch.
 */

type Entry<T> = { value: T; expiresAt: number };

const DEFAULT_MAX_ENTRIES = 200;

export class TtlCache<T> {
  private readonly store = new Map<string, Entry<T>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs: number, maxEntries = DEFAULT_MAX_ENTRIES) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh insertion order so the most recently used key survives eviction.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear(): void {
    this.store.clear();
  }
}

/** Search results: five minutes is short enough to stay current. */
export const searchResultCache = new TtlCache<unknown>(5 * 60 * 1000, 120);

/** Fetched page text: ten minutes, keyed by URL. */
export const pageTextCache = new TtlCache<string>(10 * 60 * 1000, 80);

/**
 * Run `load` unless the cache already holds a value for `key`.
 * Failures are never cached, so a transient outage does not poison the key.
 */
export async function cachedFetch<T>(
  cache: TtlCache<T>,
  key: string,
  load: () => Promise<T>
): Promise<{ value: T; cached: boolean }> {
  const hit = cache.get(key);
  if (hit !== undefined) return { value: hit, cached: true };
  const value = await load();
  if (value !== null && value !== undefined) cache.set(key, value);
  return { value, cached: false };
}
