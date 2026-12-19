/**
 * Host Panel security, announcement scheduling, and feature-flag checks.
 *
 * Run: npm run verify:host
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

const host = await loadTs("lib/host.ts");
// Load pure banner helpers without Next.js server/cache runtime
async function loadSiteSettingsHelpers() {
  const ts = await import("typescript");
  const mod = ts.default ?? ts;
  const source = await readFile(path.resolve(root, "lib/site-settings.ts"), "utf8");
  const stubbed = source
    .replace(/import \{ createClient \} from "@\/lib\/supabase\/server";\n/, "")
    .replace(/import \{ createClient as createSupabaseClient \} from "@supabase\/supabase-js";\n/, "")
    .replace(/import \{ unstable_cache \} from "next\/cache";\n/, "const unstable_cache = (fn) => fn;\n")
    .replace(/import \{[\s\S]*?\} from "@\/lib\/ai\/preview";\n/, "const defaultChatDailyLimit=60, defaultExamGeneratorWeeklyLimit=3, defaultExamPracticeWeeklyLimit=10, defaultFreePreviewDailyLimit=150, defaultFreePreviewHourlyLimit=30, defaultToolDailyLimit=40;\n")
    .replace(/import \{[\s\S]*?\} from "@\/lib\/ai\/tokens";\n/, "const DEFAULT_DAILY_ALLOWANCE=60000, DEFAULT_MONTHLY_ALLOWANCE=1000000, DEFAULT_GLOBAL_DAILY_BUDGET=600000, DEFAULT_GLOBAL_MONTHLY_BUDGET=15000000, DEFAULT_REQUESTS_PER_MINUTE=6;\n")
    .replace(/type AppSupabaseClient =[\s\S]*?;\n/, "type AppSupabaseClient = any;\n");
  const { outputText } = mod.transpileModule(stubbed, {
    compilerOptions: {
      module: mod.ModuleKind.ESNext,
      target: mod.ScriptTarget.ES2022,
      verbatimModuleSyntax: false
    }
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const settings = await loadSiteSettingsHelpers();

let failures = 0;
function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}\n       expected ${JSON.stringify(expected)}\n       received ${JSON.stringify(actual)}`);
  }
}

console.log("Host owner access checks");
check("owner email granted", host.isHostOwner(host.hostOwnerEmail), true);
check("owner email case-insensitive", host.isHostOwner(host.hostOwnerEmail.toUpperCase()), true);
check("student email denied", host.isHostOwner("student@school.example"), false);
check("empty email denied", host.isHostOwner(""), false);
check("null email denied", host.isHostOwner(null), false);
check("plus alias not automatically owner", host.isHostOwner("student+host@gmail.com"), false);

console.log("Banner schedule, expiry, revision & audience");
const now = Date.parse("2026-06-01T12:00:00.000Z");
const baseBanner = {
  ...settings.defaultSiteSettings,
  bannerEnabled: true,
  bannerText: "Scheduled maintenance tonight at 22:00 BST.",
  bannerType: "maintenance",
  bannerStartsAt: "2026-06-01T10:00:00.000Z",
  bannerEndsAt: "2026-06-01T20:00:00.000Z",
  bannerDismissible: true,
  bannerAudience: "all",
  bannerRevision: 3,
  featureFlags: { ...settings.defaultFeatureFlags }
};

check("default banner hidden", settings.activeBannerFromSettings(settings.defaultSiteSettings, now), null);
check("default banner text empty", settings.defaultSiteSettings.bannerText, "");
check("no $0 budget / 150 copy in defaults", /\$0|150/.test(settings.defaultSiteSettings.maintenanceMessage), false);
check("active banner returned during window", settings.activeBannerFromSettings(baseBanner, now)?.revision, 3);
check("future banner hidden before start", settings.activeBannerFromSettings({ ...baseBanner, bannerStartsAt: "2026-06-01T13:00:00.000Z" }, now), null);
check("expired banner hidden after end", settings.activeBannerFromSettings({ ...baseBanner, bannerEndsAt: "2026-06-01T11:00:00.000Z" }, now), null);
check("disabled flag hides banner", settings.activeBannerFromSettings({ ...baseBanner, featureFlags: { ...settings.defaultFeatureFlags, announcements: false } }, now), null);
check("empty text never displays", settings.activeBannerFromSettings({ ...baseBanner, bannerText: "   " }, now), null);
check("non-dismissible flag preserved", settings.activeBannerFromSettings({ ...baseBanner, bannerDismissible: false }, now)?.dismissible, false);

console.log("Feature flag normalization");
const normalized = settings.normalizeFeatureFlags({ webSearch: false, uploads: false, badKey: "yes" });
check("false flags preserved", normalized.webSearch === false && normalized.uploads === false, true);
check("omitted flags default true", normalized.aiChat === true && normalized.studyTools === true, true);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll host panel & banner checks passed.");
