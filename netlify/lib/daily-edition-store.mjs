import {getStore} from '@netlify/blobs';
import {cutoffFor,localTime,publishEdition,stagingSlot} from './daily-edition.mjs';
import {launchEdition} from './daily-edition-launch.mjs';
import {apaArticles,apaURL} from './apa-press.mjs';
import {articleKey} from './headlines.mjs';

export function devEditionHost(request,context) {
  const host=new URL(request.url).hostname;
  const allowed=['dev--atlas-osint.netlify.app','dev.atlas.convergenciaaura.cl'];
  return allowed.includes(host)&&(!context?.deploy?.context||context.deploy.context==='branch-deploy');
}

export const editionStore=()=>getStore({name:'atlas-dev-editorial-editions-v1',consistency:'strong'});

function editionArticles(articles,day,slot,now){
  const featuredId=day==='2026-12-08'&&slot==='noche'?articleKey(apaURL+'?nota=carteras-de-gobierno'):undefined;
  return {articles:[...articles,...apaArticles(+now)],featuredId};
}

export async function stageDailyEdition(articles,now=new Date(),{store}={}) {
  const {day}=localTime(now),slot=stagingSlot(now);
  if(!slot||day<launchEdition.date||(day===launchEdition.date&&slot==='manana'))return;
  const target=store??editionStore();
  const result=await publishEdition(target,day,{now,slot,...editionArticles(articles,day,slot,now),
    createCover:cover=>saveCover(target,cover)});
  console.info('Atlas tiraje dev',day,slot,result.state);
  return result;
}

async function saveCover(store,cover){
  const {saveEditorialCover}=await import('./daily-edition-cover.mjs');
  return saveEditorialCover(store,cover);
}

export async function recoverDueEdition(store,day,slot,now,{readSnapshot=preparedSnapshot}={}){
  const snapshot=await readSnapshot();
  const cutoff=cutoffFor(day,slot);
  const refreshedAt=Date.parse(snapshot?.updatedAt);
  if(!Array.isArray(snapshot?.articles)||!Number.isFinite(refreshedAt)||refreshedAt<+cutoff-4*3600_000)return null;
  const result=await publishEdition(store,day,{now,slot,...editionArticles(snapshot.articles,day,slot,now),
    createCover:cover=>saveCover(store,cover)});
  if(result.state==='published')console.info('Atlas tiraje dev a partir de titulares guardados',day,slot);
  return result.edition??null;
}

function preparedSnapshot(){
  return getStore({name:'atlas-dev-prepared-news',consistency:'strong'}).get('current',{type:'json'});
}
