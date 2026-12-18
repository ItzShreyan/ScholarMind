/**
 * Regression checks for Gmail plus-alias canonicalisation.
 *
 * Imports the real `lib/auth/email.ts` module — the same code the sign-up,
 * sign-in, recovery and resend forms call — by loading it through Node's
 * built-in TypeScript type stripping (Node 23.6+). If that is unavailable in
 * the current runtime, the module is transpiled with the project's installed
 * `typescript` package and imported from a data URL instead, so the script
 * works on older Node versions too.
 *
 * Run: npm run verify:email
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const modulePath = path.resolve(here, "..", "lib", "auth", "email.ts");

async function loadEmailModule() {
  try {
    return await import(pathToFileURL(modulePath).href);
  } catch {
    const { transform } = await import("typescript");
    const source = await readFile(modulePath, "utf8");
    const { outputText } = transform(source, {
      module: 99, // ESNext
      target: 99, // ESNext
      verbatimModuleSyntax: false
    });
    return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
  }
}

const emailModule = await loadEmailModule();
const { canonicalizeEmail, normalizeEmail, hasStrippablePlusTag, emailDomainLabel } = emailModule;

let failures = 0;

function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}\n       expected ${JSON.stringify(expected)}\n       received ${JSON.stringify(actual)}`);
  }
}

console.log("Gmail plus-alias canonicalisation");

check("averasmith+213123@gmail.com", canonicalizeEmail("averasmith+213123@gmail.com"), "averasmith@gmail.com");
check("alex+123@gmail.com", canonicalizeEmail("alex+123@gmail.com"), "alex@gmail.com");
check("alex+school@gmail.com", canonicalizeEmail("alex+school@gmail.com"), "alex@gmail.com");
check("alex+scholar-mind-2026@gmail.com", canonicalizeEmail("alex+scholar-mind-2026@gmail.com"), "alex@gmail.com");
check("multiple tags", canonicalizeEmail("alex+a+b@gmail.com"), "alex@gmail.com");
check("test+2026-study@gmail.com", canonicalizeEmail("test+2026-study@gmail.com"), "test@gmail.com");
check("googlemail", canonicalizeEmail("alex+123@googlemail.com"), "alex@googlemail.com");
check("uppercase + whitespace", canonicalizeEmail("  Alex+School@GMAIL.com "), "alex@gmail.com");

console.log("Preserved domains and shapes");

check("outlook plus preserved", canonicalizeEmail("student+school@outlook.com"), "student+school@outlook.com");
check("icloud plus preserved", canonicalizeEmail("student+notes@icloud.com"), "student+notes@icloud.com");
check("custom domain preserved", canonicalizeEmail("alex+uni@school.ac.uk"), "alex+uni@school.ac.uk");
check("gmail dot preserved", canonicalizeEmail("a.lex+tag@gmail.com"), "a.lex@gmail.com");
check("gmail without tag", canonicalizeEmail("alex@gmail.com"), "alex@gmail.com");
check("trailing plus not a tag", canonicalizeEmail("alex+@gmail.com"), "alex+@gmail.com");
check("empty local part", canonicalizeEmail("+tag@gmail.com"), "+tag@gmail.com");
check("not an email", canonicalizeEmail("  not-an-email "), "not-an-email");
check("empty string", canonicalizeEmail(""), "");
check("alias matches", normalizeEmail("alex+school@gmail.com"), canonicalizeEmail("alex+school@gmail.com"));

console.log("Helpers");

check("has tag true", hasStrippablePlusTag("alex+school@gmail.com"), true);
check("has tag false (plain)", hasStrippablePlusTag("alex@gmail.com"), false);
check("has tag false (outlook)", hasStrippablePlusTag("alex+school@outlook.com"), false);
check("domain label", emailDomainLabel("alex+school@Gmail.com"), "gmail.com");

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}

console.log("\nAll email canonicalisation checks passed.");
