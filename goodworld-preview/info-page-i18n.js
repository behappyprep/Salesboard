"use strict";
/* GoodWorld informational-page translations.
 * English original is always the fallback and legal reference.
 * Translation JSON includes machine-generated drafts and is not proof of native review. The reader loads only bundled, site-owned files.
 */
(function(){
 const fileVersion="gw-info-20261128-2";
 const selectors="input[placeholder],textarea[placeholder],[aria-label],[title]";
 const originals=[];
 const attributes=[];
 const ignoreParents=new Set(["SCRIPT","STYLE","CODE","NOSCRIPT","OPTION","SELECT","SVG"]);
 let activeTranslations=null,chosen=0,originalTitle="";
 const cache=new Map();
 function currentLang(){return window.GW_I18N?.getLang?.()||"en"}
 function extract(){
  const root=document.body;if(!root)return;
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){
   const node=walk.currentNode;
   if(!node.parentElement||node.parentElement.closest("script,style,code,noscript,svg,#gw-privacy-controls,#languageSelect"))continue;
   const original=(node.nodeValue||"").trim();
   if(!original||original==="goodworld"||original.length<2)continue;
   originals.push([node,node.nodeValue,original]);
  }
  for(const el of document.querySelectorAll(selectors)){
   if(el.closest("#gw-privacy-controls"))continue;
   for(const a of ["placeholder","aria-label","title"]){
    const original=el.getAttribute(a);
    if(!original||original.startsWith("http")||original.includes("@"))continue;
    attributes.push([el,a,original]);
   }
  }
 }
 function maps(lang){
  const all=window.GW_I18N?.LANGS||[];
  const index=all.findIndex(x=>x[0]===lang);
  if(index<0)return Promise.resolve({});
  const shard=String(Math.floor(index/8)+1).padStart(2,"0");
  if(cache.has(shard))return cache.get(shard);
  const url="/info-page-translations-"+shard+".json?v="+fileVersion;
  const promise=fetch(url,{cache:"no-cache"}).then(async r=>{
   if(!r.ok)throw Error("Page translation pack is unavailable");
   const parsed=await r.json();
   if(!parsed||typeof parsed!=="object")throw Error("Invalid page translations");
   return parsed;
  }).catch(()=>({}));
  cache.set(shard,promise);
  return promise;
 }
 function notice(status){
  let el=document.getElementById("gw-info-locale-notice");
  if(!el){
   el=document.createElement("p");el.id="gw-info-locale-notice";
   el.className="gw-info-locale-notice";el.setAttribute("role","note");
   const target=document.querySelector("main .eyebrow")||document.querySelector("main");
   target?.insertAdjacentElement("afterend",el);
  }
  if(!el)return;
  el.hidden=!status;
  if(status==="machine")el.textContent=window.GW_I18N?.t?.("machine")||"Automatically translated · Not editorially reviewed";
  else if(status==="missing")el.textContent="This information page is currently available in English. Translation is in preparation.";
 }
 function translate(lang,pack){
  for(const [node,raw,english] of originals){
   if(!node.isConnected)continue;
   const translated=lang==="en"?english:pack?.[english];
   const value=translated&&translated.trim()?translated:english;
   const leading=raw.match(/^\s*/)?.[0]||"",trailing=raw.match(/\s*$/)?.[0]||"";
   node.nodeValue=leading+value+trailing;
  }
  for(const [el,key,value] of attributes){
   if(el.isConnected)el.setAttribute(key,lang!=="en"&&pack?.[value]||value);
  }
  document.title=lang!=="en"&&pack?.[originalTitle]||originalTitle;
  activeTranslations=pack||null;
  if(lang==="en"){document.documentElement.lang="en";document.documentElement.dir="ltr";notice(null);}
  else if(pack){document.documentElement.lang=lang;document.documentElement.dir=window.GW_I18N?.direction?.()||"ltr";notice("machine");}
  else{document.documentElement.lang="en";document.documentElement.dir="ltr";notice("missing");}
 }
 async function refresh(){
  const ticket=++chosen,lang=currentLang();
  if(lang==="en"){translate("en",null);return}
  const data=await maps(lang);
  if(ticket!==chosen)return;
  translate(lang,data[lang]||null);
 }
 window.GW_INFO_PAGE_I18N={t(english){
  return activeTranslations?.[english]||english;
 },refresh};
 function init(){
  originalTitle=document.title;
  extract();refresh();
  window.addEventListener("goodworld:language-changed",refresh);
  window.addEventListener("goodworld:translations-loaded",refresh);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
