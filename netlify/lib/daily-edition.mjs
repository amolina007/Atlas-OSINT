import {createHash} from 'node:crypto';

const hour = 3600_000;
const chileClock = new Intl.DateTimeFormat('en-CA', {
  timeZone:'America/Santiago', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});
const sections = {
  politica:'Política', economia:'Economía', deportes:'Deportes', conflictos:'Mundo',
  ciencia:'Ciencia y ambiente', tecnologia:'Tecnología', salud:'Sociedad', cultura:'Cultura'
};
const sectionOrder = Object.keys(sections);
const stopWords = new Set('para como este esto entre donde desde sobre tras dice segun una unos del las los por con que al el la y a en de es se su le lo'.split(' '));
const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
const titleWords = title => new Set(normalize(title).match(/[a-z0-9]+/g)?.filter(word=>word.length>2&&!stopWords.has(word)));
const editionKeys = new Map();

export function localTime(instant) {
  const parts = Object.fromEntries(chileClock.formatToParts(instant).map(({type,value})=>[type,value]));
  return {day:parts.year+'-'+parts.month+'-'+parts.day,hour:Number(parts.hour),minute:Number(parts.minute)};
}

export function validDay(day) {
  if(typeof day!=='string'||!/^20\d{2}-\d\d-\d\d$/.test(day))return false;
  const date=new Date(day+'T12:00:00Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===day;
}

export const editionHours={manana:9,noche:21};

export function cutoffFor(day,slot) {
  if(!validDay(day))throw new TypeError('Invalid edition day');
  const noon=Date.parse(day+'T12:00:00Z');
  const local=localTime(noon);
  return new Date(noon+((editionHours[slot]??8)-local.hour)*hour);
}

export function stagingSlot(now) {
  const {hour}=localTime(now);
  return hour>=20?'noche':hour>=8?'manana':null;
}

export function editionId(day,slot) {
  return createHash('sha256').update('atlas-editorial-dev/v1/'+day+(slot?'/'+slot:'')).digest('hex');
}
export const editionKey=(day,slot)=>'editions/'+day+(slot?'/'+slot:'');

function https(value) {
  try {const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url:null;}
  catch{return null;}
}

function sameHeadline(a,b) {
  const overlap=[...a].filter(word=>b.has(word)).length;
  return overlap>=4&&overlap/Math.min(a.size,b.size)>=.72;
}

export function selectStories(articles, cutoff, featuredId) {
  const recent = articles.flatMap(article=>{
    const endpoint=https(article.url), publisher=https(article.sourceUrl);
    const date=Date.parse(article.publishedAt), title=article.title?.trim();
    if(!endpoint||!publisher||!title||title.length<18||title.length>200||!article.source?.trim()||
       !Number.isFinite(date)||date>+cutoff||date<=+cutoff-24*hour)return [];
    if(/(^|\.)(facebook\.com|instagram\.com|tiktok\.com|youtube\.com|x\.com)$/.test(publisher.hostname))return [];
    if(!/^[a-f0-9]{64}$/.test(article.id||''))return [];
    if(/^(en vivo\s*[:–-]|video\s*[:–-])/.test(normalize(title))||title.endsWith('…'))return [];
    return [{id:article.id,title,source:article.source.trim().slice(0,100),url:endpoint.href,publishedAt:new Date(date).toISOString(),
      ...(article.publisher?.id==='apa'&&article.reading?.what?.[0]?.text?{deck:article.reading.what[0].text}:{}),
      sourceUrl:publisher.href,topics:Array.isArray(article.topics)?article.topics:[],host:publisher.hostname.replace(/^www\./,''),words:titleWords(title)}];
  }).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.id.localeCompare(b.id));
  const featured=featuredId?recent.find(article=>article.id===featuredId):null;
  if(featuredId&&!featured)return [];
  const selected=featured?[{...featured,section:'Nación Aura'}]:[];
  for (const section of sectionOrder) {
    const story=recent.find(candidate=>candidate.topics.includes(section)&&selected.every(other=>
      other.id!==candidate.id&&normalize(other.title)!==normalize(candidate.title)&&!sameHeadline(other.words,candidate.words))&&
      selected.filter(other=>other.host===candidate.host).length<(featured?1:2));
    if(story)selected.push({...story,section:sections[section]});
    if(selected.length===4)break;
  }
  if(featured&&selected.length>1)selected.splice(1,0,selected.shift());
  return selected.map(({topics,host,words,...story})=>story);
}

export async function publishEdition(store, day, {now=new Date(),articles,leadImage,slot,featuredId}) {
  const key=editionKey(day,slot), scheduled=cutoffFor(day,slot);
  // The previous hourly refresh stages each edition before it opens.
  if(localTime(now).day!==day||+now<+scheduled-hour||(slot&&!Object.hasOwn(editionHours,slot)))throw new Error('Edition not due');
  const cutoff=new Date(Math.min(+now,+scheduled));
  const prior=await store.get(key,{type:'json'});
  if(prior)return {state:'existing',edition:prior};
  if(editionKeys.has(key)){
    const result=await editionKeys.get(key);
    return result.edition?{state:'existing',edition:result.edition}:result;
  }
  const publishing=(async()=>{
    const stories=selectStories(articles,cutoff,featuredId);
    if(stories.length<3)return {state:'insufficient'};
    const image=leadImage?await leadImage(articles.find(a=>a.id===stories[0].id),day).catch(()=>null):null;
    if(image?.url)stories[0].url=image.url;
    const edition={id:editionId(day,slot),date:day,slot,cutoffAt:cutoff.toISOString(),publishedAt:new Date(Math.max(+now,+scheduled)).toISOString(),stories,image:image||null};
    const {modified}=await store.setJSON(key,edition,{onlyIfNew:true});
    return modified?{state:'published',edition}:{state:'existing',edition:await store.get(key,{type:'json'})};
  })();
  editionKeys.set(key,publishing);
  try{return await publishing;}finally{editionKeys.delete(key);}
}
