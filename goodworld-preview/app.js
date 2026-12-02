"use strict";
/* Free positive-news feed, authenticated likes and editorial review.
   No paywall. Crypto support needs an owner-approved public wallet. */
const GW_URL="https://jdmpmrhyjitmjyjuhtds.supabase.co";
// During DNS migration, auth links stay on the host where registration starts. After Render verification, www.goodworld.news is canonical.
const GW_SITE=(location.hostname==="goodworld.news"||location.hostname==="www.goodworld.news")?"https://www.goodworld.news":"https://goodworld-app.onrender.com";
const GW_KEY="sb_publishable_Mi4xc0jwt_MFKhjKWZ1Vpw_bG6VPp3_";
// Only substantial, manually approved stories receive search-indexable URLs.
// Automatic short RSS briefs remain feed-only until an editor rewrites and approves them.
function gwEditorialUrl(story){
 if(!story||typeof story.slug!=="string"||!/^[-a-z0-9]{5,120}$/.test(story.slug))return "";
 if(story.slug.startsWith("auto-")||story.slug.startsWith("gov-")||String(story.body||"").trim().length<200)return "";
 if(String(story.title||"").trim().length<15||String(story.summary||"").trim().length<30)return "";
 if(!String(story.source_url||"").startsWith("https://"))return "";
 return GW_SITE+"/stories/"+encodeURIComponent(story.slug)+".html";
}
// Only public receiving addresses approved by the GoodWorld founder.
// Never put private keys, recovery phrases or exchange login credentials in frontend code.
const GW_WALLETS=Object.freeze({
 evm:"0xf0DE078f2bB149a891e479E5e6e2A951F3B15E38",
 bitcoin:"bc1qtswv69s6fqjcykgaj4jdyzz6nx4063c999lxg2",
 solana:"DVCbn4ziBFb98ECvCXiouRAeJqzxx6nrY5MZVXBs7tTc"
});
// Add only a verified PayPal Donate or PayPal.Me link owned by GoodWorld here.
 // An empty URL leaves the PayPal option clearly unavailable instead of sending money to an unverified recipient.
const GW_PAYPAL_DONATE_URL="https://www.paypal.com/donate/?hosted_button_id=E2RHP66837BZ4";
function gwVerifiedPayPalUrl(){
 try{
  if(!GW_PAYPAL_DONATE_URL)return "";
  const url=new URL(GW_PAYPAL_DONATE_URL);
  if(url.protocol!=="https:"||url.username||url.password)return "";
  const host=url.hostname.toLowerCase();
  if((host==="paypal.me"||host==="www.paypal.me")&&/^\/[a-z0-9_-]{2,80}(?:\/[0-9]+(?:[.,][0-9]{1,2})?)?\/?$/i.test(url.pathname))return url.href;
  if((host==="paypal.com"||host==="www.paypal.com")&&/^\/donate\/?$/i.test(url.pathname)&&
   ["hosted_button_id","business","campaign_id"].some(key=>url.searchParams.has(key)))return url.href;
  return "";
 }catch{return "";}
}
const GW_DONATION_OPTIONS=Object.freeze([
 {symbol:"BTC",network:"Bitcoin",wallet:"bitcoin"},
 {symbol:"SOL",network:"Solana",wallet:"solana"},
 {symbol:"USDC",network:"Solana (SPL)",wallet:"solana"},
 {symbol:"ETH",network:"Ethereum (Mainnet)",wallet:"evm"},
 {symbol:"USDT",network:"Ethereum (ERC-20)",wallet:"evm"},
 {symbol:"USDC",network:"Ethereum (ERC-20)",wallet:"evm"},
 {symbol:"ETH",network:"Base",wallet:"evm"},
 {symbol:"USDC",network:"Base",wallet:"evm"},
 {symbol:"BNB",network:"BNB Smart Chain (native BNB)",wallet:"evm"},
 {symbol:"USDT",network:"BNB Smart Chain (BEP-20)",wallet:"evm"},
 {symbol:"ETH",network:"Arbitrum One",wallet:"evm"}
]);
const client=window.supabase?.createClient(GW_URL,GW_KEY);
window.gwSupabase=client;
const feed=document.getElementById("feed");
const page=document.getElementById("page");
const nav=[...document.querySelectorAll(".navitem")];
const tabs=[...document.querySelectorAll(".tab")];
const overlay=document.getElementById("menuOverlay");
const menuButton=document.getElementById("menuButton");
const modal=document.getElementById("modal");
let stories=[],currentTab="new",session=null,currentPage="feed",toastTimer=null;
let feedRequestSequence=0;
const i18n=window.GW_I18N;
const tx=k=>i18n?.t(k)||k;
const ui=s=>i18n?.uiPhrase?.(s)||s;
const newsLink=s=>{const lang=i18n?.getLang()||"en";if(window.GW_LOCALIZED_ARTICLES?.[s.slug]?.includes(lang)&&i18n?.translated(s))return "/"+lang+"/stories/"+encodeURIComponent(s.slug)+".html";return "/read.html?story="+encodeURIComponent(s.slug)+"&lang="+encodeURIComponent(lang);};
const gwShareManifest=new Set();
fetch("/share-manifest.json",{cache:"no-cache"})
 .then(r=>r.ok?r.json():[])
 .then(values=>{if(Array.isArray(values))for(const slug of values){
  if(typeof slug==="string"&&/^[a-z0-9-]{5,120}$/.test(slug))gwShareManifest.add(slug);
 }})
 .catch(()=>{});

const authParams=new URLSearchParams(location.search);
const callbackError=new URLSearchParams(location.hash.replace(/^#/,"")).get("error_description");
let recoveryMode=authParams.has("gw_reset") || /(?:^|[&#])type=recovery(?:&|$)/.test(location.hash);
const confirmationReturn=authParams.has("gw_confirm");
const googleReturn=authParams.get("gw_google")==="1";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const validUrl=u=>{try{const x=new URL(u);return x.protocol==="https:"?x.href:""}catch{return ""}};
function goodworldAge(value){
 const elapsed=Date.now()-Date.parse(value);
 if(!Number.isFinite(elapsed)||elapsed<0)return "";
 const minutes=Math.floor(elapsed/60000);
 if(minutes<1)return "Just now";
 if(minutes<60)return minutes+"m ago";
 const hours=Math.floor(minutes/60);
 if(hours<24)return hours+"h ago";
 return Math.floor(hours/24)+"d ago";
}
function showToast(message){const t=document.getElementById("toast");t.textContent=message;t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),3000)}
function closeMenu(){overlay.classList.add("hidden");menuButton.setAttribute("aria-expanded","false")}
function openMenu(){overlay.classList.remove("hidden");menuButton.setAttribute("aria-expanded","true")}
menuButton.addEventListener("click",openMenu);
document.getElementById("menuClose").addEventListener("click",closeMenu);
document.getElementById("menuScrim").addEventListener("click",closeMenu);
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeMenu();modal.classList.add("hidden")}});
document.getElementById("home").addEventListener("click",()=>showPage("feed"));
// A story counts as read after it stays mostly visible. Consent is required.
// Image rights are checked per story. A photograph only appears when a
// matching public rights record is available, not merely an arbitrary URL.
let gwImageRights=new Map();
const gwViewedStories=new Set();
let gwStoryObserver=null;
const gwStoryTimers=new Map();
function gwObserveStoryViews(){
 if(gwStoryObserver)gwStoryObserver.disconnect();
 for(const timer of gwStoryTimers.values())clearTimeout(timer);
 gwStoryTimers.clear();
 if(!("IntersectionObserver" in window))return;
 gwStoryObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
   const id=entry.target.dataset.id;
   if(!id||gwViewedStories.has(id))continue;
   const previous=gwStoryTimers.get(id);
   if(previous){clearTimeout(previous);gwStoryTimers.delete(id)}
   if(entry.isIntersecting&&entry.intersectionRatio>=.65){
    const timer=setTimeout(()=>{
     gwStoryTimers.delete(id);
     if(document.hidden||currentPage!=="feed"||!window.GWAnalytics?.enabled())return;
     const story=stories.find(x=>x.id===id);
     if(!story)return;
     gwViewedStories.add(id);
     window.GWAnalytics.track("view_story",{
      content_type:"feed_story",content_id:story.slug,
      feed_order:currentTab,story_category:story.category
     });
    },1200);
    gwStoryTimers.set(id,timer);
   }
  }
 },{root:feed,threshold:[0,.65,1]});
 for(const item of feed.querySelectorAll(".story"))gwStoryObserver.observe(item);
}
window.addEventListener("gw:analytics-ready",gwObserveStoryViews);
// Do not substitute fictional illustrations or unrelated photos for real news.
// If photo rights are unverified, show a quiet text-first editorial card.
function gwStoryDate(value){
 try{return new Intl.DateTimeFormat(i18n?.locale()||"en-US",{month:"short",day:"numeric",year:"numeric"}).format(new Date(value))}
 catch{return ""}
}
function gwFeedHeading(){
 const top=currentTab==="top";
 return '<section class="feed-heading" aria-label="News listing">'+
 '<h1>'+tx(top?"topTitle":"latestTitle")+'</h1>'+
 '<p>'+tx(top?"topSub":"latestSub")+'</p>'+
 '</section>';
}
function gwFeedFooter(){
 const lang=i18n?.getLang()||"en";
 const topics=window.GW_TOPIC_NAV?.[lang]||[];
 const topicLinks=topics.map(x=>'<a href="'+esc(x.href)+'">'+esc(x.label)+'</a>').join("");
 return '<footer class="feed-footer">'+
 '<div><div class="footer-brand">goodworld</div>'+
 '<div class="footer-copy">'+esc(tx("footer"))+'</div></div>'+
 '<nav class="footer-links" aria-label="Footer">'+
 '<a href="/privacy.html">'+esc(tx("privacy"))+'</a>'+
 '<a href="'+esc(topics[0]?.href?.endsWith("/stories/")?topics[0].href:"/stories/")+'">'+esc(tx("all"))+'</a>'+
 '<a href="/about.html">'+esc(tx("about"))+'</a>'+
 '<a href="/editorial-policy.html">'+esc(tx("standards"))+'</a>'+
 '<a href="/credits.html">'+esc(tx("credits"))+'</a>'+
 '<a href="/contact.html">'+esc(tx("contact"))+'</a>'+
 '<a href="/feed.xml">RSS</a>'+
 '</nav>'+(topicLinks?'<nav class="gw-topic-nav" aria-label="GoodWorld">'+topicLinks+'</nav>':"")+'</footer>';
}
let gwLastRenderedMarkup="";
// Keep an already connected hero image when hydrating the same approved story.
// Never retain a changed or revoked image. No asynchronous work is delayed.
function gwHydrateHero(markup){
 const shell=feed.querySelector(".feed-shell"),grid=shell?.querySelector(".stories-grid");
 const oldCard=grid?.firstElementChild,oldImg=oldCard?.querySelector(".story-media img.photo");
 if(!oldImg||!oldCard.dataset.id)return false;
 const template=document.createElement("template");template.innerHTML=markup;
 const nextShell=template.content.firstElementChild,nextGrid=nextShell?.querySelector(".stories-grid");
 const nextCard=nextGrid?.firstElementChild,nextImg=nextCard?.querySelector(".story-media img.photo");
 if(!nextImg||oldCard.dataset.id!==nextCard.dataset.id)return false;
 const keys=["src","srcset","sizes","alt","loading","fetchpriority","referrerpolicy"];
 if(keys.some(k=>oldImg.getAttribute(k)!==nextImg.getAttribute(k)))return false;
 const oldMedia=oldCard.querySelector(".story-media"),nextMedia=nextCard.querySelector(".story-media");
 const oldLink=oldMedia?.querySelector("a.story-image-link"),nextLink=nextMedia?.querySelector("a.story-image-link");
 if(!oldLink||!nextLink)return false;
 for(const k of ["href","aria-label"])oldLink.setAttribute(k,nextLink.getAttribute(k)||"");
 oldLink.querySelectorAll(".representative-label").forEach(x=>x.remove());
 const label=nextLink.querySelector(".representative-label");if(label)oldLink.append(label);
 for(const child of [...oldCard.children])if(child!==oldMedia)child.remove();
 for(const child of [...nextCard.children])if(child!==nextMedia)oldCard.append(child);
 oldCard.className=nextCard.className;oldCard.id=nextCard.id;
 const header=shell.querySelector(".feed-heading"),nextHeader=nextShell.querySelector(".feed-heading");
 if(header&&nextHeader)header.replaceWith(nextHeader);
 for(const child of [...grid.children])if(child!==oldCard)child.remove();
 for(const child of [...nextGrid.children])if(child!==nextCard)grid.append(child);
 grid.setAttribute("aria-label",nextGrid.getAttribute("aria-label")||"News");
 const oldFooter=shell.querySelector(".feed-footer"),nextFooter=nextShell.querySelector(".feed-footer");
 if(nextFooter){if(oldFooter)oldFooter.replaceWith(nextFooter);else shell.append(nextFooter);}
 for(const node of [...shell.children])if(node.classList.contains("gw-topic-nav"))node.remove();
 shell.removeAttribute("data-goodworld-server-rendered");
 return true;
}
function renderFeed(){
 const position=feed.scrollTop;
 const header=gwFeedHeading();
 const chosenLanguage=i18n?.getLang()||"en";
 // A requested translation is part of the article, not an optional decoration.
 // Never show an untranslated English story in a localized feed.
 const readableStories=chosenLanguage==="en"?stories:stories.filter(story=>!!i18n?.translated(story));
 if(!readableStories.length&&stories.length&&chosenLanguage!=="en"){
  const holding={"en":"Stories in this language are being prepared. New translations appear here as soon as they are ready.","ru":"Готовим переводы новых историй. Здесь появятся только новости, уже переведённые на русский.","zh":"新故事的翻译正在准备中。完成后会在这里显示。","hi":"नई कहानियों का अनुवाद तैयार किया जा रहा है। तैयार होने पर वे यहाँ दिखेंगी।","es":"Estamos preparando las traducciones de las nuevas historias. Aparecerán aquí cuando estén listas.","ar":"نُعدّ ترجمات القصص الجديدة. ستظهر هنا عندما تصبح جاهزة.","fr":"Nous préparons les traductions des nouvelles histoires. Elles apparaîtront ici dès qu’elles seront prêtes.","bn":"নতুন গল্পগুলোর অনুবাদ তৈরি হচ্ছে। প্রস্তুত হলে এখানে দেখা যাবে।","pt":"Estamos preparando as traduções das novas histórias. Elas aparecerão aqui quando estiverem prontas.","id":"Terjemahan cerita baru sedang disiapkan. Cerita akan muncul di sini setelah siap.","ur":"نئی خبروں کے تراجم تیار کیے جا رہے ہیں۔ مکمل ہونے پر وہ یہاں نظر آئیں گے۔"}[chosenLanguage]||(i18n?.missingTranslationLabel?.()||"Stories in this language are being prepared. New translations appear here as soon as they are ready.");
  gwLastRenderedMarkup="";
  feed.innerHTML='<div class="feed-shell">'+header+
   '<section class="emptyfeed translation-wait" role="status"><h2>'+esc(holding)+'</h2></section>'+
   gwFeedFooter()+'</div>';
  feed.scrollTop=position;
  return;
 }
 if(!readableStories.length){
  gwLastRenderedMarkup="";
  feed.innerHTML='<div class="feed-shell">'+header+
   (currentTab==="top"
     ? '<div class="emptyfeed top-empty" role="status"><span class="pill">'+esc(tx("top"))+'</span><h1>'+esc(tx("noTop"))+'</h1><p>'+esc(tx("noTopDetails"))+'</p><button class="primary" id="browseNew" type="button">'+esc(tx("browse"))+' ↗</button></div>'
     : '<div class="emptyfeed" role="status"><span class="pill">'+esc(tx("latest"))+'</span><h1>'+esc(tx("noLatest"))+'</h1><p>'+esc(tx("noLatestDetails"))+'</p><button class="primary" id="refresh" type="button">'+esc(tx("refresh"))+'</button></div>')+
   gwFeedFooter()+'</div>';
  if(currentTab==="top")feed.querySelector("#browseNew").onclick=()=>setFeedTab("new");
  else feed.querySelector("#refresh").onclick=()=>loadStories();
  feed.scrollTop=position;
  return;
 }
 const cards=readableStories.map((s,i)=>{
  const translation=i18n?.translated(s);
  const displayTitle=translation?.title||s.title,displaySummary=translation?.summary||s.summary;
  const translationPending=false;
  const meta=gwImageRights.get(s.id);
  const image=meta&&meta.image_url===s.image_url&&meta.image_rights_status==="allowed_auto"
   ?validUrl(s.image_url):null;
  const liked=!!s.liked_by_me;
  const amount=s.likes_total;
  const link=validUrl(s.source_url);
  const ownUrl=gwEditorialUrl(s);
  const titleUrl=(i18n?.getLang()||"en")==="en"&&ownUrl?ownUrl:newsLink(s);
  const storyTitle=titleUrl?
   '<a class="story-permalink" href="'+esc(titleUrl)+'">'+esc(displayTitle)+'</a>'
   :esc(displayTitle);
  const representative=image&&meta.image_kind==="representative";
  const illustration=image&&meta.image_kind==="illustration";
  const imageMarkup=image?
   '<div class="story-media"><a class="story-image-link" href="'+esc(titleUrl||newsLink(s))+'" aria-label="'+esc(displayTitle)+'"><img class="photo" '+(window.GW_PHOTO_ATTRS?window.GW_PHOTO_ATTRS(image,esc,i===0?"feed":"card"):'src="'+esc(image)+'"')+' alt="'+esc(meta.alt_text||s.title)+'" loading="'+(i===0?'eager':'lazy')+'" decoding="async" referrerpolicy="no-referrer"'+(i===0?' fetchpriority="high"':'')+'>'+
   (illustration?'<span class="representative-label">'+esc(tx("editorialIllustration")+( /^AI-generated /i.test(meta.alt_text||"")?" · AI":""))+'</span>':representative?'<span class="representative-label" title="Licensed photograph illustrating the topic, not a photo of this specific event">'+esc(tx("representative"))+'</span>':'')+
   '</a></div>'
   :'';
  const localizedCategory=i18n?.categoryName?.(s.category)||s.category;
  const category=currentTab==="top"?"#"+(i+1)+" / "+localizedCategory:localizedCategory;
  // Keep story cards editorially clean. Full source and photo information
  // remains on each article page; compact credit links remain beside each photo.
  return '<article class="story '+(i===0?'is-featured ':'')+(image?'has-photo':'is-text')+'" id="story-'+esc(s.slug)+'" data-id="'+esc(s.id)+'">'+
   imageMarkup+
   '<div class="story-content">'+
    '<div class="story-kicker"><span class="story-category">'+esc(category)+'</span>'+
    '<time class="story-date" datetime="'+esc(s.published_at)+'">'+esc(gwStoryDate(s.published_at))+'</time></div>'+
    '<h2 class="story-title">'+storyTitle+'</h2>'+
    '<p class="story-desc">'+esc(displaySummary)+(s.slug.startsWith("gov-")&&!/[.!?…]\\s*$/.test(displaySummary)?"…":"")+'</p>'+
    (translationPending?'<p class="translation-pending">'+esc(tx("pending"))+'</p>':'')+
   '</div></article>';
 }).join("");
 const nextMarkup='<div class="feed-shell">'+header+
  '<div class="stories-grid" aria-label="GoodWorld '+(currentTab==="top"?"top stories":"latest stories")+'">'+cards+'</div>'+
  gwFeedFooter()+'</div>';
 // Avoid resetting loaded images on identical render requests.
 if(gwLastRenderedMarkup===nextMarkup&&feed.querySelector(".stories-grid"))return;
 if(!gwHydrateHero(nextMarkup))feed.innerHTML=nextMarkup;
 gwLastRenderedMarkup=nextMarkup;
 feed.scrollTop=position;
 gwObserveStoryViews();
}
// Photo failures produce text-first cards, never an unrelated image or broken icon.
feed.addEventListener("error",e=>{
 const image=e.target;
 if(!(image instanceof HTMLImageElement)||!image.classList.contains("photo"))return;
 const story=image.closest(".story");
 image.closest(".story-media")?.remove();
 story?.classList.remove("has-photo");
 story?.classList.add("is-text");
},true);
// Fetch rights metadata alongside every feed update. In particular, the quiet
// background refresh must not render newly published stories with stale credits.
async function fetchGoodworldImageRights(items){
 if(!items.length)return new Map();
 try{
  const {data:credits,error}=await client
   .from("goodworld_story_images")
   .select("story_id,image_url,credit,credit_url,alt_text,rights_url,image_license,image_rights_status,image_kind")
   .in("story_id",items.map(story=>story.id));
  if(error){console.warn("Photo credits unavailable",error.message);return null}
  return new Map((credits||[]).map(item=>[item.story_id,item]));
 }catch(err){console.warn("Photo credits unavailable",err);return null}
}
async function loadStories(preserveId){
 if(!client){showToast(ui("Unable to connect to news service"));return}
 const requestedTab=currentTab,requestId=++feedRequestSequence;
 const {data,error}=await client.rpc("get_goodworld_feed",{p_order:requestedTab});
 if(requestId!==feedRequestSequence||requestedTab!==currentTab)return;
 if(error){console.warn("Feed unavailable",error.message);showToast(ui("News temporarily unavailable"));return}
 const latest=data||[];
 const rights=await fetchGoodworldImageRights(latest);
 if(requestId!==feedRequestSequence||requestedTab!==currentTab)return;
 stories=latest;
 gwImageRights=rights||new Map();
 renderFeed();
 if(preserveId){const node=[...feed.querySelectorAll(".story")].find(x=>x.dataset.id===preserveId);node?.scrollIntoView({block:"start",behavior:"instant"})}
}
async function refreshSession(){if(!client)return;const {data}=await client.auth.getSession();session=data?.session??null}
if(client){
 client.auth.onAuthStateChange((_event,next)=>{
  session=next;
  if(_event==="PASSWORD_RECOVERY"){recoveryMode=true;setTimeout(()=>showPage("reset-password"),0);return}
  if(_event==="SIGNED_IN" && recoveryMode){setTimeout(()=>showPage("reset-password"),0);return}
  if(_event==="SIGNED_IN"||_event==="SIGNED_OUT"){
   loadStories();
   if(currentPage==="profile")showPage("profile");
  }
 });
 refreshSession().then(()=>{
  loadStories();
  if(googleReturn){
   history.replaceState(null,"",location.pathname);
   showPage("profile");
   showToast(session?.user?"Signed in with Google":"Google sign-in was not completed. Please try again.");
  }else if(callbackError){
   recoveryMode=false;
   history.replaceState(null,"",location.pathname);
   showPage("profile");
   showToast(ui("This email link has expired or is invalid. Please request a new link."));
  }else if(recoveryMode){showPage("reset-password")}
  else if(confirmationReturn){
   history.replaceState(null,"",location.pathname);
   if(session?.user)showToast(ui("Email confirmed. Welcome to GoodWorld!"));
   else {showPage("profile");showToast(ui("Email confirmation complete. Please sign in."))}
  }
 });
}else{
 feed.innerHTML='<div class="emptyfeed"><h1>GoodWorld</h1><p>News service could not be loaded. Please refresh this page.</p></div>';
}
function setFeedTab(tab){
 if(tab!=="new"&&tab!=="top")return;
 currentTab=tab;
 tabs.forEach(t=>{
  const selected=t.dataset.tab===tab;
  t.classList.toggle("selected",selected);
  t.setAttribute("aria-pressed",String(selected));
 });
 feed.scrollTop=0;
 loadStories();
}
tabs.forEach(t=>t.addEventListener("click",()=>setFeedTab(t.dataset.tab)));
tabs.forEach(t=>t.setAttribute("aria-pressed",String(t.dataset.tab===currentTab)));
async function quietlyRefreshFeed(){
 if(document.hidden||currentPage!=="feed"||feed.scrollTop>90||!client)return;
 const previousTop=stories[0]?.id;
 const requestedTab=currentTab,requestId=feedRequestSequence;
 const {data,error}=await client.rpc("get_goodworld_feed",{p_order:requestedTab});
 if(error||!data||requestId!==feedRequestSequence||requestedTab!==currentTab)return;
 const same=stories.length===data.length&&data.every((x,i)=>x.id===stories[i].id&&x.likes_total===stories[i].likes_total&&x.likes_today===stories[i].likes_today&&x.liked_by_me===stories[i].liked_by_me);
 const rights=await fetchGoodworldImageRights(data);
 if(requestId!==feedRequestSequence||requestedTab!==currentTab)return;
 const nextRights=rights||gwImageRights;
 const rightsChanged=data.some(s=>{
  const old=gwImageRights.get(s.id),now=nextRights.get(s.id);
  return (old?.image_url||"")!==(now?.image_url||"")||(old?.credit||"")!==(now?.credit||"")||(old?.image_rights_status||"")!==(now?.image_rights_status||"")||(old?.image_kind||"")!==(now?.image_kind||"");
 });
 if(same&&!rightsChanged)return;
 stories=data;gwImageRights=nextRights;renderFeed();
 if(previousTop&&stories[0]?.id!==previousTop)showToast(ui("Fresh good news just arrived ✳"));
}
window.addEventListener("goodworld:language-changed",()=>{if(currentPage==="feed")renderFeed();else if(currentPage!=="reset-password")showPage(currentPage)});
window.addEventListener("goodworld:translations-loaded",()=>{if(currentPage==="feed"&&i18n?.getLang()!=="en")renderFeed()});
setInterval(quietlyRefreshFeed,10*60*1000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)quietlyRefreshFeed()});
function showModal(title,body,buttonLabel="Got it"){
 modal.classList.remove("hidden");
 modal.innerHTML='<div class="dialog"><button class="close" aria-label="Close dialog" id="closeModal">×</button><span class="pill">GoodWorld</span><h2>'+esc(title)+'</h2><p>'+esc(body)+'</p><button class="primary" id="dismissModal">'+esc(buttonLabel)+'</button></div>';
 modal.querySelector("#closeModal").onclick=()=>modal.classList.add("hidden");
 modal.querySelector("#dismissModal").onclick=()=>modal.classList.add("hidden");
}
modal.addEventListener("click",e=>{if(e.target===modal)modal.classList.add("hidden")});
function authPrompt(){showPage("profile");showToast(ui("Sign in to like stories"))}
async function likeStory(id){
 if(!session?.user){authPrompt();return}
 const story=stories.find(s=>s.id===id);if(!story)return;
 const liked=!!story.liked_by_me;
 // Optimistic state while database updates.
 story.liked_by_me=!liked;
 story.likes_total=Math.max(0,Number(story.likes_total)+(liked?-1:1));
 story.likes_today=Math.max(0,Number(story.likes_today)+(liked?-1:1));
 renderFeed();
 const resp=liked
  ? await client.from("goodworld_likes").delete().eq("story_id",id).eq("user_id",session.user.id)
  : await client.from("goodworld_likes").insert({story_id:id,user_id:session.user.id});
 if(resp.error){showToast(ui("Could not save like"));await loadStories(id)}
 else{
  window.GWAnalytics?.track(liked?"unlike_story":"like_story",{
   content_type:"article",content_id:story.slug,story_category:story.category
  });
  await loadStories(id);
 }
}
async function shareStory(id){
 const s=stories.find(s=>s.id===id);if(!s)return;
 const chosenLanguage=i18n?.getLang()||"en";
 const editorialUrl=gwEditorialUrl(s);
 const preview=gwShareManifest.has(s.slug)?
  GW_SITE+"/news/"+encodeURIComponent(s.slug)+".html?lang="+encodeURIComponent(chosenLanguage):null;
 const url=(chosenLanguage==="en"&&editorialUrl)||preview||location.origin+newsLink(s);
 try{
  let method="dialog";
  if(navigator.share){await navigator.share({title:i18n?.translated(s)?.title||s.title,text:"GoodWorld · "+(i18n?.translated(s)?.title||s.title),url});method="native"}
  else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);showToast(ui("Story link copied"));method="clipboard"}
  else showModal("Share this story",url,"Close");
  window.GWAnalytics?.track("share",{method,content_type:"article",content_id:s.slug});
 }catch(e){if(e.name!=="AbortError")showToast(ui("Could not open share menu"))}
}
feed.addEventListener("click",e=>{
 const articleLink=e.target.closest(".story-permalink");
 if(articleLink){
  const item=articleLink.closest(".story");
  const story=stories.find(s=>s.id===item?.dataset.id);
  if(story)window.GWAnalytics?.track("select_content",{content_type:"article",content_id:story.slug});
 }
 const b=e.target.closest("[data-action]");if(!b)return;
 if(b.dataset.action==="like")likeStory(b.dataset.id);
 if(b.dataset.action==="share")shareStory(b.dataset.id);
});
function showPage(which){
 currentPage=which;
 window.GWAnalytics?.page(which==="feed"?"GoodWorld":which.charAt(0).toUpperCase()+which.slice(1),which==="feed"?"/":"/#"+which);
 if(which==="donate")window.GWAnalytics?.track("donate_open",{section:"donate"});nav.forEach(n=>n.classList.toggle("active",n.dataset.page===which));
 // The old switcher was removed when Latest / Top moved into the header.
 page.classList.toggle("hidden",which==="feed");feed.classList.toggle("hidden",which!=="feed");
 if(which==="feed"){page.innerHTML="";return}
 if(which==="reset-password"){
  page.innerHTML='<h1>Set a new password.</h1><p class="lead">Choose a new password for your GoodWorld account.</p><div class="panel"><form id="resetPasswordForm"><label for="newPassword">New password</label><input class="input" type="password" id="newPassword" autocomplete="new-password" minlength="10" required placeholder="At least 10 characters"/><label for="confirmPassword">Confirm new password</label><input class="input" type="password" id="confirmPassword" autocomplete="new-password" minlength="10" required placeholder="Repeat your password"/><button class="primary" type="submit">Save new password</button></form><p class="subtle" id="resetStatus" role="status">If you used a reset link from email, you can now choose a new password.</p><button class="secondary" id="backToSignIn" type="button">Back to sign in</button></div>';
  i18n?.localizeFragment?.(page);
  page.querySelector("#backToSignIn").onclick=()=>{recoveryMode=false;history.replaceState(null,"",location.pathname);showPage("profile")};
  page.querySelector("#resetPasswordForm").addEventListener("submit",async e=>{
   e.preventDefault();
   const form=e.currentTarget,status=page.querySelector("#resetStatus");
   if(!form.reportValidity())return;
   const p=form.querySelector("#newPassword").value;
   if(p!==form.querySelector("#confirmPassword").value){status.textContent=ui("Passwords do not match.");return}
   const {data:{session:active}}=await client.auth.getSession();
   if(!active){status.textContent=ui("Reset link has expired or is not valid. Request a new link from Profile.");return}
   const button=form.querySelector('button[type="submit"]');button.disabled=true;
   status.textContent=ui("Updating password…");
   const {error}=await client.auth.updateUser({password:p});
   button.disabled=false;
   if(error){status.textContent=error.message;return}
   recoveryMode=false;
   history.replaceState(null,"",location.pathname);
   showPage("profile");
   showToast(ui("Password successfully updated"));
  });
  return;
 }
 const pages={
  donate:'<h1>'+esc(tx("supportTitle"))+'</h1><p class="lead">'+esc(tx("supportLead"))+'</p><div class="panel paypal-donation-panel" id="paypalDonationPanel"></div><div class="panel" id="donationPanel"></div><p class="subtle">'+esc(tx("donationDisclosure"))+'</p>',
  profile:session?.user
  ? '<h1>Your GoodWorld</h1><p class="lead">'+esc(session.user.email)+'</p><div class="panel"><h2>You are signed in.</h2><p>Your likes are linked to this account across your devices.</p><button class="secondary" id="signOut">Sign out</button></div><div class="panel"><p>GoodWorld is free for everyone. Thanks for being part of it.</p></div>'
  : '<h1>Welcome to GoodWorld.</h1><p class="lead">Sign in to support your favorite positive stories.</p><div class="panel"><div id="googleAuthBox" class="google-auth-box" hidden><button type="button" id="googleSignIn" class="google-auth-button"><span class="google-auth-mark" aria-hidden="true">G</span><span>Continue with Google</span></button><p class="google-auth-divider"><span>or continue with email</span></p></div><form id="authForm"><label for="email">Email</label><input class="input" type="email" id="email" autocomplete="email" required placeholder="Your email"/><label for="password">Password</label><input class="input" type="password" id="password" autocomplete="current-password" minlength="8" required placeholder="At least 8 characters"/><button class="primary" id="signIn" type="submit">Sign in</button><button class="secondary" type="button" id="signUp">Create account</button><button class="password-link" type="button" id="forgotPassword">Forgot password?</button><button class="password-link" type="button" id="pasteRecoveryLink">Reset link not opening? Paste it here</button><div class="recovery-paste hidden" id="recoveryPaste"><label for="recoveryEmailLink">Paste the entire reset link from your email</label><textarea class="input" id="recoveryEmailLink" rows="3" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="https://…/auth/v1/verify?token=…&type=recovery"></textarea><button class="secondary" type="button" id="verifyRecoveryLink">Use this reset link</button><p class="subtle" id="pasteRecoveryStatus" role="status">Keep your reset link private. Never send it in a chat.</p></div></form><p class="subtle" id="authStatus">GoodWorld is free. An account is only needed to like stories. Email confirmation may be required.</p></div>'
 };
 page.innerHTML=pages[which]??"";
 i18n?.localizeFragment?.(page);
 page.querySelector("#backFeed")?.addEventListener("click",()=>showPage("feed"));
 if(which==="donate"){
  const paypalPanel=page.querySelector("#paypalDonationPanel");
  const paypalUrl=gwVerifiedPayPalUrl();
  paypalPanel.innerHTML='<h2>'+esc(tx("paypalTitle"))+'</h2>'+
   '<p>'+esc(tx("paypalDescription"))+'</p>'+
   (paypalUrl
    ? '<a class="paypal-donate-link" id="paypalDonateLink" href="'+esc(paypalUrl)+'" target="_blank" rel="noopener noreferrer" aria-label="Donate to GoodWorld securely with PayPal"><span class="paypal-donate-label">'+esc(tx("paypalButton"))+'</span><span class="paypal-donate-arrow" aria-hidden="true">↗</span></a><p class="subtle paypal-checkout-note">'+esc(tx("paypalCheckout"))+'</p>'
    : '<p class="paypal-pending" role="status">'+esc(tx("paypalUnavailable"))+'</p>');
  paypalPanel.querySelector("#paypalDonateLink")?.addEventListener("click",()=>{
   window.GWAnalytics?.track("donation_paypal_clicked",{method:"paypal"});
  });
  const donationPanel=page.querySelector("#donationPanel");
  donationPanel.innerHTML='<h2>'+esc(tx("cryptoTitle"))+'</h2>'+
   '<p>'+esc(tx("cryptoDescription"))+'</p>'+
   '<label for="donationChoice">'+esc(tx("cryptoLabel"))+'</label>'+
   '<select class="input" id="donationChoice" aria-label="Coin and blockchain network"></select>'+
   '<p class="donation-warning" id="donationNetworkNote" role="status"></p>'+
   '<div class="donation-qr" id="donationQr" aria-label="Wallet address QR code"></div>'+
   '<label for="donationAddress">'+esc(tx("cryptoAddress"))+'</label>'+
   '<textarea id="donationAddress" class="input wallet-address" rows="2" readonly aria-label="Donation receiving address"></textarea>'+
   '<button class="primary" type="button" id="copyDonationAddress">'+esc(tx("cryptoCopy"))+'</button>'+
   '<p class="subtle">'+esc(tx("cryptoNote"))+'</p>';
  const select=donationPanel.querySelector("#donationChoice");
  const addressInput=donationPanel.querySelector("#donationAddress");
  const warning=donationPanel.querySelector("#donationNetworkNote");
  const qrBox=donationPanel.querySelector("#donationQr");
  for(const [i,item] of GW_DONATION_OPTIONS.entries()){
   const opt=document.createElement("option");
   opt.value=String(i);
   opt.textContent=item.symbol+" · "+item.network;
   select.appendChild(opt);
  }
  function renderDonationChoice(){
   const item=GW_DONATION_OPTIONS[Number(select.value)]||GW_DONATION_OPTIONS[0];
   const address=GW_WALLETS[item.wallet];
   addressInput.value=address;
   warning.textContent=tx("cryptoWarning").replaceAll("%ASSET%",item.symbol).replaceAll("%NETWORK%",item.network);
   qrBox.textContent="";
   if(typeof window.qrcode==="function"){
    try{
     const qr=window.qrcode(0,"M");
     qr.addData(address);
     qr.make();
     const img=document.createElement("img");
     img.src=qr.createDataURL(5,4);
     img.alt="Scan to copy the "+item.network+" receiving address";
     img.width=210;img.height=210;
     qrBox.appendChild(img);
    }catch(error){qrBox.textContent=ui("QR code unavailable. Copy the verified address below.")}
   }else{qrBox.textContent=ui("QR code unavailable. Copy the address below.")}
  }
  select.addEventListener("change",()=>{
   renderDonationChoice();
   const item=GW_DONATION_OPTIONS[Number(select.value)]||GW_DONATION_OPTIONS[0];
   window.GWAnalytics?.track("donation_network_selected",{network:item.network});
  });
  donationPanel.querySelector("#copyDonationAddress").addEventListener("click",async()=>{
   const item=GW_DONATION_OPTIONS[Number(select.value)]||GW_DONATION_OPTIONS[0];
   const address=GW_WALLETS[item.wallet];
   try{
    if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(address);
    window.GWAnalytics?.track("donation_address_copied",{network:item.network});
    showToast(item.network+" address copied");
   }catch{
    addressInput.focus();addressInput.select();
    showToast(ui("Select and copy the address"));
   }
  });
  renderDonationChoice();
 }
 page.querySelector("#signOut")?.addEventListener("click",async()=>{await client.auth.signOut();showPage("feed");showToast(ui("Signed out"))});
 if(which==="profile"&&!session?.user){
 const form=page.querySelector("#authForm");
 const status=page.querySelector("#authStatus");
 // Keep the Google option hidden until Supabase reports a configured provider.
 const googleBox=page.querySelector("#googleAuthBox");
 if(googleBox && client){
  fetch(GW_URL+"/auth/v1/settings",{
   headers:{"apikey":GW_KEY},cache:"no-store"
  }).then(async response=>{
   if(!response.ok)throw Error("Auth provider status unavailable");
   return response.json();
  }).then(config=>{
   if(currentPage!=="profile"||page.querySelector("#googleAuthBox")!==googleBox||session?.user)return;
   if(config?.external?.google!==true)return;
   googleBox.hidden=false;
   googleBox.querySelector("#googleSignIn").addEventListener("click",async()=>{
    const button=googleBox.querySelector("#googleSignIn");
    if(button.disabled)return;
    button.disabled=true;
    status.textContent=ui("Connecting securely to Google…");
    try{
     const {error}=await client.auth.signInWithOAuth({
      provider:"google",options:{redirectTo:GW_SITE+"/?gw_google=1"}
     });
     if(error)throw error;
    }catch(error){
     status.textContent=ui("Google sign-in could not start. Please try again or use email.");
     button.disabled=false;
    }
   });
  }).catch(()=>{googleBox.hidden=true;});
 }
 let busy=false;
 async function submitAuth(create){
  if(busy||!form.reportValidity())return;
  busy=true;const btns=[...form.querySelectorAll("button")];btns.forEach(b=>b.disabled=true);
  const email=form.querySelector("#email").value.trim();const password=form.querySelector("#password").value;
  const {data,error}=create?await client.auth.signUp({email,password,options:{emailRedirectTo:GW_SITE+"/?gw_confirm=1"}}):await client.auth.signInWithPassword({email,password});
  busy=false;btns.forEach(b=>b.disabled=false);
  if(error){status.textContent=error.message;return}
  if(create&&!data?.session){status.textContent=ui("Check your email to confirm your account, then return here to sign in.")}
  else{session=data?.session??session;showPage("feed");showToast(create?ui("Account created"):ui("Welcome back"));loadStories()}
 }
 form.addEventListener("submit",e=>{e.preventDefault();submitAuth(false)});
 form.querySelector("#signUp").addEventListener("click",()=>submitAuth(true));
 form.querySelector("#pasteRecoveryLink").addEventListener("click",()=>{
  form.querySelector("#recoveryPaste").classList.toggle("hidden");
 });
 form.querySelector("#verifyRecoveryLink").addEventListener("click",async()=>{
  const status=form.querySelector("#pasteRecoveryStatus");
  const pasted=form.querySelector("#recoveryEmailLink").value.trim();
  let tokenHash;
  try{
   const link=new URL(pasted);
   const expected=new URL(GW_URL);
   if(link.origin!==expected.origin || link.pathname!=="/auth/v1/verify" || link.searchParams.get("type")!=="recovery"){
    status.textContent=ui("This does not look like a GoodWorld password reset link.");return;
   }
   tokenHash=link.searchParams.get("token")||link.searchParams.get("token_hash");
   if(!tokenHash || tokenHash.length>4096 || !/^[A-Za-z0-9_-]+$/.test(tokenHash)){
    status.textContent=ui("The link does not contain a valid reset token. Request a new email.");return;
   }
  }catch{status.textContent=ui("Paste the full link beginning with https:// from your password reset email.");return}
  const button=form.querySelector("#verifyRecoveryLink");
  button.disabled=true;status.textContent=ui("Checking secure reset link…");
  recoveryMode=true;
  const {data,error}=await client.auth.verifyOtp({token_hash:tokenHash,type:"recovery"});
  button.disabled=false;
  form.querySelector("#recoveryEmailLink").value="";
  if(error){
   recoveryMode=false;
   status.textContent=ui("Link could not be verified. It may already have been used. Request a new email, then copy its link without opening it.");
   return;
  }
  session=data?.session||session;
  history.replaceState(null,"",location.pathname+"?gw_reset=1");
  showPage("reset-password");
 });
 form.querySelector("#forgotPassword").addEventListener("click",async()=>{
  const emailInput=form.querySelector("#email");
  const email=emailInput.value.trim();
  if(!email || !emailInput.checkValidity()){
    status.textContent=ui("Enter your account email above, then tap Forgot password?.");
    emailInput.focus();return;
  }
  const btn=form.querySelector("#forgotPassword");
  btn.disabled=true;status.textContent=ui("Sending password reset email…");
  const {error}=await client.auth.resetPasswordForEmail(email,{
    redirectTo:GW_SITE+"/?gw_reset=1"
  });
  btn.disabled=false;
  const limited=!!error&&(error.status===429||/rate limit|too many requests/i.test(error.message||""));
  status.classList.toggle("limit-warning",limited);
  if(limited){
   status.textContent=ui("GoodWorld email delivery is temporarily limited. Please do not retry repeatedly. Try later or paste a new, unused reset link from your inbox.");
  }else if(error){
   status.textContent=ui("Could not send reset email: ")+error.message;
  }else{
   status.textContent=ui("If this email belongs to a GoodWorld account, a password reset link is on its way. Check Inbox and Spam. Copy the link without opening it if it does not redirect correctly.");
  }
 });
 }
}
nav.forEach(n=>n.addEventListener("click",()=>{closeMenu();showPage(n.dataset.page)}));
document.getElementById("join").addEventListener("click",()=>{closeMenu();showPage("donate")});
const hash=decodeURIComponent(location.hash.slice(1));if(hash.startsWith("story-")){const originalLoad=loadStories;setTimeout(()=>{const slug=hash.slice(6);document.getElementById("story-"+slug)?.scrollIntoView({block:"start"})},1900)}
