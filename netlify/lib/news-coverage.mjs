import {parse} from './headlines.mjs';
import {searchNews} from './news-search.mjs';
import {sourceArticle} from './news-images.mjs';
import {extractArticle} from './news-summary.mjs';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const stop=new Set('de la el al lo un en es su ha se si no le me mi te tu ya por con del los las que una uno of for para como desde sobre entre tras ante contra noticia noticias nuevo nueva nuevos nuevas ultimo ultima dice dijo tras tiene durante esta este estos estas the and with from'.split(' '));
const words=s=>new Set((norm(s).match(/[a-z0-9]{2,}/g)||[]).filter(w=>!stop.has(w)));
const host=s=>{try{return new URL(s).hostname.toLowerCase().replace(/^www\./,'')}catch{return null}};
export function coverageCandidates(original,rows){
 const date=Date.parse(original.publishedAt),tokens=words(original.title),publisher=host(original.sourceUrl),seen=new Set(),counts=new Map();
 return rows.map((a,order)=>({a,order,score:[...words(a.title)].filter(w=>tokens.has(w)).length})).filter(({a,score})=>a.id!==original.id&&norm(a.source)!==norm(original.source)&&host(a.sourceUrl)&&host(a.sourceUrl)!==publisher&&Number.isFinite(Date.parse(a.publishedAt))&&Math.abs(Date.parse(a.publishedAt)-date)<=7*86400000&&score>=2).sort((a,b)=>b.score-a.score||a.order-b.order).filter(({a})=>{const pub=host(a.sourceUrl),key=pub+'|'+norm(a.title)+'|'+a.publishedAt;if(seen.has(key)||(counts.get(pub)||0)>=2)return false;seen.add(key);counts.set(pub,(counts.get(pub)||0)+1);return true;}).slice(0,9).map(x=>x.a);
}
export function coverageQueries(article,extra=[]){
 const full=article.title.replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().slice(0,220);
 const terms=full.split(/\s+/).filter(w=>w.length>=2&&!stop.has(norm(w)));
 const keywords=terms.slice(0,8).join(' '),tailQuery=terms.slice(-4).join(' ');
 const anchors=(article.title.match(/\b[A-ZÁÉÍÓÚÑ][\p{L}\p{N}]{1,}/gu)||[]).filter(w=>!stop.has(norm(w))).slice(0,2);const tail=[...words(full)].slice(-2);const focused=[...new Set([...anchors,...tail])].join(' ');
 const seen=new Set();return [full,keywords,tailQuery,focused,...extra.filter(x=>typeof x==='string'&&x.length<=220).slice(0,1)].filter(q=>{const key=[...words(q)].join(' ');if(!key||seen.has(key))return false;seen.add(key);return true;}).slice(0,3);
}
export async function findCoverage(article,{read,search=searchNews,resolve=sourceArticle,queries=[],budgetMs=18000}={}){
 // Fixed public RSS discovery; metadata only locates documents, never becomes evidence.
 const signal=AbortSignal.timeout(budgetMs),started=Date.now();
 try{
 const groups=await Promise.all(coverageQueries(article,queries).map(async query=>{try{const url='https://news.google.com/rss/search?'+new URLSearchParams({q:query,hl:'es-419',gl:'CL',ceid:'CL:es-419'});if(!read)return (await search(query.slice(0,160))).articles;const rss=await read(url,0,false,{signal,timeoutMs:5000});return parse(rss.text,'coverage');}catch{return []}}));
 const candidates=coverageCandidates(article,groups.flat()),found=[];let next=0;
 async function worker(){while(next<candidates.length&&!signal.aborted&&found.length<3){const a=candidates[next++];try{const page=await resolve(a,{signal,budgetMs:Math.max(1,Math.min(7000,budgetMs-(Date.now()-started)))});if(!page||host(page.url)!==host(a.sourceUrl))continue;const paragraphs=extractArticle(page.text,a.title);if(paragraphs?.length)found.push({article:a,url:page.url,paragraphs});}catch{}}}
 await Promise.all([worker(),worker(),worker()]);return found.slice(0,3);
 }catch{return []}
}
export function verifiedCoverageMatches(value,candidates){
 if(!Array.isArray(value))return [];
 const selected=new Set();for(const m of value){if(!Number.isInteger(m?.index)||m.index<0||m.index>=candidates.length||!Number.isInteger(m.paragraph)||typeof m.evidence!=='string'||m.evidence.length<20)continue;const p=candidates[m.index].paragraphs.find(p=>p.id===m.paragraph);if(p?.text.includes(m.evidence))selected.add(m.index);}
 return candidates.filter((_,i)=>selected.has(i)).slice(0,3);
}
export function combineCoverage(documents){
 const sources=[],paragraphs=[];
 for(const doc of documents){const source=sources.length+1;sources.push({id:source,name:doc.article.source,url:doc.url,publishedAt:doc.article.publishedAt,title:doc.article.title});for(const p of doc.paragraphs)paragraphs.push({id:paragraphs.length+1,text:p.text,source});}return {sources,paragraphs};
}
