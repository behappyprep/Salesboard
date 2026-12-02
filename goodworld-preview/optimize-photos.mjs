// Responsive, licensed images generated during every deployment. Never modifies DB originals.
import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
const hash=b=>createHash("sha256").update(b).digest("hex");
const hosts=new Set(["upload.wikimedia.org","thumb.wikimedia.org","images.pexels.com","www.nasa.gov","science.nasa.gov","media.springernature.com","www.fisheries.noaa.gov","www.khm.uio.no","jdmpmrhyjitmjyjuhtds.supabase.co"]);
const max=32*1024*1024;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let variants=Object.create(null);
const hints={feed:"(max-width: 640px) calc(100vw - 34px), (max-width: 960px) calc(100vw - 64px), (max-width: 1324px) calc((100vw - 64px) * 0.667), 840px",card:"(max-width: 640px) calc(100vw - 34px), (max-width: 960px) calc((100vw - 64px) * 0.5), (max-width: 1324px) calc((100vw - 64px) * 0.333), 420px",article:"(max-width: 700px) 100vw, 850px",thumb:"(max-width: 700px) 100vw, 360px"};
function attrs(url,esc,usage,v){
 if(!Array.isArray(v)||!v.length)return 'src="'+esc(url)+'"';
 return 'src="'+esc(v[0].url)+'" srcset="'+esc(v.map(x=>x.url+" "+x.width+"w").join(", "))+'" sizes="'+(hints[usage]||hints.article)+'"';
}
export function photoAttrs(url,usage="article"){return attrs(url,escape,usage,variants[url]);}
// Prefer a verified, locally served preview at least 1200px wide; no upscaling.
export function editorialPreview(url){
 const large=variants[url]?.filter(v=>v.width>=1200).at(-1);
 return large?{url:"https://www.goodworld.news"+large.url,width:large.width}:{url,width:null};
}
function safe(value){
 const u=new URL(value);
 if(u.protocol!=="https:"||u.port||u.username||u.password||!hosts.has(u.hostname))throw Error("unapproved host");
 if(u.hostname==="jdmpmrhyjitmjyjuhtds.supabase.co"&&!u.pathname.startsWith("/storage/v1/object/public/goodworld-media/"))throw Error("unapproved bucket");
 return u;
}
function allowed(r){return r?.image_rights_status==="allowed_auto"&&/^https:\/\//.test(r.credit_url||"")&&String(r.credit||"").trim().length>=3&&String(r.alt_text||"").trim().length>=20&&/^(CC BY(?:-SA)? [234]\.0|CC0(?: 1\.0)?|Public domain(?: \([^)]*\))?|Pexels License|NASA media usage guidelines|NOAA federal government image)$/i.test(String(r.image_license||"").trim())&&/^https:\/\//.test(r.rights_url||"");}
// Wikimedia shares limits across upload and thumbnail hosts. Serialize and pace
// requests, respect Retry-After; retry transient failures on later builds.
const hostTails=new Map(),hostNext=new Map();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function pacedFetch(u,options){
 const group=u.hostname.endsWith(".wikimedia.org")?"wikimedia":u.hostname;
 const previous=hostTails.get(group)||Promise.resolve();
 let release;
 const tail=new Promise(resolve=>{release=resolve;});
 hostTails.set(group,tail);
 await previous.catch(()=>{});
 try{
  const delay=Math.max(0,(hostNext.get(group)||0)-Date.now());
  if(delay>30000)throw Error("source rate limited; retry on next build");
  if(delay)await sleep(delay);
  const response=await fetch(u,{...options,signal:AbortSignal.timeout(18000)});
  const gap=group==="wikimedia"?900:180;
  if(response.status===429||response.status===503){
   const retry=response.headers.get("retry-after");
   const parsed=retry?(Number.isFinite(Number(retry))?Number(retry)*1000:Date.parse(retry)-Date.now()):10000;
   hostNext.set(group,Date.now()+Math.max(gap,Number.isFinite(parsed)?parsed:10000));
  }else hostNext.set(group,Date.now()+gap);
  return response;
 }finally{release();if(hostTails.get(group)===tail)hostTails.delete(group);}
}
async function download(value){
 let u=safe(value);
 for(let i=0;i<4;i++){
  const r=await pacedFetch(u,{redirect:"manual",headers:{"User-Agent":"GoodWorldNews/1.0 (https://www.goodworld.news/contact.html; responsive editorial images)",Accept:"image/jpeg,image/png,image/webp"}});
  if([301,302,303,307,308].includes(r.status)){const loc=r.headers.get("location");await r.body?.cancel();if(!loc)throw Error("missing redirect");u=safe(new URL(loc,u).href);continue;}
  const mime=(r.headers.get("content-type")||"").split(";")[0].toLowerCase();
  if(!r.ok||!["image/jpeg","image/png","image/webp"].includes(mime)||Number(r.headers.get("content-length"))>max||!r.body){await r.body?.cancel();throw Error("image HTTP "+r.status+" "+mime);}
  const chunks=[];let total=0;const rd=r.body.getReader();
  try{while(true){const {done,value}=await rd.read();if(done)break;total+=value.length;if(total>max)throw Error("image too large");chunks.push(Buffer.from(value));}}
  finally{await rd.cancel().catch(()=>{});}
  return Buffer.concat(chunks,total);
 }
 throw Error("too many redirects");
}
async function sharpModule(cache){
 const deps=path.join(cache,"deps");await fs.mkdir(deps,{recursive:true});
 const req=createRequire(path.join(deps,"package.json"));
 try{return req("sharp");}catch{}
 await promisify(execFile)("npm",["install","--prefix",deps,"--no-save","--no-package-lock","--no-audit","--no-fund","sharp@0.35.6"],{timeout:120000,maxBuffer:2*1024*1024});
 return req("sharp");
}
async function encode(sharp,bytes){
 const opts={limitInputPixels:80_000_000,failOn:"error"};
 const m=await sharp(bytes,opts).metadata();
 if(!["jpeg","png","webp"].includes(m.format)||(m.pages||1)>1)throw Error("unsupported raster");
 const result=[];
 for(const width of [480,640,720,960,1280]){
  const {data,info}=await sharp(bytes,opts).rotate().resize({width,height:width,fit:"inside",withoutEnlargement:true}).webp({quality:width<=960?70:76,effort:3}).toBuffer({resolveWithObject:true});
  if(!result.some(x=>x.width===info.width))result.push({data,width:info.width});
 }
 return result;
}
export async function buildPhotoVariants(out,rows,photos){
 const target=path.join(out,"optimized-photos");
 await fs.rm(target,{recursive:true,force:true});await fs.mkdir(target,{recursive:true});
 variants=Object.create(null);
 const verified=new Set(rows.filter(s=>s.status==="published"&&s.image_url&&photos.get(s.id)?.image_url===s.image_url&&photos.get(s.id)?.image_rights_status==="allowed_auto").map(s=>s.image_url));
 const candidates=new Set(rows.filter(s=>verified.has(s.image_url)&&photos.get(s.id)?.image_url===s.image_url&&allowed(photos.get(s.id))).map(s=>s.image_url));
 const cache=path.resolve(process.env.GOODWORLD_IMAGE_CACHE_DIR||(process.env.XDG_CACHE_HOME?path.join(process.env.XDG_CACHE_HOME,"goodworld-responsive-photos-v1"):".goodworld-image-cache"));
 let sharp=null,errors=[];
 if(candidates.size)try{
  sharp=await sharpModule(cache);
  const sample=await sharp({create:{width:1600,height:1000,channels:3,background:"#447755"}}).png().toBuffer();
  const test=await encode(sharp,sample);
  if(test.length!==5||test[0].width!==480||test[2].width!==720||test[4].width!==1280||test.some(x=>x.data.toString("ascii",8,12)!=="WEBP"))throw Error("encoder self-test failed");
  console.log("GoodWorld responsive image encoder self-test passed");
 }catch(e){sharp=null;errors.push("Encoder unavailable: "+String(e.message).slice(0,200));}
 let sourceBytes=0,optimizedBytes=0,completed=0,cacheHits=0;
 const queue=[...candidates];
 async function one(url){
  const dir=path.join(cache,hash("gw-webp-v2:"+url));
  try{
   safe(url);
   let files=[],originalSize=0;
   try{
    const meta=JSON.parse(await fs.readFile(path.join(dir,"meta.json"),"utf8"));
    if(Date.now()-meta.checkedAt>7*86400000||!Array.isArray(meta.widths)||!meta.widths.length)throw Error("expired cache");
    originalSize=meta.originalSize;
    for(const width of meta.widths){if(!Number.isInteger(width)||width<1||width>1280)throw Error("invalid cache width");const data=await fs.readFile(path.join(dir,width+".webp"));if(data.toString("ascii",8,12)!=="WEBP")throw Error("invalid cache");files.push({width,data});}
    cacheHits++;
    // Extend previous two-size cache without downloading the original again.
    const largest=files.reduce((a,b)=>a.width>b.width?a:b);
    let expanded=false;
    for(const width of [480,720,960]){if(width>=largest.width||files.some(f=>f.width===width))continue;const {data,info}=await sharp(largest.data).resize({width,height:width,fit:"inside",withoutEnlargement:true}).webp({quality:76,effort:3}).toBuffer({resolveWithObject:true});if(!files.some(f=>f.width===info.width)){files.push({width:info.width,data});await fs.writeFile(path.join(dir,info.width+".webp"),data);expanded=true;}}
    if(expanded)await fs.writeFile(path.join(dir,"meta.json"),JSON.stringify({...meta,widths:files.map(x=>x.width).sort((a,b)=>a-b)}));
   }catch{
    const bytes=await download(url);originalSize=bytes.length;files=await encode(sharp,bytes);
    await fs.mkdir(dir,{recursive:true});for(const f of files)await fs.writeFile(path.join(dir,f.width+".webp"),f.data);
    await fs.writeFile(path.join(dir,"meta.json"),JSON.stringify({checkedAt:Date.now(),originalSize,widths:files.map(x=>x.width)}));
   }
   const list=[];
   files.sort((a,b)=>a.width-b.width);
   for(const f of files){const name=hash(f.data).slice(0,32)+"-"+f.width+".webp";await fs.writeFile(path.join(target,name),f.data);list.push({url:"/optimized-photos/"+name,width:f.width});optimizedBytes+=f.data.length;}
   if(list.length){variants[url]=list;completed++;sourceBytes+=originalSize;}
  }catch(e){errors.push({host:new URL(url).hostname,reason:String(e.message).slice(0,160)});}
 }
 if(sharp)await Promise.all(Array.from({length:5},async()=>{while(queue.length)await one(queue.shift());}));
 const report={checked_at:new Date().toISOString(),verified:verified.size,eligible:candidates.size,skipped_by_license:verified.size-candidates.size,optimized:completed,source_bytes:sourceBytes,variant_bytes:optimizedBytes,cache_hits:cacheHits,failed:candidates.size-completed,errors:errors.slice(0,30)};
 await fs.writeFile(path.join(out,"photo-performance.json"),JSON.stringify(report,null,2));
 await fs.writeFile(path.join(out,"gw-photo-variants.js"),'window.GW_PHOTO_VARIANTS='+JSON.stringify(variants)+';\n(function(){const hints='+JSON.stringify(hints)+';const attrs='+attrs.toString()+';window.GW_PHOTO_ATTRS=(url,esc,usage)=>attrs(url,esc,usage,window.GW_PHOTO_VARIANTS[url]);})();\n');
 console.log("GoodWorld photo performance:",JSON.stringify(report));
 return report;
}
