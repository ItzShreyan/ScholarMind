/**
 * Regression checks for the studio/AI upgrade's pure logic.
 *
 * Loads the real TypeScript modules (no copies) using Node's TypeScript type
 * stripping or the installed `typescript` transpiler, mirroring
 * `verify-email-normalisation.mjs`. No network or paid provider is touched.
 *
 * Run: npm run verify:chat-upgrades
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

const errors = await loadTs("lib/ai/providers/error-class.ts");
const research = await loadTs("lib/ai/research-intent.ts");
const intent = await loadTs("lib/studio/intent.ts");
const composer = await loadTs("lib/studio/composer.ts");

let failures = 0;
function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}\n       expected ${JSON.stringify(expected)}\n       received ${JSON.stringify(actual)}`);
  }
}

console.log("Provider error classification");
check("400 → bad_request", errors.classifyProviderFailure({ status: 400, detail: "bad" }).failure, "bad_request");
check("401 → auth", errors.classifyProviderFailure({ status: 401, detail: "unauthorized" }).failure, "auth");
check("402 → credits", errors.classifyProviderFailure({ status: 402, detail: "out of credits" }).failure, "credits");
check("404 → not_found", errors.classifyProviderFailure({ status: 404, detail: "no endpoints found" }).failure, "not_found");
check("429 → rate_limit", errors.classifyProviderFailure({ status: 429, detail: "rate limited" }).failure, "rate_limit");
check("500 → server", errors.classifyProviderFailure({ status: 500, detail: "boom" }).failure, "server");
check("502 → server", errors.classifyProviderFailure({ status: 502, detail: "bad gateway" }).failure, "server");
check(
  "503 content screening → unavailable",
  errors.classifyProviderFailure({ status: 503, detail: "content safety screening is temporarily unavailable" }).failure,
  "unavailable"
);
check("timeout → timeout", errors.classifyProviderFailure({ detail: "request aborted", aborted: true }).failure, "timeout");
check("network → network", errors.classifyProviderFailure({ detail: "fetch failed", isNetwork: true }).failure, "network");
check("400 not retryable", errors.classifyProviderFailure({ status: 400, detail: "bad" }).retryable, false);
check("429 rotates key", errors.classifyProviderFailure({ status: 429, detail: "rate limited" }).rotateKey, true);
check("404 does not rotate key", errors.classifyProviderFailure({ status: 404, detail: "no endpoints found" }).rotateKey, false);
check("Retry-After seconds parsed", errors.parseRetryAfter("2"), 2000);
check("Retry-After capped", errors.parseRetryAfter("999"), 60000);
check("student message hides raw detail", /OpenRouter|429|401/.test(errors.studentFacingFailure("rate_limit").message), false);

console.log("Web research selectivity (Auto)");
const noSources = { hasSourceContext: false };
check("definition does not search", research.shouldResearchWeb("What is diffusion?", noSources), false);
check("latest change searches", research.shouldResearchWeb("Find the latest changes to the AQA Biology specification", noSources), true);
check("current prices searches", research.shouldResearchWeb("What are the current prices for the 2026 exam?", noSources), true);
check("greeting does not search", research.shouldResearchWeb("hey there, how are you doing today?", noSources), false);
const planAuto = research.planWebResearch("auto", "What is diffusion?", noSources);
check("auto plan off for definition", planAuto.search, false);
const planOn = research.planWebResearch("on", "What is diffusion?", noSources);
check("explicit on searches", planOn.search, true);
const planOff = research.planWebResearch("off", "Find the latest changes to the syllabus", noSources);
check("explicit off never searches", planOff.search, false);
const planDeep = research.planWebResearch("deep", "Compare CRISPR delivery methods", noSources);
check("deep is deep", planDeep.depth, "deep");

console.log("Natural-language tool intent");
check("recall cards → flashcards", intent.detectChatToolRequest("Turn the chapter into recall cards."), "flashcards");
check("test me → quiz", intent.detectChatToolRequest("Test me on everything in these notes."), "quiz");
check("GCSE exam paper → exam", intent.detectChatToolRequest("Make a paper that looks like a GCSE exam."), "exam");
check("knowledge check → quiz", intent.detectChatToolRequest("Give me a quick knowledge check."), "quiz");
check("revision notes → notes", intent.detectChatToolRequest("Convert this into detailed revision notes."), "notes");
check("difficult exam questions → hard_mode", intent.detectChatToolRequest("Create some difficult exam questions."), "hard_mode");
check("revision plan → study_plan", intent.detectChatToolRequest("Make a revision plan from this material."), "study_plan");
check("summarise → summary", intent.detectChatToolRequest("Summarise this document."), "summary");
check("'What are flashcards?' stays chat", intent.detectChatToolRequest("What are flashcards?"), null);
check("'Explain how exams are marked' stays chat", intent.detectChatToolRequest("Explain how exams are marked"), null);
check("'make notes' alone without cue-verb match? 'write notes' → notes", intent.detectChatToolRequest("Write notes for this chapter"), "notes");

console.log("Selected-text composer helpers");
const ctx = {
  text: "The mitochondria are the site of aerobic respiration in most eukaryotic cells.",
  sessionId: "s1",
  fileName: "Biology Notes.pdf",
  pageNumber: 4,
  surroundingText: "Cells contain organelles. The mitochondria are the site of aerobic respiration.",
  attachedAt: Date.now()
};
const block = composer.buildSelectedContextBlock(ctx);
check("context block includes selected text", block.includes("mitochondria are the site of aerobic respiration"), true);
check("context block includes source", block.includes("Biology Notes.pdf"), true);
check("context block includes page", block.includes("Page 4"), true);
check("source line format", composer.describeContextSource(ctx), "Biology Notes.pdf · Page 4");
check("clamp trims long text", composer.clampSelectedText("x".repeat(6000)).length <= 4001, true);
check("empty description when no source", composer.describeContextSource({}), "");

console.log("Structured AssistantResponseBlock validation");
const responseBlocks = await loadTs("lib/ai/response-blocks.ts");
const validChart = responseBlocks.parseValidatedJsonBlock(
  JSON.stringify({ title: "Scores", data: [{ label: "A", value: 10 }, { label: "B", value: 20 }] }),
  responseBlocks.chartBlockSchema
);
check("valid chart defaults kind to bar", validChart?.kind, "bar");
check("invalid chart rejected safely", responseBlocks.parseValidatedJsonBlock('{"data":[]}', responseBlocks.chartBlockSchema), null);
check("malformed JSON returns null", responseBlocks.parseValidatedJsonBlock("{bad json", responseBlocks.dataAnalysisBlockSchema), null);
const validData = responseBlocks.parseValidatedJsonBlock(
  JSON.stringify({
    summary: "Compare velocities",
    columns: ["Trial", "Speed"],
    rows: [["T1", 12], ["T2", 18]]
  }),
  responseBlocks.dataAnalysisBlockSchema
);
check("valid data analysis parses", validData?.columns.length, 2);
const validFile = responseBlocks.parseValidatedJsonBlock(
  JSON.stringify({ fileName: "notes.pdf", facts: ["Defines mitosis"] }),
  responseBlocks.fileAnalysisBlockSchema
);
check("valid file analysis defaults status ready", validFile?.status, "ready");
const validTool = responseBlocks.parseValidatedJsonBlock(
  JSON.stringify({ action: "flashcards", title: "Biology Cards" }),
  responseBlocks.toolResultBlockSchema
);
check("valid tool result defaults status completed", validTool?.status, "completed");
check("unknown block type rejected", responseBlocks.validateAssistantBlock({ type: "script", code: "alert(1)" }), null);

console.log("AI Chat response style preferences");
const chatSystem = await loadTs("lib/ai/prompts/chat-system.ts");
const learningModes = await loadTs("lib/ai/learning-modes.ts");
check("step_by_step normalizes to steps", learningModes.normalizeLearningMode("step_by_step"), "steps");
check("unknown learning mode falls back to explain", learningModes.normalizeLearningMode("nonsense"), "explain");
const sysPrompt = chatSystem.buildChatSystemPrompt("Sample source context", "", "", "", "");
check("system prompt teaches chart block", sysPrompt.includes("```chart"), true);
check("system prompt teaches data_analysis block", sysPrompt.includes("```data_analysis"), true);
check("system prompt teaches file_analysis block", sysPrompt.includes("```file_analysis"), true);

console.log("Follow-up chip prompts resolve to real tools");
check("Create flashcards chip → flashcards", intent.detectChatToolRequest("Create flashcards from my studio sources on this topic."), "flashcards");
check("Make a quiz chip → quiz", intent.detectChatToolRequest("Make a short quiz from these notes."), "quiz");
check("Save as notes chip → notes", intent.detectChatToolRequest("Turn this into structured revision notes."), "notes");
check("Summarise section chip → summary", intent.detectChatToolRequest("Summarise this topic into key points."), "summary");

if (typeof chatSystem.buildResponseStyleInstruction === "function") {
  const instr = chatSystem.buildResponseStyleInstruction({
    responseStyle: "concise",
    examplesLevel: "high",
    stepByStep: true,
    formatting: "structured"
  });
  check("style instruction reflects concise", /concise|brief|direct/i.test(instr), true);
  check("style instruction reflects examples", /example/i.test(instr), true);
  check("style instruction reflects step-by-step", /step/i.test(instr), true);
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll chat upgrade checks passed.");

console.log("\nAll chat upgrade checks passed.");
