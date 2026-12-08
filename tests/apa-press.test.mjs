import assert from 'node:assert/strict';
import test from 'node:test';
import {hasCompleteReading} from '../dist/observatorio-reading-quality.mjs';
import {apaArticles,apaNotes} from '../netlify/lib/apa-press.mjs';
import apa from '../netlify/functions/apa.mjs';
import {selectStories} from '../netlify/lib/daily-edition.mjs';

const endpoint='https://dev--atlas-osint.netlify.app/.netlify/functions/apa';
const publication=Date.parse(apaNotes[0].publishedAt);

test('APA distribuye notas firmadas con su lectura lista y enlaces permanentes',()=>{
  assert.equal(apaArticles(publication-1).length,0);
  const list=apaArticles(publication);
  assert.equal(list.length,2);
  assert.equal(new Set(list.map(article=>article.id)).size,2);
  assert.ok(list.every(article=>article.source==='APA · Medio estatal de Aura'&&hasCompleteReading(article.reading)));
  assert.ok(list.every(article=>article.topics.includes('nacion-aura')&&article.reading.sources[0].url===article.url));
  assert.equal(list[0].simulation,'cabinet');
  assert.equal(list[1].simulation,undefined);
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
  assert.match(body,/Titulares de la simulación/);
  assert.match(body,/Gabinete de simulación/);
  assert.equal((body.match(/<dd>/g)||[]).length,7);
  assert.equal(apa(new Request(endpoint+'?nota=no-existe')).status,404);
  assert.equal(apa(new Request(url),{deploy:{context:'production'}}).status,404);
});
