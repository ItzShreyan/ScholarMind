/**
 * Shared server-side source preparation service for Chat, Study Tools, and
 * durable background Generation Jobs.
 *
 * Guarantees that every AI request resolves the student's actual owned files
 * from Supabase (`study_files`), extracts any pending documents on demand,
 * loads image attachments for vision models, and reports honest extraction
 * statuses and warnings.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AIImageAttachment } from "@/types";
import { inferFileMimeType, isImageDocument, getFileExtension } from "@/lib/documents/formats";
import { extractStoredFile, IMAGE_SOURCE_TEXT } from "@/lib/documents/extraction";
import { buildStudyContext } from "@/lib/ai/source-context";
import { loadVisionAttachments } from "@/lib/ai/image-attachments";

export type PreparedStudySource = {
  fileId: string;
  fileName: string;
  mimeType: string;
  format: string;
  extractedText?: string;
  pageCount?: number;
  pages?: Array<{ pageNumber: number; text: string }>;
  structuredData?: unknown;
  imageAttachmentIds?: string[];
  extractionStatus: "ready" | "partial" | "failed" | "pending";
  warnings: string[];
};

type StudyFileDbRow = {
  id: string;
  file_name: string;
  file_type: string | null;
  storage_path: string | null;
  extracted_text: string | null;
  source_enabled: boolean | null;
  extraction_status?: string | null;
  extraction_error?: string | null;
  extraction_warnings?: string[] | null;
  page_count?: number | null;
};

export type PreparedStudioContext = {
  sources: PreparedStudySource[];
  contextText: string;
  imageAttachments: AIImageAttachment[];
  warnings: string[];
  readyCount: number;
  failedCount: number;
  totalCount: number;
};

export async function prepareStudioSources({
  supabase,
  userId,
  sessionId,
  query = "",
  includeImages = true,
  maxCharacters = 14000,
  maxChunks = 14
}: {
  supabase: SupabaseClient;
  userId: string;
  sessionId?: string | null;
  query?: string;
  includeImages?: boolean;
  maxCharacters?: number;
  maxChunks?: number;
}): Promise<PreparedStudioContext> {
  if (!sessionId) {
    return {
      sources: [],
      contextText: "",
      imageAttachments: [],
      warnings: [],
      readyCount: 0,
      failedCount: 0,
      totalCount: 0
    };
  }

  // Try selecting extended extraction columns first; fall back cleanly if
  // migration_final_upgrade.sql hasn't been applied yet.
  let queryRes = await supabase
    .from("study_files")
    .select(
      "id, file_name, file_type, storage_path, extracted_text, source_enabled, extraction_status, extraction_error, extraction_warnings, page_count"
    )
    .eq("user_id", userId)
    .eq("session_id", sessionId);

  if (queryRes.error && /column .* does not exist|schema cache/i.test(queryRes.error.message)) {
    queryRes = await supabase
      .from("study_files")
      .select("id, file_name, file_type, storage_path, extracted_text, source_enabled")
      .eq("user_id", userId)
      .eq("session_id", sessionId) as typeof queryRes;
  }

  const rows = ((queryRes.data ?? []) as StudyFileDbRow[]).filter(
    (row) => row.source_enabled !== false
  );

  if (!rows.length) {
    return {
      sources: [],
      contextText: "",
      imageAttachments: [],
      warnings: [],
      readyCount: 0,
      failedCount: 0,
      totalCount: 0
    };
  }

  const warnings: string[] = [];

  // Extract up to 3 pending non-image files on demand so freshly uploaded
  // documents are never empty when the student immediately generates a tool.
  const pending = rows
    .filter(
      (r) =>
        (r.extraction_status === "pending" || (!r.extraction_status && !r.extracted_text?.trim())) &&
        !isImageDocument(r.file_name, r.file_type || undefined)
    )
    .slice(0, 3);

  if (pending.length) {
    await Promise.all(
      pending.map(async (row) => {
        try {
          const outcome = await extractStoredFile({ supabase, userId, fileId: row.id });
          row.extraction_status = outcome.status;
          row.extraction_error = outcome.error ?? null;
          if (outcome.status === "ready" || outcome.status === "partial") {
            const refreshed = await supabase
              .from("study_files")
              .select("extracted_text")
              .eq("id", row.id)
              .eq("user_id", userId)
              .maybeSingle();
            if (refreshed.data?.extracted_text) {
              row.extracted_text = refreshed.data.extracted_text;
            }
          }
        } catch {
          // Keep existing status.
        }
      })
    );
  }

  const sources: PreparedStudySource[] = [];
  const textCandidates: Array<{ file_name: string; extracted_text: string }> = [];

  for (const row of rows) {
    const mimeType = inferFileMimeType(row.file_name, row.file_type || undefined);
    const format = getFileExtension(row.file_name) || mimeType;
    const isImg = isImageDocument(row.file_name, mimeType);
    const statusRaw = row.extraction_status;
    const status: PreparedStudySource["extractionStatus"] =
      statusRaw === "failed" || statusRaw === "partial" || statusRaw === "pending" || statusRaw === "ready"
        ? statusRaw
        : isImg || (row.extracted_text && row.extracted_text.trim().length > 0)
          ? "ready"
          : "failed";

    const fileWarnings: string[] = Array.isArray(row.extraction_warnings)
      ? [...row.extraction_warnings]
      : [];
    if (status === "failed" && row.extraction_error) {
      fileWarnings.push(row.extraction_error);
      warnings.push(`${row.file_name}: ${row.extraction_error}`);
    }

    const text = (row.extracted_text ?? "").trim();
    if (!isImg && text && text !== IMAGE_SOURCE_TEXT && status !== "failed") {
      textCandidates.push({ file_name: row.file_name, extracted_text: text });
    }

    sources.push({
      fileId: row.id,
      fileName: row.file_name,
      mimeType,
      format,
      extractedText: isImg ? undefined : text || undefined,
      pageCount: typeof row.page_count === "number" ? row.page_count : undefined,
      imageAttachmentIds: isImg ? [row.id] : undefined,
      extractionStatus: status,
      warnings: fileWarnings
    });
  }

  let imageAttachments: AIImageAttachment[] = [];
  if (includeImages && rows.some((r) => isImageDocument(r.file_name, r.file_type || undefined))) {
    const vision = await loadVisionAttachments(userId, sessionId, supabase);
    imageAttachments = vision.attachments;
    warnings.push(...vision.warnings);
  }

  const attachedImageNames = new Set(imageAttachments.map((img) => img.name));
  const inventoryItems = sources.map((s) => {
    if (s.imageAttachmentIds?.length) {
      return attachedImageNames.has(s.fileName)
        ? `${s.fileName} (image attached for visual analysis)`
        : `${s.fileName} (image stored, not attached to this model turn)`;
    }
    if (s.extractionStatus === "failed") {
      return `${s.fileName} (extraction failed${s.warnings[0] ? `: ${s.warnings[0]}` : ""})`;
    }
    if (s.extractionStatus === "pending") {
      return `${s.fileName} (extraction pending)`;
    }
    const pageNote = typeof s.pageCount === "number" && s.pageCount > 0 ? `, ${s.pageCount} pages` : "";
    return `${s.fileName} (${s.extractionStatus}${pageNote})`;
  });

  const inventoryHeader = inventoryItems.length
    ? `[Studio Sources: ${inventoryItems.join("; ")}]`
    : "";

  const extractedContext = textCandidates.length
    ? buildStudyContext(textCandidates, query, { maxCharacters, maxChunks })
    : "";

  const contextText = [inventoryHeader, extractedContext].filter(Boolean).join("\n\n");

  const readyCount = sources.filter(
    (s) => s.extractionStatus === "ready" || s.extractionStatus === "partial"
  ).length;
  const failedCount = sources.filter((s) => s.extractionStatus === "failed").length;

  return {
    sources,
    contextText,
    imageAttachments,
    warnings,
    readyCount,
    failedCount,
    totalCount: sources.length
  };
}
