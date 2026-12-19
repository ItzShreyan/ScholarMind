import { cleanStudySourceText } from "@/lib/documents/clean";

type SourceLike = {
  file_name: string;
  extracted_text: string;
};

const contextStopWords = new Set([
  "about",
  "after",
  "again",
  "all",
  "also",
  "because",
  "been",
  "before",
  "being",
  "between",
  "build",
  "card",
  "cards",
  "chapter",
  "create",
  "definitions",
  "doc",
  "document",
  "documents",
  "everything",
  "exam",
  "exams",
  "examples",
  "explain",
  "file",
  "files",
  "flashcard",
  "flashcards",
  "focus",
  "from",
  "full",
  "generate",
  "give",
  "guide",
  "have",
  "help",
  "idea",
  "into",
  "just",
  "lecture",
  "list",
  "make",
  "material",
  "more",
  "most",
  "my",
  "note",
  "notes",
  "only",
  "other",
  "page",
  "paper",
  "pdf",
  "practice",
  "prepare",
  "prompt",
  "question",
  "quiz",
  "quizzes",
  "review",
  "revision",
  "session",
  "sheet",
  "should",
  "slide",
  "slides",
  "source",
  "sources",
  "study",
  "summarise",
  "summarize",
  "summary",
  "test",
  "that",
  "their",
  "there",
  "these",
  "they",
  "this",
  "topic",
  "turn",
  "uploaded",
  "use",
  "using",
  "what",
  "when",
  "where",
  "which",
  "with",
  "would",
  "write",
  "your"
]);

function normalizeWhitespace(text: string) {
  return text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function tokenize(text: string) {
  const words = (text.toLowerCase().match(/[a-z][a-z0-9'-]{2,}/g) ?? []).filter((token) => !contextStopWords.has(token));
  const questionRefs = Array.from(text.matchAll(/\b(?:question|q)\s*(\d{1,2}[a-z]?)\b/gi)).map((match) =>
    match[1].toLowerCase()
  );

  return [...new Set([...words, ...questionRefs])];
}

export function sanitizeSourceText(text: string) {
  return normalizeWhitespace(cleanStudySourceText(text));
}

function isStructuralMarker(text: string) {
  return /^(?:\[Page\s+\d+\]|#{1,6}\s|Slide\s+\d+|Sheet:|Source URL:|Speaker Notes:)/i.test(text);
}

function splitIntoChunks(text: string) {
  const sanitized = sanitizeSourceText(text).replace(/\n(?=(?:question|q)\s*\d+|\d+[.)]\s)/gi, "\n\n");
  const rawParagraphs = sanitized
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  // Merge short headings / provenance markers ([Page N], ## Slide N, # Heading)
  // onto the front of the following paragraph so they are never stripped away.
  const paragraphs: string[] = [];
  let pendingPrefix = "";
  for (const part of rawParagraphs) {
    if (isStructuralMarker(part) || (part.length < 60 && !/[.!?]$/.test(part))) {
      pendingPrefix = pendingPrefix ? `${pendingPrefix}\n${part}` : part;
      continue;
    }
    const merged = pendingPrefix ? `${pendingPrefix}\n${part}` : part;
    pendingPrefix = "";
    if (merged.length >= 40) {
      paragraphs.push(merged);
    }
  }
  if (pendingPrefix) {
    if (paragraphs.length && pendingPrefix.length < 40) {
      paragraphs[paragraphs.length - 1] = `${paragraphs[paragraphs.length - 1]}\n${pendingPrefix}`;
    } else if (pendingPrefix.length >= 24) {
      paragraphs.push(pendingPrefix);
    }
  }

  if (paragraphs.length) {
    return paragraphs.flatMap((paragraph) => {
      if (paragraph.length <= 520) return [paragraph];

      const lines = paragraph.split("\n");
      let activeMarker = "";
      if (lines.length > 1 && isStructuralMarker(lines[0])) {
        activeMarker = lines[0];
      }
      const body = activeMarker ? lines.slice(1).join("\n") : paragraph;
      const sentences = body.match(/[^.!?\n]+[.!?]?/g) ?? [body];
      const chunks: string[] = [];
      let current = activeMarker;

      sentences.forEach((sentence) => {
        const trimmedSentence = sentence.trim();
        if (!trimmedSentence) return;
        const next = current ? `${current}${current === activeMarker ? "\n" : " "}${trimmedSentence}` : trimmedSentence;
        if (next.length > 520 && current && current !== activeMarker) {
          chunks.push(current.trim());
          current = activeMarker ? `${activeMarker}\n${trimmedSentence}` : trimmedSentence;
        } else {
          current = next;
        }
      });

      if (current.trim() && current.trim() !== activeMarker) {
        chunks.push(current.trim());
      }

      return chunks;
    });
  }

  return sanitized ? [sanitized.slice(0, 520)] : [];
}

function scoreChunk(chunk: string, fileName: string, queryTerms: string[], query: string) {
  const haystack = `${fileName} ${chunk}`.toLowerCase();
  let score = 0;
  const questionRefs = Array.from(query.matchAll(/\b(?:question|q)\s*(\d{1,2}[a-z]?)\b/gi)).map((match) =>
    match[1].toLowerCase()
  );

  queryTerms.forEach((term) => {
    if (haystack.includes(term)) score += 3;
    if (chunk.toLowerCase().includes(term)) score += 2;
    if (fileName.toLowerCase().includes(term)) score += 1;
  });

  questionRefs.forEach((ref) => {
    if (new RegExp(`\\b(?:question|q)\\s*${ref}\\b|\\b${ref}[.)]\\b`, "i").test(chunk)) {
      score += 9;
    }
  });

  if (/question\s*\d+|q\d+/i.test(chunk)) score += 2;
  if (/[:=]/.test(chunk)) score += 1;
  if (/\btherefore\b|\bbecause\b|\bmeans\b|\brefers to\b|\bis\b/i.test(chunk)) score += 1;

  return score;
}

export function buildStudyContext(
  files: SourceLike[],
  query = "",
  {
    maxCharacters = 16000,
    maxChunks = 16
  }: {
    maxCharacters?: number;
    maxChunks?: number;
  } = {}
) {
  const filteredFiles = files.filter(
    (file) =>
      file.extracted_text &&
      file.extracted_text.trim().length > 0 &&
      file.extracted_text.trim() !== "[Image source available for visual analysis.]"
  );

  const queryTerms = tokenize(query);
  const scoredChunks = filteredFiles.flatMap((file) => {
    const chunks = splitIntoChunks(file.extracted_text);

    return chunks.map((chunk, index) => ({
      fileName: file.file_name,
      chunk,
      index,
      score: scoreChunk(chunk, file.file_name, queryTerms, query) + (index === 0 ? 1 : 0),
      rawQueryScore: scoreChunk(chunk, file.file_name, queryTerms, query)
    }));
  });

  // When the prompt has meaningful query terms and enough chunks actually match,
  // focus on the matching chunks so unrelated documents don't crowd the prompt.
  // If only a handful of chunks matched, keep the full pool (highest-scoring
  // first) so a single tangential word never starves a study tool generator.
  const matchedChunks = queryTerms.length > 0 ? scoredChunks.filter((item) => item.rawQueryScore > 0) : [];
  const hasStrongMatch = matchedChunks.length >= Math.min(4, scoredChunks.length) && matchedChunks.length > 0;
  const pool = hasStrongMatch ? matchedChunks : scoredChunks;

  const sortedChunks = (queryTerms.length
    ? pool.sort((a, b) => b.score - a.score || a.index - b.index)
    : pool.sort((a, b) => a.index - b.index)).slice(0, maxChunks * 2);

  // Dynamically balance chunk allocation by file count so a single-document
  // studio gets up to all maxChunks instead of capping at 4 chunks (~2k chars).
  const distinctFiles = Math.max(1, new Set(sortedChunks.map((item) => item.fileName)).size);
  const maxChunksPerFile = Math.max(4, Math.ceil(maxChunks / distinctFiles));

  const chosen: string[] = [];
  const seenByFile = new Map<string, number>();
  let totalLength = 0;

  for (const item of sortedChunks) {
    const fileCount = seenByFile.get(item.fileName) ?? 0;
    if (fileCount >= maxChunksPerFile) continue;

    const block = `Source: ${item.fileName}\n${item.chunk}`;
    if (totalLength + block.length > maxCharacters) continue;

    chosen.push(block);
    seenByFile.set(item.fileName, fileCount + 1);
    totalLength += block.length + 2;

    if (chosen.length >= maxChunks) break;
  }

  if (!chosen.length) {
    return filteredFiles
      .slice(0, 4)
      .map((file) => `Source: ${file.file_name}\n${sanitizeSourceText(file.extracted_text).slice(0, 1200)}`)
      .join("\n\n");
  }

  return chosen.join("\n\n");
}
