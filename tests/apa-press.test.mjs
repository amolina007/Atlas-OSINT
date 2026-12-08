import assert from 'node:assert/strict';
import test from 'node:test';
import {hasCompleteReading} from '../dist/observatorio-reading-quality.mjs';
import {apaArticles,apaNotes} from '../netlify/lib/apa-press.mjs';
import apa from '../netlify/functions/apa.mjs';
import {cutoffFor,editionKey,selectStories} from '../netlify/lib/daily-edition.mjs';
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
