import test from 'node:test';
import assert from 'node:assert/strict';
import {coverageCandidates,combineCoverage,findCoverage} from '../netlify/lib/news-coverage.mjs';
const original={id:'original',source:'Uno',sourceUrl:'https://uno.example',publishedAt:'2026-11-04T12:00:00Z',title:'Festival solidario en Chillán'};
const candidate={...original,id:'other',source:'Dos',sourceUrl:'https://dos.example'};
test('coverage excludes original publisher, duplicate publishers and unrelated dates',()=>{
 assert.deepEqual(coverageCandidates(original,[original,candidate,{...candidate,id:'duplicate'},{...candidate,sourceUrl:'https://old.example',publishedAt:'2025-01-01'}]),[candidate]);
});
test('cross-source paragraph IDs remain unique and citations retain their publisher',()=>{
 const result=combineCoverage([{article:original,url:'https://uno.example/a',paragraphs:[{id:1,text:'Primera evidencia'}]},{article:candidate,url:'https://dos.example/b',paragraphs:[{id:1,text:'Segunda evidencia'}]}]);
 assert.deepEqual(result.paragraphs.map(p=>[p.id,p.source]),[[1,1],[2,2]]);assert.equal(result.sources[1].url,'https://dos.example/b');
});
test('search retrieves actual matching bodies; headlines alone never become evidence',async()=>{
 const xml='<rss><item><title>Festival solidario en Chillán - Dos</title><source url="https://dos.example">Dos</source><link>https://news.google.com/rss/articles/abc</link><pubDate>Wed, 04 Nov 2026 12:00:00 GMT</pubDate></item></rss>';
 let requested;
 const deps={read:async url=>{requested=new URL(url);return {text:xml};},resolve:async()=>({url:'https://dos.example/a',text:'<h1>Festival solidario en Chillán</h1>'})};
 assert.deepEqual(await findCoverage(original,deps),[]);assert.equal(requested.hostname,'news.google.com');
 deps.resolve=async()=>({url:'https://dos.example/a',text:'<h1>Festival solidario en Chillán</h1><article><p>'+('El festival reúne a artistas locales para apoyar una campaña solidaria durante dos jornadas en la plaza de la ciudad. '.repeat(8))+'</p></article>'});
 assert.equal((await findCoverage(original,deps)).length,1);
});

test('continues beyond the first four inaccessible publishers',async()=>{
 const items=Array.from({length:7},(_,i)=>`<item><title>Festival solidario en Chillán - Medio${i}</title><source url="https://medio${i}.example">Medio${i}</source><link>https://news.google.com/rss/articles/item${i}</link><pubDate>Wed, 04 Nov 2026 12:00:00 GMT</pubDate></item>`).join('');
 const docs=await findCoverage(original,{read:async()=>({text:`<rss>${items}</rss>`}),resolve:async a=>a.source!=='Medio6'?null:{url:'https://medio6.example/evento',text:'<h1>Festival solidario en Chillán</h1><article><p>'+('El festival reúne a artistas locales para apoyar una campaña solidaria durante dos jornadas en la plaza de la ciudad. '.repeat(8))+'</p></article>'}});
 assert.equal(docs.length,1);assert.equal(docs[0].article.source,'Medio6');
});

test('ranking allows a relevant second article from a publisher and rejects other places, stale dates and the original host alias',()=>{
 const other={...candidate,title:'Festival solidario en Chillán abre sus puertas',id:'second'};
 const rows=[{...candidate,title:'Un festival deportivo en Santiago',id:'unrelated'},other,{...candidate,id:'alias',source:'Alias',sourceUrl:'https://www.uno.example'},{...candidate,id:'old',publishedAt:'2026-10-25T12:00:00Z'}];assert.deepEqual(coverageCandidates(original,rows),[other]);
});
import{verifiedCoverageMatches,coverageQueries}from'../netlify/lib/news-coverage.mjs';
test('matching requires an actual paragraph and literal evidence, not just model indices',()=>{const docs=[{paragraphs:[{id:1,text:'El festival solidario de Chillán abrió el 4 de noviembre con músicos de la comuna.'}]}];assert.equal(verifiedCoverageMatches([0],docs).length,0);assert.equal(verifiedCoverageMatches([{index:0,paragraph:99,evidence:'El festival solidario de Chillán'}],docs).length,0);assert.equal(verifiedCoverageMatches([{index:0,paragraph:1,evidence:'Un ataque que no está en la fuente'}],docs).length,0);assert.equal(verifiedCoverageMatches([{index:0,paragraph:1,evidence:'El festival solidario de Chillán'}],docs).length,1);assert.ok(coverageQueries(original).length<=3);});

test('publication lag does not discard coverage of the same incident; acronym headlines retain useful anchors',()=>{const delayed={...candidate,publishedAt:'2026-10-31T12:00:00Z'};assert.deepEqual(coverageCandidates(original,[delayed]),[delayed]);const q=coverageQueries({title:'Citi hace al cliente responsable de los errores de su IA'});assert.ok(q.some(q=>q.includes('Citi')&&q.includes('IA')));});

test('public discovery keeps an alternate query without an editorial lead verb',()=>{const q=coverageQueries({title:'Filtran 2.000 millones de credenciales sin cifrar'});assert.ok(q.includes('millones credenciales sin cifrar'));assert.ok(q.length<=3);});

test('live discovery reuses the public search connector rather than a second RSS fetch/cache',async()=>{let searches=0,resolutions=0;const rows=[candidate];const html='<h1>'+candidate.title+'</h1><article><p>'+('La actividad reúne artistas locales para apoyar a las familias del festival solidario en Chillán. '.repeat(12))+'</p></article>';const docs=await findCoverage(original,{search:async()=>{searches++;return{articles:rows}},resolve:async()=>{resolutions++;return{url:'https://dos.example/a',text:html}}});assert.ok(searches>0&&searches<=3);assert.equal(resolutions,1);assert.equal(docs.length,1);});
