/**
 * Client-side upload queue.
 *
 * The old path sent every selected file in one multipart request and painted
 * fake progress (10 → 40 → 80 → 100). If any single file was rejected or the
 * request timed out, the whole batch looked like a failure and there was no
 * way to see which file was the problem.
 *
 * This queue uploads one file per request with bounded concurrency, reports
 * real byte-level upload progress (via XHR where available), then shows the
 * genuine post-upload stages — extraction, ready, or needs attention. A
 * transient failure is retried once before that file is marked failed; other
 * files carry on.
 */

export type UploadItemStatus =
  | "pending"
  | "uploading"
  | "processing"
  | "completed"
  | "attention"
  | "error"
  | "cancelled";

export type UploadItemPatch = {
  status: UploadItemStatus;
  /** Real byte progress during the transfer; 100 once the server has stored it. */
  progress: number;
  /** Short, honest stage label: "Uploading", "Extracting text", "Ready"... */
  stage?: string;
  error?: string;
};

export type UploadFileResult = {
  /** The caller's item key (defaults to the file name). */
  key: string;
  name: string;
  status: "completed" | "attention" | "error" | "cancelled";
  reason?: string;
  file?: Record<string, unknown>;
};

export type UploadQueueOutcome = {
  uploadedCount: number;
  rejected: { fileName: string; reason: string }[];
  warnings: string[];
  files: unknown[];
  results: UploadFileResult[];
};

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

type StoredFileRecord = {
  id?: string;
  file_name?: string;
  extraction_status?: string;
  extraction_error?: string | null;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function abortError(): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException("The upload was cancelled.", "AbortError");
  }
  const error = new Error("The upload was cancelled.");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): boolean {
  return Boolean(error) && typeof error === "object" && (error as { name?: string }).name === "AbortError";
}

function fileNameInRejected(json: Record<string, unknown>, name: string): string | null {
  const rejected = Array.isArray(json.rejectedFiles) ? json.rejectedFiles : [];
  const match = rejected.find(
    (entry) => entry && typeof entry === "object" && (entry as { fileName?: string }).fileName === name
  ) as { reason?: string } | undefined;
  return match?.reason ?? null;
}

function findRecord(json: Record<string, unknown>, name: string): StoredFileRecord | null {
  const pools = [json.uploadedFiles, json.files];
  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    const match = (pool as StoredFileRecord[]).find((record) => record?.file_name === name);
    if (match) return match;
  }
  return null;
}

/**
 * Send one multipart request.
 *
 * Uses XHR when the browser has it so `upload.onprogress` gives the real byte
 * ratio; falls back to fetch (used by tests and any environment without XHR).
 */
async function sendForm({
  url,
  form,
  fetchImpl,
  onUploadProgress,
  signal
}: {
  url: string;
  form: FormData;
  fetchImpl?: FetchLike;
  onUploadProgress: (ratio: number) => void;
  signal?: AbortSignal;
}): Promise<{ status: number; body: string }> {
  const sender = fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);

  if (fetchImpl || typeof XMLHttpRequest === "undefined" || !sender) {
    if (!sender) throw new TypeError("No HTTP client is available in this environment.");
    const response = await sender(url, { method: "POST", body: form, signal });
    return { status: response.status, body: await response.text() };
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "text";

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onUploadProgress(event.loaded / event.total);
      }
    };

    const onAbort = () => xhr.abort();
    if (signal) {
      if (signal.aborted) {
        reject(abortError());
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }
    const cleanup = () => signal?.removeEventListener("abort", onAbort);

    xhr.onload = () => {
      cleanup();
      resolve({ status: xhr.status, body: xhr.responseText || "" });
    };
    xhr.onerror = () => {
      cleanup();
      reject(new TypeError("Network request failed"));
    };
    xhr.onabort = () => {
      cleanup();
      reject(abortError());
    };

    xhr.send(form);
  });
}

async function requestExtraction({
  fileId,
  fetchImpl,
  signal
}: {
  fileId: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<{ status: "ready" | "failed"; error?: string }> {
  const sender = fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
  if (!sender) return { status: "ready" };

  const response = await sender(`/api/files/${fileId}/extract`, { method: "POST", signal });
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(typeof json.error === "string" ? json.error : "The file is saved, but its text could not be extracted.");
  }
  const status = json.status === "failed" ? "failed" : "ready";
  return { status, error: typeof json.error === "string" ? json.error : undefined };
}

export async function uploadFilesInQueue({
  files,
  sessionId,
  uploadEndpoint = "/api/upload",
  concurrency = 2,
  maxRetries = 1,
  fetchImpl = undefined,
  signal,
  keyOf,
  onItem
}: {
  files: File[];
  sessionId: string;
  uploadEndpoint?: string;
  concurrency?: number;
  maxRetries?: number;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  /** Stable per-file key, so two files with the same name stay distinct. */
  keyOf?: (file: File) => string;
  onItem: (key: string, patch: UploadItemPatch) => void;
}): Promise<UploadQueueOutcome> {
  const rejected: { fileName: string; reason: string }[] = [];
  const warnings: string[] = [];
  const results: UploadFileResult[] = [];
  let uploadedCount = 0;
  let latestFiles: unknown[] = [];
  let cursor = 0;

  const uploadOne = async (file: File): Promise<void> => {
    const itemKey = keyOf ? keyOf(file) : file.name;
    onItem(itemKey, { status: "uploading", progress: 0, stage: "Uploading" });

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (signal?.aborted) {
        results.push({ key: itemKey, name: file.name, status: "cancelled", reason: "Cancelled." });
        onItem(itemKey, { status: "cancelled", progress: 0, stage: "Cancelled" });
        return;
      }

      const form = new FormData();
      form.append("files", file);
      form.append("sessionId", sessionId);

      let lastByteRatio = 0;
      try {
        const { status, body } = await sendForm({
          url: uploadEndpoint,
          form,
          fetchImpl,
          signal,
          onUploadProgress: (ratio) => {
            lastByteRatio = ratio;
            // Real bytes only — no invented percentages.
            onItem(itemKey, { status: "uploading", progress: Math.round(ratio * 100), stage: "Uploading" });
          }
        });

        void lastByteRatio;
        let json: Record<string, unknown> = {};
        try {
          json = body ? (JSON.parse(body) as Record<string, unknown>) : {};
        } catch {
          json = {};
        }

        const transient = status >= 500 || status === 429;
        if (transient && attempt < maxRetries) {
          await sleep(600 * (attempt + 1));
          onItem(itemKey, { status: "uploading", progress: 0, stage: "Retrying upload" });
          continue;
        }

        if (status < 200 || status >= 300) {
          const reason =
            fileNameInRejected(json, file.name) ||
            (typeof json.error === "string" ? json.error : `Upload failed (${status}).`);
          rejected.push({ fileName: file.name, reason });
          results.push({ key: itemKey, name: file.name, status: "error", reason });
          onItem(itemKey, { status: "error", progress: 100, stage: "Upload failed", error: reason });
          return;
        }

        const rejectedReason = fileNameInRejected(json, file.name);
        if (rejectedReason) {
          rejected.push({ fileName: file.name, reason: rejectedReason });
          results.push({ key: itemKey, name: file.name, status: "error", reason: rejectedReason });
          onItem(itemKey, { status: "error", progress: 100, stage: "Upload failed", error: rejectedReason });
          return;
        }

        // The bytes are stored — from here the file is safe.
        const jsonUploaded = typeof json.uploadedCount === "number" ? json.uploadedCount : 1;
        uploadedCount += jsonUploaded;
        if (Array.isArray(json.files)) latestFiles = json.files as unknown[];
        if (Array.isArray(json.warnings)) {
          for (const warning of json.warnings) {
            if (typeof warning === "string") warnings.push(warning);
          }
        }

        const record = findRecord(json, file.name);

        // Post-upload stage: turn the stored file into study text.
        const pendingExtraction =
          record && (record.extraction_status === "pending" || record.extraction_status === "processing");

        if (pendingExtraction && record?.id) {
          onItem(itemKey, { status: "processing", progress: 100, stage: "Extracting text" });
          try {
            const extraction = await requestExtraction({ fileId: record.id, fetchImpl, signal });
            if (extraction.status === "failed") {
              const reason =
                extraction.error ||
                "The file uploaded, but its text could not be extracted. Try a clearer or smaller copy.";
              results.push({ key: itemKey, name: file.name, status: "attention", reason, file: record });
              onItem(itemKey, { status: "attention", progress: 100, stage: "Needs attention", error: reason });
              return;
            }
          } catch (extractionError) {
            if (isAbortError(extractionError)) {
              results.push({ key: itemKey, name: file.name, status: "cancelled", reason: "Cancelled." });
              onItem(itemKey, { status: "cancelled", progress: 100, stage: "Cancelled" });
              return;
            }
            // The file is stored; only its text is missing. Say so honestly.
            const reason = "The file uploaded, but its text could not be prepared yet. Try it again in a moment.";
            results.push({ key: itemKey, name: file.name, status: "attention", reason, file: record });
            onItem(itemKey, { status: "attention", progress: 100, stage: "Needs attention", error: reason });
            return;
          }
        }

        results.push({ key: itemKey, name: file.name, status: "completed", file: record ?? undefined });
        onItem(itemKey, { status: "completed", progress: 100, stage: "Ready" });
        return;
      } catch (error) {
        if (isAbortError(error)) {
          results.push({ key: itemKey, name: file.name, status: "cancelled", reason: "Cancelled." });
          onItem(itemKey, { status: "cancelled", progress: 0, stage: "Cancelled" });
          return;
        }
        if (attempt < maxRetries) {
          await sleep(600 * (attempt + 1));
          onItem(itemKey, { status: "uploading", progress: 0, stage: "Retrying upload" });
          continue;
        }
        const reason = error instanceof Error ? error.message : "The upload did not complete.";
        rejected.push({ fileName: file.name, reason });
        results.push({ key: itemKey, name: file.name, status: "error", reason });
        onItem(itemKey, { status: "error", progress: 100, stage: "Upload failed", error: reason });
        return;
      }
    }
  };

  const worker = async () => {
    while (cursor < files.length) {
      const file = files[cursor++];
      await uploadOne(file);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, () => worker()));

  return { uploadedCount, rejected, warnings, files: latestFiles, results };
}
