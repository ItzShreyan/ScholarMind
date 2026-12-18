/**
 * Reading intent out of what the student typed.
 *
 * These run before a request goes out, so they decide whether a chat turn
 * becomes a tool run, whether a URL is worth fetching, and whether the
 * selected text is a canvas request. Being conservative matters more than
 * being clever: a wrong "yes" spends a tool credit the student did not ask to
 * spend.
 */

import type { AIAction } from "@/lib/studio/types";

/** "hi", "thanks", "how are you" — not a study question. */
export function isTutorSmallTalk(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  return (
    /^(hi|hey|hello|yo|hiya|good morning|good afternoon|good evening)\b/.test(normalized) ||
    /how are you( doing)?/i.test(normalized) ||
    /what'?s up/i.test(normalized)
  );
}

/* -------------------------------------------------------------------------
 * Natural-language tool intent
 * -------------------------------------------------------------------------
 * A student should not have to remember a command syntax. "Turn the chapter
 * into recall cards", "Test me on everything in these notes" and "Give me a
 * quick knowledge check" all mean one of the studio's nine tools.
 *
 * The guard matters as much as the synonyms: "what is a flashcard?" must stay
 * a normal explanation request, and "explain how exams are marked" is not a
 * request to generate a paper. So a request needs both a *generative* cue
 * ("make", "turn … into", "test me") and a matching artefact noun, and a
 * question that only asks *about* a tool is rejected.
 * ------------------------------------------------------------------------- */

/** Verbs / phrases that mean "produce something for me". */
const GENERATIVE_CUE =
  /\b(make|build|create|generate|turn|convert|produce|write|draft|prepare|design|compose|put together|develop|craft|summari[sz]e|summarise|summarize|condense|recap|outline|give me|give us|set me|test me|quiz me|ask me|i (want|need)|can i (get|have)|could i (get|have))\b/i;

/** Question forms that ask *about* a tool rather than requesting one. */
const META_QUESTION =
  /^(what (is|are|does|do|'s)|define|explain|describe|how (do|does|did|is|are|can) (a |an |the )?\w+|why (do|does|is|are)|who (is|was))\b/i;

type ArtefactMatcher = { action: AIAction; pattern: RegExp };

/*
 * Ordered most-specific first: "detailed revision notes" must land on notes
 * before summary's broader "revision" match, and "mock exam" before quiz.
 */
const ARTEFACT_MATCHERS: ArtefactMatcher[] = [
  {
    action: "hard_mode",
    pattern:
      /\b(hard mode|exam traps?|common traps?|trap questions?|tricky questions?|toughest questions?|hardest questions?|hard questions?|difficult (exam )?questions?|most difficult questions?|challenging (exam )?questions?|gotcha questions?)\b/i
  },
  {
    action: "study_plan",
    pattern:
      /\b(study plan|revision plan|revision timetable|study timetable|timetable|planner|day[- ]by[- ]day plan|week(ly)? plan|plan (my|the) (study|revision)|plan out my (study|revision))\b/i
  },
  {
    action: "insights",
    pattern:
      /\b(insights?|performance report|progress report|weak (spots?|areas?)|strengths and weaknesses|how am i doing|where am i (weak|strong)|analyse my performance|analyze my performance|my (performance|progress))\b/i
  },
  {
    action: "concepts",
    pattern:
      /\b(concept map|mind ?map|key concepts?|concepts? (overview|map|list)|key terms?|glossary|vocabulary (list|sheet)|terminology (list|sheet)|topic (links|connections)|how .+ (connect|link)|connections between)\b/i
  },
  {
    action: "flashcards",
    pattern:
      /\b(flash ?cards?|recall cards?|revision cards?|cue cards?|memory cards?|study cards?|q ?& ?a cards?|active[- ]recall cards?|flashcard set|flashcard deck)\b/i
  },
  {
    action: "exam",
    pattern:
      /\b(mock (exam|paper)|past paper|test paper|exam paper|practice (exam|paper)|full (exam|paper)|exam[- ]style questions?|gcse exam|a[- ]level exam|paper that looks like|mini exam|mock test|formal exam)\b/i
  },
  {
    action: "quiz",
    pattern:
      /\b(quiz|mcqs?|multiple[- ]choice|knowledge check|quick check|mini[- ]?test|practice questions?|quick quiz|pop quiz|test me|quiz me|check (my|what i) (understanding|know)|questions? to (test|check|quiz))\b/i
  },
  {
    action: "summary",
    pattern:
      /\b(summary|summarise|summarize|summarising|summarizing|tl;?dr|key points|condensed|condense|overview|recap|brief)\b/i
  },
  {
    action: "notes",
    pattern:
      /\b(ai notes|long notes|textbook notes|study notes|detailed notes|revision notes|structured notes|full notes|comprehensive notes|revision guide|study guide|note[- ]?set|\bnotes?\b)\b/i
  }
];

/**
 * Does this message ask for a generated artefact rather than an explanation?
 *
 * Returns the matching tool, or null when it is an ordinary question.
 */
export function detectChatToolRequest(text: string): AIAction | null {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return null;

  // "What are flashcards?" / "Explain how a quiz works" → normal explanation.
  if (META_QUESTION.test(normalized) && !/\bfor me\b|\bmy notes\b|\bmy sources\b|\bmy files?\b/.test(normalized)) {
    // "How do I make flashcards?" is a how-to, not a generation request either.
    // Only an explicit "for me"/"from my sources" turns it into a request.
    return null;
  }

  // A tool request must carry a generative cue: that is what separates
  // "make a quiz from these notes" from "quiz" alone.
  if (!GENERATIVE_CUE.test(normalized)) return null;

  for (const matcher of ARTEFACT_MATCHERS) {
    if (matcher.pattern.test(normalized)) return matcher.action;
  }

  return null;
}

export function extractUrlFromText(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s)]+/i);
  return match?.[0]?.replace(/[.,;]+$/, "") || null;
}

/**
 * The URL of an imported source.
 *
 * Imported web sources carry a `Source URL:` label, which is more reliable
 * than finding the first URL in the text — the snippet may quote one that is
 * not the source itself.
 */
export function extractWebUrlFromSourceText(text: string): string | null {
  const labeled = text.match(/Source URL:\s*(https?:\/\/[^\s]+)/i);
  if (labeled?.[1]) return labeled[1].trim();
  return extractUrlFromText(text);
}

/** Did the student ask for the selected passage to be marked up? */
export function detectCanvasAssistRequest(text: string): "highlight" | "text" | null {
  const lower = text.toLowerCase();
  if (!/\b(highlight|annotate|annotation|mark up|markup|text box|add a note|mark this)\b/.test(lower)) {
    return null;
  }
  if (/\bhighlight\b/.test(lower)) return "highlight";
  return "text";
}
