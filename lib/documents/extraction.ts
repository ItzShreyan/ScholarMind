/**
 * Document extraction for files that are already stored.
 *
 * Uploading and extracting are two separate stages: the upload route only
 * validates, stores the bytes and registers the row (`extraction_status =
 * 'pending'`). This module turns that stored file into study text and records
 * the outcome (`ready` / `failed`), so a slow or failing parser can never
 * make a valid, safely-stored file look like a failed upload.
 *
 * Extraction is claimed with a conditional update, so the background run
 * scheduled by the upload request and the client's follow-up request can
 * never parse the same document twice.
 */

import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inferFileMimeType, isImageDocument } from "@/lib/documents/formats";
import { extractBufferContent } from "@/lib/documents/parser";

export type ExtractionStatus = "pending" | "processing" | "ready" | "partial" | "failed";

/** Text stored for image sources — vision providers read the original bytes. */
export const IMAGE_SOURCE_TEXT = "[Image source available for visual analysis.]";

/** Extraction runs inside a serverless request; keep it bounded. */
export const EXTRACTION_TIMEOUT_MS = 40_000;

const EXTRACTION_FAILED_MESSAGE =
  "The file uploaded, but its text could not be extracted. Try a clearer or smaller copy.";

const extractionColumns = "id, file_name, file_type, storage_path, extraction_status, extraction_error";

type ExtractionRow = {
  id: string;
  file_name: string;
  file_type: string | null;
  storage_path: string | null;
  extraction_status: ExtractionStatus | null;
  extraction_error: string | null;
};

export type ExtractionOutcome = {
  fileId: string;
  status: ExtractionStatus;
  error?: string;
  warnings?: string[];
  extracted_text?: string;
  page_count?: number;
};

/**
 * Does this error mean the extraction columns are not in the database yet?
 *
 * The upload path degrades to inline extraction in that case, so the feature
 * keeps working until `migration_file_extraction_status.sql` is applied.
 */
export function isMissingExtractionColumn(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return (
    /extraction_(status|error)/.test(message) &&
    /(does not exist|schema cache|unknown column|could not find)/i.test(message)
  );
}

function sanitizeExtractedText(text: string): string {
  // Null bytes break PostgreSQL text columns.
  return text.replace(/\u0000/g, "");
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("Document extraction timed out.")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

async function readExtractionRow(
  supabase: SupabaseClient,
  userId: string,
  fileId: string
): Promise<ExtractionRow | null> {
  const { data, error } = await supabase
    .from("study_files")
    .select(extractionColumns)
    .eq("id", fileId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as ExtractionRow | null) ?? null;
}

/** pending|failed → processing. Returns the claimed row, or null if another run owns it. */
async function claimFileExtraction(
  supabase: SupabaseClient,
  userId: string,
  fileId: string
): Promise<ExtractionRow | null> {
  const { data, error } = await supabase
    .from("study_files")
    .update({ extraction_status: "processing", extraction_error: null })
    .eq("id", fileId)
    .eq("user_id", userId)
    .in("extraction_status", ["pending", "failed"])
    .select(extractionColumns)
    .maybeSingle();
  if (error) throw error;
  return (data as ExtractionRow | null) ?? null;
}

async function extractRowText(
  supabase: SupabaseClient,
  row: ExtractionRow
): Promise<import("@/lib/documents/parser").ExtractionResult> {
  const mimeType = inferFileMimeType(row.file_name, row.file_type || undefined);

  if (isImageDocument(row.file_name, mimeType)) {
    // Images are analysed visually; they never need OCR to be usable.
    return { text: IMAGE_SOURCE_TEXT, readable: true };
  }

  if (!row.storage_path || row.storage_path.startsWith("inline://")) {
    return {
      text: "",
      readable: false,
      rejectionReason: "This source has no stored file to extract text from. Re-add it."
    };
  }

  const { data: blob, error } = await supabase.storage.from("study-files").download(row.storage_path);
  if (error || !blob) {
    throw new Error(error?.message || "Storage did not return the uploaded file.");
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  return extractBufferContent({ buffer, fileName: row.file_name, fileType: mimeType });
}

/**
 * Extract one stored file and record the result on its row.
 *
 * Idempotent: a file that is already `ready` (or being processed by another
 * run) is reported as-is rather than parsed again.
 */
export async function extractStoredFile({
  supabase,
  userId,
  fileId
}: {
  supabase: SupabaseClient;
  userId: string;
  fileId: string;
}): Promise<ExtractionOutcome> {
  const claimed = await claimFileExtraction(supabase, userId, fileId);
  if (!claimed) {
    const row = await readExtractionRow(supabase, userId, fileId);
    if (!row) return { fileId, status: "failed", error: "File not found." };
    return {
      fileId,
      status: row.extraction_status ?? "ready",
      error: row.extraction_error ?? undefined
    };
  }

  try {
    const result = await withTimeout(extractRowText(supabase, claimed), EXTRACTION_TIMEOUT_MS);

    if (result.readable && result.text.trim()) {
      const sanitizedText = sanitizeExtractedText(result.text);
      const nextStatus: ExtractionStatus = result.partial ? "partial" : "ready";
      const fullUpdate: Record<string, unknown> = {
        extracted_text: sanitizedText,
        extraction_status: nextStatus,
        extraction_error: null,
        extraction_warnings: result.warnings ?? [],
        page_count: typeof result.pageCount === "number" ? result.pageCount : null
      };
      let { error } = await supabase
        .from("study_files")
        .update(fullUpdate)
        .eq("id", fileId)
        .eq("user_id", userId);
      if (error && /column|constraint|check|schema cache/i.test(error.message)) {
        const fallbackRes = await supabase
          .from("study_files")
          .update({
            extracted_text: sanitizedText,
            extraction_status: "ready",
            extraction_error: null
          })
          .eq("id", fileId)
          .eq("user_id", userId);
        error = fallbackRes.error;
      }
      if (error) throw error;
      return {
        fileId,
        status: nextStatus,
        warnings: result.warnings,
        extracted_text: sanitizedText,
        page_count: result.pageCount
      };
    }

    const message = result.rejectionReason || EXTRACTION_FAILED_MESSAGE;
    await supabase
      .from("study_files")
      .update({ extraction_status: "failed", extraction_error: message.slice(0, 400) })
      .eq("id", fileId)
      .eq("user_id", userId);
    return { fileId, status: "failed", error: message };
  } catch (error) {
    console.error("study_file_extraction_failed", {
      userId,
      fileId,
      fileName: claimed.file_name,
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    await supabase
      .from("study_files")
      .update({ extraction_status: "failed", extraction_error: EXTRACTION_FAILED_MESSAGE })
      .eq("id", fileId)
      .eq("user_id", userId);
    return { fileId, status: "failed", error: EXTRACTION_FAILED_MESSAGE };
  }
}

/**
 * Extract a freshly uploaded file after the response has been sent.
 *
 * That way the text is prepared even if the student closes the tab or navigates
 * away mid-batch. The client also asks for extraction explicitly, to show the
 * stage promptly — the claim above makes the second run a no-op.
 */
export function scheduleFileExtraction({
  supabase,
  userId,
  fileId
}: {
  supabase: SupabaseClient;
  userId: string;
  fileId: string;
}): void {
  after(async () => {
    try {
      await extractStoredFile({ supabase, userId, fileId });
    } catch (error) {
      console.error("study_file_extraction_schedule_failed", {
        fileId,
        message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
      });
    }
  });
}
