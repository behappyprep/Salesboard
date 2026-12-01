#!/usr/bin/env node
// GoodWorld localization audit. Technical completeness is not native-language approval.
// Usage: node goodworld-preview/audit-ui-locales.mjs [--json] [--strict]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const root = dirname(fileURLToPath(import.meta.url));
const file = name => readFileSync(join(root, name), "utf8");
const reader = file("i18n.js");
const account = file("ui-translations.js");
const extraText = file("ui-additional-locales.js");
const statusText = file("ui-status-locales.js");
const noticeSource = JSON.parse(file("ui-status-sources.json"));

function extract(src, start, end, expr) {
  const a = src.indexOf(start), b = src.indexOf(end, a + start.length);
  if (a < 0 || b <= a) throw new Error("Cannot extract translation dictionary from " + start);
  const scope = {window: {GW_EXTRA_LOCALIZATIONS:{}, GW_STATUS_LOCALIZATIONS:{}}};
  return vm.runInNewContext(src.slice(a, b) + "\n(" + expr + ")", scope, {timeout: 2000});
}
function packFromJs(src, name) {
  const context = {window:{}};
  vm.runInNewContext(src, context, {timeout: 2000});
  return context.window[name] || {};
}

const { LANGS, BASE, DICT, PUBLISHED_LOCALE_CODES } =
  extract(reader, " const LANGS=", " let lang=", "{ LANGS, BASE, DICT, PUBLISHED_LOCALE_CODES }");
const { base, packs } =
  extract(account, " const base=", " const words={};", "{ base, packs }");
const extras = packFromJs(extraText, "GW_EXTRA_LOCALIZATIONS");
const notices = packFromJs(statusText, "GW_STATUS_LOCALIZATIONS");
const readerKeys = Object.keys(BASE);
const expectedNotices = noticeSource.length;
const codes = LANGS.map(item=>item[0]);
const expectedInfo = 115;
const reports = codes.map((code, index)=>{
  if(code==="en")return {code, ui:"source", info:"source", quality:"original", missingCore:0, missingAccount:0, missingNotices:0, missingInfo:0};
  const dict = {...(DICT[code]||{}), ...(extras[code]?.core||{})};
  const missingCore = readerKeys.filter(key=>typeof dict[key]!=="string"||!dict[key].trim()).length;
  const authPack = extras[code]?.account||packs[code]||[];
  const missingAccount = Math.max(0,base.length-authPack.filter(s=>typeof s==="string"&&s.trim()).length);
  const statusPack = notices[code]||{};
  const missingNotices = noticeSource.filter(key=>typeof statusPack[key]!=="string"||!statusPack[key].trim()).length;
  const shard=String(Math.floor(index/8)+1).padStart(2,"0");
  const infoPack=JSON.parse(file("info-page-translations-"+shard+".json"))[code]||{};
  const missingInfo=Math.max(0,expectedInfo-Object.values(infoPack).filter(s=>typeof s==="string"&&s.trim()).length);
  const errors = [];
  if(!missingCore && (!dict.cryptoWarning?.includes("%ASSET%")||!dict.cryptoWarning?.includes("%NETWORK%")))
    errors.push("lost crypto payment placeholders");
  if(!missingAccount && !authPack.some(s=>/reset|link|ссыл|enllaç|lien|링크|リンク|رابط/i.test(s)))
    errors.push("unverified account reset terminology");
  const ui=missingCore||missingAccount||missingNotices?"incomplete":"complete";
  const info=missingInfo?"incomplete":"complete";
  return {code,ui,info,quality:"requires_native_editorial_review",missingCore,missingAccount,missingNotices,missingInfo,...(errors.length?{errors}:{})};
});
for(const code of PUBLISHED_LOCALE_CODES) {
  const row=reports.find(r=>r.code===code);
  if(!row||row.ui==="incomplete") throw new Error("Localized published path lacks UI: "+code);
}
const result={
  totalLanguages:reports.length,
  uiStringsPerLanguage:{reader:readerKeys.length,account:base.length,notices:expectedNotices},
  informationalPageStringsPerLanguage:expectedInfo,
  technicalUiComplete:reports.filter(r=>r.ui==="complete"||r.ui==="source").length,
  technicalInfoComplete:reports.filter(r=>r.info==="complete"||r.info==="source").length,
  incomplete:reports.filter(r=>r.ui==="incomplete"||r.info==="incomplete"),
  translationQuality:"Not certified: machine translations require editorial review",
  publishedPathLocales:Array.from(PUBLISHED_LOCALE_CODES)
};
if(process.argv.includes("--json"))console.log(JSON.stringify(result,null,2));
else {
  console.log("GoodWorld complete UI dictionaries: "+result.technicalUiComplete+"/"+result.totalLanguages);
  console.log("GoodWorld complete informational-page dictionaries: "+result.technicalInfoComplete+"/"+result.totalLanguages);
  console.log("Requires additional translation: "+result.incomplete.map(x=>x.code).join(", "));
  console.log("Quality: "+result.translationQuality);
}
if(reports.some(r=>r.errors?.length))process.exitCode=2;
if(process.argv.includes("--strict")&&result.incomplete.length)process.exitCode=1;
