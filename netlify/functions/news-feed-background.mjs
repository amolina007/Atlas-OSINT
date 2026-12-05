import {createHash} from 'node:crypto';
import {getStore} from '@netlify/blobs';
import {headlines} from '../lib/headlines.mjs';
import {cachedSummary} from './news-summary.mjs';
import {buildBriefing} from '../lib/news-briefing.mjs';
import {prepareNews} from '../lib/prepared-news.mjs';
import {devEditionHost,stageDailyEdition} from '../lib/daily-edition-store.mjs';
export default async function(req,context){
 if(!['atlas.convergenciaaura.cl','dev.atlas.convergenciaaura.cl'].includes(new URL(req.url).hostname)||req.method!=='POST')return;
 const raw=await req.text();if(raw.length>200)return;let token;try{({token}=JSON.parse(raw));}catch{return;}
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return;
 const rpc=async(action,success=false)=>{const response=await fetch('https://utilbunuziotzumuiayu.supabase.co/rest/v1/rpc/atlas_dev_feed_job',{method:'POST',headers:{apikey:'sb_publishable_yF7fkqR5YlWrwnGfyRP2gA_i2k5YiZh','Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_action:action,p_success:success}),signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('job_database');return response.json();};
 if(!await rpc('claim'))return;
 try{
  const store=getStore({name:'atlas-dev-prepared-news',consistency:'strong'}),previous=await store.get('current',{type:'json'}),data=await headlines();
  const edition=devEditionHost(req,context)?stageDailyEdition(data.articles).catch(error=>console.warn('Atlas tiraje dev pendiente',error.name)):null;
  const result=await prepareNews({budget:7*60000,articles:data.articles,previous:previous?.articles||[],summarize:cachedSummary,publish:snapshot=>store.setJSON('current',snapshot)});
  await edition;
  try{const latest=await store.get('current',{type:'json'});const fingerprint=createHash('sha256').update(JSON.stringify(latest.articles.map(a=>({id:a.id,reading:a.reading})))).digest('hex');const old=await store.get('briefing',{type:'json'});if(old?.inputFingerprint!==fingerprint)await store.setJSON('briefing',{...await buildBriefing(latest.articles),inputFingerprint:fingerprint});}catch(error){console.warn('Briefing retained',error.name,error.status||'');}
  await rpc('finish',result.count>=24);console.info('Atlas prepared feed',result);
 }catch{await rpc('finish',false);console.warn('Atlas prepared feed failed');}
}
export const config={background:true};
