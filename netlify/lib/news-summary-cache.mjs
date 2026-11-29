import {logUsage} from './atlas-ai-usage.mjs';
// Only validated public summaries are persisted. Version keys when generation rules change.
export const SUMMARY_VERSION='v1';
// Failed lookups from the old 4.5 s resolver must not block the corrected search.
// Keep successful summary keys unchanged to avoid regenerating valid cached work.
export const SUMMARY_RETRY_VERSION='publisher-search-v2';
const legacyReady=data=>data?.status==='ready'&&Array.isArray(data.what)&&data.what.length>0&&Array.isArray(data.context)&&Array.isArray(data.sources)&&data.sources.length>0&&typeof data.generatedAt==='string';
export const isReadySummary=data=>legacyReady(data)&&data.context.length>0;
export function createSummaryCache({getStore,build,onError=()=>{},now=Date.now,retryMs=3600000}){
 const pending=new Map(),memory=new Map();
 return async function loadSummary(id,query,{requireContext=false,coverageRevision}={}){
  const key=SUMMARY_VERSION+'/'+id;
  if(memory.has(key)){await logUsage({kind:'cache',tier:'memory'});return {data:memory.get(key),cache:'memory'};}
  if(pending.has(key)){const active=pending.get(key),result=await active;if(requireContext&&legacyReady(result.data)&&!isReadySummary(result.data)){if(pending.get(key)===active)pending.delete(key);return loadSummary(id,query,{requireContext,coverageRevision});}return result;}
  const task=(async()=>{
   let store;try{store=getStore();const saved=await store.get(key,{type:'json'});if(isReadySummary(saved)||(!requireContext&&legacyReady(saved))){if(isReadySummary(saved))remember(key,saved);await logUsage({kind:'cache',tier:'stored'});return {data:saved,cache:'stored'};}}catch(error){onError('read',error);}
   if(store){try{const failure=await store.get('retry/'+SUMMARY_RETRY_VERSION+'/'+key,{type:'json'});const improvedCoverage=requireContext&&coverageRevision&&failure?.coverageRevision!==coverageRevision&&/^source_(unresolved|insufficient)$/.test(failure?.data?.reasonCode||'');if(failure?.until>now()&&!improvedCoverage&&!(failure.data?.reasonCode==='source_unresolved'&&!failure.resolverRevision))return {data:failure.data,cache:'cooldown'};}catch(error){onError('read',error);}}
   const data=await build(id,query);await logUsage({kind:'generation',status:data?.status||'unknown'});
   if(isReadySummary(data)){
    remember(key,data);
    if(store)try{await store.setJSON(key,data);}catch(error){onError('write',error);}
   }
   if(!isReadySummary(data)&&store&&!/atlas_ai_(not_configured|paused)/.test(data?.reasonCode||''))try{await store.setJSON('retry/'+SUMMARY_RETRY_VERSION+'/'+key,{until:now()+retryMs,data,resolverRevision:1,coverageRevision});}catch(error){onError('write',error);}
   return {data,cache:'generated'};
  })();
  pending.set(key,task);try{return await task;}finally{pending.delete(key);}
 };
 function remember(key,data){if(memory.size>=100)memory.delete(memory.keys().next().value);memory.set(key,data);}
}
