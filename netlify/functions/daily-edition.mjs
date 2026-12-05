import {cutoffFor,editionKey,localTime,validDay} from '../lib/daily-edition.mjs';
import {devEditionHost,editionStore} from '../lib/daily-edition-store.mjs';
import {launchEdition} from '../lib/daily-edition-launch.mjs';

export default async function(request,context) {
  if(!devEditionHost(request,context))return new Response('Not found',{status:404});
  if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
  const url=new URL(request.url);
  const wanted=url.searchParams.get('date');
  const photo=url.searchParams.get('photo');
  if(wanted!==null&&!validDay(wanted)||photo!==null&&!validDay(photo))return Response.json({error:'invalid_date'},{status:400});
  const now=new Date();
  const today=localTime(now).day;
  const store=editionStore();
  const day=wanted||photo;
  try{
    if(day&&+cutoffFor(day)>+now)return Response.json({edition:null},{status:404,headers:{'Cache-Control':'no-store'}});
    if(photo){
      const edition=await get(photo);
      const key=edition?.image?.key;
      if(!key)return new Response('Not found',{status:404});
      const image=await store.getWithMetadata(key,{type:'arrayBuffer'});
      if(!image?.data)return new Response('Not found',{status:404});
      return new Response(image.data,{headers:{'Content-Type':image.metadata.type,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
    }
    let edition=day?await get(day):null;
    if(!day){
      const days=Array.from({length:7},(_,i)=>new Date(Date.parse(today+'T12:00:00Z')-i*86400_000).toISOString().slice(0,10))
        .filter(candidate=>+cutoffFor(candidate)<=+now);
      for(const candidate of days){edition=await get(candidate);if(edition)break;}
    }
    return Response.json({edition},{status:day&&!edition?404:200,headers:{'Cache-Control':day&&edition?'public, max-age=86400':'public, max-age='+latestTTL()}});
  }catch{
    return Response.json({error:'edition_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
  }

  function latestTTL() {
    const untilCutoff=+cutoffFor(today)-+now;
    return untilCutoff>0?Math.min(45,Math.floor(untilCutoff/1000)):45;
  }

  async function get(date) {
    if(date===launchEdition.date)return launchEdition;
    if(date<launchEdition.date)return null;
    const saved=await store.get(editionKey(date),{type:'json'});
    return saved&&Date.parse(saved.publishedAt)<=+now?saved:null;
  }
}
