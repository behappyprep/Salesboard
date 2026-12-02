// Crawlable topic hubs. No empty or thin category pages in the sitemap.
import fs from "node:fs/promises";
import path from "node:path";
import {localizedPath} from "./localized-seo.mjs";
import {hreflangCode} from "./seo-locales-extra.mjs";
const SITE="https://www.goodworld.news";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const TOPICS={"Medical Miracles":"medical-miracles","Animal Rescues":"animal-rescues","Human Kindness":"human-kindness","Nature Returns":"nature-returns","Happy Endings":"happy-endings","Breakthroughs for Good":"breakthroughs-for-good","Lucky Breaks":"lucky-breaks"};
const prefix=l=>l==="en"?"":"/"+l;
export const topicPath=(l,c)=>prefix(l)+"/categories/"+TOPICS[c]+"/";
const archivePath=l=>prefix(l)+"/stories/";
function alternates(paths){return paths.map(([l,p])=>'<link rel="alternate" hreflang="'+hreflangCode(l)+'" href="'+SITE+p+'">').join("")+(paths.some(([l])=>l==="en")?'<link rel="alternate" hreflang="x-default" href="'+SITE+paths.find(([l])=>l==="en")[1]+'">':"");}
export function navHtml(items){return items?.length?'<nav class="gw-topic-nav" aria-label="GoodWorld">'+items.map(x=>'<a href="'+esc(x.href)+'">'+esc(x.label)+'</a>').join("")+'</nav>':"";}
export async function buildTopics(out,stories,localized,opts){
 const {locales,categories,photoAttrs,feedLabels,illustrations}=opts;
 const languages=["en",...Object.keys(locales)];
 const entries=new Map(languages.map(l=>[l,l==="en"?stories.map(s=>({s,t:s})):localized.byLang.get(l)||[]]));
 const paths=[],nav={},stats={indexableCategories:0,generatedCategories:0,localizedArchives:0,indexableArchives:0};
 const label=(l,c)=>categories[l]?.[c]||c;
 const name=l=>l==="en"?"All stories":locales[l].label;
 const heading=l=>l==="en"?"Good news from around the world":locales[l].heading;
 const langsFor=(c)=>languages.filter(l=>entries.get(l).filter(x=>x.s.category===c).length>=2);
 const archiveLangs=languages.filter(l=>entries.get(l).length>=2);
 for(const l of languages){
  nav[l]=[];
  const items=entries.get(l),home=prefix(l)+"/";
  if(items.length||l==="en")nav[l].push({href:archivePath(l),label:name(l)});
  for(const [c] of Object.entries(TOPICS)){
   const list=items.filter(x=>x.s.category===c);
   if(list.length)nav[l].push({href:topicPath(l,c),label:label(l,c)});
  }
  async function writePage(p,title,list,indexable,alternatesList){
   const cards=list.map(({s,t})=>'<a class="archive-card" href="'+localizedPath(s.slug,l)+'">'+
    (s.image_url&&s.image_credit?'<img class="archive-thumb" '+photoAttrs(s.image_url,"thumb")+' alt="'+esc(s.image_alt_text)+'" lang="en" loading="lazy" decoding="async" referrerpolicy="no-referrer">'+
      (s.image_kind==="illustration"?'<span class="archive-photo-note">'+esc((illustrations[l]||"Editorial illustration")+(/^AI-generated /i.test(s.image_alt_text||"")?" · AI":""))+'</span>':s.image_kind==="representative"?'<span class="archive-photo-note">'+esc(feedLabels[l]?.representative||"Representative photo")+'</span>':""):"")+
    '<span class="category">'+esc(label(l,s.category))+'</span><strong>'+esc(t.title)+'</strong><time datetime="'+new Date(s.published_at).toISOString()+'">'+esc(new Intl.DateTimeFormat(l,{timeZone:"UTC",year:"numeric",month:"long",day:"numeric"}).format(new Date(s.published_at)))+'</time></a>').join("");
   const description=title+" · "+heading(l);
   const html='<!doctype html><html lang="'+l+'"'+(["ar","ur"].includes(l)?' dir="rtl"':'')+'><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="'+(indexable?"index,follow,max-image-preview:large":"noindex,follow")+'"><title>'+esc(title)+' | GoodWorld</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+SITE+p+'">'+(indexable?alternates(alternatesList):"")+'<link rel="icon" href="/favicon-globe.svg"><link rel="stylesheet" href="/article.css"><link rel="stylesheet" href="/analytics.css"><script src="/ui-status-locales.js" defer></script><script src="/analytics.js" defer></script></head><body><header class="site-head"><a class="brand" href="'+home+'">goodworld</a><a class="head-link" href="'+home+'">'+esc(heading(l))+'</a></header><main class="article-wrap"><h1 class="archive-title">'+esc(title)+'</h1>'+navHtml(nav[l])+'<section class="archive-grid">'+cards+'</section><p class="bottom-home"><a href="'+home+'">'+esc(heading(l))+'</a></p></main><footer class="site-footer">GoodWorld</footer></body></html>';
   const dir=path.join(out,p.slice(1));await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,"index.html"),html,"utf8");
   if(indexable)paths.push({path:p,lastmod:list[0]?.s.published_at?.slice(0,10)});
  }
  for(const c of Object.keys(TOPICS)){
   const list=items.filter(x=>x.s.category===c),indexable=list.length>=2;
   await writePage(topicPath(l,c),label(l,c),list,indexable,langsFor(c).map(k=>[k,topicPath(k,c)]));
   stats.generatedCategories++;if(indexable)stats.indexableCategories++;
  }
  if(l!=="en"){
   await writePage(archivePath(l),name(l),items,items.length>=2,archiveLangs.map(k=>[k,archivePath(k)]));
   stats.localizedArchives++;if(items.length>=2)stats.indexableArchives++;
  }
 }
 await fs.writeFile(path.join(out,"topic-navigation.js"),"window.GW_TOPIC_NAV="+JSON.stringify(nav)+";\n","utf8");
 console.log("GoodWorld category SEO: "+JSON.stringify(stats));
 return {paths,nav,stats,archiveLangs};
}
