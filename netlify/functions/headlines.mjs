import {filterStoredBriefing} from '../lib/news-briefing.mjs';
import { headlines } from '../lib/headlines.mjs';
import {getStore} from '@netlify/blobs';
import {readyNews} from '../lib/prepared-news.mjs';
import {devEditionHost} from '../lib/daily-edition-store.mjs';
import {apaArticles,apaPublisher,apaTopic,apaURL} from '../lib/apa-press.mjs';
export default async function(req,context) {
 if(req.method!=='GET')return new Response('Method not allowed',{status:405});
 const data=structuredClone(await headlines());
 try{
  const snapshot=await getStore({name:'atlas-dev-prepared-news',consistency:'strong'}).get('current',{type:'json'});
  const ready=readyNews(snapshot?.articles||[]),merged=new Map(data.articles.map(a=>[a.id,a]));
  for(const a of ready)merged.set(a.id,{...merged.get(a.id),...a});
  data.articles=[...merged.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));data.preparedCount=ready.length;data.preparedAt=snapshot?.updatedAt||null;
  data.briefing=filterStoredBriefing(await getStore({name:'atlas-dev-prepared-news',consistency:'strong'}).get('briefing',{type:'json'}),ready);
 }catch{console.warn('Atlas prepared feed temporarily unavailable');}
 if(devEditionHost(req,context)){
  const articles=apaArticles();
  data.articles=[...articles,...data.articles].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
  data.sources.push({id:apaPublisher.id,label:apaPublisher.label,kind:apaPublisher.kind,url:apaURL,status:'ok',count:articles.length});
  data.topics.push(apaTopic);
 }
 const ok=data.sources.some(s=>s.status==='ok')||data.preparedCount>0;
 return Response.json(data,{status:ok?200:502,headers:{'Cache-Control':ok?'public, max-age=30, stale-while-revalidate=60':'no-store'}});
}
