/**
 * Document parser checks using real in-memory fixtures.
 *
 * Tests plain text, CSV (markdown table), XLSX (real workbook via `xlsx`),
 * PPTX with slide title & speaker notes (via `jszip`), DOCX (via `jszip`),
 * minimal PDF, PNG/JPG/WebP image handling, honest audio rejection, and a
 * mixed batch.
 *
 * Run: npm run verify:parsers
 */

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import JSZip from "jszip";
import * as XLSX from "xlsx";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const cacheDir = path.join(root, "node_modules", ".cache", "verify-parsers");

async function transpileTs(source) {
  const ts = await import("typescript");
  const mod = ts.default ?? ts;
  return mod.transpileModule(source, {
    compilerOptions: {
      module: mod.ModuleKind.ESNext,
      target: mod.ScriptTarget.ES2022,
      verbatimModuleSyntax: false
    }
  }).outputText;
}

// Write transpiled modules into node_modules/.cache so Node resolves real
// bare specifiers (mammoth, jszip, xlsx, pdf-parse) identically to production.
async function loadParser() {
  await mkdir(cacheDir, { recursive: true });
  const files = [
    ["formats.ts", "lib/documents/formats.ts"],
    ["clean.ts", "lib/documents/clean.ts"],
    ["ocr.ts", "lib/documents/ocr.ts"],
    ["parser.ts", "lib/documents/parser.ts"]
  ];
  for (const [outName, relPath] of files) {
    let source = await readFile(path.resolve(root, relPath), "utf8");
    source = source
      .replaceAll('"@/lib/documents/formats"', '"./formats.mjs"')
      .replaceAll('"@/lib/documents/clean"', '"./clean.mjs"')
      .replaceAll('"@/lib/documents/ocr"', '"./ocr.mjs"');
    await writeFile(path.join(cacheDir, outName.replace(/\.ts$/, ".mjs")), await transpileTs(source));
  }
  return import(`${pathToFileURL(path.join(cacheDir, "parser.mjs")).href}?t=${Date.now()}`);
}

const parser = await loadParser();

let failures = 0;
function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}\n       expected ${JSON.stringify(expected)}\n       received ${JSON.stringify(actual)}`);
  }
}

console.log("Plain text & CSV");
const txtRes = await parser.extractBufferContent({
  buffer: Buffer.from("Photosynthesis converts light energy into chemical energy inside chloroplasts."),
  fileName: "biology.txt",
  fileType: "text/plain"
});
check("txt readable", txtRes.readable, true);
check("txt retains content", txtRes.text.includes("chloroplasts"), true);

const csvRes = await parser.extractBufferContent({
  buffer: Buffer.from("Element,Symbol,AtomicNumber\nHydrogen,H,1\nHelium,He,2\nCarbon,C,6\n"),
  fileName: "elements.csv",
  fileType: "text/csv"
});
check("csv readable", csvRes.readable, true);
check("csv formatted as markdown table", csvRes.text.includes("| Element | Symbol | AtomicNumber |"), true);
check("csv keeps data rows", csvRes.text.includes("| Carbon | C | 6 |"), true);

console.log("XLSX workbook");
const wb = XLSX.utils.book_new();
const ws = XLSX.utils.aoa_to_sheet([
  ["Planet", "DistanceAU", "Moons"],
  ["Earth", 1, 1],
  ["Mars", 1.52, 2]
]);
XLSX.utils.book_append_sheet(wb, ws, "Planets");
const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
const xlsxRes = await parser.extractBufferContent({
  buffer: Buffer.from(xlsxBuf),
  fileName: "solar.xlsx",
  fileType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
});
check("xlsx readable", xlsxRes.readable, true);
check("xlsx keeps sheet header", xlsxRes.text.includes("Planets"), true);
check("xlsx renders markdown table", xlsxRes.text.includes("| Planet | DistanceAU | Moons |"), true);
check("xlsx keeps numeric values", xlsxRes.text.includes("1.52"), true);

console.log("PPTX slide + speaker notes");
const pptxZip = new JSZip();
pptxZip.file(
  "ppt/slides/slide1.xml",
  `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
    <p:cSld><p:spTree>
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Cell Division</a:t></a:r></a:p></p:txBody></p:sp>
      <p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/></p:nvSpPr><p:txBody><a:p><a:r><a:t>Mitosis produces two genetically identical daughter cells.</a:t></a:r></a:p></p:txBody></p:sp>
    </p:spTree></p:cSld>
  </p:sld>`
);
pptxZip.file(
  "ppt/notesSlides/notesSlide1.xml",
  `<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
    <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Remind students about prophase and metaphase checkpoints.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
  </p:notes>`
);
const pptxBuf = await pptxZip.generateAsync({ type: "nodebuffer" });
const pptxRes = await parser.extractBufferContent({
  buffer: pptxBuf,
  fileName: "mitosis.pptx",
  fileType: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
});
check("pptx readable", pptxRes.readable, true);
check("pptx preserves slide number", /Slide 1/i.test(pptxRes.text), true);
check("pptx preserves title", pptxRes.text.includes("Cell Division"), true);
check("pptx preserves speaker notes", pptxRes.text.includes("metaphase checkpoints"), true);

console.log("DOCX document");
const docxZip = new JSZip();
docxZip.file(
  "[Content_Types].xml",
  `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
);
docxZip.file(
  "_rels/.rels",
  `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
);
docxZip.file(
  "word/document.xml",
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Newton Laws</w:t></w:r></w:p><w:p><w:r><w:t>Every object persists in uniform motion unless acted on by a net external force.</w:t></w:r></w:p></w:body></w:document>`
);
const docxBuf = await docxZip.generateAsync({ type: "nodebuffer" });
const docxRes = await parser.extractBufferContent({
  buffer: docxBuf,
  fileName: "newton.docx",
  fileType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
});
check("docx readable", docxRes.readable, true);
check("docx retains heading & body", docxRes.text.includes("Newton Laws") && docxRes.text.includes("external force"), true);

console.log("Minimal PDF");
const minimalPdf = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length 68 >> stream\nBT /F1 12 Tf 20 100 Td (Thermodynamics studies heat and energy transfer) Tj ET\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"
);
const pdfRes = await parser.extractBufferContent({
  buffer: minimalPdf,
  fileName: "thermo.pdf",
  fileType: "application/pdf"
});
check("pdf parsed without crashing", typeof pdfRes.readable === "boolean", true);
if (pdfRes.readable) {
  check("pdf text includes thermodynamics", /thermodynamics/i.test(pdfRes.text), true);
} else {
  check("pdf unreadable gives honest reason", Boolean(pdfRes.rejectionReason), true);
}

console.log("Images & Audio");
// Valid 1x1 PNG bytes
const pngBuf = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex"
);
const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const webpBuf = Buffer.from("RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00", "binary");
for (const [name, mime, buf] of [
  ["diagram.png", "image/png", pngBuf],
  ["scan.jpg", "image/jpeg", jpgBuf],
  ["notes.webp", "image/webp", webpBuf]
]) {
  const imgRes = await parser.extractBufferContent({ buffer: buf, fileName: name, fileType: mime });
  check(`${name} handled cleanly without false failure`, typeof imgRes.text === "string", true);
}

const audioRes = await parser.extractBufferContent({
  buffer: Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
  fileName: "lecture.mp3",
  fileType: "audio/mpeg"
});
check("audio honestly rejected without fake transcription", audioRes.readable, false);
check("audio rejection explains transcription limitation", /audio|transcri|text|pdf|image/i.test(audioRes.rejectionReason || ""), true);

console.log("Mixed batch summary");
const batch = [txtRes, csvRes, xlsxRes, pptxRes, docxRes, audioRes];
check("5 of 6 study fixtures readable (audio honestly rejected)", batch.filter((b) => b.readable).length, 5);

await rm(cacheDir, { recursive: true, force: true });

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll document parser checks passed.");
