/**
 * Time-aware greeting used on the dashboard heading.
 *
 * Deliberately short and factual — no motivational slogan. Returns the word
 * only ("Morning" / "Afternoon" / "Evening"); the caller formats the sentence.
 */
export function greetingForNow(now: Date = new Date()): "Morning" | "Afternoon" | "Evening" {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 18) return "Afternoon";
  return "Evening";
}
