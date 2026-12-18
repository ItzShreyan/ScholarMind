import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  extractStoredFile,
  isMissingExtractionColumn,
  type ExtractionStatus
} from "@/lib/documents/extraction";

export const runtime = "nodejs";
export const maxDuration = 60;

type Params = { params: Promise<{ fileId: string }> };

/**
 * Extract the text of a file that is already stored.
 *
 * The upload request stores the file and returns; this endpoint turns it into
 * study text and reports the outcome, so the client can show "Extracting text"
 * → "Ready" (or "Needs attention") as real stages. It is idempotent and safe to
 * retry: a file that is already ready, or owned by another run, is reported
 * as-is. The upload request also schedules the same work in the background, so
 * closing the browser mid-batch does not lose the extraction.
 */
export async function POST(_req: Request, { params }: Params) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to prepare your files." }, { status: 401 });

    const { fileId } = await params;

    const { data: file, error: readError } = await supabase
      .from("study_files")
      .select("id, extraction_status, extracted_text")
      .eq("id", fileId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (readError) {
      // Before the migration is applied there is no status column; files were
      // extracted inline by the upload route, so they are already ready.
      if (isMissingExtractionColumn(readError)) {
        return NextResponse.json({ fileId, status: "ready" as ExtractionStatus });
      }
      throw readError;
    }

    if (!file) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }

    const current = file as { extraction_status?: ExtractionStatus | null; extracted_text?: string | null };
    if (current.extraction_status === "ready" || (!current.extraction_status && current.extracted_text)) {
      return NextResponse.json({ fileId, status: "ready" as ExtractionStatus });
    }

    const outcome = await extractStoredFile({ supabase, userId: user.id, fileId });
    return NextResponse.json(outcome);
  } catch (error) {
    console.error("file_extract_route_failed", {
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown"
    });
    return NextResponse.json(
      { error: "The file is saved, but its text could not be extracted right now." },
      { status: 500 }
    );
  }
}
