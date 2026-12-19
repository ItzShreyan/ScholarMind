import {
  isAudioDocument,
  isDocxDocument,
  isImageDocument,
  isPdfDocument,
  isPresentationDocument,
  isSpreadsheetDocument,
  isTextLikeDocument
} from "@/lib/documents/formats";
import { cleanStudySourceText } from "@/lib/documents/clean";

export type ExtractedPage = {
  pageNumber: number;
  text: string;
};

export type ExtractionResult = {
  text: string;
  readable: boolean;
  partial?: boolean;
  warnings?: string[];
  pageCount?: number;
  pages?: ExtractedPage[];
  structuredData?: unknown;
  rejectionReason?: string;
};

const maxExtractedCharacters = 64000;

function normalizeWhitespace(text: string) {
  return text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function clipText(text: string, limit = maxExtractedCharacters): { text: string; clipped: boolean } {
  if (text.length > limit) {
    return { text: `${text.slice(0, limit).trim()}\n\n[Content clipped for speed.]`, clipped: true };
  }
  return { text, clipped: false };
}

function isReadableContent(text: string) {
  const normalized = normalizeWhitespace(text);
  const words = normalized.match(/[A-Za-z0-9][A-Za-z0-9'-]{1,}/g) ?? [];
  return normalized.length >= 24 || words.length >= 4;
}

function isLightweightReadableContent(text: string) {
  const normalized = normalizeWhitespace(text);
  const words = normalized.match(/[A-Za-z0-9][A-Za-z0-9'-]{1,}/g) ?? [];
  return normalized.length >= 12 || words.length >= 3;
}

function decodeBasicHtmlEntities(text: string) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripHtml(text: string) {
  return decodeBasicHtmlEntities(
    text
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  );
}

function stripRtf(text: string) {
  return text
    .replace(/\\par[d]?/gi, "\n")
    .replace(/\\tab/gi, "\t")
    .replace(/\\'[0-9a-f]{2}/gi, " ")
    .replace(/\\[a-z]+\d* ?/gi, " ")
    .replace(/[{}]/g, " ");
}

function decodeUtf8(buffer: Buffer) {
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
}

function rowsToMarkdownTable(rows: Array<Array<string | number | boolean | null | undefined>>, maxRows = 120): string {
  const nonEmpty = rows
    .map((r) => r.map((c) => String(c ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim()))
    .filter((r) => r.some(Boolean));
  if (!nonEmpty.length) return "";
  const capped = nonEmpty.slice(0, maxRows);
  const colCount = Math.max(...capped.map((r) => r.length));
  if (colCount === 0) return "";
  const normalizeRow = (r: string[]) => Array.from({ length: colCount }, (_, i) => r[i] ?? "");
  const header = normalizeRow(capped[0]);
  const sep = Array.from({ length: colCount }, () => "---");
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...capped.slice(1).map((r) => `| ${normalizeRow(r).join(" | ")} |`)
  ];
  return lines.join("\n");
}

function parseCsvLike(raw: string, delimiter: string): string {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(field.trim());
      field = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);

  return rowsToMarkdownTable(rows, 120);
}

async function extractTextDocument(buffer: Buffer, fileName: string) {
  const raw = decodeUtf8(buffer);
  if (/\.(html?|xml)$/i.test(fileName)) return stripHtml(raw);
  if (/\.rtf$/i.test(fileName)) return stripRtf(raw);
  return raw;
}

function htmlToStructuredMarkdown(html: string): string {
  return decodeBasicHtmlEntities(
    html
      .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n")
      .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n")
      .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n")
      .replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, "\n\n#### $1\n")
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
      .replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, (_m, inner: string) => {
        const cells = Array.from(inner.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)).map((c) =>
          c[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
        );
        return cells.length ? `\n| ${cells.join(" | ")} |` : "";
      })
      .replace(/<\/(?:p|div|table|ul|ol)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
  ).trim();
}

async function extractDocxDocument(buffer: Buffer): Promise<{ text: string; warnings: string[] }> {
  const mammoth = await import("mammoth");
  try {
    const htmlRes = await mammoth.convertToHtml({ buffer });
    const structured = htmlToStructuredMarkdown(htmlRes.value || "");
    if (isReadableContent(structured)) {
      return {
        text: structured,
        warnings: htmlRes.messages?.filter((m) => m.type === "warning").map((m) => m.message).slice(0, 3) ?? []
      };
    }
  } catch {
    // Fall back to raw text extraction below.
  }
  const result = await mammoth.extractRawText({ buffer });
  return { text: result.value || "", warnings: [] };
}

export async function extractDocxDocumentHtml(buffer: Buffer): Promise<{ html?: string; text?: string }> {
  try {
    const mammoth = await import("mammoth");
    const result = await mammoth.convertToHtml({ buffer });
    return {
      html: result.value || undefined,
      text: result.value ? result.value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : undefined
    };
  } catch {
    return {};
  }
}

function stripXmlToReadableText(xml: string) {
  return decodeBasicHtmlEntities(
    xml
      .replace(/<a:br\s*\/>/gi, "\n")
      .replace(/<\/(?:a:p|a:t|text:p|text:h|text:span)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/\n{2,}/g, "\n")
  ).trim();
}

function extractPptxTitle(slideXml: string): string {
  const shapeBlocks = slideXml.match(/<p:sp\b[\s\S]*?<\/p:sp>/gi) ?? [];
  for (const sp of shapeBlocks) {
    if (/<p:ph[^>]*type="(?:ctrTitle|title)"/i.test(sp)) {
      const text = normalizeWhitespace(stripXmlToReadableText(sp));
      if (text) return text;
    }
  }
  return "";
}

async function extractPresentationDocument(
  buffer: Buffer,
  fileName: string
): Promise<{ text: string; pageCount: number; pages: ExtractedPage[]; warnings: string[] }> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const isOdp = /\.odp$/i.test(fileName);

  if (isOdp) {
    const contentFile = zip.file("content.xml");
    if (!contentFile) return { text: "", pageCount: 0, pages: [], warnings: ["No slide content found in ODP file."] };
    const text = normalizeWhitespace(stripXmlToReadableText(await contentFile.async("text")));
    return {
      text,
      pageCount: text ? 1 : 0,
      pages: text ? [{ pageNumber: 1, text }] : [],
      warnings: []
    };
  }

  const allSlides = Object.values(zip.files)
    .filter((file) => !file.dir && /^ppt\/slides\/slide\d+\.xml$/i.test(file.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const warnings: string[] = [];
  if (allSlides.length > 80) {
    warnings.push(`Only the first 80 of ${allSlides.length} slides were extracted.`);
  }

  const slideFiles = allSlides.slice(0, 80);
  const pages: ExtractedPage[] = [];

  for (const [index, file] of slideFiles.entries()) {
    const slideNumMatch = file.name.match(/slide(\d+)\.xml$/i);
    const slideNumber = slideNumMatch ? Number(slideNumMatch[1]) : index + 1;
    const xml = await file.async("text");
    const title = extractPptxTitle(xml);
    const body = normalizeWhitespace(stripXmlToReadableText(xml));

    // Read speaker notes if present for this slide
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${slideNumber}.xml`);
    const notesText = notesFile
      ? normalizeWhitespace(stripXmlToReadableText(await notesFile.async("text")))
      : "";

    const parts: string[] = [];
    parts.push(title ? `Slide ${slideNumber}: ${title}` : `Slide ${slideNumber}`);
    if (body) parts.push(body);
    if (notesText) parts.push(`Speaker Notes: ${notesText}`);

    if (body || notesText) {
      pages.push({ pageNumber: slideNumber, text: parts.join("\n") });
    }
  }

  return {
    text: pages.map((p) => p.text).join("\n\n"),
    pageCount: allSlides.length,
    pages,
    warnings
  };
}

async function extractSpreadsheetDocument(buffer: Buffer, fileName: string): Promise<{
  text: string;
  pageCount: number;
  structuredData: Array<{ sheet: string; rows: number; columns: number }>;
  warnings: string[];
}> {
  const xlsx = await import("xlsx");
  const workbook = xlsx.read(buffer, { type: "buffer", cellText: true, cellDates: true });
  const warnings: string[] = [];
  const structuredData: Array<{ sheet: string; rows: number; columns: number }> = [];

  if (workbook.SheetNames.length > 8) {
    warnings.push(`Only the first 8 of ${workbook.SheetNames.length} sheets were extracted.`);
  }

  const sheets = workbook.SheetNames.slice(0, 8)
    .map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const rows = xlsx.utils.sheet_to_json(sheet, {
        header: 1,
        blankrows: false,
        raw: false,
        defval: ""
      }) as Array<Array<string | number | boolean>>;

      if (rows.length > 120) {
        warnings.push(`Sheet "${sheetName}" clipped to first 120 of ${rows.length} rows.`);
      }

      const table = rowsToMarkdownTable(rows, 120);
      if (!table) return "";
      const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);
      structuredData.push({ sheet: sheetName, rows: rows.length, columns: colCount });
      return `Sheet: ${sheetName || fileName}\n${table}`;
    })
    .filter(Boolean);

  return {
    text: sheets.join("\n\n"),
    pageCount: workbook.SheetNames.length,
    structuredData,
    warnings
  };
}

async function recognizeImage(buffer: Buffer) {
  const { recognizeImageBuffer } = await import("@/lib/documents/ocr");
  return recognizeImageBuffer(buffer);
}

async function extractPdfDocument(buffer: Buffer): Promise<{
  text: string;
  pageCount: number;
  pages: ExtractedPage[];
  warnings: string[];
  partial: boolean;
}> {
  const pages: ExtractedPage[] = [];
  const warnings: string[] = [];
  let pageCount = 0;
  let parsedText = "";

  try {
    const pdfParseModule = await import("pdf-parse");
    const pdfParse =
      typeof pdfParseModule.default === "function"
        ? pdfParseModule.default
        : (pdfParseModule as { default?: typeof import("pdf-parse") }).default;
    if (!pdfParse) throw new Error("PDF parser is unavailable.");

    let currentPage = 0;
    const parsed = await pdfParse(buffer, {
      pagerender: async (pageData: { getTextContent: () => Promise<{ items: Array<{ str?: string; hasEOL?: boolean }> }> }) => {
        currentPage += 1;
        const content = await pageData.getTextContent();
        const pageStr = content.items
          .map((item) => (item.str ?? "") + (item.hasEOL ? "\n" : " "))
          .join("")
          .replace(/[ \t]+/g, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        if (pageStr) {
          pages.push({ pageNumber: currentPage, text: pageStr });
        }
        return pageStr ? `[Page ${currentPage}]\n${pageStr}\n\n` : "";
      }
    });

    pageCount = parsed.numpages || pages.length;
    parsedText = normalizeWhitespace(
      pages.length ? pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join("\n\n") : parsed.text || ""
    );
  } catch {
    parsedText = "";
  }

  let partial = false;
  if (!isReadableContent(parsedText)) {
    const { extractPdfDocumentByOcr } = await import("@/lib/documents/ocr");
    const ocrText = normalizeWhitespace(await extractPdfDocumentByOcr(buffer));
    if (isReadableContent(ocrText)) {
      parsedText = ocrText;
    } else {
      warnings.push(
        "This PDF appears to be scanned or image-only with no embedded text layer. Upload page screenshots (PNG/JPG) so ScholarMind's vision model can read them directly."
      );
      partial = pageCount > 0;
    }
  } else if (pageCount > 0 && pages.length < pageCount) {
    warnings.push(`Text extracted from ${pages.length} of ${pageCount} pages; remaining pages may be scanned images.`);
    partial = true;
  }

  return { text: parsedText, pageCount, pages, warnings, partial };
}

function unreadable(reason: string, warnings?: string[]): ExtractionResult {
  return {
    text: "",
    readable: false,
    warnings,
    rejectionReason: reason
  };
}

async function extractFromBuffer({
  buffer,
  fileName,
  fileType
}: {
  buffer: Buffer;
  fileName: string;
  fileType?: string;
}): Promise<ExtractionResult> {
  try {
    let text = "";
    let warnings: string[] = [];
    let pageCount: number | undefined;
    let pages: ExtractedPage[] | undefined;
    let structuredData: unknown;
    let partial = false;

    // IMPORTANT: Check CSV/TSV and spreadsheets BEFORE generic text/ mime check
    if (/\.(csv|tsv)$/i.test(fileName) || /text\/(csv|tab-separated-values)/i.test(fileType || "")) {
      const delimiter = /\.tsv$/i.test(fileName) || /tab-separated/i.test(fileType || "") ? "\t" : ",";
      text = parseCsvLike(decodeUtf8(buffer), delimiter);
      if (text) {
        pageCount = 1;
        warnings = [];
      }
    } else if (isSpreadsheetDocument(fileName, fileType)) {
      const sheetRes = await extractSpreadsheetDocument(buffer, fileName);
      text = sheetRes.text;
      pageCount = sheetRes.pageCount;
      structuredData = sheetRes.structuredData;
      warnings = sheetRes.warnings;
      partial = warnings.length > 0;
    } else if (isDocxDocument(fileName, fileType)) {
      const docxRes = await extractDocxDocument(buffer);
      text = docxRes.text;
      warnings = docxRes.warnings;
    } else if (isPresentationDocument(fileName, fileType)) {
      const pptxRes = await extractPresentationDocument(buffer, fileName);
      text = pptxRes.text;
      pageCount = pptxRes.pageCount;
      pages = pptxRes.pages;
      warnings = pptxRes.warnings;
      partial = warnings.length > 0;
    } else if (isPdfDocument(fileName, fileType)) {
      const pdfRes = await extractPdfDocument(buffer);
      text = pdfRes.text;
      pageCount = pdfRes.pageCount;
      pages = pdfRes.pages;
      warnings = pdfRes.warnings;
      partial = pdfRes.partial;
    } else if (isTextLikeDocument(fileName, fileType)) {
      text = await extractTextDocument(buffer, fileName);
    } else if (isImageDocument(fileName, fileType)) {
      text = await recognizeImage(buffer);
    } else if (isAudioDocument(fileName, fileType)) {
      return unreadable(
        "Audio transcription is not configured on this server yet. Upload lecture notes, a PDF, or a transcript to generate study tools.",
        ["Audio file stored safely, but automatic transcription is currently unavailable."]
      );
    } else {
      return unreadable(
        "This file type is not supported yet. Reupload it as PDF, image, text, Word, spreadsheet, or presentation slides."
      );
    }

    const cleaned = cleanStudySourceText(text);
    const { text: normalized, clipped } = clipText(cleaned);
    if (clipped) {
      partial = true;
      warnings.push("Large document was truncated to 64,000 characters for fast study generation.");
    }

    const isLightweightSource = isImageDocument(fileName, fileType) || isPdfDocument(fileName, fileType);
    if (!(isReadableContent(normalized) || (isLightweightSource && isLightweightReadableContent(normalized)))) {
      return unreadable(
        warnings[0] ||
        "This file was unreadable or did not contain enough extractable information. Reupload another copy.",
        warnings
      );
    }

    return {
      text: normalized,
      readable: true,
      partial,
      warnings,
      pageCount,
      pages,
      structuredData
    };
  } catch (error) {
    return unreadable(
      (error as Error).message ||
      "This file could not be read clearly enough. Reupload another copy."
    );
  }
}

export async function extractBufferContent({
  buffer,
  fileName,
  fileType
}: {
  buffer: Buffer;
  fileName: string;
  fileType?: string;
}): Promise<ExtractionResult> {
  if (!buffer || !buffer.length) {
    return unreadable("This file is empty. Reupload another copy.");
  }

  return extractFromBuffer({
    buffer,
    fileName: fileName || "upload",
    fileType
  });
}

export async function extractDocumentContent(file: File): Promise<ExtractionResult> {
  if (!file || typeof file.arrayBuffer !== "function") {
    return unreadable("This upload could not be processed. Reupload another copy.");
  }

  if (file.size <= 0) {
    return unreadable("This file is empty. Reupload another copy.");
  }

  const fileName = file.name || "upload";
  const fileType = file.type || "";
  const buffer = Buffer.from(await file.arrayBuffer());
  return extractFromBuffer({ buffer, fileName, fileType });
}
