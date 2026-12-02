// Static language-specific editorial pages. Only complete, current, AI-postedited translations qualify.
import fs from "node:fs/promises";
import path from "node:path";
import {EXTRA_SEO,hreflangCode} from "./seo-locales-extra.mjs";
const SITE="https://www.goodworld.news";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fields=["title","summary","body"];
// Home, original source, translation disclosure, related news, photo treatment.
const labels={
 ru:["Все новости","Первоисточник","Перевод отредактирован с помощью ИИ. Сверяйте точные детали с первоисточником.","Другие хорошие новости","Изображение уменьшено и сжато для сайта; возможна обрезка."],
 uk:["Усі новини","Першоджерело","Переклад відредаговано за допомогою ШІ. Точні деталі звіряйте з першоджерелом.","Інші хороші новини","Зображення зменшено й стиснуто для сайту; можливе кадрування."],
 de:["Alle Nachrichten","Originalquelle","KI-gestützt redigierte Übersetzung. Genaue Angaben bitte anhand der Originalquelle prüfen.","Weitere gute Nachrichten","Bild für das Web verkleinert und komprimiert; ggf. zugeschnitten."],
 es:["Todas las noticias","Fuente original","Traducción revisada con ayuda de IA. Consulte la fuente original para verificar los detalles.","Más buenas noticias","Imagen reducida y comprimida para la web; puede estar recortada."],
 fr:["Toutes les actualités","Source originale","Traduction révisée avec l’aide de l’IA. Consultez la source originale pour vérifier les détails.","Autres bonnes nouvelles","Image redimensionnée et compressée pour le web, éventuellement recadrée."],
 pt:["Todas as notícias","Fonte original","Tradução revista com ajuda de IA. Confirme os detalhes na fonte original.","Mais boas notícias","Imagem redimensionada e comprimida para a web; pode estar recortada."],
 it:["Tutte le notizie","Fonte originale","Traduzione rivista con l’aiuto dell’IA. Verificare i dettagli nella fonte originale.","Altre buone notizie","Immagine ridimensionata e compressa per il web; eventualmente ritagliata."],
 pl:["Wszystkie wiadomości","Źródło oryginalne","Tłumaczenie zredagowane z pomocą AI. Szczegóły należy sprawdzać w źródle oryginalnym.","Więcej dobrych wiadomości","Zdjęcie zmniejszone i skompresowane na potrzeby strony; może być przycięte."],
 nl:["Alle nieuwsberichten","Oorspronkelijke bron","Vertaling geredigeerd met behulp van AI. Controleer details in de oorspronkelijke bron.","Meer goed nieuws","Afbeelding verkleind en gecomprimeerd voor het web; mogelijk bijgesneden."],
 ro:["Toate știrile","Sursa originală","Traducere revizuită cu ajutorul IA. Verificați detaliile în sursa originală.","Alte vești bune","Imagine redimensionată și comprimată pentru web; posibil decupată."],
 tr:["Tüm haberler","Orijinal kaynak","Yapay zekâ yardımıyla düzenlenen çeviri. Ayrıntıları orijinal kaynaktan doğrulayın.","Daha fazla iyi haber","Görsel web için küçültülüp sıkıştırılmıştır; kırpılmış olabilir."],
 ja:["すべてのニュース","原文の出典","AIを用いて編集した翻訳です。正確な情報は原文の出典をご確認ください。","その他の明るいニュース","ウェブ用に縮小・圧縮されています。トリミングされている場合があります。"],
 ko:["전체 뉴스","원문 출처","AI의 도움으로 편집한 번역입니다. 정확한 내용은 원문 출처에서 확인하세요.","더 많은 좋은 소식","웹용으로 축소 및 압축되었으며 일부 잘렸을 수 있습니다."],
 zh:["全部新闻","原始来源","译文经人工智能辅助编辑。准确细节请以原始来源为准。","更多好消息","图片已为网页缩小和压缩，可能经过裁剪。"],
 hi:["सभी समाचार","मूल स्रोत","अनुवाद का एआई की सहायता से संपादन किया गया है। सटीक विवरण के लिए मूल स्रोत देखें।","और अच्छी खबरें","वेब के लिए चित्र छोटा और संपीड़ित किया गया है; उसे काटा भी गया हो सकता है।"],
 ar:["جميع الأخبار","المصدر الأصلي","ترجمة محرّرة بمساعدة الذكاء الاصطناعي. يُرجى مراجعة المصدر الأصلي للتحقق من التفاصيل.","المزيد من الأخبار الجيدة","صُغّرت الصورة وضُغطت للويب وقد تكون مقتصة."],
 bn:["সব খবর","মূল উৎস","এআই-এর সহায়তায় অনুবাদটি সম্পাদনা করা হয়েছে। সঠিক তথ্যের জন্য মূল উৎস দেখুন।","আরও ভালো খবর","ওয়েবের জন্য ছবিটি ছোট ও সংকুচিত করা হয়েছে; কাটা হয়ে থাকতে পারে।"],
 id:["Semua berita","Sumber asli","Terjemahan disunting dengan bantuan AI. Periksa sumber asli untuk rincian yang tepat.","Kabar baik lainnya","Gambar diperkecil dan dikompresi untuk web; mungkin dipangkas."],
 ur:["تمام خبریں","اصل ماخذ","ترجمہ مصنوعی ذہانت کی مدد سے مرتب کیا گیا ہے۔ درست تفصیلات کے لیے اصل ماخذ دیکھیں۔","مزید اچھی خبریں","ویب کے لیے تصویر چھوٹی اور کمپریس کی گئی ہے؛ ممکن ہے اسے تراشا گیا ہو۔"]
};
// Labels for the existing engagement controls, in the page language.
const actions={
 ru:["Нравится","Отмечено","Поделиться","Ссылка скопирована"],uk:["Подобається","Вподобано","Поділитися","Посилання скопійовано"],de:["Gefällt mir","Gefällt mir bereits","Teilen","Link kopiert"],es:["Me gusta","Te gusta","Compartir","Enlace copiado"],fr:["J’aime","Aimé","Partager","Lien copié"],pt:["Gosto","Gostei","Partilhar","Ligação copiada"],it:["Mi piace","Ti piace","Condividi","Link copiato"],pl:["Lubię to","Polubiono","Udostępnij","Skopiowano link"],nl:["Vind ik leuk","Leuk gevonden","Delen","Link gekopieerd"],ro:["Îmi place","Apreciat","Distribuie","Link copiat"],tr:["Beğen","Beğenildi","Paylaş","Bağlantı kopyalandı"],ja:["いいね","いいね済み","共有","リンクをコピーしました"],ko:["좋아요","좋아요 표시됨","공유","링크 복사됨"],zh:["点赞","已点赞","分享","链接已复制"],hi:["पसंद करें","पसंद किया","साझा करें","लिंक कॉपी हुआ"],ar:["أعجبني","تم الإعجاب","مشاركة","تم نسخ الرابط"],bn:["পছন্দ","পছন্দ হয়েছে","শেয়ার","লিংক কপি হয়েছে"],id:["Suka","Disukai","Bagikan","Tautan disalin"],ur:["پسند کریں","پسند کیا گیا","شیئر کریں","لنک کاپی ہو گیا"]
};
for(const [lang,p] of Object.entries(EXTRA_SEO)){
 labels[lang]=[p.home,p.source,p.note,p.more,""];
 actions[lang]=[p.like,p.like,p.share,""];
}
function engagement(slug,lang){
 const [like,liked,share,copied]=actions[lang];
 return '<div class="reader-actions" data-story-slug="'+esc(slug)+'" data-like="'+esc(like)+'" data-liked="'+esc(liked)+'" data-share="'+esc(share)+'" data-copied="'+esc(copied)+'"><button class="reader-action" type="button" data-article-like aria-pressed="false"><span class="action-heart" aria-hidden="true">♡</span><span data-like-label>'+esc(like)+'</span><span class="reader-action-count" data-like-count></span></button><button class="reader-action" type="button" data-article-share>↗ '+esc(share)+'</button></div>';
}
export function localizedPath(slug,lang){return (lang==="en"?"":"/"+lang)+"/stories/"+encodeURIComponent(slug)+".html";}
export function translationEligible(s,t){
 if(!t||t.seo_source_unverified===true||!fields.every(f=>t.ai_postedited_fields?.includes(f)))return false;
 return fields.every(f=>typeof t[f]==="string"&&t[f].trim().length>=(f==="body"?100:10)&&t["original_"+f]===s[f]&&t[f].trim()!==s[f].trim());
}
export function alternates(slug,langs){
 return [...langs.map(l=>[l,localizedPath(slug,l)]),["x-default",localizedPath(slug,"en")]].map(([l,p])=>'<link rel="alternate" hreflang="'+esc(hreflangCode(l))+'" href="'+SITE+esc(p)+'">').join("");
}
function languageName(code,locale){try{return new Intl.DisplayNames([locale],{type:"language"}).of(code)||code}catch{return code}}
export function languageLinks(slug,langs,current){
 if(langs.length<=1)return "";
 return '<nav class="story-navigation" aria-label="Languages" lang="en"><div class="language-versions">'+langs.map(l=>'<a lang="'+l+'" hreflang="'+hreflangCode(l)+'" href="'+esc(localizedPath(slug,l))+'"'+(l===current?' aria-current="page"':'')+'>'+esc(languageName(l,l))+'</a>').join(" · ")+'</div></nav>';
}
export function renderLocalized(s,t,lang,langs,opts){
 const [home,source,note,more,crop]=labels[lang];
 const url=SITE+localizedPath(s.slug,lang),pub=new Date(s.published_at).toISOString();
 const category=opts.categories[lang]?.[s.category]||s.category;
 const topicSlug={"Medical Miracles":"medical-miracles","Animal Rescues":"animal-rescues","Human Kindness":"human-kindness","Nature Returns":"nature-returns","Happy Endings":"happy-endings","Breakthroughs for Good":"breakthroughs-for-good","Lucky Breaks":"lucky-breaks"}[s.category];
 const categoryMarkup=topicSlug?'<a href="/'+lang+'/categories/'+topicSlug+'/">'+esc(category)+'</a>':esc(category);
 const photo=!!(s.image_url&&s.image_credit&&s.image_credit_url&&s.image_alt_text);
 const illustration=s.image_kind==="illustration",representative=s.image_kind==="representative";
 const preview=photo&&!illustration?(opts.editorialPreview?.(s.image_url)||{url:s.image_url,width:null}):null;
 const label=illustration?(opts.illustrations[lang]+(/^AI-generated /i.test(s.image_alt_text)?" · AI":"")):representative?opts.feedLabels[lang].representative:"";
 const ld={"@context":"https://schema.org","@type":"NewsArticle",headline:t.title,description:t.summary,datePublished:pub,inLanguage:lang,isAccessibleForFree:true,isBasedOn:s.source_url,mainEntityOfPage:{"@type":"WebPage","@id":url},author:{"@type":"Organization",name:"GoodWorld Editorial",url:SITE+"/about.html"},publisher:{"@type":"Organization",name:"GoodWorld",url:SITE},citation:s.source_url,articleSection:category,...(preview?{image:[preview.url]}:{})};
 const body=t.body.trim().split(/\n\s*\n/).filter(Boolean).map(p=>"<p>"+esc(p)+"</p>").join("");
 const date=new Intl.DateTimeFormat(lang,{timeZone:"UTC",year:"numeric",month:"long",day:"numeric"}).format(new Date(pub));
 const related=opts.related.map(x=>'<a class="related-card" href="'+localizedPath(x.slug,lang)+'">'+esc(x.title)+'</a>').join("");
 return '<!doctype html><html lang="'+lang+'"'+(["ar","ur"].includes(lang)?' dir="rtl"':'')+'><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow,max-image-preview:large"><title>'+esc(t.title)+' | GoodWorld</title><meta name="description" content="'+esc(t.summary)+'"><link rel="canonical" href="'+esc(url)+'">'+alternates(s.slug,langs)+'<meta property="og:type" content="article"><meta property="og:site_name" content="GoodWorld"><meta property="og:title" content="'+esc(t.title)+'"><meta property="og:description" content="'+esc(t.summary)+'"><meta property="og:url" content="'+esc(url)+'">'+(preview?'<meta property="og:image" content="'+esc(preview.url)+'">'+(preview.width?'<meta property="og:image:width" content="'+preview.width+'">':'')+'<meta property="og:image:alt" content="'+esc(s.image_alt_text)+'"><meta name="twitter:card" content="summary_large_image">':'<meta name="twitter:card" content="summary">')+'<meta property="article:published_time" content="'+pub+'">'+'<link rel="icon" href="/favicon-globe.svg"><link rel="stylesheet" href="/article.css"><link rel="stylesheet" href="/article-actions.css?v=20261118-2"><link rel="stylesheet" href="/analytics.css"><script src="/ui-status-locales.js" defer></script><script src="/analytics.js?v=gw-localized-seo-20261202" defer></script><script type="application/ld+json">'+JSON.stringify(ld).replace(/</g,"\\u003c")+'</script></head><body><header class="site-head"><a class="brand" href="/'+lang+'/"><span>goodworld</span></a><a class="head-link" href="/'+lang+'/">'+esc(home)+'</a></header><main class="article-wrap"><p class="eyebrow">'+categoryMarkup+' · <time datetime="'+pub+'">'+esc(date)+'</time></p><article class="article"><h1>'+esc(t.title)+'</h1><p class="article-byline"><a href="/about.html" rel="author" lang="en">GoodWorld Editorial</a> · <a href="/editorial-policy.html" lang="en">Editorial policy</a> · <a href="/contact.html" lang="en">Corrections</a></p><p class="intro">'+esc(t.summary)+'</p>'+(photo?'<figure class="article-hero"><img '+opts.photoAttrs(s.image_url)+' alt="'+esc(s.image_alt_text)+'" lang="en" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer"><figcaption>'+esc(label)+(label?' · ':'')+'<a href="'+esc(s.image_credit_url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.image_credit)+'</a>'+(s.image_rights_url?' · <a href="'+esc(s.image_rights_url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.image_license)+'</a>':'')+(crop?' · '+esc(crop):' · <span lang="en">Resized/compressed for web where available; cropped to fit layout</span>')+'</figcaption></figure>':'')+'<div class="article-body">'+body+'</div>'+engagement(s.slug,lang)+'<div class="source-block"><p class="source-label">'+esc(source)+'</p><p>'+esc(s.source_name)+'</p><a href="'+esc(s.source_url)+'" target="_blank" rel="noopener noreferrer">'+esc(source)+' ↗</a><p>'+esc(note)+'</p></div></article><script src="/article-engagement.js?v=gw-localized-seo-20261202" defer></script>'+languageLinks(s.slug,langs,lang)+(related?'<nav class="story-navigation"><h2>'+esc(more)+'</h2><div class="related">'+related+'</div></nav>':'')+'<p class="bottom-home"><a href="/'+lang+'/">'+esc(home)+'</a></p></main><footer class="site-footer">GoodWorld · <a href="/'+lang+'/">'+esc(home)+'</a></footer></body></html>\n';
}
export async function buildLocalized(out,stories,opts){
 const bySlug=new Map(),byLang=new Map(),paths=[];
 for(const lang of Object.keys(labels)){
  let data;
  try{data=JSON.parse(await fs.readFile(path.join(out,"translations",lang+".json"),"utf8"))}catch(e){if(e.code==="ENOENT")continue;throw e}
  if(data.language!==lang||!data.stories)continue;
  const entries=[];
  for(const s of stories){
   const t=data.stories[s.id];if(!translationEligible(s,t))continue;
   entries.push({s,t});if(!bySlug.has(s.slug))bySlug.set(s.slug,["en"]);bySlug.get(s.slug).push(lang);
  }
  if(entries.length)byLang.set(lang,entries);
 }
 for(const [lang,entries] of byLang){
  const dir=path.join(out,lang,"stories");await fs.mkdir(dir,{recursive:true});
  for(const {s,t} of entries){
   const related=entries.filter(x=>x.s.slug!==s.slug).sort((a,b)=>Number(b.s.category===s.category)-Number(a.s.category===s.category)).slice(0,4).map(x=>({slug:x.s.slug,title:x.t.title}));
   const p=localizedPath(s.slug,lang);
   await fs.writeFile(path.join(out,p.slice(1)),renderLocalized(s,t,lang,bySlug.get(s.slug),{...opts,related}),"utf8");
   paths.push({path:p,lastmod:new Date(s.published_at).toISOString().slice(0,10)});
  }
 }
 const manifest=Object.fromEntries([...bySlug].map(([slug,langs])=>[slug,langs.filter(l=>l!=="en")]));
 // Clean only pages owned by this generator, never remove unrelated files.
 const manifestPath=path.join(out,"localized-article-manifest.json");
 let old={};
 try{old=JSON.parse(await fs.readFile(manifestPath,"utf8"))}catch(e){if(e.code!=="ENOENT")throw e}
 for(const [slug,langs] of Object.entries(old)){
  if(!/^[a-z0-9-]{5,120}$/.test(slug)||!Array.isArray(langs))continue;
  for(const l of langs)if(Object.hasOwn(labels,l)&&!manifest[slug]?.includes(l)){
   try{await fs.unlink(path.join(out,l,"stories",slug+".html"))}catch(e){if(e.code!=="ENOENT")throw e}
  }
 }
 await fs.writeFile(manifestPath,JSON.stringify(manifest),"utf8");
 await fs.writeFile(path.join(out,"localized-article-manifest.js"),"window.GW_LOCALIZED_ARTICLES="+JSON.stringify(manifest)+";\n","utf8");
 console.log("GoodWorld multilingual SEO: "+JSON.stringify({pages:paths.length,byLanguage:Object.fromEntries([...byLang].map(([l,entries])=>[l,entries.length]))}));
 return {bySlug,byLang,paths};
}
