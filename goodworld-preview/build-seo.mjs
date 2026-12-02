// GoodWorld SEO build: public, editorially verified pages only.
// Run from the repository root with: node goodworld-preview/build-seo.mjs
// Output writes only into goodworld-preview (the existing Render publish directory).
// The hourly automatic RSS feed stays separate: short auto-briefs are not SEO articles.
import fs from "node:fs/promises";
import path from "node:path";
import {buildPhotoVariants,photoAttrs,editorialPreview} from "./optimize-photos.mjs";
import {buildLocalized,localizedPath,alternates,languageLinks} from "./localized-seo.mjs";
import {EXTRA_SEO,hreflangCode} from "./seo-locales-extra.mjs";
import {buildTopics,navHtml,TOPICS,topicPath} from "./category-seo.mjs";
let localizedArticles=new Map(),topicNavigation={},archiveLangs=[];

const OUT=path.resolve(process.env.GOODWORLD_OUTPUT_DIR||"goodworld-preview");
const STORIES_DIR=path.join(OUT,"stories");
const SHARE_DIR=path.join(OUT,"news");
const SITE="https://www.goodworld.news";
const API="https://jdmpmrhyjitmjyjuhtds.supabase.co/rest/v1/goodworld_stories";
const PHOTO_API="https://jdmpmrhyjitmjyjuhtds.supabase.co/rest/v1/goodworld_story_images";
const PUBLIC_KEY=process.env.GOODWORLD_SUPABASE_PUBLIC_KEY||"sb_publishable_Mi4xc0jwt_MFKhjKWZ1Vpw_bG6VPp3_";
const PAGE_SIZE=500;
const ILLUSTRATION_LABELS={"en":"Editorial illustration","ru":"Редакционная иллюстрация","es":"Ilustración editorial","fr":"Illustration éditoriale","pt":"Ilustração editorial","zh":"编辑插图","hi":"संपादकीय चित्रण","ar":"رسم توضيحي تحريري","bn":"সম্পাদকীয় চিত্রণ","id":"Ilustrasi editorial","ur":"ادارتی تمثیل"};
const FEED_LABELS={"en":{"representative":"Representative photo","read":"Read story","source":"Source"},"ru":{"representative":"Иллюстративное фото","read":"Читать новость","source":"Источник"},"es":{"representative":"Foto ilustrativa","read":"Leer noticia","source":"Fuente"},"fr":{"representative":"Photo d’illustration","read":"Lire l’article","source":"Source"},"pt":{"representative":"Foto ilustrativa","read":"Ler notícia","source":"Fonte"},"zh":{"representative":"示意照片","read":"阅读全文","source":"来源"},"hi":{"representative":"प्रतीकात्मक तस्वीर","read":"पूरी खबर पढ़ें","source":"स्रोत"},"ar":{"representative":"صورة توضيحية","read":"اقرأ الخبر","source":"المصدر"},"bn":{"representative":"প্রতীকী ছবি","read":"খবর পড়ুন","source":"উৎস"},"id":{"representative":"Foto ilustrasi","read":"Baca berita","source":"Sumber"},"ur":{"representative":"علامتی تصویر","read":"خبر پڑھیں","source":"ماخذ"}};
const LOCALIZED={
 de:{"title":"Gute Nachrichten aus aller Welt | GoodWorld","description":"Geprüfte positive Nachrichten über Wissenschaft, Tiere, Natur und Mitmenschlichkeit.","heading":"Gute Nachrichten aus aller Welt","label":"Neueste Geschichten"},
 it:{"title":"Buone notizie dal mondo | GoodWorld","description":"Notizie positive verificate su scienza, animali, natura e solidarietà.","heading":"Buone notizie dal mondo","label":"Ultime storie"},
 pl:{"title":"Dobre wiadomości ze świata | GoodWorld","description":"Sprawdzone dobre wiadomości o nauce, zwierzętach, przyrodzie i życzliwości.","heading":"Dobre wiadomości ze świata","label":"Najnowsze historie"},
 nl:{"title":"Goed nieuws uit de wereld | GoodWorld","description":"Betrouwbaar positief nieuws over wetenschap, dieren, natuur en menselijke vriendelijkheid.","heading":"Goed nieuws uit de wereld","label":"Laatste verhalen"},
 uk:{"title":"Хороші новини з усього світу | GoodWorld","description":"Перевірені позитивні новини про науку, тварин, природу й добрі вчинки.","heading":"Хороші новини з усього світу","label":"Останні історії"},
 ro:{"title":"Vești bune din întreaga lume | GoodWorld","description":"Știri pozitive verificate despre știință, animale, natură și bunătate.","heading":"Vești bune din întreaga lume","label":"Cele mai noi povești"},
 tr:{"title":"Dünyadan iyi haberler | GoodWorld","description":"Bilim, hayvanlar, doğa ve iyilik hakkında doğrulanmış olumlu haberler.","heading":"Dünyadan iyi haberler","label":"En yeni hikâyeler"},
 ja:{"title":"世界の明るいニュース | GoodWorld","description":"科学、動物、自然、人々の親切について、出典を確認した明るいニュースをお届けします。","heading":"世界の明るいニュース","label":"最新の記事"},
 ko:{"title":"세계의 좋은 소식 | GoodWorld","description":"과학, 동물, 자연, 친절에 관한 출처가 확인된 긍정 뉴스를 전합니다.","heading":"세계의 좋은 소식","label":"최신 기사"},
 zh:{title:"好消息与积极新闻 | GoodWorld",description:"每日积极新闻：科学进步、动物救援、自然保护和真实的善意故事。",heading:"世界各地的好消息",label:"最新新闻"},
 hi:{title:"अच्छी खबरें और सकारात्मक समाचार | GoodWorld",description:"विज्ञान, प्रकृति, जानवरों और दया से जुड़ी प्रमाणित सकारात्मक खबरें।",heading:"दुनिया भर की अच्छी खबरें",label:"ताज़ा खबरें"},
 es:{title:"Buenas noticias de hoy | GoodWorld",description:"Buenas noticias verificadas sobre ciencia, animales, naturaleza y solidaridad.",heading:"Buenas noticias del mundo",label:"Últimas noticias"},
 ar:{title:"أخبار إيجابية من العالم | GoodWorld",description:"أخبار إيجابية موثوقة عن العلوم والطبيعة والحيوانات وأعمال الخير.",heading:"أخبار جيدة من أنحاء العالم",label:"آخر الأخبار"},
 fr:{title:"Bonnes nouvelles du monde | GoodWorld",description:"Des actualités positives et vérifiées sur la science, les animaux, la nature et la solidarité.",heading:"De bonnes nouvelles du monde",label:"Dernières actualités"},
 bn:{title:"বিশ্বের ভালো খবর | GoodWorld",description:"বিজ্ঞান, প্রাণী, প্রকৃতি ও মানবিকতার যাচাইকৃত ইতিবাচক সংবাদ।",heading:"সারা বিশ্বের ভালো খবর",label:"সর্বশেষ সংবাদ"},
 pt:{title:"Boas notícias do mundo | GoodWorld",description:"Notícias positivas e verificadas sobre ciência, natureza, animais e solidariedade.",heading:"Boas notícias do mundo",label:"Últimas notícias"},
 id:{title:"Berita baik dari dunia | GoodWorld",description:"Berita positif dan terverifikasi tentang sains, satwa, alam, dan kebaikan manusia.",heading:"Kabar baik dari seluruh dunia",label:"Berita terbaru"},
 ur:{title:"دنیا بھر کی اچھی خبریں | GoodWorld",description:"سائنس، فطرت، جانوروں اور انسانی مہربانی سے متعلق مصدقہ مثبت خبریں۔",heading:"دنیا بھر سے اچھی خبریں",label:"تازہ ترین خبریں"},
 ru:{title:"Хорошие новости со всего мира | GoodWorld",description:"Проверенные позитивные новости о науке, животных, природе и добрых поступках.",heading:"Хорошие новости со всего мира",label:"Последние новости"}
};
Object.assign(ILLUSTRATION_LABELS,{"de":"Redaktionelle Illustration","it":"Illustrazione editoriale","pl":"Ilustracja redakcyjna","nl":"Redactionele illustratie","uk":"Редакційна ілюстрація","ro":"Ilustrație editorială","tr":"Editoryal illüstrasyon","ja":"編集部によるイラスト","ko":"편집 삽화"});
Object.assign(FEED_LABELS,{"de":{"representative":"Symbolfoto","read":"Artikel lesen","source":"Quelle"},"it":{"representative":"Foto rappresentativa","read":"Leggi la storia","source":"Fonte"},"pl":{"representative":"Zdjęcie poglądowe","read":"Czytaj historię","source":"Źródło"},"nl":{"representative":"Representatieve foto","read":"Lees het verhaal","source":"Bron"},"uk":{"representative":"Ілюстративне фото","read":"Читати новину","source":"Джерело"},"ro":{"representative":"Fotografie reprezentativă","read":"Citește povestea","source":"Sursă"},"tr":{"representative":"Temsili fotoğraf","read":"Haberi oku","source":"Kaynak"},"ja":{"representative":"参考写真","read":"記事を読む","source":"出典"},"ko":{"representative":"참고 사진","read":"기사 읽기","source":"출처"}});
const CATEGORY_LABELS={
 "ru": {
  "Medical Miracles": "Медицинские достижения",
  "Animal Rescues": "Спасение животных",
  "Human Kindness": "Добрые поступки",
  "Nature Returns": "Природа восстанавливается",
  "Happy Endings": "Счастливые истории",
  "Breakthroughs for Good": "Изобретения во благо",
  "Lucky Breaks": "Невероятная удача",
  "Animals": "Животные",
  "Health": "Здоровье",
  "Science & Health": "Наука и здоровье",
  "Nature & Planet": "Природа и планета",
  "Other": "Разное"
 },
 "es": {
  "Medical Miracles": "Avances médicos",
  "Animal Rescues": "Rescate de animales",
  "Human Kindness": "Gestos de bondad",
  "Nature Returns": "La naturaleza renace",
  "Happy Endings": "Finales felices",
  "Breakthroughs for Good": "Innovaciones que ayudan",
  "Lucky Breaks": "Golpes de suerte",
  "Animals": "Animales",
  "Health": "Salud",
  "Science & Health": "Ciencia y salud",
  "Nature & Planet": "Naturaleza y planeta",
  "Other": "Otros"
 },
 "fr": {
  "Medical Miracles": "Avancées médicales",
  "Animal Rescues": "Sauvetages d’animaux",
  "Human Kindness": "Gestes de solidarité",
  "Nature Returns": "La nature renaît",
  "Happy Endings": "Heureux dénouements",
  "Breakthroughs for Good": "Innovations utiles",
  "Lucky Breaks": "Coups de chance",
  "Animals": "Animaux",
  "Health": "Santé",
  "Science & Health": "Sciences et santé",
  "Nature & Planet": "Nature et planète",
  "Other": "Autres"
 },
 "pt": {
  "Medical Miracles": "Avanços médicos",
  "Animal Rescues": "Resgate de animais",
  "Human Kindness": "Gestos de bondade",
  "Nature Returns": "Natureza em recuperação",
  "Happy Endings": "Finais felizes",
  "Breakthroughs for Good": "Inovações que ajudam",
  "Lucky Breaks": "Golpes de sorte",
  "Animals": "Animais",
  "Health": "Saúde",
  "Science & Health": "Ciência e saúde",
  "Nature & Planet": "Natureza e planeta",
  "Other": "Outros"
 },
 "zh": {
  "Medical Miracles": "医疗突破",
  "Animal Rescues": "动物救援",
  "Human Kindness": "人间温暖",
  "Nature Returns": "自然复苏",
  "Happy Endings": "圆满结局",
  "Breakthroughs for Good": "造福社会的创新",
  "Lucky Breaks": "幸运故事",
  "Animals": "动物",
  "Health": "健康",
  "Science & Health": "科学与健康",
  "Nature & Planet": "自然与地球",
  "Other": "其他"
 },
 "hi": {
  "Medical Miracles": "चिकित्सा उपलब्धियाँ",
  "Animal Rescues": "पशु बचाव",
  "Human Kindness": "इंसानियत",
  "Nature Returns": "प्रकृति की वापसी",
  "Happy Endings": "सुखद अंत",
  "Breakthroughs for Good": "जनहितकारी नवाचार",
  "Lucky Breaks": "अनपेक्षित खुशकिस्मती",
  "Animals": "जीव-जंतु",
  "Health": "स्वास्थ्य",
  "Science & Health": "विज्ञान और स्वास्थ्य",
  "Nature & Planet": "प्रकृति और पृथ्वी",
  "Other": "अन्य"
 },
 "ar": {
  "Medical Miracles": "إنجازات طبية",
  "Animal Rescues": "إنقاذ الحيوانات",
  "Human Kindness": "مواقف إنسانية",
  "Nature Returns": "تعافي الطبيعة",
  "Happy Endings": "نهايات سعيدة",
  "Breakthroughs for Good": "ابتكارات نافعة",
  "Lucky Breaks": "حظ سعيد",
  "Animals": "الحيوانات",
  "Health": "الصحة",
  "Science & Health": "العلوم والصحة",
  "Nature & Planet": "الطبيعة والكوكب",
  "Other": "أخرى"
 },
 "bn": {
  "Medical Miracles": "চিকিৎসায় সাফল্য",
  "Animal Rescues": "প্রাণী উদ্ধার",
  "Human Kindness": "মানবিকতা",
  "Nature Returns": "প্রকৃতির প্রত্যাবর্তন",
  "Happy Endings": "সুখের সমাপ্তি",
  "Breakthroughs for Good": "কল্যাণকর উদ্ভাবন",
  "Lucky Breaks": "সৌভাগ্য",
  "Animals": "প্রাণীজগৎ",
  "Health": "স্বাস্থ্য",
  "Science & Health": "বিজ্ঞান ও স্বাস্থ্য",
  "Nature & Planet": "প্রকৃতি ও পৃথিবী",
  "Other": "অন্যান্য"
 },
 "id": {
  "Medical Miracles": "Terobosan medis",
  "Animal Rescues": "Penyelamatan satwa",
  "Human Kindness": "Kebaikan sesama",
  "Nature Returns": "Alam pulih kembali",
  "Happy Endings": "Akhir yang bahagia",
  "Breakthroughs for Good": "Inovasi bermanfaat",
  "Lucky Breaks": "Keberuntungan",
  "Animals": "Satwa",
  "Health": "Kesehatan",
  "Science & Health": "Sains dan kesehatan",
  "Nature & Planet": "Alam dan bumi",
  "Other": "Lainnya"
 },
 "ur": {
  "Medical Miracles": "طبی کامیابیاں",
  "Animal Rescues": "جانوروں کا بچاؤ",
  "Human Kindness": "انسانیت",
  "Nature Returns": "فطرت کی بحالی",
  "Happy Endings": "خوشگوار انجام",
  "Breakthroughs for Good": "فائدہ مند ایجادات",
  "Lucky Breaks": "خوش قسمتی",
  "Animals": "جانور",
  "Health": "صحت",
  "Science & Health": "سائنس اور صحت",
  "Nature & Planet": "فطرت اور زمین",
  "Other": "دیگر"
 }
};
Object.assign(CATEGORY_LABELS,{"de":{"Medical Miracles":"Medizinische Fortschritte","Animal Rescues":"Tierrettungen","Human Kindness":"Menschlichkeit","Nature Returns":"Die Natur kehrt zurück","Happy Endings":"Glückliche Ausgänge","Breakthroughs for Good":"Innovationen für alle","Lucky Breaks":"Glücksfälle"},"it":{"Medical Miracles":"Progressi medici","Animal Rescues":"Salvataggio animali","Human Kindness":"Gesti di gentilezza","Nature Returns":"La natura rinasce","Happy Endings":"Lieto fine","Breakthroughs for Good":"Innovazioni per il bene","Lucky Breaks":"Colpi di fortuna"},"pl":{"Medical Miracles":"Osiągnięcia medycyny","Animal Rescues":"Ratowanie zwierząt","Human Kindness":"Ludzka życzliwość","Nature Returns":"Powrót natury","Happy Endings":"Szczęśliwe zakończenia","Breakthroughs for Good":"Przełomy dla dobra","Lucky Breaks":"Szczęśliwe trafy"},"nl":{"Medical Miracles":"Medische doorbraken","Animal Rescues":"Dierenreddingen","Human Kindness":"Menselijke vriendelijkheid","Nature Returns":"Natuur herstelt zich","Happy Endings":"Goede afloop","Breakthroughs for Good":"Innovaties voor iedereen","Lucky Breaks":"Gelukstreffers"},"uk":{"Medical Miracles":"Медичні досягнення","Animal Rescues":"Порятунок тварин","Human Kindness":"Добрі вчинки","Nature Returns":"Відновлення природи","Happy Endings":"Щасливі історії","Breakthroughs for Good":"Винаходи на благо","Lucky Breaks":"Несподівана удача"},"ro":{"Medical Miracles":"Progrese medicale","Animal Rescues":"Salvarea animalelor","Human Kindness":"Bunătate umană","Nature Returns":"Natura renaște","Happy Endings":"Finaluri fericite","Breakthroughs for Good":"Inovații pentru bine","Lucky Breaks":"Noroc neașteptat"},"tr":{"Medical Miracles":"Tıbbi başarılar","Animal Rescues":"Hayvan kurtarmaları","Human Kindness":"İnsan iyiliği","Nature Returns":"Doğa geri dönüyor","Happy Endings":"Mutlu sonlar","Breakthroughs for Good":"İyilik için yenilikler","Lucky Breaks":"Şanslı tesadüfler"},"ja":{"Medical Miracles":"医療の進歩","Animal Rescues":"動物の救助","Human Kindness":"人の優しさ","Nature Returns":"自然の回復","Happy Endings":"幸せな結末","Breakthroughs for Good":"社会を良くする発明","Lucky Breaks":"幸運な発見"},"ko":{"Medical Miracles":"의학의 진전","Animal Rescues":"동물 구조","Human Kindness":"사람들의 친절","Nature Returns":"자연의 회복","Happy Endings":"행복한 결말","Breakthroughs for Good":"세상을 위한 혁신","Lucky Breaks":"뜻밖의 행운"}});
for(const [lang,p] of Object.entries(EXTRA_SEO)){
 LOCALIZED[lang]={title:p.heading+" | GoodWorld",description:p.heading+" · "+Object.values(p.categories).join(", ")+".",heading:p.heading,label:p.home};
 CATEGORY_LABELS[lang]=p.categories;
 ILLUSTRATION_LABELS[lang]=p.illustration;
 FEED_LABELS[lang]={representative:p.representative,read:p.home,source:p.source};
}
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const iso=s=>new Date(s).toISOString();
const formatDate=s=>new Date(s).toLocaleDateString("en-US",{timeZone:"UTC",year:"numeric",month:"long",day:"numeric"});
const dateOnly=s=>iso(s).slice(0,10);
const slugOkay=s=>typeof s==="string" && /^[a-z0-9-]{5,120}$/.test(s);
function eligible(s){
  if(!s||s.status!=="published"||!slugOkay(s.slug)||s.slug.startsWith("auto-")||s.slug.startsWith("gov-"))return false;
  if(!s.title||s.title.trim().length<15||!s.summary||s.summary.trim().length<30)return false;
  if(!s.body||s.body.trim().length<200||!s.published_at||!Number.isFinite(Date.parse(s.published_at)))return false;
  if(!s.source_name||s.source_name.trim().length<3)return false;
  try{return new URL(s.source_url).protocol==="https:"}catch{return false}
}
function seoUrl(s){return SITE+"/stories/"+encodeURIComponent(s.slug)+".html"}
function articleHtml(s,other){
  const languages=localizedArticles.get(s.slug)||["en"];
  const url=seoUrl(s),pub=iso(s.published_at);
  const photo=!!(s.image_url&&s.image_credit&&s.image_credit_url&&s.image_alt_text);
  const socialPhoto=photo&&s.image_kind!=="illustration";
  const preview=socialPhoto?editorialPreview(s.image_url):null;
  const ld={
   "@context":"https://schema.org","@type":"NewsArticle",
   headline:s.title,description:s.summary,datePublished:pub,
   inLanguage:"en",isAccessibleForFree:true,isBasedOn:s.source_url,
   mainEntityOfPage:{"@type":"WebPage","@id":url},
   author:{"@type":"Organization",name:"GoodWorld Editorial",url:SITE+"/about.html"},
   publisher:{"@type":"Organization",name:"GoodWorld",url:SITE},
   citation:s.source_url,articleSection:s.category,
   isPartOf:{"@type":"WebSite",name:"GoodWorld",url:SITE},
   ...(preview?{image:[preview.url]}:{})
  };
  const safeLd=JSON.stringify(ld).replace(/</g,"\\u003c");
  const paragraphs=s.body.trim().split(/\n\s*\n/g).map(p=>"<p>"+esc(p)+"</p>").join("\n");
  const related=other.filter(x=>x.slug!==s.slug).sort((a,b)=>Number(b.category===s.category)-Number(a.category===s.category)).slice(0,4).map(x=>
    '<a class="related-card" href="/stories/'+encodeURIComponent(x.slug)+'.html">'+
    esc(x.title)+'<span>Read brief ↗</span></a>').join("");
  return '<!doctype html><html lang="en"><head>'+
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="theme-color" content="#FFFFFF"><meta name="robots" content="index,follow,max-image-preview:large">'+
    '<title>'+esc(s.title)+' | GoodWorld</title>'+
    '<meta name="description" content="'+esc(s.summary)+'">'+
    '<link rel="canonical" href="'+esc(url)+'">'+alternates(s.slug,languages)+
    '<meta property="og:type" content="article">'+
    '<meta property="og:site_name" content="GoodWorld">'+
    '<meta property="og:title" content="'+esc(s.title)+'">'+
    '<meta property="og:description" content="'+esc(s.summary)+'">'+
    '<meta property="og:url" content="'+esc(url)+'">'+
    '<meta property="article:published_time" content="'+esc(pub)+'">'+
    (preview?'<meta property="og:image" content="'+esc(preview.url)+'">'+
      (preview.width?'<meta property="og:image:width" content="'+preview.width+'">':'')+
      '<meta property="og:image:alt" content="'+esc(s.image_alt_text)+'">':'')+
    '<meta name="twitter:card" content="'+(socialPhoto?'summary_large_image':'summary')+'">'+
    '<link rel="icon" type="image/svg+xml" href="/favicon-globe.svg">'+
    '<link rel="stylesheet" href="/article.css">'+'<link rel="stylesheet" href="/article-actions.css?v=20261118-2">'+
    '<link rel="stylesheet" href="/analytics.css">'+
    '<script src="/analytics.js" defer></script>'+
    '<script type="application/ld+json">'+safeLd+'</script></head><body>'+
    '<header class="site-head"><a class="brand" href="/"><span>goodworld</span></a>'+
    '<a class="head-link" href="/stories/">All stories ↗</a></header>'+
    '<main class="article-wrap"><p class="eyebrow">'+(TOPICS[s.category]?'<a href="'+topicPath("en",s.category)+'">'+esc(s.category)+'</a>':esc(s.category))+
    ' <span class="dot">·</span><time datetime="'+esc(pub)+'">'+esc(formatDate(s.published_at))+'</time></p>'+
    '<article class="article"><h1>'+esc(s.title)+'</h1>'+
    '<p class="article-byline"><a href="/about.html" rel="author">GoodWorld Editorial</a> · <a href="/editorial-policy.html">Editorial summary</a> · <a href="/contact.html">Corrections</a></p>'+
    '<p class="intro">'+esc(s.summary)+'</p>'+
    (photo?'<figure class="article-hero"><img '+photoAttrs(s.image_url)+' alt="'+esc(s.image_alt_text)+'" loading="eager" decoding="async" referrerpolicy="no-referrer">'+
     '<figcaption>'+(s.image_kind==="illustration"?(/^AI-generated /i.test(s.image_alt_text||'')?'AI-generated editorial illustration, not a photograph of the reported event. ':'Editorial illustration, not a photograph of the reported event. '):s.image_kind==="representative"?
      'Representative photo, not a photograph of the reported event. ':'Official source photo. ')+
     '<a href="'+esc(s.image_credit_url)+
     '" target="_blank" rel="noopener noreferrer">'+(s.image_kind==="illustration"?"Credit: ":"Photo: ")+esc(s.image_credit)+'</a>'+
     (s.image_rights_url? ' · <a href="'+esc(s.image_rights_url)+
     '" target="_blank" rel="noopener noreferrer">'+esc(s.image_license||"Image license")+'</a>':'')+
     ' · Resized/compressed for web where available; cropped to fit layout</figcaption></figure>':'')+
    '<div class="article-body">'+paragraphs+'</div>'+
    '<div class="reader-actions" aria-label="Story actions" data-story-slug="'+esc(s.slug)+'"><button class="reader-action" type="button" data-article-like aria-pressed="false"><span class="action-heart" aria-hidden="true">♡</span><span data-like-label>Like</span><span class="reader-action-count" data-like-count></span></button><button class="reader-action" type="button" data-article-share><span aria-hidden="true">↗</span> Share</button></div>'+
    '<div class="source-block"><p class="source-label">Original reporting</p>'+
    '<p>This is a GoodWorld editorial summary based on reporting by <strong>'+esc(s.source_name)+
    '</strong>. Follow the original reporting for additional details and context.</p>'+
    '<a href="'+esc(s.source_url)+'" target="_blank" rel="noopener noreferrer">Read original reporting ↗</a>'+
    '</div></article>'+languageLinks(s.slug,languages,"en")+'<script src="/article-engagement.js?v=20261118-2" defer></script><nav class="story-navigation" aria-label="More positive news">'+
    '<h2>More good news</h2><div class="related">'+related+'</div></nav>'+
    '<p class="bottom-home"><a href="/stories/">← Browse more positive stories</a></p></main>'+
    '<footer class="site-footer">GoodWorld · Real positive news, free for everyone. · <a href="/">Live news</a> · <a href="/privacy.html">Privacy &amp; analytics</a></footer>'+
    '</body></html>\n';
}
function archiveHtml(stories){
  const cards=stories.map(s=>'<a class="archive-card" href="/stories/'+encodeURIComponent(s.slug)+'.html">'+
    (s.image_url&&s.image_credit?'<img class="archive-thumb" '+photoAttrs(s.image_url,"thumb")+' alt="'+esc(s.image_alt_text)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">'+
     (s.image_kind==="illustration"?'<span class="archive-photo-note">'+(/^AI-generated /i.test(s.image_alt_text||'')?'AI-generated editorial illustration':'Editorial illustration')+'</span>':s.image_kind==="representative"?'<span class="archive-photo-note">Representative photo</span>':''):'')+
    '<span class="category">'+esc(s.category)+'</span><strong>'+esc(s.title)+'</strong>'+
    '<time datetime="'+esc(iso(s.published_at))+'">'+esc(formatDate(s.published_at))+'</time></a>').join("\n");
  return '<!doctype html><html lang="en"><head>'+
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="theme-color" content="#FFFFFF">'+
    '<meta name="robots" content="index,follow,max-image-preview:large">'+
    '<title>Good news stories | GoodWorld</title>'+
    '<meta name="description" content="Browse original, source-linked GoodWorld positive news briefs about nature, animals, community kindness and real progress.">'+
    '<link rel="canonical" href="'+SITE+'/stories/">'+archiveLangs.map(l=>'<link rel="alternate" hreflang="'+hreflangCode(l)+'" href="'+SITE+(l==="en"?"/stories/":"/"+l+"/stories/")+'">').join("")+'<link rel="alternate" hreflang="x-default" href="'+SITE+'/stories/">'+
    '<meta property="og:type" content="website"><meta property="og:site_name" content="GoodWorld">'+
    '<meta property="og:title" content="Good news stories | GoodWorld">'+
    '<meta property="og:url" content="'+SITE+'/stories/">'+
    '<link rel="icon" type="image/svg+xml" href="/favicon-globe.svg">'+
    '<link rel="stylesheet" href="/article.css">'+
    '<link rel="stylesheet" href="/analytics.css">'+
    '<script src="/analytics.js" defer></script></head><body>'+
    '<header class="site-head"><a class="brand" href="/"><span>goodworld</span></a>'+
    '<a class="head-link" href="/">Live news feed ↗</a></header>'+
    '<main class="article-wrap"><p class="eyebrow">GOODWORLD LIBRARY</p>'+
    '<h1 class="archive-title">Good news worth sharing.</h1>'+
    '<p class="archive-intro">'+(stories.length
      ? 'Original, source-linked positive news briefs from around the world. For the latest hourly updates, visit our <a href="/">live news feed</a>.'
      : 'Our editorial library is being reviewed for source permissions and publishing rights. We will add independently reported or properly licensed positive stories when they are ready.')+'</p>'+
    navHtml(topicNavigation.en)+'<section class="archive-grid" aria-label="Browse GoodWorld news stories">'+cards+'</section>'+
    '<p class="bottom-home"><a href="/">← Back to the live GoodWorld feed</a></p></main>'+
    '<footer class="site-footer">GoodWorld · Free positive news for everyone. · <a href="/privacy.html">Privacy &amp; analytics</a></footer>'+
    '<script src="/archive.js" defer></script></body></html>\n';
}

function pageAlternates(available){
 const languages=["en",...available];
 return '<link rel="alternate" hreflang="x-default" href="'+SITE+'/">'+
 languages.map(language=>'<link rel="alternate" hreflang="'+hreflangCode(language)+
 '" href="'+SITE+(language==="en"?"/":"/"+language+"/")+'">').join("");
}
function relativeStaticPathToRoot(html){
 return html.replace(/(\b(?:href|src)=["'])\.\//g,"$1/");
}
function preRenderedFeed(allRows,photos,lang,translations){
 const meta=LOCALIZED[lang];
 const title=meta?.heading||"Real positive news, from verified sources";
 const summary=meta?.label||"Latest news";
 const readable=(allRows||[]).filter(x=>{
   if(!(x.status==="published"&&x.title&&x.summary&&x.source_url))return false;
   if(lang==="en")return true;
   const t=translations?.stories?.[x.id];
   return !!(t&&t.original_title===x.title&&t.original_summary===x.summary&&t.original_body===x.body);
  }).slice(0,24);
 const cards=readable.map((s,i)=>{
  const translation=translations?.stories?.[s.id];
  const matched=translation&&translation.original_title===s.title&&
   translation.original_summary===s.summary;
  const heading=matched?translation.title:s.title;
  const body=matched?translation.summary:s.summary;
  const imageMeta=photos.get(s.id);
  const image=imageMeta&&imageMeta.image_url===s.image_url&&imageMeta.credit&&
   /^https:\/\//.test(imageMeta.credit_url)?s.image_url:null;
  const representative=!!(image&&imageMeta.image_kind==="representative");
  const illustration=!!(image&&imageMeta.image_kind==="illustration");
  // Send Google and English readers directly to the crawlable, canonical article.
  // Short automatically sourced briefs keep the noindex reader page.
  const readerPath=(eligible(s)&&(lang==="en"||localizedArticles.get(s.slug)?.includes(lang)))
    ? localizedPath(s.slug,lang)
    : "/read.html?story="+encodeURIComponent(s.slug)+"&lang="+encodeURIComponent(lang);
  const newsTime=Number.isFinite(Date.parse(s.published_at))?
    '<time class="story-date" datetime="'+esc(iso(s.published_at))+'">'+esc(dateOnly(s.published_at))+'</time>':"";
  return '<article data-id="'+esc(s.id)+'" id="story-'+esc(s.slug)+'" class="story'+(i===0?' is-featured':'')+(image?' has-photo':' is-text')+'">'+
   (image?'<div class="story-media"><a class="story-image-link" href="'+esc(readerPath)+'" aria-label="'+esc(heading)+'"><img class="photo" '+photoAttrs(image,i===0?"feed":"card")+' alt="'+esc(imageMeta.alt_text||heading)+'" loading="'+(i===0?'eager':'lazy')+
    '" decoding="async" referrerpolicy="no-referrer"'+(i===0?' fetchpriority="high"':'')+'>'+
    (illustration?'<span class="representative-label">'+esc((ILLUSTRATION_LABELS[lang]||ILLUSTRATION_LABELS.en)+(/^AI-generated /i.test(imageMeta.alt_text||'')?' · AI':''))+'</span>':representative?'<span class="representative-label">'+esc((FEED_LABELS[lang]||FEED_LABELS.en).representative)+'</span>':"")+
    '</a></div>':"")+
   '<div class="story-content"><div class="story-kicker"><span class="story-category">'+esc(CATEGORY_LABELS[lang]?.[s.category]||translations?.category_labels?.[s.category]||s.category)+
   '</span>'+newsTime+'</div><h2 class="story-title"><a href="'+esc(readerPath)+'">'+esc(heading)+
   '</a></h2><p class="story-desc">'+esc(body)+'</p>'+
   '<div class="story-bottom"><a class="reader-link story-read-link" href="'+esc(readerPath)+'">'+esc((FEED_LABELS[lang]||FEED_LABELS.en).read)+' ↗</a></div>'+
   '<div class="story-microcredits">'+
   '<a href="'+esc(s.source_url)+'" title="'+esc(s.source_name||"Original publisher")+
   '" target="_blank" rel="noopener noreferrer">'+esc((FEED_LABELS[lang]||FEED_LABELS.en).source)+' ↗</a>'+
   (image?'<a class="photo-credit" href="'+esc(imageMeta.credit_url)+
   '" target="_blank" rel="noopener noreferrer">© '+esc(imageMeta.credit)+'</a>'+
   (imageMeta.rights_url?'<a class="photo-license" href="'+esc(imageMeta.rights_url)+
   '" target="_blank" rel="noopener noreferrer">'+esc(imageMeta.image_license||"Image rights")+'</a>':""):"")+
   '</div></div></article>';
 }).join("\n");
 return '<div class="feed-shell" data-goodworld-server-rendered="1">'+
  '<div class="feed-heading"><h1>'+esc(title)+'</h1><p>'+esc(summary)+'</p></div>'+
  '<div class="stories-grid">'+cards+'</div>'+navHtml(topicNavigation[lang])+'</div>';
}
function replaceFeedContent(html,rendered){
 // Preserve accessible and translated attributes on the blank feed section.
 // Still refuse to build when the expected empty feed placeholder is absent.
 const emptyFeed=/(<section\b(?=[^>]*\bid="feed")(?=[^>]*\bclass="[^"]*\bfeed\b)[^>]*>)(\s*)(<\/section>)/i;
 if(!emptyFeed.test(html))throw new Error("GoodWorld feed placeholder changed; refusing SEO build");
 return html.replace(emptyFeed,(_whole,opening,_whitespace,closing)=>opening+rendered+closing);
}
// Preload exactly the responsive image used by this language's first card.
function heroPreloadFor(rendered){
 const tag=rendered.match(/<img\b[^>]*\bfetchpriority="high"[^>]*>/);
 if(!tag)return "";
 const src=tag[0].match(/\bsrc="([^"]+)"/)?.[1];
 const srcset=tag[0].match(/\bsrcset="([^"]+)"/)?.[1];
 const sizes=tag[0].match(/\bsizes="([^"]+)"/)?.[1];
 if(!src||!src.startsWith("/optimized-photos/")||!srcset||!sizes)return "";
 return '<link rel="preload" as="image" imagesrcset="'+srcset+'" imagesizes="'+sizes+'" fetchpriority="high" referrerpolicy="no-referrer" data-gw-hero-preload="1">';
}
async function bundleHomepageCss(html){
 const links=[...html.matchAll(/<link rel="stylesheet" href="\.\/([^"?]+\.css)(?:\?[^"]*)?"\s*\/>/g)];
 if(links.length!==6)return html;
 const contents=await Promise.all(links.map(x=>fs.readFile(path.join(OUT,x[1]),"utf8")));
 if(contents.some(x=>/@import\b|@charset\b|url\(/i.test(x)))return html;
 const css=contents.join("\n");
 if(/<\/style/i.test(css))return html;
 // The complete stylesheet is only ~19 KiB compressed. Inline it on the landing
 // pages to eliminate the blocking request while preserving the original cascade.
 let first=true;
 return html.replace(/<link rel="stylesheet" href="\.\/([^"?]+\.css)(?:\?[^"]*)?"\s*\/>/g,()=>{if(!first)return "";first=false;return '<style data-gw-home-css="1">'+css+'</style>';});
}
async function writeSearchLandingPages(rows,photos){
 const primary=path.join(OUT,"index.html");
 let base=await fs.readFile(primary,"utf8");
 base=await bundleHomepageCss(base);
 const translations=new Map();
 for(const [language] of Object.entries(LOCALIZED)){
  try{
   const raw=JSON.parse(await fs.readFile(path.join(OUT,"translations",language+".json"),"utf8"));
   if(raw?.language===language&&raw?.stories&&Object.keys(raw.stories).length>0)
    translations.set(language,raw);
  }catch(err){if(err?.code!=="ENOENT")console.warn("Translation file invalid for",language)}
 }
 const langs=[...translations.keys()];
 const indexed=langs.filter(l=>!Object.hasOwn(EXTRA_SEO,l)||[...localizedArticles.values()].some(v=>v.includes(l)));
 const alternates=pageAlternates(indexed);
 const mainFeed=preRenderedFeed(rows,photos,"en",null);
 const heroPreload=heroPreloadFor(mainFeed);
 base=replaceFeedContent(base,mainFeed);
 base=base.replace('<style data-gw-home-css="1">',heroPreload+'<style data-gw-home-css="1">');
 base=base.replace("</head>",alternates+
  '<meta name="robots" content="index,follow,max-image-preview:large">'+
  '<link rel="alternate" type="application/rss+xml" title="GoodWorld positive news RSS" href="/feed.xml">'+
  "</head>");
 await fs.writeFile(primary,base,"utf8");
 for(const language of langs){
  const meta=LOCALIZED[language];
  let html=relativeStaticPathToRoot(base);
  html=html.replace('<html lang="en">','<html lang="'+language+'"'+
    (language==="ar"||language==="ur"?' dir="rtl"':'')+'>');
  html=html.replace(/<title>[^<]+<\/title>/,'<title>'+esc(meta.title)+'</title>');
  html=html.replace(/<meta name="description" content="[^"]*"\/>/,
    '<meta name="description" content="'+esc(meta.description)+'"/>');
  html=html.replace(/<link rel="canonical" href="[^"]*"\/>/,
    '<link rel="canonical" href="'+SITE+'/'+language+'/"/>');
  html=html.replace(/<meta property="og:title" content="[^"]*"\/>/,
    '<meta property="og:title" content="'+esc(meta.title)+'"/>');
  html=html.replace(/<meta property="og:description" content="[^"]*"\/>/,
    '<meta property="og:description" content="'+esc(meta.description)+'"/>');
  html=html.replace(/<meta property="og:url" content="[^"]*"\/>/,
    '<meta property="og:url" content="'+SITE+'/'+language+'/"/>');
  html=html.replace('"inLanguage":"en"','"inLanguage":"'+language+'"');
  if(!indexed.includes(language)){html=html.replace(/<link[^>]*hreflang="[^"]+"[^>]*>/g,"");html=html.replace(/<meta name="robots" content="[^"]*">/,'<meta name="robots" content="noindex,follow">');}
  const preRendered=preRenderedFeed(rows,photos,language,translations.get(language));
  html=html.replace(mainFeed,preRendered);
  html=html.replace(/<link[^>]*data-gw-hero-preload="1"[^>]*>/g,"");
  html=html.replace('<style data-gw-home-css="1">',heroPreloadFor(preRendered)+'<style data-gw-home-css="1">');
  await fs.mkdir(path.join(OUT,language),{recursive:true});
  await fs.writeFile(path.join(OUT,language,"index.html"),html,"utf8");
 }
 return indexed;
}

function sitemapXml(stories,locales,latestPublication,localizedPaths=[]){
  const lastmod=latestPublication?dateOnly(latestPublication):null;
  const urls=[{url:SITE+"/",lastmod},{url:SITE+"/stories/",lastmod},
    {url:SITE+"/about.html",lastmod:null},
    {url:SITE+"/editorial-policy.html",lastmod:null},
    {url:SITE+"/contact.html",lastmod:null}].concat(
    locales.map(lang=>({url:SITE+"/"+lang+"/",lastmod})),
    stories.map(s=>({url:seoUrl(s),lastmod:dateOnly(s.published_at)})),localizedPaths.map(x=>({url:SITE+x.path,lastmod:x.lastmod})));
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(x=>'  <url><loc>'+esc(x.url)+'</loc>'+
      (x.lastmod?'<lastmod>'+x.lastmod+'</lastmod>':'')+
      (x.url===SITE+"/"||locales.some(language=>x.url===SITE+"/"+language+"/")?
       '<changefreq>hourly</changefreq>':'')+
      '</url>').join("\n")+
    '\n</urlset>\n';
}



// Only editor-reviewed, indexable articles can enter the Google News sitemap.
// Google's News sitemap window is two days; short auto RSS briefs are noindex.
function googleNewsSitemapXml(editorialStories){
  const now=Date.now();
  const fresh=editorialStories.filter(s=>
    Number.isFinite(Date.parse(s.published_at))&&
    now-Date.parse(s.published_at)>=0&&
    now-Date.parse(s.published_at)<=48*60*60*1000);
  const ns='http://www.sitemaps.org/schemas/sitemap/0.9';
  const news='http://www.google.com/schemas/sitemap-news/0.9';
  const items=fresh.map(s=>
   '  <url><loc>'+esc(seoUrl(s))+'</loc><news:news>'+
   '<news:publication><news:name>GoodWorld</news:name><news:language>en</news:language></news:publication>'+
   '<news:publication_date>'+esc(iso(s.published_at))+'</news:publication_date>'+
   '<news:title>'+esc(s.title)+'</news:title>'+
   '</news:news></url>').join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+
   '<urlset xmlns="'+ns+'" xmlns:news="'+news+'">\n'+items+'\n</urlset>\n';
}

async function writeSocialPreviews(rows,photos){
 await fs.mkdir(SHARE_DIR,{recursive:true});
 const original=await fs.readFile(path.join(OUT,"read.html"),"utf8");
 const base=relativeStaticPathToRoot(original);
 const available=(rows||[]).filter(s=>s.status==="published"&&slugOkay(s.slug)&&
   s.title&&s.summary&&s.published_at&&Number.isFinite(Date.parse(s.published_at)));
 const used=new Set();
 let oldSlugs=[];
 try{
  oldSlugs=JSON.parse(await fs.readFile(path.join(OUT,"share-manifest.json"),"utf8"));
  if(!Array.isArray(oldSlugs))oldSlugs=[];
 }catch(err){if(err?.code!=="ENOENT")throw err}
 for(const s of available){
  if(used.has(s.slug))throw new Error("Duplicate public share slug: "+s.slug);
  used.add(s.slug);
  const shareUrl=SITE+"/news/"+encodeURIComponent(s.slug)+".html";
  const checked=photos.get(s.id);
  const verified=checked&&checked.image_url===s.image_url&&
   checked.credit&&/^https:\/\//.test(checked.credit_url);
  const date=dateOnly(s.published_at);
  const body=s.slug.startsWith("gov-")?"":String(s.body||"").split(/\n\s*\n/g).filter(Boolean)
   .map(p=>"<p>"+esc(p)+"</p>").join("");
  const media=verified?
   '<figure class="article-hero"><img class="reader-photo" '+photoAttrs(s.image_url)+' alt="'+esc(checked.alt_text||s.title)+'" loading="eager" referrerpolicy="no-referrer">'+
   '<figcaption class="reader-image-credit">'+
   (checked.image_kind==="illustration"?(/^AI-generated /i.test(checked.alt_text||"")?"AI-generated editorial illustration · ":"Editorial illustration · "):checked.image_kind==="representative"?"Representative photo · ":"")+
   '<a href="'+esc(checked.credit_url)+'" rel="noopener noreferrer" target="_blank">'+esc(checked.credit)+'</a> · '+
   '<a href="'+esc(checked.rights_url||checked.credit_url)+'" rel="noopener noreferrer" target="_blank">'+
   esc(checked.image_license||"Image rights")+'</a></figcaption></figure>':"";
  const originalPage='<main id="articleRegion" class="reader-page" role="main" aria-live="polite"></main>';
  const article='<main id="articleRegion" class="reader-page" role="main" aria-live="polite">'+
   '<p class="reader-meta">'+esc(s.category)+' · '+date+' · '+esc(s.source_name)+'</p>'+
   '<h1>'+esc(s.title)+'</h1>'+media+
   '<p class="reader-summary">'+esc(s.summary)+(s.slug.startsWith("gov-")&&!/[.!?…]$/.test(s.summary)?"…":"")+'</p>'+
   (body?'<div class="read-news-body">'+body+'</div>':"")+
   '<div class="reader-citation"><a class="reader-link" href="'+esc(s.source_url)+
   '" target="_blank" rel="noopener noreferrer">Original source ↗</a></div></main>';
  if(!base.includes(originalPage))throw new Error("GoodWorld reader template changed");
  let html=base.replace(originalPage,article);
  html=html.replace(/<title>[^<]*<\/title>/,'<title>'+esc(s.title)+' | GoodWorld</title>');
  html=html.replace(/<meta name="description" content="[^"]*">/,
    '<meta name="description" content="'+esc(s.summary)+'">');
  // Noindex: shorter curated briefs and their machine translations are not
  // independent reporting. These pages exist for accurate link previews.
  const socialHead=
   '<link rel="canonical" href="'+shareUrl+'">'+
   '<meta property="og:type" content="article">'+
   '<meta property="og:site_name" content="GoodWorld">'+
   '<meta property="og:title" content="'+esc(s.title)+'">'+
   '<meta property="og:description" content="'+esc(s.summary)+'">'+
   '<meta property="og:url" content="'+shareUrl+'">'+
   '<meta property="article:published_time" content="'+esc(iso(s.published_at))+'">'+
   (verified&&checked.image_kind!=="illustration"?'<meta property="og:image" content="'+esc(s.image_url)+'">'+
   '<meta property="og:image:alt" content="'+esc(checked.alt_text||s.title)+'">':"")+
   '<meta name="twitter:card" content="'+(verified&&checked.image_kind!=="illustration"?"summary_large_image":"summary")+'">';
  html=html.replace("</head>",socialHead+"</head>");
  await fs.writeFile(path.join(SHARE_DIR,s.slug+".html"),html,"utf8");
 }
 for(const slug of oldSlugs){
  if(!slugOkay(slug)||used.has(slug))continue;
  try{await fs.unlink(path.join(SHARE_DIR,slug+".html"))}
  catch(err){if(err?.code!=="ENOENT")throw err}
 }
 await fs.writeFile(path.join(OUT,"share-manifest.json"),
  JSON.stringify([...used],null,2)+"\n","utf8");
 return used.size;
}

function buildRssFeed(rows){
 const recent=(rows||[]).filter(s=>s.status==="published"&&s.title&&s.summary&&
   s.published_at&&Number.isFinite(Date.parse(s.published_at)))
  .sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at)).slice(0,40);
 const xmlItems=recent.map(s=>{
  const url=SITE+"/read.html?story="+encodeURIComponent(s.slug)+"&amp;lang=en";
  return '  <item>\n'+
  '    <title>'+esc(s.title)+'</title>\n'+
  '    <link>'+url+'</link>\n'+
  '    <guid isPermaLink="false">goodworld:'+esc(s.id)+'</guid>\n'+
  '    <pubDate>'+new Date(s.published_at).toUTCString()+'</pubDate>\n'+
  '    <description>'+esc(s.summary)+" Source: "+esc(s.source_name||"Original publisher")+
    " ("+esc(s.source_url)+")</description>\n"+
  '    <category>'+esc(s.category||"Good news")+'</category>\n'+
  '  </item>';
 }).join("\n");
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+
  '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n'+
  '  <title>GoodWorld · Real Positive News</title>\n'+
  '  <link>'+SITE+'/</link>\n'+
  '  <atom:link href="'+SITE+'/feed.xml" rel="self" type="application/rss+xml"/>\n'+
  '  <description>Verified positive news about science, animals, nature, medicine and human kindness. Linked to original sources.</description>\n'+
  '  <language>en</language>\n'+
  '  <lastBuildDate>'+(recent[0]?new Date(recent[0].published_at).toUTCString():new Date().toUTCString())+'</lastBuildDate>\n'+
  xmlItems+'\n</channel></rss>\n';
}

async function fetchPublished(){
  if(process.env.GOODWORLD_SEO_FIXTURE){
    const txt=await fs.readFile(path.resolve(process.env.GOODWORLD_SEO_FIXTURE),"utf8");
    const rows=JSON.parse(txt);
    if(!Array.isArray(rows))throw new Error("Fixture must be a JSON array");
    return rows;
  }
  const result=[];
  for(let offset=0;offset<10000;offset+=PAGE_SIZE){
    const url=new URL(API);
    url.searchParams.set("select","id,slug,title,summary,body,category,image_url,source_name,source_url,published_at,created_at,status");
    url.searchParams.set("status","eq.published");
    url.searchParams.set("published_at","not.is.null");
    url.searchParams.set("order","published_at.desc");
    url.searchParams.set("limit",String(PAGE_SIZE));
    url.searchParams.set("offset",String(offset));
    let response;
    for(let attempt=0;attempt<3;attempt++){
      try{
        response=await fetch(url,{headers:{"apikey":PUBLIC_KEY,"Accept":"application/json"},signal:AbortSignal.timeout(12000)});
        if(response.ok)break;
        if(response.status<500)throw new Error("Public editorial API returned HTTP "+response.status);
      }catch(err){
        if(attempt===2)throw err;
      }
      if(attempt<2)await new Promise(r=>setTimeout(r,350*(attempt+1)));
    }
    if(!response?.ok)throw new Error("Public editorial API unavailable. Build stopped to preserve the previous live deployment.");
    const rows=await response.json();
    if(!Array.isArray(rows))throw new Error("Unexpected editorial API response");
    result.push(...rows);
    if(rows.length<PAGE_SIZE)break;
  }
  return result;
}
async function fetchPhotoRights(){
  if(process.env.GOODWORLD_SEO_FIXTURE)return new Map();
  const result=new Map();
  for(let offset=0;;offset+=500){
    const url=new URL(PHOTO_API);
    url.searchParams.set("select","story_id,image_url,credit,credit_url,alt_text,rights_url,image_license,image_kind,image_rights_status");
    url.searchParams.set("image_rights_status","eq.allowed_auto");
    url.searchParams.set("order","story_id.asc");
    url.searchParams.set("limit","500");
    url.searchParams.set("offset",String(offset));
    const res=await fetch(url,{headers:{"apikey":PUBLIC_KEY,"Accept":"application/json"},signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw new Error("Verified photo provenance query failed; previous live site retained.");
    const rows=await res.json();
    if(!Array.isArray(rows))throw new Error("Unexpected photo provenance response");
    for(const row of rows)result.set(row.story_id,row);
    if(rows.length<500)return result;
  }
}
async function fetchCuratedIds(){
  if(process.env.GOODWORLD_SEO_FIXTURE)return null;
  const endpoint=new URL(API.replace(/\/goodworld_stories(?:\?.*)?$/,"/rpc/get_goodworld_feed"));
  endpoint.searchParams.set("p_order","new");
  const response=await fetch(endpoint,{
    headers:{"apikey":PUBLIC_KEY,"Accept":"application/json"},
    signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw new Error("GoodWorld editorial feed unavailable; SEO build refused.");
  const data=await response.json();
  if(!Array.isArray(data))throw new Error("Unexpected editorial feed response");
  return new Set(data.map(item=>item.id));
}
/**
 * Apply persistent AI-post-edited translations to the generated, deploy-only files.
 * The offline bot owns translations/<language>.json and may overwrite it daily.
 * Our overrides are separate and will survive those updates.
 * Never apply stale edits after an English source change.
 */
async function applyEditorialOverrides(rows){
 const bySlug=new Map(rows.map(s=>[s.slug,s]));
 let edits=0,stale=0;
 for(const language of Object.keys(LOCALIZED)){
  const overrideFile=path.join(OUT,"editorial-overrides",language+".json");
  const generatedFile=path.join(OUT,"translations",language+".json");
  let ov,base;
  try{base=JSON.parse(await fs.readFile(generatedFile,"utf8"))}
  catch(e){if(e?.code==="ENOENT")continue;throw new Error("Invalid translation file for "+language+": "+e.message)}
  try{ov=JSON.parse(await fs.readFile(overrideFile,"utf8"))}
  catch(e){if(e?.code!=="ENOENT")throw new Error("Invalid translation override for "+language+": "+e.message);ov={language,stories:{}}}
  if(ov.language!==language||base.language!==language||!ov.stories||!base.stories)
   throw new Error("Invalid translation override structure for "+language);
  for(const [slug,edit] of Object.entries(ov.stories)){
   const source=bySlug.get(slug);
   let existing=source&&base.stories[source.id];
   if(!source||edit.source_title!==source.title||
      (existing && (existing.original_title!==source.title||
       existing.original_summary!==source.summary||
       existing.original_body!==source.body))){stale++;continue}
   // A complete editorial override may seed a story that the daily offline
   // translation bot has not picked up yet. This writes only to the deploy-time
   // generated JSON, never to the bot-owned translations file in the repository.
   if(!existing){
    if(!["title","summary","body"].every(field=>
      typeof edit[field]==="string"&&edit[field].trim().length>=10)){stale++;continue}
    existing={
     title:source.title,summary:source.summary,body:source.body,
     original_title:source.title,original_summary:source.summary,
     original_body:source.body,engine:"editorial-override",seo_source_unverified:true
    };
    base.stories[source.id]=existing;
   }
   const editedFields=[];
   for(const field of ["title","summary","body"]){
    if(!Object.hasOwn(edit,field))continue;
    if(typeof edit[field]!=="string"||edit[field].trim().length<10)
     throw new Error("Empty editorial "+field+" for "+language+" / "+slug);
    existing[field]=edit[field].trim();
    editedFields.push(field);
   }
   if(editedFields.length){
    existing.ai_postedited_fields=editedFields;
    edits+=editedFields.length;
   }
  }
  base.category_labels=CATEGORY_LABELS[language]||{};
  base.editorial_overrides_applied_at=new Date().toISOString();
  // Generated file only: do not change the bot-owned GitHub JSON.
  await fs.writeFile(generatedFile,JSON.stringify(base),"utf8");
 }
 console.log("GoodWorld translation quality: "+edits+" post-edited fields applied; "+stale+" stale overrides skipped.");
}
async function main(){
  const rows=await fetchPublished();
  await applyEditorialOverrides(rows);
  const curatedIds=await fetchCuratedIds();
  const byId=new Map(rows.map(row=>[row.id,row]));
  const visibleRows=curatedIds?[...curatedIds].map(id=>byId.get(id)).filter(Boolean):rows;
  const photos=await fetchPhotoRights();
  await buildPhotoVariants(OUT,rows,photos);
  const stories=rows.filter(eligible).map(story=>{
   const checked=photos.get(story.id);
   const verified=checked && checked.image_url===story.image_url &&
      /^https:\/\//.test(checked.credit_url) &&
      String(checked.credit||"").length>=3 &&
      String(checked.alt_text||"").length>=20;
   return {...story,
     image_url:verified?story.image_url:null,
     image_credit:verified?checked.credit:"",
     image_credit_url:verified?checked.credit_url:"",
     image_alt_text:verified?checked.alt_text:"",
     image_kind:verified?checked.image_kind:"source",
     image_license:verified?checked.image_license:"",
     image_rights_url:verified?checked.rights_url:""
   };
  }).sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at));
  // Copyright safety: zero approved stories is an intentional state.
  // Publish a clean, non-misleading archive and a 2-URL sitemap rather than
  // accidentally retaining potentially unlicensed previously built pages.
  const seen=new Set();
  for(const s of stories){
    if(seen.has(s.slug))throw new Error("Duplicate public story slug: "+s.slug);
    seen.add(s.slug);
  }
  const manifestPath=path.join(OUT,"seo-manifest.json");
  let oldSlugs=[];
  try{
    const old=JSON.parse(await fs.readFile(manifestPath,"utf8"));
    if(Array.isArray(old))oldSlugs=old.filter(slugOkay);
  }catch(error){
    if(error?.code!=="ENOENT")throw new Error("Cannot read existing SEO manifest safely");
  }
  const localized=await buildLocalized(OUT,stories,{categories:CATEGORY_LABELS,illustrations:ILLUSTRATION_LABELS,feedLabels:FEED_LABELS,photoAttrs,editorialPreview});
  localizedArticles=localized.bySlug;
  const topics=await buildTopics(OUT,stories,localized,{locales:LOCALIZED,categories:CATEGORY_LABELS,photoAttrs,feedLabels:FEED_LABELS,illustrations:ILLUSTRATION_LABELS});
  topicNavigation=topics.nav;archiveLangs=topics.archiveLangs;
  await fs.mkdir(STORIES_DIR,{recursive:true});
  for(const s of stories){
    const related=stories.filter(x=>x.slug!==s.slug);
    await fs.writeFile(path.join(STORIES_DIR,s.slug+".html"),articleHtml(s,related),"utf8");
  }
  // Remove only our previously generated article pages if they are no longer
  // published or no longer meet editorial standards. Never delete untracked files.
  for(const slug of oldSlugs){
    if(seen.has(slug))continue;
    try{await fs.unlink(path.join(STORIES_DIR,slug+".html"))}
    catch(error){if(error?.code!=="ENOENT")throw error}
  }
  await fs.writeFile(path.join(STORIES_DIR,"index.html"),archiveHtml(stories),"utf8");
  const locales=await writeSearchLandingPages(visibleRows,photos);
  const latest=visibleRows.filter(s=>s.status==="published"&&s.published_at)
    .sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at))[0];
  await fs.writeFile(path.join(OUT,"sitemap.xml"),sitemapXml(stories,locales,latest?.published_at,[...localized.paths,...topics.paths]),"utf8");
  await fs.writeFile(path.join(OUT,"news-sitemap.xml"),googleNewsSitemapXml(stories),"utf8");
  await fs.writeFile(path.join(OUT,"feed.xml"),buildRssFeed(visibleRows),"utf8");
  const socialPages=await writeSocialPreviews(rows,photos);
  await fs.writeFile(manifestPath,JSON.stringify(stories.map(s=>s.slug),null,2)+"\n","utf8");
  console.log("GoodWorld SEO built: "+stories.length+" editorial pages, "+locales.length+" localized homepages, source-linked RSS and sitemap ("+(stories.length+5+locales.length+localized.paths.length+topics.paths.length)+" URLs)");
  console.log("GoodWorld social preview pages created: "+socialPages+" (noindex, unique article Open Graph metadata).");
  console.log("Excluded "+(rows.length-stories.length)+" public entries with insufficient editorial content or automatic RSS briefs.");
  const newsReady=stories.filter(s=>{const age=Date.now()-Date.parse(s.published_at);return age>=0&&age<=48*60*60*1000});
  const largePreview=s=>s.image_url&&s.image_kind!=="illustration"&&editorialPreview(s.image_url).width>=1200;
  console.log("GoodWorld news readiness: "+JSON.stringify({editorialArticles:stories.length,newsSitemapArticles:newsReady.length,verifiedLargePreviews:stories.filter(largePreview).length,freshLargePreviews:newsReady.filter(largePreview).length,localizedArticles:localized.paths.length}));
  console.log("Google News sitemap contains only editorially eligible articles dated within the last 48 hours.");
}
main().catch(error=>{console.error("GoodWorld SEO build failed:",error instanceof Error?error.message:"Unknown error");process.exitCode=1});
