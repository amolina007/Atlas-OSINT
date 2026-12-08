import {cutoffFor,editionHours,editionKey,localTime,validDay} from '../lib/daily-edition.mjs';
import {devEditionHost,editionStore,recoverDueEdition} from '../lib/daily-edition-store.mjs';
import {launchEdition} from '../lib/daily-edition-launch.mjs';
import archive from '../lib/daily-edition-archive.json' with {type:'json'};
import {historicalCover} from '../lib/daily-edition-archive-cover.mjs';
import {apaArticles} from '../lib/apa-press.mjs';

const latestSlots=['noche','manana'];
const archiveRange={first:archive.first,last:archive.last};
const dayMs=86400_000;

function illustrationFor(edition) {
  const lead=edition.stories[0];
  if(edition.inaugural||!lead)return historicalCover({section:'',title:''});
  return historicalCover(lead);
}

const historicalEditions=Object.values(archive.editions).sort((a,b)=>b.cutoffAt.localeCompare(a.cutoffAt));
const archiveIndex=historicalEditions
  .map(edition=>({
    id:edition.id,date:edition.date,slot:edition.slot,cutoffAt:edition.cutoffAt,
    title:edition.stories[0].title,illustration:illustrationFor(edition)
  }));

export async function readEditions(request,now,store,recover,readStories) {
  const url=new URL(request.url);
  const wanted=url.searchParams.get('date');
  const photo=url.searchParams.get('photo');
  const slot=url.searchParams.get('slot');
  const list=url.searchParams.get('list');
  const day=wanted??photo;
  const reading=url.searchParams.get('reading')==='1';
  if((day!==null&&!validDay(day))||(slot!==null&&(!day||!Object.hasOwn(editionHours,slot))))return Response.json({error:'invalid_edition'},{status:400});
  if(reading&&!wanted)return Response.json({error:'invalid_edition'},{status:400});
  if(!day&&url.searchParams.get('archive')==='1'){
    return Response.json({archive:archiveRange,editions:archiveIndex.filter(edition=>Date.parse(edition.cutoffAt)<=+now)},
      {headers:{'Cache-Control':'public, max-age=300'}});
  }
  const {day:today,hour}=localTime(now);
  const dueSlot=hour>=21?'noche':hour>=9?'manana':null;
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
    }else if(list==='all'){
      editions.push(...await allPublished());
    }else{
      const limit=list==='1'?4:1;
      for(let i=0;i<7&&editions.length<limit;i++){
        const date=new Date(Date.parse(today+'T12:00:00Z')-i*dayMs).toISOString().slice(0,10);
        if(date>=launchEdition.date)editions.push(...await dayEditions(date));
      }
      editions.splice(limit);
    }
    // Keep editions and their stories in place while serving APA's current editorial copy.
    const apaById=new Map(apaArticles(+now).map(article=>[article.id,article]));
    const illustrated=editions.map(edition=>{
      const stories=edition.stories.map(story=>{
        const article=apaById.get(story.id);
        return article?{...story,source:article.source,url:article.url,sourceUrl:article.sourceUrl,deck:article.reading.what[0].text}:story;
      });
      return {...edition,stories,illustration:illustrationFor(edition)};
    });
    const edition=illustrated[0]??null;
    if(reading){
      if(!edition)return Response.json({details:[]},{status:404});
      const load=readStories??(await import('../lib/daily-edition-reading.mjs')).readEditionStories;
      return Response.json({details:await load(edition)},{headers:{'Cache-Control':'public, max-age=600'}});
    }
    const refreshAt=day?null:nextRefresh(edition);
    const cache=day&&slot&&editions.length?'public, max-age=86400':'public, max-age='+latestTTL(refreshAt);
    return Response.json({edition,editions:illustrated,archive:archiveRange,refreshAt},{status:day&&!editions.length?404:200,headers:{'Cache-Control':cache}});
  }catch{
    return Response.json({error:'edition_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
  }

  function nextRefresh(edition){
    const tomorrow=new Date(Date.parse(today+'T12:00:00Z')+dayMs).toISOString().slice(0,10);
    const morning=cutoffFor(today,'manana'), evening=cutoffFor(today,'noche');
    const upcoming=[morning,evening,cutoffFor(tomorrow,'manana')].find(when=>+when>+now);
    const due=+now>=+evening?evening:+now>=+morning?morning:null;
    // Allow the next hourly worker run to recover once if the edition was delayed.
    if(due&&(edition?.date!==today||edition.slot!==(due===evening?'noche':'manana'))){
      const retry=new Date(+due+10*60000);
      if(+retry>+now&&+retry<+upcoming)return retry.toISOString();
    }
    return upcoming.toISOString();
  }

  function latestTTL(refreshAt) {
    if(!refreshAt)return 45;
    return Math.min(45,Math.max(0,Math.floor((Date.parse(refreshAt)-+now)/1000)));
  }

  function blobs(){return store??=editionStore();}

  async function allPublished(){
    const published=historicalEditions.filter(entry=>Date.parse(entry.cutoffAt)<=+now);
    if(today<launchEdition.date)return published;
    const {blobs:entries}=await blobs().list({prefix:'editions/'});
    const keys=new Set(entries.map(entry=>entry.key));
    keys.add(editionKey(launchEdition.date,launchEdition.slot));
    if(dueSlot)keys.add(editionKey(today,dueSlot));
    const savedKeys=[...keys].flatMap(key=>{
      const match=/^editions\/(20\d{2}-\d{2}-\d{2})(?:\/(manana|noche))?$/.exec(key);
      if(!match||match[1]<launchEdition.date||!validDay(match[1]))return [];
      return [[match[1],match[2]??null]];
    });
    for(let offset=0;offset<savedKeys.length;offset+=8){
      const batch=await Promise.all(savedKeys.slice(offset,offset+8).map(([date,slot])=>get(date,slot)));
      published.push(...batch.filter(Boolean));
    }
    return published.sort((a,b)=>Date.parse(b.cutoffAt)-Date.parse(a.cutoffAt));
  }

  async function dayEditions(date){
    const keys=date===launchEdition.date?latestSlots:[...latestSlots,null];
    return (await Promise.all(keys.map(key=>get(date,key)))).filter(Boolean);
  }

  async function legacy(date){
    if(date===launchEdition.date)return null;
    return get(date,null);
  }

  async function get(date,key){
    if(+cutoffFor(date,key)>+now)return null;
    if(date<launchEdition.date){
      const entry=archive.editions[date+'/'+key];
      return entry?{...entry,image:historicalCover(entry.stories[0])}:null;
    }
    if(date===launchEdition.date&&key===launchEdition.slot)return launchEdition;
    const saved=await blobs().get(editionKey(date,key),{type:'json'});
    if(saved)return Date.parse(saved.publishedAt)<=+now?saved:null;
    if(recover&&date===today&&key&&key===dueSlot&&!photo){
      try{return await recover(blobs(),date,key,now);}
      catch(error){console.warn('Atlas tiraje dev aún no disponible',date,key,error.name);}
    }
    return null;
  }
}

export default async function(request,context) {
  if(!devEditionHost(request,context))return new Response('Not found',{status:404});
  if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
  return readEditions(request,new Date(),undefined,recoverDueEdition);
}
