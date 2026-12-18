/**
 * Regression checks for the client-side upload queue.
 *
 * Loads the real `lib/studio/upload-queue.ts` and drives it with an injected
 * fetch — no network and no Supabase call. Covers the behaviours the queue
 * promises: per-file isolation, transient retry, honest post-upload stages,
 * same-name keys and cancellation.
 *
 * Run: npm run verify:upload-queue
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

async function loadTs(relPath) {
  const modulePath = path.resolve(root, relPath);
  try {
    return await import(pathToFileURL(modulePath).href);
  } catch {
    const { transform } = await import("typescript");
    const source = await readFile(modulePath, "utf8");
    const { outputText } = transform(source, {
      module: 99,
      target: 99,
      verbatimModuleSyntax: false
    });
    return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
  }
}

const { uploadFilesInQueue } = await loadTs("lib/studio/upload-queue.ts");

let failures = 0;
function check(label, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

/** A minimal File stand-in: the queue only reads `name`. */
function fakeFile(name, size = 1024) {
  return { name, size, lastModified: 0, type: "application/pdf" };
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body
  };
}

function makeFetch(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const key = String(url);
    calls.push({ url: key, method: init?.method || "GET" });
    const handler = routes[key] || routes[`${init?.method || "GET"} ${key}`];
    if (!handler) return jsonResponse(404, { error: `no route for ${key}` });
    return handler(calls.filter((c) => c.url === key).length, init);
  };
  return { fetchImpl, calls };
}

console.log("Upload queue: per-file upload then extraction");

{
  const { fetchImpl } = makeFetch({
    "/api/upload": (attempt) =>
      jsonResponse(200, {
        uploadedCount: 1,
        uploadedFiles: [{ id: "f-1", file_name: "notes.pdf", extraction_status: "pending" }],
        files: [{ id: "f-1", file_name: "notes.pdf", extraction_status: "pending" }],
        warnings: []
      }),
    "/api/files/f-1/extract": () => jsonResponse(200, { fileId: "f-1", status: "ready" })
  });

  const seen = [];
  const outcome = await uploadFilesInQueue({
    files: [fakeFile("notes.pdf")],
    sessionId: "s-1",
    fetchImpl,
    onItem: (key, patch) => seen.push({ key, ...patch })
  });

  check("one file completes", outcome.results.length === 1 && outcome.results[0].status === "completed");
  check("extraction was requested", seen.some((p) => p.status === "processing" && p.stage === "Extracting text"));
  check("final stage is Ready", seen[seen.length - 1].stage === "Ready");
  check("uploaded count is reported", outcome.uploadedCount === 1);
}

console.log("Upload queue: one bad file does not fail the batch");

{
  // concurrency 1 makes request order deterministic: the first upload is the
  // good file, the second is the rejected one.
  let uploadCalls = 0;
  const { fetchImpl } = makeFetch({
    "/api/upload": () => {
      uploadCalls += 1;
      if (uploadCalls === 2) {
        return jsonResponse(200, {
          uploadedCount: 0,
          uploadedFiles: [],
          files: [],
          rejectedFiles: [{ fileName: "bad.pdf", reason: "This PDF could not be read." }],
          warnings: []
        });
      }
      return jsonResponse(200, {
        uploadedCount: 1,
        uploadedFiles: [{ id: "f-good", file_name: "good.pdf", extraction_status: "ready" }],
        files: [{ id: "f-good", file_name: "good.pdf", extraction_status: "ready" }],
        warnings: []
      });
    }
  });

  const outcome = await uploadFilesInQueue({
    files: [fakeFile("good.pdf"), fakeFile("bad.pdf")],
    sessionId: "s-1",
    fetchImpl,
    concurrency: 1,
    onItem: () => {}
  });

  const good = outcome.results.find((r) => r.name === "good.pdf");
  const bad = outcome.results.find((r) => r.name === "bad.pdf");
  check("good file completed", good?.status === "completed");
  check("bad file is an error, not the batch", bad?.status === "error");
  check("rejected reason preserved", bad?.reason === "This PDF could not be read.");
}

console.log("Upload queue: transient failure is retried once");

{
  let uploadAttempts = 0;
  const { fetchImpl } = makeFetch({
    "/api/upload": () => {
      uploadAttempts += 1;
      if (uploadAttempts === 1) return jsonResponse(503, { error: "temporarily unavailable" });
      return jsonResponse(200, {
        uploadedCount: 1,
        uploadedFiles: [{ id: "f-r", file_name: "retry.pdf", extraction_status: "ready" }],
        files: [{ id: "f-r", file_name: "retry.pdf", extraction_status: "ready" }],
        warnings: []
      });
    }
  });

  const outcome = await uploadFilesInQueue({
    files: [fakeFile("retry.pdf")],
    sessionId: "s-1",
    fetchImpl,
    onItem: () => {}
  });

  check("failed 503 then succeeded", uploadAttempts === 2 && outcome.results[0]?.status === "completed");
}

console.log("Upload queue: extraction failure is 'needs attention', not a lost file");

{
  const { fetchImpl } = makeFetch({
    "/api/upload": () =>
      jsonResponse(200, {
        uploadedCount: 1,
        uploadedFiles: [{ id: "f-x", file_name: "scan.pdf", extraction_status: "pending" }],
        files: [{ id: "f-x", file_name: "scan.pdf", extraction_status: "pending" }],
        warnings: []
      }),
    "/api/files/f-x/extract": () =>
      jsonResponse(200, { fileId: "f-x", status: "failed", error: "The file uploaded, but its text could not be extracted." })
  });

  const seen = [];
  const outcome = await uploadFilesInQueue({
    files: [fakeFile("scan.pdf")],
    sessionId: "s-1",
    fetchImpl,
    onItem: (_key, patch) => seen.push(patch)
  });

  check("outcome is attention", outcome.results[0]?.status === "attention");
  check("file still counted as uploaded", outcome.uploadedCount === 1);
  check("stage says needs attention", seen[seen.length - 1].stage === "Needs attention");
}

console.log("Upload queue: same-name files keep distinct keys");

{
  const { fetchImpl } = makeFetch({
    "/api/upload": () =>
      jsonResponse(200, {
        uploadedCount: 1,
        uploadedFiles: [{ id: "f-1", file_name: "same.pdf", extraction_status: "ready" }],
        files: [{ id: "f-1", file_name: "same.pdf", extraction_status: "ready" }],
        warnings: []
      })
  });

  const keys = ["k-1", "k-2"];
  let index = 0;
  const seenKeys = new Set();
  const outcome = await uploadFilesInQueue({
    files: [fakeFile("same.pdf"), fakeFile("same.pdf")],
    sessionId: "s-1",
    fetchImpl,
    keyOf: () => keys[index++] ?? "k-x",
    onItem: (key) => seenKeys.add(key)
  });

  check("two results for two same-name files", outcome.results.length === 2);
  check("each result has its own key", new Set(outcome.results.map((r) => r.key)).size === 2);
  check("onItem saw the caller keys", seenKeys.has("k-1") && seenKeys.has("k-2"));
}

console.log("Upload queue: cancellation stops work");

{
  const controller = new AbortController();
  controller.abort();
  let called = false;
  const { fetchImpl } = makeFetch({
    "/api/upload": () => {
      called = true;
      return jsonResponse(200, { uploadedCount: 1, files: [], uploadedFiles: [], warnings: [] });
    }
  });

  const outcome = await uploadFilesInQueue({
    files: [fakeFile("stop.pdf")],
    sessionId: "s-1",
    fetchImpl,
    signal: controller.signal,
    onItem: () => {}
  });

  check("cancelled before upload starts", outcome.results[0]?.status === "cancelled" && called === false);
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}

console.log("\nAll upload queue checks passed.");
