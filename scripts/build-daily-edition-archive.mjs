import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {load} from 'cheerio';
import {cutoffFor,editionId,selectStories,validDay} from '../netlify/lib/daily-edition.mjs';

const [first='2026-10-14',last='2026-12-04',mode]=process.argv.slice(2);
if(!validDay(first)||!validDay(last)||first>last)throw Error('Rango inválido');
const output=new URL('../netlify/lib/daily-edition-archive.json',import.meta.url);
const fill=mode==='--complete';
const existing=fill?JSON.parse(await readFile(output,'utf8')).editions:{};
const coop='https://www.cooperativa.cl';
const cnn='https://www.cnnchile.com';
const publishers=new Map([[coop,'Cooperativa'],[cnn,'CNN Chile']]);
const nextRequest=new Map();
const pageCache=new Map();
const days=[];
for(let t=Date.parse(first);t<=Date.parse(last);t+=86400_000)days.push(new Date(t).toISOString().slice(0,10));

async function fetchPage(url,limit=220_000){
 const origin=new URL(url).origin;
 if(!publishers.has(origin))return null;
 const at=Math.max(Date.now(),nextRequest.get(origin)||0);
 nextRequest.set(origin,at+250);
 if(at>Date.now())await new Promise(resolve=>setTimeout(resolve,at-Date.now()));
 try{
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'AtlasEditorialArchive/1.0'}});
  if(!response.ok)return null;
  const reader=response.body.getReader();
  const chunks=[];
  let size=0;
  while(size<limit){
   const {done,value}=await reader.read();
   if(done)break;
   chunks.push(value);
   size+=value.length;
  }
  if(size>=limit)await reader.cancel();
  return Buffer.concat(chunks).toString('utf8');
 }catch{return null;}
}

const datePart=value=>value?.slice(0,10);
const isoUTC=value=>{
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value||''))return null;
 const t=Date.parse(value);
 return Number.isFinite(t)?new Date(t).toISOString():null;
};
const topics=['politica','economia','deportes','conflictos','ciencia','salud','cultura','tecnologia'];
function classify(url,title){
 const p=new URL(url).pathname;
 if(/\/(opinion|editorial)\//.test(p))return [];
 if(/\/(deportes|futbol)\//.test(p))return ['deportes'];
 if(/\/(economia|negocios|mercados|finanzas)\//.test(p)||/Banco Central|inflaci[oó]n|desempleo|\bd[oó]lar\b|\bPIB\b/i.test(title))return ['economia'];
 if(/\/(mundo|internacional)\//.test(p))return ['conflictos'];
 if(/\/(ciencia|medio-ambiente|clima)\//.test(p)||/lluvia|temporal|sismo|incendio forestal/i.test(title))return ['ciencia'];
 if(/\/(salud|educacion|servicios)\//.test(p)||/hospital|vacunaci[oó]n/i.test(title))return ['salud'];
 if(/\/(cultura|magazine|espectaculos)\//.test(p))return ['cultura'];
 if(/\/(tecnologia|bits)\//.test(p))return ['tecnologia'];
 if(/\/politica\//.test(p)||/Gobierno|Congreso|La Moneda|Kast|ministro|senado|diputad[oa]|Constituci[oó]n/i.test(title))return ['politica'];
 return [/\/pais\//.test(p)?'salud':'cultura'];
}
function candidate(url,title,hint){
 if(!publishers.has(new URL(url).origin)||!hint)return null;
 const draft=title||new URL(url).pathname.split('/').filter(Boolean).at(-1).replaceAll('-',' ');
 if(/^(?:EN VIVO|VIDEO|FOTOS|IMÁGENES)\b|hor[oó]scopo|d[oó]nde ver|resultados de la ida/i.test(draft)||draft.length<18)return null;
 const categories=classify(url,draft);
 return categories.length?{url,hint,topic:categories[0]}:null;
}

async function coopDay(day){
 const address=coop+'/noticias/site/cache/nroedic/todas/'+day.replaceAll('-','')+'.html';
 const html=await fetchPage(address,900_000);
 if(!html)return [];
 const $=load(html),rows=new Map();
 $('.fecha-publicacion a[href]').each((_index,element)=>{
  const url=new URL($(element).attr('href'),coop).href;
  const path=new URL(url).pathname;
  const time=path.match(/\/(\d{4}-\d{2}-\d{2})\/(\d{2})(\d{2})(\d{2})\.html$/);
  if(!time||time[1]!==day||rows.has(url))return;
  // Filename time is a discovery hint only. datePublished is required below.
  const utc=cutoffFor(day,'manana').getTime()+(Number(time[2])-9)*3600_000+Number(time[3])*60000+Number(time[4])*1000;
  const row=candidate(url,$(element).text().trim(),new Date(utc).toISOString());
  if(row)rows.set(url,row);
 });
 return [...rows.values()];
}
async function cnnMonth(month){
 const text=await fetchPage(cnn+'/_files/sitemaps/'+month.replace('-','/')+'.xml',3_000_000);
 if(!text)return [];
 const $=load(text,{xmlMode:true});
 return $('url').toArray().flatMap(node=>{
  const row=candidate($(node).children('loc').text(),$(node).find('image\\:caption').text(),isoUTC($(node).children('lastmod').text()));
  return row?[row]:[];
 });
}

async function verify(url){
 if(pageCache.has(url))return pageCache.get(url);
 const loading=(async()=>{
  const text=await fetchPage(url);
  if(!text)return null;
  const $=load(text);
  const publisher=new URL(url).origin;
  const publishedAt=isoUTC($('meta[property="article:published_time"]').attr('content')||
      text.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1]);
  const title=($('meta[property="og:title"]').attr('content')||$('h1').first().text()).trim().replace(/\s*[|–-]\s*(?:Cooperativa\.cl|CNN Chile)$/i,'');
  if(!publishedAt||!title||!candidate(url,title,publishedAt))return null;
  return {id:createHash('sha256').update(url).digest('hex'),title,source:publishers.get(publisher),
   sourceUrl:publisher,url,publishedAt,topics:classify(url,title)};
 })();
 pageCache.set(url,loading);
 return loading;
}

async function pool(input,concurrency,task){
 const values=new Array(input.length);
 let cursor=0;
 const jobs=Array.from({length:concurrency},async()=>{
  while(cursor<input.length){
   const index=cursor++;
   values[index]=await task(input[index],index);
  }
 });
 await Promise.all(jobs);
 return values;
}

const yesterday=day=>new Date(Date.parse(day)-86400_000).toISOString().slice(0,10);
const allSlots=days.flatMap(day=>['manana','noche'].map(slot=>({day,slot})));
const slots=allSlots.filter(({day,slot})=>!existing[day+'/'+slot]);
const searchDays=fill?[...new Set(slots.flatMap(({day})=>[yesterday(day),day]))]:[yesterday(first),...days];
const months=[...new Set(searchDays.map(day=>day.slice(0,7)))];
const [cnnIndex,coopIndex]=await Promise.all([Promise.all(months.map(cnnMonth)),pool(searchDays,4,coopDay)]);
const cnnRows=cnnIndex.flat();
const coopRows=coopIndex.flat();
console.log('Índices',{'CNN Chile':cnnRows.length,Cooperativa:coopRows.length});
const news=[...cnnRows,...coopRows];

function previousCutoff(day,slot){
 if(slot==='noche')return cutoffFor(day,'manana');
 return cutoffFor(yesterday(day),'noche');
}

async function makeEdition({day,slot}){
 const cutoff=cutoffFor(day,slot);
 const previous=fill?cutoffFor(yesterday(day),slot):previousCutoff(day,slot);
 const priorKey=slot==='manana'?yesterday(day)+'/noche':day+'/manana';
 const excluded=new Set((existing[priorKey]?.stories||[]).map(story=>story.url));
 const candidates=new Map();
 for(const origin of publishers.keys()){
  const rows=news.filter(row=>row.url.startsWith(origin+'/')&&!excluded.has(row.url)&&Date.parse(row.hint)>+previous&&Date.parse(row.hint)<=+cutoff)
   .sort((a,b)=>b.hint.localeCompare(a.hint));
  const uniqueTopics=topics.flatMap(topic=>rows.find(row=>row.topic===topic)||[]);
  candidates.set(origin,[...new Set([...uniqueTopics,...rows])].slice(0,8));
 }
 const checked=[];
 const groups=[...candidates.values()];
 let stories=[];
 for(let i=0;i<8;i+=2){
  const round=groups.flatMap(list=>list.slice(i,i+2));
  const articles=await Promise.all(round.map(row=>verify(row.url)));
  checked.push(...articles.filter(article=>article&&Date.parse(article.publishedAt)>+previous&&Date.parse(article.publishedAt)<=+cutoff));
  stories=selectStories(checked,cutoff);
  if(stories.length===4)break;
 }
 if(stories.length<3)return {day,slot};
 return {day,slot,edition:{id:editionId(day,slot),date:day,slot,cutoffAt:cutoff.toISOString(),publishedAt:null,historical:true,stories,image:null}};
}

const rebuilt=await pool(slots,3,async(slot,index)=>{
 const entry=await makeEdition(slot);
 if(index%12===0)console.log('Revisado',slot.day,slot.slot,entry.edition?.stories.length||0);
 return entry;
});
const completed=Object.fromEntries(rebuilt.filter(row=>row.edition).map(row=>[row.day+'/'+row.slot,row.edition]));
const editions=Object.fromEntries(Object.entries({...existing,...completed}).sort(([a],[b])=>a.localeCompare(b)));
const gaps=rebuilt.filter(row=>!row.edition).map(row=>row.day+'/'+row.slot);
await writeFile(output,JSON.stringify({first,last,editions},null,1)+'\n');
console.log('Archivo',Object.keys(editions).length,'de',allSlots.length,'ediciones. Huecos:',gaps.join(', ')||'ninguno');
