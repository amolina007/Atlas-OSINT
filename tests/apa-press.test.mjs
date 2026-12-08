import assert from 'node:assert/strict';
import test from 'node:test';
import {hasCompleteReading} from '../dist/observatorio-reading-quality.mjs';
import {apaArticles,apaNotes} from '../netlify/lib/apa-press.mjs';
import apa from '../netlify/functions/apa.mjs';
import {cutoffFor,editionId,editionKey,selectStories} from '../netlify/lib/daily-edition.mjs';
import {recoverDueEdition,stageDailyEdition} from '../netlify/lib/daily-edition-store.mjs';
import {readEditions} from '../netlify/functions/daily-edition.mjs';
import newsSummary from '../netlify/functions/news-summary.mjs';

const endpoint='https://dev--atlas-osint.netlify.app/.netlify/functions/apa';
const publication=Date.parse(apaNotes[0].publishedAt);

test('APA distribuye notas firmadas con su lectura lista y enlaces permanentes',()=>{
  assert.equal(apaArticles(publication-1).length,0);
  const list=apaArticles(publication);
  assert.equal(list.length,2);
  assert.equal(new Set(list.map(article=>article.id)).size,2);
  assert.ok(list.every(article=>article.source==='APA · Medio estatal de Aura'&&hasCompleteReading(article.reading)));
  assert.ok(list.every(article=>article.topics.includes('nacion-aura')&&article.reading.sources[0].url===article.url));
  assert.doesNotMatch(JSON.stringify(list),/simulaci[oó]n|simulation/i);
  const [selected]=selectStories(list,new Date(publication+3600000));
  assert.equal(selected.deck,list.find(article=>article.id===selected.id).reading.what[0].text);
});

test('el original de APA en dev identifica el medio y ofrece la referencia institucional',async()=>{
  const url=endpoint+'?nota=carteras-de-gobierno';
  const response=apa(new Request(url),{deploy:{context:'branch-deploy'}});
  assert.equal(response.status,200);
  const body=await response.text();
  assert.match(body,/Nación Aura publica las asignaciones de sus siete carteras/);
  assert.match(body,/pueblo-aura\/nacion\/#organigrama/);
  assert.match(body,/Titulares de las carteras/);
  assert.doesNotMatch(body,/simulaci[oó]n/i);
  assert.equal((body.match(/<dd>/g)||[]).length,7);
  assert.equal(apa(new Request(endpoint+'?nota=no-existe')).status,404);
  assert.equal(apa(new Request(url),{deploy:{context:'production'}}).status,404);
});

test('Ver más en Core resuelve la síntesis editorial de APA sin invocar el generador',async()=>{
  const [cabinet]=apaArticles(publication);
  const url=new URL('/.netlify/functions/news-summary',endpoint);
  url.searchParams.set('id',cabinet.id);
  const res=await newsSummary(new Request(url),{deploy:{context:'branch-deploy'}});
  assert.equal(res.status,200);
  assert.equal(res.headers.get('x-atlas-summary-cache'),'editorial');
  const reading=await res.json();
  assert.deepEqual(reading,cabinet.reading);
  assert.doesNotMatch(JSON.stringify(reading),/simulaci[oó]n/i);
});

test('la portada y la lectura ampliada de un boletín guardado usan el texto vigente de APA',async()=>{
  const [cabinet]=apaArticles(publication);
  const date='2026-12-08',slot='noche',cutoff=cutoffFor(date,slot);
  const [story]=selectStories([cabinet],cutoff);
  const stored={date,slot,cutoffAt:cutoff.toISOString(),publishedAt:cutoff.toISOString(),
    stories:[{...story,deck:'Las asignaciones ministeriales corresponden a cuentas de simulación.'}]};
  const store={get:async key=>key===editionKey(date,slot)?stored:null};
  const url=new URL('/.netlify/functions/daily-edition',endpoint);
  url.search=new URLSearchParams({date,slot});
  const now=new Date(+cutoff+60000);
  const json=await (await readEditions(new Request(url),now,store)).json();
  assert.equal(json.edition.stories[0].deck,cabinet.reading.what[0].text);
  assert.equal(json.edition.stories[0].id,story.id);
  url.searchParams.set('reading','1');
  const reading=await (await readEditions(new Request(url),now,store)).json();
  assert.deepEqual(reading.details[0].paragraphs,[cabinet.reading.what[0].text]);
  assert.equal(reading.details[0].source.url,cabinet.url);
  assert.match(stored.stories[0].deck,/simulaci[oó]n/i);
});

test('el boletín de las 21:00 reserva una sola nota de APA junto a otros medios en el trabajador y en la recuperación',async()=>{
  const date='2026-12-08',slot='noche',cutoff=cutoffFor(date,slot);
  const staging=new Date(+cutoff-53*60000);
  const [cabinet]=apaArticles(publication);
  const feeds=[['politica','uno','El Congreso aprueba el nuevo presupuesto regional'],
    ['economia','uno','El comercio local publica cifras de temporada'],
    ['economia','dos','Empresas exportadoras revisan sus planes de inversión'],
    ['deportes','tres','La selección anuncia el plantel para el próximo torneo']];
  const articles=feeds.map(([topic,outlet,title],i)=>({id:String(i+1).repeat(64),title,source:'Medio '+outlet,
    sourceUrl:'https://'+outlet+'.example',url:'https://'+outlet+'.example/'+topic,topics:[topic],publishedAt:staging.toISOString()}));
  const entries=new Map();
  const store={get:async key=>entries.get(key),setJSON:async(key,edition)=>{
    if(entries.has(key))return {modified:false};
    entries.set(key,edition);return {modified:true};
  }};
  const api=new URL('/.netlify/functions/daily-edition',endpoint);
  api.search=new URLSearchParams({date,slot});
  const plan=await stageDailyEdition(articles,staging,{store,photo:async()=>null});
  assert.equal(plan.state,'published');
  assert.equal(plan.edition.id,editionId(date,slot));
  assert.equal(plan.edition.publishedAt,cutoff.toISOString());
  assert.equal(plan.edition.stories.length,4);
  assert.equal(plan.edition.stories[1].id,cabinet.id);
  assert.equal(plan.edition.stories.filter(story=>story.source===cabinet.source).length,1);
  assert.equal(new Set(plan.edition.stories.map(story=>story.sourceUrl)).size,4);
  const before=await (await readEditions(new Request(api),new Date(+cutoff-1),store)).json();
  assert.deepEqual(before.editions,[]);
  const opened=await (await readEditions(new Request(api),cutoff,store)).json();
  assert.equal(opened.edition.stories[1].deck,cabinet.reading.what[0].text);
  const again=await stageDailyEdition(articles,cutoff,{store,photo:async()=>null});
  assert.equal(again.state,'existing');
  assert.equal(entries.size,1);
  entries.clear();
  const recover=(...args)=>recoverDueEdition(...args,{readSnapshot:async()=>({articles,updatedAt:staging.toISOString()})});
  const recovered=await (await readEditions(new Request(api),cutoff,store,recover)).json();
  assert.equal(recovered.edition.id,opened.edition.id);
  assert.deepEqual(recovered.edition.stories,opened.edition.stories);
});
