/**
 * Regression checks for Gmail plus-alias canonicalisation and preserve allowlist.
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
      module: 99,
      target: 99,
      verbatimModuleSyntax: false
    });
    return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
  }
}

const emailModule = await loadEmailModule();
const {
  canonicalizeEmail,
  displayAuthEmail,
  normalizeEmail,
  hasStrippablePlusTag,
  isPreservedGmailAlias,
  emailDomainLabel
} = emailModule;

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
check("alexsmith+123@gmail.com", canonicalizeEmail("alexsmith+123@gmail.com"), "alexsmith@gmail.com");
check("alexsmith@gmail.com", canonicalizeEmail("alexsmith@gmail.com"), "alexsmith@gmail.com");
check("alexsmith+school@gmail.com", canonicalizeEmail("alexsmith+school@gmail.com"), "alexsmith@gmail.com");
check("alexsmith+revision-2026@gmail.com", canonicalizeEmail("alexsmith+revision-2026@gmail.com"), "alexsmith@gmail.com");
check("multiple tags", canonicalizeEmail("alex+a+b@gmail.com"), "alex@gmail.com");
check("googlemail", canonicalizeEmail("alex+123@googlemail.com"), "alex@googlemail.com");
check("uppercase + whitespace", canonicalizeEmail("  Alex+School@GMAIL.com "), "alex@gmail.com");

console.log("Personal Gmail plus-address exception");
check(
  "shreyanmadi+41231289129@gmail.com preserved",
  canonicalizeEmail("shreyanmadi+41231289129@gmail.com"),
  "shreyanmadi+41231289129@gmail.com"
);
check(
  "displayAuthEmail preserves allowlisted alias",
  displayAuthEmail("  ShreyanMadi+41231289129@GMAIL.com "),
  "shreyanmadi+41231289129@gmail.com"
);
check(
  "repeated plus signs preserved for allowlisted base",
  canonicalizeEmail("shreyanmadi+a+b@gmail.com"),
  "shreyanmadi+a+b@gmail.com"
);
check(
  "custom override allowlist works",
  canonicalizeEmail("custom+tag@gmail.com", ["custom@gmail.com"]),
  "custom+tag@gmail.com"
);
check(
  "non-allowlisted stripped under custom override",
  canonicalizeEmail("other+tag@gmail.com", ["custom@gmail.com"]),
  "other@gmail.com"
);
check(
  "googlemail variant preserved for allowlisted gmail base",
  canonicalizeEmail("shreyanmadi+99@googlemail.com"),
  "shreyanmadi+99@googlemail.com"
);
check("hasStrippablePlusTag false for preserved", hasStrippablePlusTag("shreyanmadi+41231289129@gmail.com"), false);
check("isPreservedGmailAlias true for preserved", isPreservedGmailAlias("shreyanmadi+41231289129@gmail.com"), true);
check("isPreservedGmailAlias false for regular", isPreservedGmailAlias("alexsmith+123@gmail.com"), false);

console.log("Preserved domains and shapes");
check("student+revision@outlook.com", canonicalizeEmail("student+revision@outlook.com"), "student+revision@outlook.com");
check("student+revision@school.example", canonicalizeEmail("student+revision@school.example"), "student+revision@school.example");
check("icloud plus preserved", canonicalizeEmail("student+notes@icloud.com"), "student+notes@icloud.com");
check("gmail dot preserved", canonicalizeEmail("a.lex+tag@gmail.com"), "a.lex@gmail.com");
check("trailing plus not a tag", canonicalizeEmail("alex+@gmail.com"), "alex+@gmail.com");
check("empty local part", canonicalizeEmail("+tag@gmail.com"), "+tag@gmail.com");
check("not an email", canonicalizeEmail("  not-an-email "), "not-an-email");
check("empty string", canonicalizeEmail(""), "");
check("alias matches", normalizeEmail("alex+school@gmail.com"), canonicalizeEmail("alex+school@gmail.com"));
check("displayAuthEmail matches canonical for regular gmail", displayAuthEmail("alexsmith+123@gmail.com"), "alexsmith@gmail.com");

console.log("Helpers");
check("has tag true", hasStrippablePlusTag("alex+school@gmail.com"), true);
check("has tag false (plain)", hasStrippablePlusTag("alex@gmail.com"), false);
check("has tag false (outlook)", hasStrippablePlusTag("student+revision@outlook.com"), false);
check("domain label", emailDomainLabel("alex+school@Gmail.com"), "gmail.com");

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}

console.log("\nAll email canonicalisation checks passed.");
