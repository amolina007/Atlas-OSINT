import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {cutoffFor,editionId,localTime,publishEdition,selectStories} from '../netlify/lib/daily-edition.mjs';
import {devEditionHost} from '../netlify/lib/daily-edition-store.mjs';
import readEdition from '../netlify/functions/daily-edition.mjs';
import {launchEdition} from '../netlify/lib/daily-edition-launch.mjs';
import {initDailyEdition} from '../dist/observatorio-daily-edition.mjs';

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
  const root=window.document.querySelector('section');
  let requested, target, called=0;
  initDailyEdition({root,db:{},esc:s=>String(s),fetcher:async url=>{requested=url;called++;return Response.json({edition:launchEdition});},interactions:async(host,id)=>{target=id.noticia_id;host.textContent='Comentar';}});
  assert.equal(called,0);
  root.hidden=false;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requested,'/.netlify/functions/daily-edition?date=2026-12-05');
  assert.equal(root.querySelectorAll('.daily-edition-card').length,1);
  assert.equal(root.querySelectorAll('dialog li a.daily-edition-source').length,4);
  assert.match(root.querySelector('img').src,/tiraje-moneda/);
  assert.equal(target,editionId('2026-12-05'));
  root.querySelector('.daily-edition-share').click();
  assert.equal(root.querySelector('.daily-edition-share-status input').value,'https://dev.convergenciaaura.cl/atlas/?tiraje=2026-12-05#atlas-feed');
});
