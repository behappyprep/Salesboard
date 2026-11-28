#!/usr/bin/env node
// GoodWorld interface translation coverage audit (not news-story translations).
// Usage: node goodworld-preview/audit-ui-locales.mjs [--json]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const root = dirname(fileURLToPath(import.meta.url));
const reader = readFileSync(join(root, "i18n.js"), "utf8");
const account = readFileSync(join(root, "ui-translations.js"), "utf8");
const extras = readFileSync(join(root, "ui-additional-locales.js"), "utf8");

function extract(source, start, end, expression) {
 const startAt = source.indexOf(start);
 const endAt = source.indexOf(end, startAt + start.length);
 if (startAt < 0 || endAt < 0 || endAt <= startAt) {
  throw new Error("Unexpected translation file structure: " + start);
 }
 return vm.runInNewContext(source.slice(startAt, endAt) + "\n(" + expression + ")", Object.create(null), { timeout: 500 });
}

const { LANGS, BASE, DICT, PUBLISHED_LOCALE_CODES } =
 extract(reader, " const LANGS=", " let lang=", "{ LANGS, BASE, DICT, PUBLISHED_LOCALE_CODES }");
const { base, packs } =
 extract(account, " const base=", " const words={};", "{ base, packs }");

const env = { window: {} };
vm.runInNewContext(extras, env, { timeout: 500 });
for(const [code,pack] of Object.entries(env.window.GW_EXTRA_LOCALIZATIONS||{})){
  if(pack?.core) Object.assign(DICT[code]||(DICT[code]={}),pack.core);
  if(pack?.account) packs[code]=pack.account;
}
const coreKeys = Object.keys(BASE);
const totalCodes = LANGS.map(([code]) => code);
const statuses = totalCodes.map(code => {
 const translated = DICT[code] || {};
 const missingCore = code === "en" ? [] : coreKeys.filter(key =>
  typeof translated[key] !== "string" || !translated[key].trim()
 );
 const accountPack = packs[code];
 const missingAccount = code === "en" ? 0 :
  !Array.isArray(accountPack) ? base.length :
  Math.max(0, base.length - accountPack.filter(x => typeof x === "string" && x.trim()).length);
 const complete = code === "en" || (!missingCore.length && missingAccount === 0);
 if (code !== "en" && missingCore.length === 0) {
  for (const marker of ["%ASSET%", "%NETWORK%"]) {
   if (!translated.cryptoWarning?.includes(marker)) throw new Error(code + " missing donation marker " + marker);
  }
 }
 return { code, complete, missingCore: missingCore.length, missingAccount };
});

for (const code of PUBLISHED_LOCALE_CODES) {
 if (!statuses.some(row => row.code === code && row.complete)) {
  throw new Error("Published language path is missing verified UI strings: " + code);
 }
}

const report = {
 total: totalCodes.length,
 readerKeys: coreKeys.length,
 accountPhrases: base.length,
 completed: statuses.filter(row => row.complete).map(row => row.code),
 pending: statuses.filter(row => !row.complete),
 publishedPathLocales: Array.from(PUBLISHED_LOCALE_CODES)
};
if (process.argv.includes("--json")) {
 process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} else {
 console.log("GoodWorld reader UI: " + report.completed.length + "/" + report.total + " complete (including English)");
 console.log("Core strings per locale: " + report.readerKeys + "; account phrases: " + report.accountPhrases);
 console.log("Remaining locales: " + report.pending.map(row => row.code).join(", "));
}
