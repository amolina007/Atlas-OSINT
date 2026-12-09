import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {readFile} from 'node:fs/promises';
import {historicalCover} from '../netlify/lib/daily-edition-archive-cover.mjs';
import {cutoffFor,editionId,editionKey,localTime,publishEdition,selectStories,stagingSlot} from '../netlify/lib/daily-edition.mjs';
import {devEditionHost,stageDailyEdition} from '../netlify/lib/daily-edition-store.mjs';
import readEdition,{readEditions} from '../netlify/functions/daily-edition.mjs';
import {launchEdition} from '../netlify/lib/daily-edition-launch.mjs';
import archive from '../netlify/lib/daily-edition-archive.json' with {type:'json'};
import coverCatalog from '../netlify/lib/daily-edition-cover-catalog.json' with {type:'json'};
import {initDailyEdition,editionLink} from '../dist/observatorio-daily-edition.mjs';
import {readEditionStories} from '../netlify/lib/daily-edition-reading.mjs';
import {renderEditionCover} from '../netlify/lib/daily-edition-cover.mjs';

const stories=[
  ['Congreso aprueba el nuevo presupuesto para la vivienda','politica'],
  ['Banco Central publica su informe de política monetaria','economia'],
  ['La final del campeonato nacional se juega el domingo','deportes'],
  ['Una delegación llega a la cumbre regional en Montevideo','conflictos']
].map(([title,topic], i)=>({
  title,topics:[topic],source:'Medio '+i, sourceUrl:'https://medio'+i+'.cl',
  url:'https://medio'+i+'.cl/noticia', publishedAt:'2026-12-06T09:00:00.000Z',
  id:createHash('sha256').update(title).digest('hex')
}));

test('08:00 en Santiago conserva la hora local en verano e invierno',()=>{
  for(const [day,utc] of [['2026-12-06',11],['2026-07-12',12]]){
    assert.equal(cutoffFor(day).getUTCHours(),utc);
    assert.deepEqual(localTime(cutoffFor(day)),{day,hour:8,minute:0});
  }
});

test('selección fechada con fuentes, temas y titulares sin duplicados',()=>{
  const future={...stories[0],publishedAt:'2026-12-06T11:05:00Z',title:'Un titular posterior a la hora de corte'};
  const duplicate={...stories[0],title:'Congreso aprueba el nuevo presupuesto para la vivienda en Chile',topics:['economia']};
  const badSource={...stories[1],sourceUrl:'http://medio2.cl',title:'No debe aparecer una fuente no verificable'};
  const selected=selectStories([...stories,future,duplicate,badSource],cutoffFor('2026-12-06'));
  assert.deepEqual(selected.map(x=>x.title),stories.map(x=>x.title));
  assert.equal(selectStories(stories,cutoffFor('2026-12-07')).length,0);
});

test('preparación a las 07:07, una edición por fecha incluso con reintentos',async()=>{
  const rows=new Map();
  let writes=0;
  const store={
    get:async key=>rows.get(key),
    setJSON:async(key,edition,options)=>{
      assert.equal(options.onlyIfNew,true);
      if(rows.has(key))return {modified:false};
      rows.set(key,edition);writes++;return {modified:true};
    }
  };
  const day='2026-12-06',now=new Date('2026-12-06T10:07:00.000Z');
  await assert.rejects(publishEdition(store,day,{now:new Date('2026-12-06T09:59:00Z'),articles:stories}));
  assert.equal((await publishEdition(store,day,{now,articles:stories.slice(0,1)})).state,'insufficient');
  const [first,second]=await Promise.all([1,2].map(()=>publishEdition(store,day,{now,articles:stories})));
  assert.equal(writes,1);
  assert.equal(first.edition.id,editionId(day));
  assert.equal(second.edition.id,first.edition.id);
  assert.equal(first.edition.cutoffAt,now.toISOString());
  assert.equal(first.edition.publishedAt,'2026-12-06T11:00:00.000Z');
  assert.equal((await publishEdition(store,day,{now,articles:[]})).state,'existing');
});

test('API y publicación limitadas a la rama dev',async()=>{
  const production='https://atlas.convergenciaaura.cl/.netlify/functions/daily-edition';
  const dev='https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition';
  assert.equal(devEditionHost(new Request(dev),{deploy:{context:'branch-deploy'}}),true);
  assert.equal(devEditionHost(new Request(dev),{deploy:{context:'production'}}),false);
  assert.equal((await readEdition(new Request(production),{})).status,404);
  assert.equal((await readEdition(new Request(dev+'?date=2026-02-30'),{})).status,400);
});

test('Feed, fuentes, apertura y compartir por fecha usan una identidad de comentarios estable',async t=>{
  const {window}=new JSDOM('<section id="atlas-feed" hidden><div class="atlas-feed-heading"></div></section>',{url:'https://dev.convergenciaaura.cl/atlas/?tiraje=2026-12-05&code=test#atlas-feed'});
  for(const name of ['document','location','history','MutationObserver','navigator']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value:window[name]});
    t.after(()=>descriptor?Object.defineProperty(globalThis,name,descriptor):delete globalThis[name]);
  }
  t.after(()=>window.close());
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  const root=window.document.querySelector('section');
  let requested, target, called=0;
  initDailyEdition({root,db:{},esc:s=>String(s),fetcher:async url=>{requested=url;called++;return Response.json({edition:launchEdition});},interactions:async(host,id)=>{target=id.noticia_id;host.textContent='Comentar';}});
  assert.equal(called,0);
  root.hidden=false;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requested,'/.netlify/functions/daily-edition?date=2026-12-05');
  assert.equal(root.querySelectorAll('.daily-edition-card').length,1);
  assert.equal(root.querySelectorAll('.daily-edition-preview a').length,0);
  assert.match(root.querySelector('img').src,/tiraje-moneda/);
  assert.equal(target,editionId('2026-12-05'));
  root.querySelector('.daily-edition-read').click();
  const dialog=window.document.querySelector('dialog[open]');
  assert.equal(dialog.querySelectorAll('li a.atlas-edition-reader-source').length,4);
  assert.equal(dialog.querySelectorAll('li .atlas-edition-reader-details p').length,4);
  assert.match(dialog.querySelector('li .atlas-edition-reader-icon img').src,/tiraje-fuente-t13/);
  dialog.querySelector('.atlas-edition-reader-share').click();
  assert.equal(dialog.querySelector('input').value,'https://dev.convergenciaaura.cl/atlas/?tiraje=2026-12-05&turno=manana#atlas-feed');
});


test('dos aperturas en Santiago, incluida la noche que cambia de fecha UTC',()=>{
  for(const [day,am,pm] of [
    ['2026-12-06','2026-12-06T12:00:00.000Z','2026-12-07T00:00:00.000Z'],
    ['2027-07-12','2027-07-12T13:00:00.000Z','2027-07-13T01:00:00.000Z']
  ]){
    assert.equal(cutoffFor(day,'manana').toISOString(),am);
    assert.equal(cutoffFor(day,'noche').toISOString(),pm);
    assert.deepEqual(localTime(cutoffFor(day,'noche')),{day,hour:21,minute:0});
    assert.equal(stagingSlot(new Date(Date.parse(am)-53*60000)),'manana');
    assert.equal(stagingSlot(new Date(Date.parse(pm)-53*60000)),'noche');
  }
});

test('cada turno se guarda una vez y se oculta hasta su hora en Atlas y Core',async()=>{
  const rows=new Map(), store={
    get:async key=>rows.get(key),
    setJSON:async(key,edition)=>{if(rows.has(key))return {modified:false};rows.set(key,edition);return {modified:true};}
  };
  const day='2026-12-06';
  const request=query=>new Request('https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition'+query);
  const read=async(query,instant)=>readEditions(request(query),new Date(instant),store);
  const spots=[['manana','2026-12-06T11:07:00Z'],['noche','2026-12-06T23:07:00Z']];
  for(const [slot,when] of spots){
    const result=await publishEdition(store,day,{now:new Date(when),slot,articles:stories});
    assert.equal(result.state,'published');
    assert.equal(result.edition.id,editionId(day,slot));
    assert.equal((await read('?date='+day+'&slot='+slot,when)).status,404);
    assert.equal((await publishEdition(store,day,{now:new Date(when),slot,articles:stories})).state,'existing');
  }
  assert.equal(rows.size,2);
  assert.notEqual(rows.get(editionKey(day,'manana')).id,rows.get(editionKey(day,'noche')).id);
  const afterMorning=await (await read('?list=1','2026-12-06T12:00:00Z')).json();
  assert.deepEqual(afterMorning.editions.map(e=>e.slot),['manana','manana']);
  const afterNight=await (await read('?list=1','2026-12-07T00:00:00Z')).json();
  assert.deepEqual(afterNight.editions.map(e=>e.slot),['noche','manana','manana']);
  assert.equal(editionLink('https://dev.convergenciaaura.cl/atlas/',day,'noche'),'https://dev.convergenciaaura.cl/atlas/?tiraje=2026-12-06&turno=noche#atlas-feed');
  assert.equal((await (await read('?date=2026-12-05','2026-12-07T00:00:00Z')).json()).edition.id,launchEdition.id);
});


test('primera edición con corte a las 09:00, URL retrocompatible y una sola tarjeta',async()=>{
  const url='https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition';
  const read=async(query,instant)=>(await readEditions(new Request(url+query),new Date(instant),{get:async()=>null})).json();
  const before=await read('?list=1','2026-12-05T11:59:59Z');
  assert.deepEqual(before.editions,[]);
  const now='2026-12-05T12:00:00Z';
  for(const query of ['?list=1','?date=2026-12-05','?date=2026-12-05&slot=manana']){
    const payload=await read(query,now);
    assert.equal(payload.editions.length,1);
    assert.equal(payload.edition.id,editionId('2026-12-05'));
    assert.equal(payload.edition.inaugural,true);
    assert.equal(payload.edition.cutoffAt,'2026-12-05T12:00:00.000Z');
    assert.ok(payload.edition.stories.every(story=>Date.parse(story.publishedAt||story.publishedOn)<=Date.parse(now)));
  }
});


test('el archivo histórico tiene fuentes y corte válido, y queda fuera del listado de ediciones recientes',async()=>{
  assert.equal(archive.first,'2026-10-14');
  assert.equal(archive.last,'2026-12-04');
  assert.equal(Object.keys(archive.editions).length,104);
  for(const [key,edition] of Object.entries(archive.editions)){
    assert.equal(key,edition.date+'/'+edition.slot);
    assert.equal(edition.id,editionId(edition.date,edition.slot));
    assert.equal(edition.cutoffAt,cutoffFor(edition.date,edition.slot).toISOString());
    assert.equal(edition.historical,true);
    assert.equal(edition.publishedAt,null);
    assert.ok(edition.stories.length>=3&&edition.stories.length<=4);
    assert.ok(new Set(edition.stories.map(s=>s.source)).size>=2);
    assert.equal(new Set(edition.stories.map(s=>s.url)).size,edition.stories.length);
    for(const story of edition.stories){
      assert.ok(story.url.startsWith('https://'));
      assert.ok(new Date(story.publishedAt)<=new Date(edition.cutoffAt));
      assert.ok(new Date(story.publishedAt)>new Date(edition.cutoffAt)-86400_000);
    }
  }
  const endpoint='https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition';
  const now=new Date('2026-12-05T19:00:00Z');
  const store={get:async()=>null};
  const all=await (await readEditions(new Request(endpoint+'?list=1'),now,store)).json();
  assert.deepEqual(all.editions.map(e=>e.id),[launchEdition.id]);
  assert.deepEqual(all.archive,{first:archive.first,last:archive.last});
  const old=await (await readEditions(new Request(endpoint+'?date=2026-10-14&slot=noche'),now,store)).json();
  const expected=archive.editions['2026-10-14/noche'];
  const cover=historicalCover(expected);
  assert.deepEqual(old.edition,{...expected,image:cover,illustration:cover});
  const indexed=await (await readEditions(new Request(endpoint+'?archive=1'),now,{
    get:()=>assert.fail('El archivo histórico no consulta Blobs')
  })).json();
  assert.equal(indexed.editions.length,104);
  assert.equal(new Set(indexed.editions.map(edition=>edition.id)).size,104);
  assert.equal(indexed.editions[0].date,archive.last);
  assert.equal(indexed.editions.at(-1).date,archive.first);
  assert.ok(indexed.editions.every(edition=>edition.illustration?.asset&&edition.title));
  assert.equal(all.edition.illustration.asset,'tiraje-archivo-2026-12-05-manana.webp');
});

test('el listado completo devuelve el archivo y todas las ediciones publicadas, aunque estén fuera de la semana reciente',async()=>{
  const endpoint='https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition?list=all';
  const now=new Date('2026-12-20T20:00:00Z');
  const stored=new Map();
  for(const [date,slot] of [['2026-12-05','noche'],['2026-12-10','manana'],['2026-12-20','noche']]){
    const cutoffAt=cutoffFor(date,slot).toISOString();
    stored.set(editionKey(date,slot),{...launchEdition,inaugural:false,id:editionId(date,slot),date,slot,cutoffAt,publishedAt:cutoffAt});
  }
  const store={
    list:async options=>{
      assert.deepEqual(options,{prefix:'editions/'});
      return {blobs:[...stored.keys(),editionKey('2026-12-05','noche'),'editions/no-es-una-fecha'].map(key=>({key}))};
    },
    get:async key=>stored.get(key)
  };
  const result=await readEditions(new Request(endpoint),now,store);
  assert.equal(result.status,200);
  const {edition,editions}=await result.json();
  assert.equal(editions.length,107);
  assert.equal(new Set(editions.map(entry=>entry.id)).size,107);
  assert.equal(editions.filter(entry=>entry.historical).length,104);
  assert.equal(edition.id,editionId('2026-12-10','manana'));
  assert.equal(editions.at(-1).id,editionId('2026-10-14','manana'));
  assert.ok(editions.every(entry=>entry.stories.length));
  assert.ok(editions.filter(entry=>entry.historical||entry.inaugural).every(entry=>entry.illustration?.editorial));
  assert.equal(edition.illustration,null);
  assert.equal(edition.image,null);
});

test('el detalle por edición reutiliza síntesis y coteja el titular antes de mostrar extractos',async()=>{
  const entry=archive.editions['2026-10-14/manana'];
  const [cached,match,wrong,blocked]=entry.stories;
  const accessed=[];
  const details=await readEditionStories(entry,{
    store:{get:async key=>key.endsWith(cached.id)?{
      status:'ready',generatedAt:'2026-10-14',what:[{source:1,text:'La síntesis guardada.'}],context:[{source:1,text:'El contexto guardado.'}],
      sources:[{id:1,name:cached.source,url:cached.url}]
    }:null},
    read:async url=>{
      accessed.push(url);
      if(url===blocked.url)throw Error('Bloqueado');
      const title=(url===match.url?match.title:'Otro hecho').replaceAll('&','&amp;').replaceAll('"','&quot;');
      return {url,text:`<meta property="og:title" content="${title}"><meta property="og:description" content="Una descripción pública con más antecedentes que identifican la publicación y complementan los elementos informativos que el titular apenas presenta a los lectores del medio en esta jornada por la mañana.">`};
    }
  });
  assert.equal(details[0].label,'Síntesis de Atlas');
  assert.equal(details[0].paragraphs.length,2);
  assert.equal(details[1].label,'Extracto del medio');
  assert.equal(details[1].paragraphs[0].split(' ').length,25);
  assert.deepEqual(details[2].paragraphs,[]);
  assert.equal(details[3].source.url,blocked.url);
  assert.ok(!accessed.includes(cached.url));
  const url='https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition?reading=1&date=2026-10-14&slot=manana';
  const response=await readEditions(new Request(url),new Date('2026-12-07T12:00:00Z'),undefined,undefined,async edition=>{
    assert.equal(edition.id,entry.id);return details;
  });
  assert.deepEqual(await response.json(),{details});
});

test('el trabajador de dev prepara la edición nocturna en una ejecución y tolera duplicados',async()=>{
  const night='2026-12-05';
  const instant=new Date('2026-12-05T23:07:00Z');
  const articles=stories.map(article=>({...article,publishedAt:'2026-12-05T19:00:00Z'}));
  const rows=new Map(),covers=new Map();
  const store={
    get:async key=>rows.get(key),
    set:async(key,value,{metadata,onlyIfNew})=>{
      assert.equal(onlyIfNew,true);
      assert.equal(covers.has(key),false);
      covers.set(key,{data:await value.arrayBuffer(),metadata});
    },
    getWithMetadata:async key=>covers.get(key),
    setJSON:async(key,value)=>{
      if(rows.has(key))return {modified:false};
      rows.set(key,value);return {modified:true};
    }
  };
  const [first,retry]=await Promise.all([1,2].map(()=>stageDailyEdition(articles,instant,{store})));
  assert.equal(rows.size,1);
  assert.equal(covers.size,1);
  assert.equal(first.edition.image.alt,'Ilustración editorial de casas y edificios');
  assert.deepEqual([first.state,retry.state].sort(),['existing','published']);
  assert.equal(first.edition.id,editionId(night,'noche'));
  assert.equal(retry.edition.id,first.edition.id);
  const endpoint='https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition';
  const read=async time=>(await readEditions(new Request(endpoint+'?list=1'),new Date(time),store)).json();
  const photo=new Request(endpoint+'?photo='+night+'&slot=noche');
  assert.equal((await readEditions(photo,new Date('2026-12-05T23:59:59Z'),store)).status,404);
  const queued=await read('2026-12-05T23:59:59Z');
  assert.deepEqual(queued.editions.map(e=>e.id),[launchEdition.id]);
  assert.equal(queued.refreshAt,'2026-12-06T00:00:00.000Z');
  const opened=await read('2026-12-06T00:00:00Z');
  assert.deepEqual(opened.editions.map(e=>e.id),[first.edition.id,launchEdition.id]);
  const image=await readEditions(photo,new Date('2026-12-06T00:00:00Z'),store);
  assert.equal(image.headers.get('Content-Type'),'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()).subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
  assert.equal(opened.refreshAt,'2026-12-06T12:00:00.000Z');
});


test('Atlas sustituye automáticamente la portada de la mañana por una sola edición nocturna',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:new Date('2026-12-05T23:59:59.950Z')});
  const {window}=new JSDOM('<section id="atlas-feed"><div class="atlas-feed-heading"></div></section>',{
    url:'https://dev.convergenciaaura.cl/atlas/#atlas-feed',pretendToBeVisual:true
  });
  for(const name of ['document','location','history','MutationObserver','navigator']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value:window[name]});
    t.after(()=>descriptor?Object.defineProperty(globalThis,name,descriptor):delete globalThis[name]);
  }
  t.after(()=>window.close());
  const root=window.document.querySelector('section');
  const cutoffAt='2026-12-06T00:00:00.000Z';
  const night={...launchEdition,id:editionId('2026-12-05','noche'),slot:'noche',cutoffAt,publishedAt:cutoffAt};
  let calls=0;
  initDailyEdition({root,db:{},esc:String,interactions:async()=>{},fetcher:async()=>{
    calls++;
    return Response.json({edition:calls===1?launchEdition:night,refreshAt:calls===1?cutoffAt:null,archive:{first:archive.first,last:archive.last}});
  }});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(root.querySelector('.daily-edition-card').dataset.editionId,launchEdition.id);
  assert.equal(root.querySelector('input[type=date]').min,archive.first);
  assert.equal(root.querySelector('[data-edition-archive]').hidden,false);
  t.mock.timers.tick(1250);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,2);
  assert.equal(root.querySelectorAll('.daily-edition-card').length,1);
  assert.equal(root.querySelector('.daily-edition-card').dataset.editionId,night.id);
});


test('las ediciones del archivo y las recientes tienen ilustraciones propias, sin archivos repetidos',async()=>{
  for(const edition of Object.values(archive.editions)){
    const image=historicalCover(edition);
    assert.equal(image.editorial,true);
    assert.ok(image.alt);
  }
  const covers=Object.values(coverCatalog);
  assert.equal(new Set(covers.map(cover=>cover.asset)).size,covers.length);
  const hashes=await Promise.all(covers.map(async cover=>createHash('sha256')
    .update(await readFile(new URL('../dist/'+cover.asset,import.meta.url))).digest('hex')));
  assert.equal(new Set(hashes).size,covers.length);
});

test('una imagen editorial corresponde a su edición y a su titular principal',()=>{
  const edition={date:'2026-12-08',slot:'manana',stories:[{title:'Nvidia hace endurecer el tono del Congreso frente a China'}]};
  assert.equal(historicalCover(edition).asset,'tiraje-archivo-chips.webp');
  assert.equal(historicalCover({...edition,slot:'noche'}),null);
  assert.equal(historicalCover({...edition,stories:[{title:'El Congreso vota el presupuesto'}]}),null);
});

test('el índice filtra por mes, amplía el listado y abre la edición con fecha y turno',async t=>{
  const {window}=new JSDOM('<section id="atlas-feed"><div class="atlas-feed-heading"></div></section>',{
    url:'https://dev.convergenciaaura.cl/atlas/?archivo=1#atlas-feed'
  });
  for(const name of ['document','location','history','MutationObserver']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value:window[name]});
    t.after(()=>descriptor?Object.defineProperty(globalThis,name,descriptor):delete globalThis[name]);
  }
  t.after(()=>window.close());
  const root=window.document.querySelector('section');
  const queries=[];
  initDailyEdition({root,esc:String,fetcher:query=>{
    queries.push(query);
    return readEditions(new Request(new URL(query,location.href)),new Date('2026-12-05T19:00:00Z'),{get:async()=>null});
  }});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(queries,['/.netlify/functions/daily-edition?archive=1']);
  const grid=root.querySelector('.daily-edition-archive-grid');
  assert.equal(grid.children.length,12);
  assert.match(grid.querySelector('a').href,/\?tiraje=2026-12-04&turno=noche#atlas-feed$/);
  assert.match(grid.querySelector('img').src,/\/tiraje-[a-z0-9-]+\.webp$/);
  root.querySelector('[data-archive-more]').click();
  assert.equal(grid.children.length,24);
  const month=root.querySelector('[data-archive-month]');
  month.value='2026-12';
  month.dispatchEvent(new window.Event('change'));
  assert.equal(grid.children.length,8);
  assert.equal(root.querySelector('[data-archive-more]').hidden,true);
});

test('recupera el corte con los titulares ya guardados en el primer acceso y mantiene una sola edición',async()=>{
  const rows=new Map();
  const store={
    get:async key=>rows.get(key),
    set:async()=>{},
    setJSON:async(key,value)=>{
      if(rows.has(key))return {modified:false};
      rows.set(key,value);return {modified:true};
    }
  };
  const target='2026-12-05',cutoff='2026-12-06T00:00:00.000Z';
  const articles=stories.map(article=>({...article,publishedAt:'2026-12-05T22:00:00Z'}));
  const {recoverDueEdition}=await import('../netlify/lib/daily-edition-store.mjs');
  let snapshots=0;
  const recover=(...args)=>recoverDueEdition(...args,{readSnapshot:async()=>{snapshots++;return {updatedAt:'2026-12-05T23:07:58Z',articles};}});
  const root='https://dev--atlas-osint.netlify.app/.netlify/functions/daily-edition';
  const read=async(query,when)=>(await readEditions(new Request(root+query),new Date(when),store,recover)).json();
  const exact='?date='+target+'&slot=noche';
  assert.deepEqual((await read(exact,'2026-12-05T23:59:59Z')).editions,[]);
  assert.equal(snapshots,0);
  const [a,b]=await Promise.all([read(exact,cutoff),read('?list=1',cutoff)]);
  assert.equal(a.edition.id,editionId(target,'noche'));
  assert.equal(b.editions.filter(e=>e.id===a.edition.id).length,1);
  assert.equal(rows.size,1);
  const calls=snapshots;
  await read(exact,'2026-12-06T00:02:01Z');
  assert.equal(snapshots,calls);
});

test('la ilustración usa el hecho principal y cambia entre ediciones aunque repitan el titular',()=>{
  const story={id:'1'.repeat(64),title:'Lluvias y tormentas en la Región de Los Lagos',section:'Política'};
  const morning=renderEditionCover(editionId('2026-12-08','manana'),story);
  const night=renderEditionCover(editionId('2026-12-08','noche'),story);
  const other=renderEditionCover(editionId('2026-12-08','noche'),{...story,title:'Aumentan los incendios forestales en Coquimbo'});
  assert.equal(morning.alt,'Ilustración editorial de nubes y lluvia');
  assert.equal(other.alt,'Ilustración editorial de bosque y llamas');
  assert.notDeepEqual(morning.bytes,night.bytes);
  assert.notDeepEqual(night.bytes,other.bytes);
  assert.deepEqual(night,renderEditionCover(editionId('2026-12-08','noche'),story));
});

test('una solicitud de investigar a una empresa tecnológica ilustra el hecho concreto',()=>{
  const day='2026-12-08',slot='noche';
  const title='Organizaciones neerlandesas solicitan al Gobierno de los Países Bajos que investigue la colaboración de Microsoft con Israel';
  const story={id:'c'.repeat(64),title,section:'Política'};
  const cover=renderEditionCover(editionId(day,slot),story);
  assert.equal(cover.alt,'Ilustración editorial de una lupa, un microprocesador y un expediente');
  assert.equal(historicalCover({date:day,slot,stories:[story]}).alt,cover.alt);
});
