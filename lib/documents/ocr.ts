function normalizeWhitespace(text: string) {
  return text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function recognizeImageBuffer(buffer: Buffer) {
  const tesseract = await import("tesseract.js");
  const createWorker =
    tesseract.createWorker ??
    (tesseract.default && typeof tesseract.default.createWorker === "function"
      ? tesseract.default.createWorker.bind(tesseract.default)
      : undefined);

  if (createWorker) {
    let workerError: unknown = null;
    const worker = await createWorker("eng", 1, {
      logger: () => undefined,
      errorHandler: (err: unknown) => {
        workerError = err;
      }
    });
    try {
      const result = await worker.recognize(buffer);
      if (workerError) {
        return "";
      }
      return normalizeWhitespace(result?.data?.text || "");
    } catch {
      return "";
    } finally {
      await worker.terminate().catch(() => undefined);
    }
  }

  return "";
}

export async function extractPdfDocumentByOcr(_buffer: Buffer, _pageLimit?: number) {
  // PDF OCR fallback requires a native canvas renderer (@napi-rs/canvas).
  // On serverless platforms this package is too large (50-80 MB native binary),
  // so the fallback is disabled. pdf-parse handles text extraction for normal PDFs.
  return "";
}
