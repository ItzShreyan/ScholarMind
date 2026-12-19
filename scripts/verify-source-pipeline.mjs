/**
 * Regression checks for the source-context chunking & retrieval pipeline.
 *
 * Ensures:
 *  - Single-document studios are NOT capped at 4 chunks (~2k chars)
 *  - Broad tool prompts ("Make flashcards from my uploaded PDF file") do NOT
 *    starve the document via stop-word false matches
 *  - Short provenance markers ([Page N], ## Slide N, # Heading) survive chunking
 *  - Multi-file studios prioritize relevant files for specific topic queries
 *
 * Run: npm run verify:sources
 */

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const cacheDir = path.join(root, "node_modules", ".cache", "verify-sources");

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

async function loadSourceContext() {
  await mkdir(cacheDir, { recursive: true });
  const cleanSrc = await readFile(path.resolve(root, "lib/documents/clean.ts"), "utf8");
  const ctxSrc = (await readFile(path.resolve(root, "lib/ai/source-context.ts"), "utf8")).replaceAll(
    '"@/lib/documents/clean"',
    '"./clean.mjs"'
  );
  await writeFile(path.join(cacheDir, "clean.mjs"), await transpileTs(cleanSrc));
  await writeFile(path.join(cacheDir, "source-context.mjs"), await transpileTs(ctxSrc));
  return import(`${pathToFileURL(path.join(cacheDir, "source-context.mjs")).href}?t=${Date.now()}`);
}

const sourceCtx = await loadSourceContext();

let failures = 0;
function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}\n       expected ${JSON.stringify(expected)}\n       received ${JSON.stringify(actual)}`);
  }
}

console.log("Single-file chunk budget & broad tool queries");
const longPdf = Array.from({ length: 12 }, (_, i) => {
  const num = i + 1;
  return `[Page ${num}]\n\nTopic ${num} discusses cellular biology process number ${num} including ATP synthesis, membrane transport, enzyme kinetics, and file references for lab ${num}. Detailed explanation continues so each paragraph holds realistic textbook substance for revision cards and exam preparation.`;
}).join("\n\n");

const broadResult = sourceCtx.buildStudyContext(
  [{ file_name: "Biology.pdf", extracted_text: longPdf }],
  "Make flashcards from my uploaded PDF file",
  { maxCharacters: 18000, maxChunks: 12 }
);
const chunkCount = (broadResult.match(/Source: Biology\.pdf/g) ?? []).length;
check("single-file studio receives > 4 chunks", chunkCount > 4, true);
check("single-file studio receives at least 10 of 12 chunks", chunkCount >= 10, true);
check("broad prompt does not drop later pages", broadResult.includes("[Page 10]"), true);

console.log("Structural provenance markers survive chunking");
const slidesDoc = [
  "## Slide 1: Mitosis",
  "Mitosis produces two genetically identical daughter cells used for growth and tissue repair in eukaryotes.",
  "## Slide 2: Meiosis",
  "Meiosis produces four genetically distinct haploid gametes for sexual reproduction and increases variation."
].join("\n\n");
const slideResult = sourceCtx.buildStudyContext(
  [{ file_name: "Cells.pptx", extracted_text: slidesDoc }],
  "Explain mitosis and meiosis",
  { maxCharacters: 6000, maxChunks: 8 }
);
check("Slide 1 marker preserved", slideResult.includes("## Slide 1: Mitosis"), true);
check("Slide 2 marker preserved", slideResult.includes("## Slide 2: Meiosis"), true);

console.log("Multi-file relevance prioritisation");
const multiFiles = [
  {
    file_name: "History.txt",
    extracted_text:
      "The Industrial Revolution began in Britain during the late eighteenth century with mechanised textile production, steam engines, coal mining, and urban railway networks transforming everyday labour."
  },
  {
    file_name: "Physics.txt",
    extracted_text:
      "Ohm's law relates electrical potential difference, current, and resistance through V equals I times R. Series circuits share the same current while parallel branches divide total current."
  },
  {
    file_name: "Chemistry.txt",
    extracted_text:
      "Exothermic reactions release thermal energy into the surroundings so the temperature rises. Combustion and neutralisation are classic laboratory examples with negative enthalpy change."
  }
];
const physOnly = sourceCtx.buildStudyContext(
  multiFiles,
  "Explain Ohm's law in series and parallel circuits",
  { maxCharacters: 4000, maxChunks: 4 }
);
check("specific topic puts Physics first", physOnly.startsWith("Source: Physics.txt"), true);

await rm(cacheDir, { recursive: true, force: true });

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll source pipeline checks passed.");
