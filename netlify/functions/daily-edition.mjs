import {cutoffFor,editionHours,editionKey,localTime,validDay} from '../lib/daily-edition.mjs';
import {devEditionHost,editionStore} from '../lib/daily-edition-store.mjs';
import {launchEdition} from '../lib/daily-edition-launch.mjs';

const latestSlots=['noche','manana'];

export async function readEditions(request,now,store) {
  const url=new URL(request.url);
  const wanted=url.searchParams.get('date');
  const photo=url.searchParams.get('photo');
  const slot=url.searchParams.get('slot');
  const list=url.searchParams.get('list')==='1';
  const day=wanted??photo;
  if((day!==null&&!validDay(day))||(slot!==null&&(!day||!Object.hasOwn(editionHours,slot))))return Response.json({error:'invalid_edition'},{status:400});
  const today=localTime(now).day;
  try{
    if(photo){
      const edition=slot?await get(photo,slot):await legacy(photo);
      const key=edition?.image?.key;
      if(!key)return new Response('Not found',{status:404});
      const image=await blobs().getWithMetadata(key,{type:'arrayBuffer'});
      if(!image?.data)return new Response('Not found',{status:404});
      return new Response(image.data,{headers:{'Content-Type':image.metadata.type,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
    }
    const editions=[];
    if(day){
      if(slot){
        const edition=await get(day,slot);
        if(edition)editions.push(edition);
      }else{
        const daily=await dayEditions(day);
        const original=daily.find(item=>item.inaugural||!item.slot);
        editions.push(...(original?[original,...daily.filter(item=>item.id!==original.id)]:daily));
      }
    }else{
      const limit=list?4:1;
      for(let i=0;i<7&&editions.length<limit;i++){
        const date=new Date(Date.parse(today+'T12:00:00Z')-i*86400_000).toISOString().slice(0,10);
        editions.push(...await dayEditions(date));
      }
      editions.splice(limit);
    }
    const cache=day&&slot&&editions.length?'public, max-age=86400':'public, max-age='+latestTTL();
    return Response.json({edition:editions[0]??null,editions},{status:day&&!editions.length?404:200,headers:{'Cache-Control':cache}});
  }catch{
    return Response.json({error:'edition_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
  }

  function latestTTL() {
    const next=Object.keys(editionHours).map(key=>+cutoffFor(today,key)-+now).find(ms=>ms>0);
    return next?Math.min(45,Math.floor(next/1000)):45;
  }

  function blobs(){return store??=editionStore();}

  async function dayEditions(date){
    const keys=date===launchEdition.date?latestSlots:[...latestSlots,null];
    return (await Promise.all(keys.map(key=>get(date,key)))).filter(Boolean);
  }

  async function legacy(date){
    if(date===launchEdition.date)return null;
    return get(date,null);
  }

  async function get(date,key){
    if(date<launchEdition.date||+cutoffFor(date,key)>+now)return null;
    if(date===launchEdition.date&&key===launchEdition.slot)return launchEdition;
    const saved=await blobs().get(editionKey(date,key),{type:'json'});
    return saved&&Date.parse(saved.publishedAt)<=+now?saved:null;
  }
}

export default async function(request,context) {
  if(!devEditionHost(request,context))return new Response('Not found',{status:404});
  if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
  return readEditions(request,new Date());
}
