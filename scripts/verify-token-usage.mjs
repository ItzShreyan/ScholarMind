/**
 * Token-based AI usage accounting checks.
 *
 * Tests estimation, reservation, concurrent race prevention, reconciliation
 * (verified vs estimated, failed/cancelled release), daily/monthly/global
 * exhaustion, summary breakdowns, and student-facing exhaustion payloads.
 *
 * Run: npm run verify:tokens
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

const tokens = await loadTs("lib/ai/tokens.ts");

let failures = 0;
function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}\n       expected ${JSON.stringify(expected)}\n       received ${JSON.stringify(actual)}`);
  }
}

console.log("Token estimation & tagging");
check("empty text estimates 0", tokens.estimateTokensFromText(""), 0);
check("40 chars estimates 10", tokens.estimateTokensFromText("a".repeat(40)), 10);
const estPayload = tokens.estimateUsagePayload("hello world", "some answer text");
check("estimated payload tagged honestly", estPayload.measurement, "estimated");
check("estimated total = input + output", estPayload.totalTokens, estPayload.inputTokens + estPayload.outputTokens);
const reqReserve = tokens.estimateRequestReservation({ promptText: "Explain mitosis", expectedOutputTokens: 800, imageCount: 1 });
check("image reservation includes vision buffer", reqReserve > 1400, true);

console.log("Reservation, reconciliation & concurrency");
tokens._resetMemoryTokenLedger();
const limits = {
  dailyAllowance: 1000,
  monthlyAllowance: 2500,
  globalDailyBudget: 1800,
  globalMonthlyBudget: 5000,
  requestsPerMinute: 10
};

const r1 = tokens.reserveTokensInMemory({
  userId: "user-a",
  requestType: "chat",
  feature: "chat",
  tier: "flash",
  reservedTokens: 600,
  ...limits
});
check("first reservation allowed", r1.allowed, true);
check("first reservation reason ok", r1.reason, "ok");

// Simulate concurrent attempt that would exceed daily allowance (600 + 600 > 1000)
const r2 = tokens.reserveTokensInMemory({
  userId: "user-a",
  requestType: "chat",
  feature: "chat",
  tier: "flash",
  reservedTokens: 600,
  ...limits
});
check("overlapping reservation exceeding daily blocked", r2.allowed, false);
check("reason is user_daily_exhausted", r2.reason, "user_daily_exhausted");

// Reconcile r1 with real verified provider usage smaller than reservation (unused released)
tokens.reconcileTokensInMemory({
  requestId: r1.requestId,
  status: "completed",
  inputTokens: 120,
  outputTokens: 180,
  totalTokens: 300,
  measurement: "verified",
  model: "test-flash",
  provider: "openrouter_v2",
  tier: "flash"
});

const r3 = tokens.reserveTokensInMemory({
  userId: "user-a",
  requestType: "tool",
  feature: "flashcards",
  tier: "study",
  reservedTokens: 650,
  ...limits
});
check("released reservation frees daily headroom", r3.allowed, true);

// Fail r3 — failed request must NOT charge user allowance
tokens.reconcileTokensInMemory({
  requestId: r3.requestId,
  status: "failed",
  errorClass: "provider_503"
});
const summaryAfterFail = tokens.getMemoryUsageSummary("user-a", limits.dailyAllowance, limits.monthlyAllowance);
check("failed request does not charge user", summaryAfterFail.usedToday, 300);
check("remainingToday accurate", summaryAfterFail.remainingToday, 700);
check("byType tracks chat", summaryAfterFail.byType.chat, 300);
check("recent records measurement", summaryAfterFail.recent[0]?.measurement, "verified");

// Cancelled request releases or records only conservative estimate
const rCancel = tokens.reserveTokensInMemory({
  userId: "user-a",
  requestType: "chat",
  feature: "chat",
  tier: "pro",
  reservedTokens: 400,
  ...limits
});
check("cancel test reservation allowed", rCancel.allowed, true);
tokens.reconcileTokensInMemory({
  requestId: rCancel.requestId,
  status: "cancelled",
  inputTokens: 50,
  outputTokens: 30,
  totalTokens: 80,
  measurement: "estimated"
});
check("cancelled records conservative estimate", tokens.getMemoryUsageSummary("user-a", limits.dailyAllowance, limits.monthlyAllowance).usedToday, 380);

// Global site budget enforcement across distinct users
const globalTestLimits = {
  dailyAllowance: 1000,
  monthlyAllowance: 2500,
  globalDailyBudget: 900,
  globalMonthlyBudget: 5000,
  requestsPerMinute: 10
};
const rOther = tokens.reserveTokensInMemory({
  userId: "user-b",
  requestType: "chat",
  feature: "chat",
  tier: "flash",
  reservedTokens: 600,
  ...globalTestLimits
});
check("second user blocked by global daily budget (380 + 600 > 900)", rOther.allowed, false);
check("reason is global_budget_exhausted", rOther.reason, "global_budget_exhausted");

// Monthly exhaustion
tokens._resetMemoryTokenLedger();
const monthlyLimits = {
  dailyAllowance: 2000,
  monthlyAllowance: 1000,
  globalDailyBudget: 5000,
  globalMonthlyBudget: 10000,
  requestsPerMinute: 10
};
const rm1 = tokens.reserveTokensInMemory({
  userId: "user-m",
  requestType: "tool",
  feature: "notes",
  tier: "study",
  reservedTokens: 700,
  ...monthlyLimits
});
tokens.reconcileTokensInMemory({
  requestId: rm1.requestId,
  status: "completed",
  inputTokens: 300,
  outputTokens: 400,
  totalTokens: 700,
  measurement: "verified"
});
const rm2 = tokens.reserveTokensInMemory({
  userId: "user-m",
  requestType: "tool",
  feature: "quiz",
  tier: "study",
  reservedTokens: 400,
  ...monthlyLimits
});
check("monthly limit blocks request", rm2.allowed, false);
check("reason is user_monthly_exhausted", rm2.reason, "user_monthly_exhausted");

// Per-minute rate limit
tokens._resetMemoryTokenLedger();
const rpmLimits = {
  dailyAllowance: 50_000,
  monthlyAllowance: 100_000,
  globalDailyBudget: 100_000,
  globalMonthlyBudget: 500_000,
  requestsPerMinute: 2
};
check("rpm 1 allowed", tokens.reserveTokensInMemory({ userId: "u-rpm", requestType: "chat", feature: "chat", tier: "flash", reservedTokens: 200, ...rpmLimits }).allowed, true);
check("rpm 2 allowed", tokens.reserveTokensInMemory({ userId: "u-rpm", requestType: "chat", feature: "chat", tier: "flash", reservedTokens: 200, ...rpmLimits }).allowed, true);
const rpm3 = tokens.reserveTokensInMemory({ userId: "u-rpm", requestType: "chat", feature: "chat", tier: "flash", reservedTokens: 200, ...rpmLimits });
check("rpm 3 blocked", rpm3.allowed, false);
check("rpm reason is rate_limit", rpm3.reason, "rate_limit");

// Exhaustion payload copy
const payload = tokens.formatTokenExhaustionResponse(rm2);
check("exhaustion payload code", payload.code, "user_monthly_exhausted");
check("exhaustion payload exposes clear headline", /free AI usage has run out/i.test(payload.error), true);
check("exhaustion payload hides 150 budget copy", /150|\$0/i.test(payload.error), false);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll token usage accounting checks passed.");
