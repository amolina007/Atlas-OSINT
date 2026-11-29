import test from 'node:test';
import assert from 'node:assert/strict';
import {createSummaryCache} from '../netlify/lib/news-summary-cache.mjs';
import {createReadingCache} from '../dist/observatorio-reading-cache.mjs';
const data={status:'ready',what:[{text:'Hecho verificado',source:1}],context:[{text:'Contexto verificado',source:1}],sources:[{id:1,url:'https://example.com/news'}],generatedAt:'2026-11-05T12:00:00Z'};
test('durable summaries survive new server instances and different search queries',async()=>{
 const rows=new Map();let builds=0;const deps={getStore:()=>({get:async k=>rows.get(k),setJSON:async(k,v)=>rows.set(k,v)}),build:async()=>{builds++;return data;}};
 const first=createSummaryCache(deps);assert.equal((await first('id','query')).cache,'generated');
 assert.equal((await first('id','other query')).cache,'memory');
 const cold=createSummaryCache(deps);assert.deepEqual((await cold('id')).data,data);assert.equal(builds,1);
});
test('concurrent requests share generation and incomplete results can retry',async()=>{
 let builds=0;const cache=createSummaryCache({getStore:()=>({get:async()=>null,setJSON:async()=>{}}),build:async()=>{builds++;return {status:'brief'};}});
 await Promise.all([cache('id','one'),cache('id','two')]);assert.equal(builds,1);await cache('id');assert.equal(builds,2);
});
test('storage failures do not discard a valid generated reading',async()=>{
 const errors=[];const cache=createSummaryCache({getStore:()=>{throw Error('offline');},build:async()=>data,onError:op=>errors.push(op)});
 assert.deepEqual((await cache('id')).data,data);assert.deepEqual(errors,['read']);
});
test('local cache persists citations and original generation date after reload, with bounded size',()=>{
 let saved;const storage={getItem:()=>saved,setItem:(k,v)=>{saved=v;}};const cache=createReadingCache(storage);cache.set('article',data);
 assert.deepEqual(createReadingCache(storage).get('article'),data);cache.set('article',{status:'brief'});assert.deepEqual(cache.get('article'),data);
 for(let i=0;i<70;i++)cache.set('id'+i,data);assert.equal(JSON.parse(saved).length,60);assert.equal(cache.get('article'),null);
});
test('broken or unavailable local storage leaves reader usable',()=>{
 const cache=createReadingCache({getItem:()=>'{broken',setItem:()=>{throw Error('quota');}});cache.set('id',data);assert.deepEqual(cache.get('id'),data);assert.equal(createReadingCache().get('missing'),null);
});
test('failed summaries wait across server instances then retry after expiry',async()=>{
 const rows=new Map();let builds=0,time=0;
 const deps={now:()=>time,retryMs:100,getStore:()=>({get:async k=>rows.get(k),setJSON:async(k,v)=>rows.set(k,v)}),build:async()=>{builds++;return {status:'brief'};}};
 await createSummaryCache(deps)('id');
 assert.equal((await createSummaryCache(deps)('id')).cache,'cooldown');assert.equal(builds,1);
 time=101;await createSummaryCache(deps)('id');assert.equal(builds,2);
});

test('resolver correction skips only legacy failure cooldowns, never valid cached summaries',async()=>{
 const ready={status:'ready',what:[{text:'Hecho'}],context:[{text:'Contexto'}],sources:[{id:1}],generatedAt:'2026-11-29'};
 const rows=new Map([['retry/v1/failed',{until:999999,data:{status:'brief'}}],['v1/saved',ready]]);let builds=0;
 const cache=createSummaryCache({now:()=>100,getStore:()=>({get:async k=>rows.get(k),setJSON:async(k,v)=>rows.set(k,v)}),build:async()=>{builds++;return ready}});
 assert.equal((await cache('saved')).cache,'stored');assert.equal(builds,0);assert.equal((await cache('failed')).cache,'generated');assert.equal(builds,1);assert.equal((await cache('failed')).cache,'memory');assert.equal(builds,1);
});

test('old unresolved-source failures retry once with the corrected resolver, preserving the new cooldown',async()=>{
 const rows=new Map([['retry/publisher-search-v2/v1/id',{until:10000,data:{status:'brief',reasonCode:'source_unresolved'}}]]);let builds=0;
 const cache=createSummaryCache({now:()=>100,getStore:()=>({get:async k=>rows.get(k),setJSON:async(k,v)=>rows.set(k,v)}),build:async()=>{builds++;return{status:'brief',reasonCode:'source_unresolved'}}});
 assert.equal((await cache('id')).cache,'generated');assert.equal(builds,1);assert.equal((await cache('id')).cache,'cooldown');assert.equal(builds,1);
});


test('a cached ready response without context is repaired, while complete summaries keep their original date',async()=>{const incomplete={...data,context:[]};const rows=new Map([['v1/incomplete',incomplete],['v1/complete',data]]);let builds=0;const cache=createSummaryCache({getStore:()=>({get:async k=>rows.get(k),setJSON:async(k,v)=>rows.set(k,v)}),build:async()=>{builds++;return data}});assert.equal((await cache('incomplete',null,{requireContext:true})).cache,'generated');assert.equal(builds,1);assert.equal((await cache('complete')).cache,'stored');assert.equal(builds,1);assert.deepEqual(rows.get('v1/incomplete'),data);});

test('background jobs never regenerate legacy entries just to repair missing context',async()=>{const incomplete={...data,context:[]},rows=new Map([['v1/id',incomplete]]);let builds=0;const cache=createSummaryCache({getStore:()=>({get:async k=>rows.get(k),setJSON:async(k,v)=>rows.set(k,v)}),build:async()=>{builds++;return data}});assert.equal((await cache('id')).cache,'stored');assert.equal(builds,0);assert.equal((await cache('id',null,{requireContext:true})).cache,'generated');assert.equal(builds,1);assert.equal((await cache('id')).cache,'memory');assert.equal(builds,1);});

test('new coverage retries an old source failure only on reader action and keeps the new cooldown',async()=>{let builds=0;const rows=new Map([['retry/publisher-search-v2/v1/id',{until:10000,resolverRevision:1,data:{status:'brief',reasonCode:'source_unresolved'}}]]);const cache=createSummaryCache({now:()=>100,getStore:()=>({get:async k=>rows.get(k),setJSON:async(k,v)=>rows.set(k,v)}),build:async()=>{builds++;return{status:'brief',reasonCode:'source_unresolved'}}});assert.equal((await cache('id')).cache,'cooldown');assert.equal(builds,0);assert.equal((await cache('id',null,{requireContext:true,coverageRevision:'same-event-v2'})).cache,'generated');assert.equal(builds,1);assert.equal((await cache('id',null,{requireContext:true,coverageRevision:'same-event-v2'})).cache,'cooldown');assert.equal(builds,1);});
