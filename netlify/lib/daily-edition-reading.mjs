import {getStore} from '@netlify/blobs';
import {articlePreview} from './news-summary.mjs';
import {SUMMARY_VERSION,isReadySummary} from './news-summary-cache.mjs';
import {publicText,safeImage,sourceArticle} from './news-images.mjs';
import {pressHomepages,pressReferences} from './daily-edition-press.mjs';
const isAggregator=url=>new URL(url).hostname==='news.google.com';

function fromSummary(summary) {
  if(!isReadySummary(summary))return null;
  const source=summary.sources.find(entry=>safeImage(entry.url)&&!isAggregator(entry.url));
  if(!source)return null;
  const paragraphs=[...summary.what,...summary.context].filter(part=>part.source===source.id)
    .slice(0,3).map(part=>part.text);
  return paragraphs.length?{paragraphs,label:'Síntesis de Atlas',source:{name:source.name,url:source.url}}:null;
}

export async function readEditionStories(edition,{store,read=publicText,resolve=sourceArticle}={}) {
  return Promise.all(edition.stories.map(async story=>{
    const reference=pressReferences[story.title];
    const name=reference?.name||story.source;
    const original=safeImage(reference?.url||story.url);
    const direct=original&&!isAggregator(original);
    const homepage=safeImage(story.sourceUrl||pressHomepages[story.source]);
    const fallback={source:{name,url:direct?original:homepage,homepage:!direct},paragraphs:[]};
    const deck=reference?.deck||story.deck;
    if(deck&&direct)return {...fallback,label:'Resumen editorial',paragraphs:[deck]};
    try{
      const signal=AbortSignal.timeout(6500);
      if(/^[a-f0-9]{64}$/.test(story.id||'')){
        const cached=await Promise.resolve().then(()=>(store??getStore({name:'atlas-dev-public-summaries'}))
          .get(SUMMARY_VERSION+'/'+story.id,{type:'json'})).catch(()=>null);
        const verified=fromSummary(cached);
        if(verified)return verified;
      }
      const page=direct?await read(original,0,false,{signal,timeoutMs:5500})
        :homepage?await resolve({...story,sourceUrl:homepage},{signal,budgetMs:6500}):null;
      if(!page)return fallback;
      const description=articlePreview(page.text,story.title);
      const source={name,url:safeImage(page.url)||fallback.source.url};
      if(!description)return {...fallback,source};
      const words=description.split(/\s+/);
      const excerpt=words.length>25?words.slice(0,25).join(' ')+'…':description;
      return {source,paragraphs:[excerpt],label:'Extracto del medio'};
    }catch{return fallback;}
  }));
}
