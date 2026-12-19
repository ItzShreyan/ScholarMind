/**
 * Built-in browser safety checks: 18+ adult filtering (with medical/biology
 * educational allow cases) and SSRF protection.
 *
 * Run: npm run verify:browser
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

const adult = await loadTs("lib/sources/adult-filter.ts");
const ssrf = await loadTs("lib/security/ssrf-guard.ts");

let failures = 0;
function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}\n       expected ${JSON.stringify(expected)}\n       received ${JSON.stringify(actual)}`);
  }
}

console.log("Adult query filtering (blocks explicit)");
check("blocks porn", adult.isAdultQuery("free porn videos"), true);
check("blocks hentai", adult.isAdultQuery("hentai manga"), true);
check("blocks nsfw", adult.isAdultQuery("nsfw images"), true);
check("blocks xxx", adult.isAdultQuery("xxx movies"), true);
check("blocks camgirl", adult.isAdultQuery("live camgirl"), true);

console.log("Educational/medical allowlist (must NOT block)");
check("allows human reproduction", adult.isAdultQuery("human reproduction GCSE biology"), false);
check("allows breast cancer", adult.isAdultQuery("breast cancer pathology overview"), false);
check("allows sex-linked inheritance", adult.isAdultQuery("sex-linked inheritance punnett square"), false);
check("allows anatomy", adult.isAdultQuery("human anatomy muscular system"), false);
check("allows puberty", adult.isAdultQuery("puberty hormones endocrine system"), false);
check("allows meiosis & gametes", adult.isAdultQuery("meiosis gamete formation"), false);
check("allows normal history", adult.isAdultQuery("Battle of Hastings Sussex 1066"), false);

console.log("Adult URL & HTML meta filtering");
check("blocks .xxx TLD", adult.isAdultUrl("https://example.xxx/page"), true);
check("blocks .adult TLD", adult.isAdultUrl("https://site.adult/"), true);
check("blocks known adult domain", adult.isAdultUrl("https://www.pornhub.com/view_video.php"), true);
check("blocks subdomain of adult domain", adult.isAdultUrl("https://es.xvideos.com/"), true);
check("blocks explicit path token", adult.isAdultUrl("https://example.com/category/nsfw/post"), true);
check("allows Sussex university", adult.isAdultUrl("https://www.sussex.ac.uk/biology"), false);
check("allows NHS sexual health", adult.isAdultUrl("https://www.nhs.uk/conditions/contraception/"), false);
check("allows OpenStax anatomy", adult.isAdultUrl("https://openstax.org/books/anatomy-and-physiology-2e/"), false);
check("blocks RTA meta tag", adult.isAdultHtmlContent('<meta name="RATING" content="RTA-5042-1996-1400-1577-RTA" />'), true);
check("blocks rating=adult meta", adult.isAdultHtmlContent('<meta name="rating" content="adult">'), true);
check("allows normal educational HTML", adult.isAdultHtmlContent("<html><head><title>Mitosis Notes</title></head><body>Cells divide.</body></html>"), false);
check("isAdultResult filters adult snippet", adult.isAdultResult({ url: "https://example.com/a", title: "Free Porn", snippet: "Watch xxx" }), true);

console.log("SSRF guard checks");
for (const unsafe of [
  "http://localhost:3000/api",
  "http://127.0.0.1/admin",
  "http://169.254.169.254/latest/meta-data/",
  "http://10.0.0.1/internal",
  "http://192.168.1.1/",
  "http://[::1]:8080/",
  "file:///etc/passwd"
]) {
  let rejected = false;
  try {
    await ssrf.assertSafeUrl(unsafe);
  } catch {
    rejected = true;
  }
  check(`SSRF blocks ${unsafe}`, rejected, true);
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll browser safety & SSRF checks passed.");
