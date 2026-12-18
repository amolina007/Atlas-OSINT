import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisibleRefresh} from '../dist/observatorio-refresh-policy.mjs';

test('catalog polling: 60 minutes active gives one fetch instead of twelve; hidden gives zero', async()=>{
 let time=0,visible=false,calls=0;
 const tick=createVisibleRefresh({active:()=>visible,refresh:()=>{calls++},interval:60*60_000,now:()=>time});
 for(let i=0;i<12;i++){time=i*5*60_000;await tick();}
 assert.equal(calls,0);
 visible=true;
 for(let i=0;i<12;i++){time=(12+i)*5*60_000;await tick();}
 assert.equal(calls,1);
 time=24*5*60_000;await tick();assert.equal(calls,2);
});

test('five-minute policy coalesces focus, visibility and timer triggers', async()=>{
 let time=0,calls=0,release;
 const tick=createVisibleRefresh({active:()=>true,refresh:()=>{calls++;return new Promise(r=>{release=r})},interval:300_000,now:()=>time});
 const first=tick();assert.equal(tick(),first);
 await Promise.resolve();assert.equal(calls,1);
 time=299_999;assert.equal(tick(),first);
 release();await first;assert.equal(tick(),undefined);
 time=300_000;const next=tick();await Promise.resolve();assert.equal(calls,2);release();await next;
});

test('concurrent cold headline reads query each RSS topic only once',async()=>{
 const original=globalThis.fetch;
 let requests=0;
 globalThis.fetch=async()=>{requests++;return new Response('<rss><channel></channel></rss>');};
 try{
   const {headlines,topics}=await import('../netlify/lib/headlines.mjs?resource-test');
   const results=await Promise.all([headlines(),headlines(),headlines()]);
   assert.equal(requests,topics.length);
   assert.deepEqual(results[0],results[1]);
   await headlines();
   assert.equal(requests,topics.length);
 }finally{globalThis.fetch=original;}
});
