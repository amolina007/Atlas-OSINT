import {createReadingCache} from './observatorio-reading-cache.mjs';
// No queue, observer or timer: only an explicit reader action may call load().
export function createReadingLoader({storage,fetcher=fetch,now=Date.now,onReady=()=>{},onSettled=()=>{},retryMs=60000}={}){
 const cache=createReadingCache(storage),pending=new Map(),failures=new Map();
 const get=article=>article.reading?.status==='ready'?article.reading:cache.get(article.id);
 const retryAfter=article=>Math.max(0,(failures.get(article.id)?.until||0)-now());
 function load(article){
  const saved=get(article);if(saved)return Promise.resolve(saved);
  if(pending.has(article.id))return pending.get(article.id);
  if(retryAfter(article))return Promise.reject(Object.assign(new Error('cooldown'),{retryAfterMs:retryAfter(article)}));
  const task=Promise.resolve().then(async()=>{
   try{
    const r=await fetcher('/.netlify/functions/news-summary?id='+encodeURIComponent(article.id)+(article.searchQuery?'&q='+encodeURIComponent(article.searchQuery):''),{signal:AbortSignal.timeout(55000),priority:'high'});
    if(!r.ok)throw Object.assign(new Error(r.status===429?'rate':'request'),{retryAfterMs:Math.max(retryMs,(Number(r.headers?.get('Retry-After'))||0)*1000)});
    const data=await r.json();
    if(data.status!=='ready')throw Object.assign(new Error('unavailable'),{retryAfterMs:3600000});
    cache.set(article.id,data);failures.delete(article.id);onReady(article.id);return data;
   }catch(error){failures.set(article.id,{until:now()+Math.max(retryMs,error.retryAfterMs||0)});throw error;}
   finally{pending.delete(article.id);onSettled(article.id);}
  });
  pending.set(article.id,task);return task;
 }
 return {get,load,retryAfter,isPending:article=>pending.has(article.id)};
}
