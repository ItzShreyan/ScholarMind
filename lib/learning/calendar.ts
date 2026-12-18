/**
 * Small pure date helpers shared by the learning analytics queries and the
 * dashboard UI. No I/O, no environment, no locale dependency beyond Intl.
 */

/** ISO date key (UTC), e.g. "2026-12-17". */
export function isoDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The last `count` UTC date keys, oldest first, ending with `now`'s day. */
export function lastDays(now: Date, count: number): string[] {
  const keys: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const day = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
    keys.push(isoDateKey(day));
  }
  return keys;
}

/** Monday 00:00 UTC of the week containing `now`. */
export function startOfWeek(now: Date): Date {
  const day = now.getUTCDay(); // 0 = Sunday
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday));
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** "Mon" for a UTC date key. */
export function weekdayShortLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return WEEKDAYS[date.getUTCDay()];
}

/**
 * Human relative time from a stored timestamp. Deliberately honest: anything
 * in the future or unparseable returns null so the UI can omit it rather than
 * print "in 3 minutes ago".
 */
export function relativeActivityLabel(iso: string | null | undefined, now: Date = new Date()): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return null;

  const diffMs = now.getTime() - then;
  if (diffMs < 0) return null;

  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;

  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;

  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Match a studio title to one of the student's onboarding subjects.
 *
 * Only a literal, word-boundary match counts. "Physics: Forces & Motion" with
 * "Physics" in the profile matches; "Chapter 4" matches nothing and returns
 * null instead of guessing a subject.
 */
export function matchSubjectInTitle(title: string, subjects: readonly string[] | null | undefined): string | null {
  if (!title || !subjects?.length) return null;
  const lowered = title.toLowerCase();

  for (const subject of subjects) {
    const needle = subject.trim().toLowerCase();
    if (needle.length < 2) continue;
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
    if (pattern.test(lowered)) return subject;
  }

  return null;
}
