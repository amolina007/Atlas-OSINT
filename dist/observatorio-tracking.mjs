import {createVisibleRefresh} from './observatorio-refresh-policy.mjs';
import {createStoryUpdater,storyChanges,duplicateStoryEvent} from './observatorio-story-updates.mjs';
import {createResearchStore} from './observatorio-research.mjs';
import {articleTags} from './observatorio-discovery.mjs';
import {hasCompleteReading} from './observatorio-reading-quality.mjs';

export async function storyId(uid,eventId){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`atlas-story:${uid}:${eventId}`));
 const h=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
 return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
}
export function storyEvents(doc){return [...doc.events].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));}
export function unreadCount(doc){return doc.events.filter(e=>Date.parse(e.followedAt||e.capturedAt||e.date)>Date.parse(doc.tracking?.lastSeen||'1970-01-01')).length;}
export function appendStoryEvent(doc,event){
 if(duplicateStoryEvent(doc.events,event))return doc;
 if(doc.events.length>=100)throw Error('Esta historia ya tiene 100 publicaciones.');
 return {...doc,events:[...doc.events,{...event,followedAt:new Date().toISOString()}]};
}
export function initTracking({db,esc,date,view,readNews,showMap,search,login,auto=true}){
 const $=id=>document.getElementById(id),root=$('seguimiento');
 let state={rows:[],uid:null,loaded:false,active:'local'},selected=null,pending=null,busy=false,filter='',archived=false,timelineOrder='newest',store,updater,authReady=!db;
 const visitBaseline=new Map(),autoStates=new Map();
 const safe=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:'#';}catch{return '#';}};
 const status=(message,kind='info')=>{for(const id of ['tracking-status','story-save-status']){const el=$(id);el.textContent=message;el.classList.toggle('error',kind==='error'||kind==='conflict');}};
 root.innerHTML=`<div class="heading"><div><span class="eyebrow">TUS HISTORIAS, CON CONTEXTO</span><h1>En seguimiento</h1><p>Vuelve a lo que te importa. Sus novedades se buscan y guardan automáticamente, incluso cuando Atlas esté cerrado. Consulta qué cambió y sus fuentes. Revisiones por turnos, aproximadamente cada hora.</p></div><button id="tracking-refresh">↻ Sincronizar</button></div><p id="tracking-status" role="status"></p><div class="tracking-tools"><label>Buscar en mis historias<input id="tracking-search" type="search" placeholder="Tema, lugar o protagonista"></label><button id="tracking-archived" aria-pressed="false">Ver pausadas</button><button id="tracking-login" hidden>Ingresar con Convergencia</button><button id="tracking-import" hidden>Recuperar guardados de este navegador</button></div><button id="tracking-conflict" hidden>Conservar mi versión como otra historia</button><div class="tracking-layout"><div id="tracking-list"></div><section id="tracking-detail" class="panel" aria-live="polite"></section></div>`;
 const dialog=document.createElement('dialog');dialog.id='story-follow-dialog';dialog.setAttribute('aria-labelledby','story-follow-title');dialog.innerHTML=`<button class="close" id="story-follow-close" aria-label="Cerrar">×</button><span class="eyebrow">EN SEGUIMIENTO</span><h2 id="story-follow-title">Seguir esta historia</h2><p id="story-headline"></p><form id="story-follow-form"><label>Guardar en<select id="story-target"></select></label><label id="story-name-label">Nombre de la historia<input id="story-name" required maxlength="150"></label><p class="muted">Privada · se guarda en tu cuenta de Convergencia para PC y móvil.</p><button class="primary" id="story-follow-submit">Seguir esta historia</button></form><p id="story-save-status" role="status"></p>`;document.body.append(dialog);
 let storage;try{storage=localStorage;}catch{storage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};}
 const enabled=true;
 store=createResearchStore({db,storage,enabled,onList:next=>{if(next.uid!==state.uid){selected=null;pending=null;dialog.close();updater?.cancel();visitBaseline.clear();autoStates.clear();}state=next;render();renderPreview();if(next.loaded)queueMicrotask(runAuto);},onStatus:status});
 updater=createStoryUpdater({list:()=>state.rows,refresh:()=>store.refresh(),onStatus:(id,phase,added)=>{autoStates.set(id,{phase,added});render();},request:async input=>{
 const uid=state.uid;if(!uid)throw Error('session');const {data}=await db.auth.getSession();if(uid!==state.uid||data?.session?.user?.id!==uid)throw Error('session');
 const r=await fetch('/.netlify/functions/story-updates',{method:'POST',priority:'low',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(input),signal:AbortSignal.timeout(65000)});if(!r.ok){const detail=await r.json().catch(()=>({}));console.warn('Atlas seguimiento: actualización fallida '+JSON.stringify({stage:detail.stage,reason:detail.reason,status:r.status}));throw Error('update');}return r.json();
 }});
 function runAuto(){if(auto&&enabled&&state.uid&&state.loaded&&!busy&&!store.pending&&!document.hidden&&!document.querySelector('dialog[open]'))updater.tick();}
 function autoLabel(row){const update=autoStates.get(row.id);return row.archived?'Seguimiento pausado':update?.phase==='loading'?'Buscando y contrastando novedades…':update?.phase==='error'?'No se pudo actualizar. Se conserva lo guardado; puedes reintentar.':row.doc.tracking?.checkedAt?'Última revisión: '+date(row.doc.tracking.checkedAt):'Novedades automáticas pendientes de revisión';}
 const lookup=id=>state.rows.find(r=>r.id===id);
 function renderPreview(){
  const rows=state.rows.filter(r=>!r.archived).slice(0,3);
  $('research-preview').innerHTML=rows.map(r=>`<button class="tracking-preview" data-story="${esc(r.id)}"><strong>${esc(r.title)}</strong><small>${r.doc.events.length} publicaciones${unreadCount(r.doc)?` · ${unreadCount(r.doc)} sin revisar`:''}</small></button>`).join('')||'<p class="muted">Pulsa «Seguir esta historia» en una noticia o en el mapa.</p>';
  $('research-preview-status').textContent=state.uid?'Privado · cuenta de Convergencia.':'Ingresa para guardar y recuperar tus historias.';
  $('research-preview').querySelectorAll('[data-story]').forEach(b=>b.onclick=()=>open(b.dataset.story));
 }
 function render(){
  $('tracking-login').hidden=!authReady||!!state.uid;$('tracking-refresh').hidden=!state.uid;$('tracking-refresh').disabled=!state.uid||busy;$('tracking-conflict').hidden=!state.conflict;
  $('tracking-import').hidden=!state.uid||!state.loaded||!store?.local().events.length;
  const rows=state.rows.filter(r=>r.archived===archived&&r.title.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));
  $('tracking-list').innerHTML=rows.map(r=>{const items=storyEvents(r.doc),count=unreadCount(r.doc);return `<button class="story-card ${selected===r.id?'active':''}" data-story="${esc(r.id)}" aria-pressed="${selected===r.id}"><span class="eyebrow">${r.archived?'PAUSADA':count?`${count} SIN REVISAR`:'AL DÍA CON LO GUARDADO'}</span><h2>${esc(r.title)}</h2><p>${items.length} ${items.length===1?'publicación':'publicaciones'} · ${new Set(items.map(e=>e.source)).size} ${new Set(items.map(e=>e.source)).size===1?'fuente':'fuentes'}</p>${items[0]?`<small>Última publicación guardada: ${esc(date(items[0].date))}</small>`:''}<small class="story-update-status">${esc(autoLabel(r))}</small></button>`;}).join('')||`<div class="empty"><h2>${!state.uid?'Tus historias, contigo':!state.loaded?'Cargando tus historias…':archived?'No hay historias pausadas':filter?'Sin coincidencias':'Empieza a seguir una historia'}</h2><p>${!state.uid?'Ingresa con Convergencia para verlas en todos tus dispositivos.':'Desde Noticias o Mapa, pulsa «Seguir esta historia».'}</p><button id="tracking-browse">Explorar noticias →</button></div>`;
  $('tracking-browse')?.addEventListener('click',()=>view('feed'));
  $('tracking-list').querySelectorAll('[data-story]').forEach(b=>b.onclick=()=>open(b.dataset.story));
  const row=lookup(selected);$('tracking-detail').hidden=!row;
  if(!row)return;
  const items=storyEvents(row.doc),latest=items.find(e=>hasCompleteReading(e.reading)),reading=latest?.reading;
  const changes=storyChanges(row.doc,visitBaseline.has(row.id)?visitBaseline.get(row.id):row.doc.tracking?.lastSeen);
  const changeHTML=`<section class="story-changes"><h3>Desde tu última visita</h3>${changes.length?changes.map(e=>`<article><h4>${esc(e.title)}</h4><small>${esc(date(e.date))} · ${esc(e.source)}</small>${(e.changes||e.reading.what).map(p=>{const source=(e.reading.sources||[]).find(s=>(s.id||1)===(p.source||1))||e.reading.source;return `<p>${esc(p.text)} ${source?`<a href="${esc(safe(source.url))}" target="_blank" rel="noopener noreferrer">${esc(source.name||'Fuente')} ↗</a>`:''}</p>`;}).join('')}</article>`).join(''):'<p>No se han incorporado nuevos hechos desde tu última visita.</p>'}</section>`;
  const tags=[...new Set(items.flatMap(e=>articleTags(e)))].slice(0,12);
  const section=(title,paragraphs)=>`<section><h3>${title}</h3>${paragraphs.map(p=>{const source=reading.sources?.find(s=>(s.id||1)===(p.source||1))||reading.source;return `<p>${esc(p.text)} ${source?`<a href="${esc(safe(source.url))}" target="_blank" rel="noopener noreferrer">[${p.source||1}]</a>`:''}</p>`;}).join('')}</section>`;
  const timelineItems=timelineOrder==='oldest'?[...items].reverse():items;
  const baseline=Date.parse(visitBaseline.has(row.id)?visitBaseline.get(row.id):row.doc.tracking?.lastSeen)||0;
  const timeline=`<section class="story-events" aria-label="Línea de tiempo de eventos"><div class="timeline-heading"><div><span class="eyebrow">EVOLUCIÓN DE LA HISTORIA</span><h3>Línea de tiempo de eventos</h3></div><button id="timeline-order">${timelineOrder==='newest'?'Más recientes primero ↓':'Desde el inicio ↑'}</button></div><p class="muted">Fechas de publicación de las fuentes; no equivalen necesariamente a la fecha del hecho.</p><ol class="story-timeline">${timelineItems.map(e=>{const i=items.indexOf(e),unread=Date.parse(e.followedAt||e.capturedAt||e.date)>baseline;return `<li class="${unread?'timeline-new':''}"><span class="timeline-dot" aria-hidden="true"></span><div class="timeline-date"><time datetime="${esc(e.date)}">${esc(date(e.date))}</time>${unread?'<span class="timeline-badge">Nuevo para ti</span>':''}</div><h4>${esc(e.title)}</h4><p class="timeline-source">${esc(e.source)}</p>${e.reading?.what?.[0]?`<p>${esc(e.reading.what[0].text)}</p>`:''}${e.automatic&&e.followedAt?`<small>Incorporado por Atlas: ${esc(date(e.followedAt))}</small>`:''}<div class="story-toolbar">${e.provider==='news'&&hasCompleteReading(e.reading)?`<button data-story-read="${i}">Síntesis, contexto y fuentes</button>`:''}${e.coordinates?`<button data-story-map="${i}">Ver en mapa</button>`:''}<a href="${esc(safe(e.url))}" target="_blank" rel="noopener noreferrer">Fuente original ↗</a></div></li>`;}).join('')}</ol></section>`;
  $('tracking-detail').innerHTML=`<button id="story-back" class="story-back">← Mis historias</button><span class="eyebrow">${row.archived?'SEGUIMIENTO PAUSADO':'HISTORIA EN SEGUIMIENTO'}</span><h2>${esc(row.title)}</h2><div class="story-toolbar"><button id="story-news" ${busy||row.archived||updater?.running?'disabled':''}>Buscar novedades ahora</button><button id="story-pause" ${busy?'disabled':''}>${row.archived?'Volver a seguir':'Dejar de seguir'}</button></div><p class="muted">${items.length} ${items.length===1?'publicación guardada':'publicaciones guardadas'} · incorporación automática de novedades con fuentes.</p><p class="story-update-status" role="status">${autoStates.get(row.id)?.phase==='loading'?'<span class="loading-spinner" aria-hidden="true"></span> ':''}${esc(autoLabel(row))}</p>${changeHTML}${timeline}${reading?`<p class="muted">Publicación seguida del ${esc(date(latest.date))} · ${esc(latest.source)}</p>${section('Qué pasó',reading.what)}${section('Contexto',reading.context)}<section><h3>Fuentes de la síntesis</h3>${(reading.sources||[reading.source]).filter(Boolean).map(source=>`<p><a href="${esc(safe(source.url))}" target="_blank" rel="noopener noreferrer">[${source.id||1}] ${esc(source.name||'Fuente')} ↗</a>${source.publishedAt?` · ${esc(date(source.publishedAt))}`:''}</p>`).join('')}</section>`:''}<div class="news-tags">${tags.map(t=>`<button data-story-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div><p class="muted">Cobertura por revisión: noticias públicas de los últimos 30 días; hasta 3 candidatas de la misma historia. Se conserva lo guardado si falla una fuente.</p>${['facts','hypotheses','questions'].some(k=>row.doc[k])?`<details><summary>Notas guardadas anteriormente</summary>${['facts','hypotheses','questions'].filter(k=>row.doc[k]).map(k=>`<p class="legacy-note">${esc(row.doc[k])}</p>`).join('')}</details>`:''}`;
  $('timeline-order').onclick=()=>{timelineOrder=timelineOrder==='newest'?'oldest':'newest';render();};
  $('story-back').onclick=()=>{selected=null;render();};
  $('story-news').onclick=()=>updater.tick(row.id);
  $('story-pause').onclick=async()=>{if(busy)return;busy=true;render();try{if(await store.choose(row.id)&&await store.archive()){selected=null;render();}}finally{busy=false;render();}};
  $('tracking-detail').querySelectorAll('[data-story-read]').forEach(b=>b.onclick=()=>readNews(items[Number(b.dataset.storyRead)]));
  $('tracking-detail').querySelectorAll('[data-story-map]').forEach(b=>b.onclick=()=>showMap(items[Number(b.dataset.storyMap)]));
  $('tracking-detail').querySelectorAll('[data-story-tag]').forEach(b=>b.onclick=()=>search(b.dataset.storyTag));
 }
 async function open(id){
  if(busy)return;busy=true;
  try{if(!await store.choose(id))return;selected=id;const doc=store.current();visitBaseline.set(id,doc.tracking?.lastSeen||null);view('seguimiento');render();const visit=await store.markSeen(id,new Date().toISOString());if(visit)visitBaseline.set(id,visit.previousSeen);if(matchMedia('(max-width:800px)').matches)$('tracking-detail').scrollIntoView({block:'start',behavior:'smooth'});}finally{busy=false;render();runAuto();}
 }
 function follow(event){
  if(!enabled){view('seguimiento');status('Seguimientos disponibles en dev.','error');return;}
  if(!state.uid){view('seguimiento');login();return;}
  if(!state.loaded){view('seguimiento');status('Cargando tu cuenta. Pulsa Sincronizar para reintentar.');return;}
  const existing=state.rows.find(r=>!r.archived&&r.doc.events.some(e=>e.id===event.id));if(existing){open(existing.id);return;}
  pending=event;$('story-headline').textContent=event.title;$('story-name').value=event.title.slice(0,150);
  $('story-target').innerHTML='<option value="new">Nueva historia</option>'+state.rows.filter(r=>!r.archived).map(r=>`<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('');
  $('story-target').value='new';$('story-name-label').hidden=false;$('story-name').required=true;$('story-save-status').textContent='';dialog.showModal();
 }
 $('story-target').onchange=()=>{$('story-name-label').hidden=$('story-target').value!=='new';$('story-name').required=$('story-target').value==='new';};
 $('story-follow-close').onclick=()=>{dialog.close();pending=null;};
 $('story-follow-form').onsubmit=async e=>{
  e.preventDefault();if(busy||!pending||!state.uid)return;busy=true;$('story-follow-submit').disabled=true;
  const event=pending,uid=state.uid;
  try{let ok=false;
   if($('story-target').value==='new'){
    const id=await storyId(uid,event.id);if(uid!==state.uid)return;
    const prior=lookup(id);if(prior){ok=await store.choose(id);if(ok&&prior.archived)ok=await store.archive();}
    else ok=await store.create(appendStoryEvent({title:$('story-name').value.trim(),events:[]},event),{id});
   }else if(await store.choose($('story-target').value)){store.change(appendStoryEvent(store.current(),event));ok=await store.flush();}
   if(ok&&uid===state.uid){selected=store.active;pending=null;dialog.close();view('seguimiento');render();}
  }catch(error){status(error.message||'No se pudo guardar. Reintenta.','error');}finally{busy=false;$('story-follow-submit').disabled=false;render();runAuto();}
 };
 $('tracking-search').oninput=e=>{filter=e.target.value;render();};
 $('tracking-archived').onclick=()=>{archived=!archived;selected=null;$('tracking-archived').textContent=archived?'Ver activas':'Ver pausadas';$('tracking-archived').setAttribute('aria-pressed',String(archived));render();};
 $('tracking-login').onclick=login;$('tracking-refresh').onclick=async()=>{await store.refresh();runAuto();};
 $('tracking-import').onclick=async()=>{if(busy)return;busy=true;try{if(await store.create(store.local())){selected=store.active;render();}}finally{busy=false;}};
 $('tracking-conflict').onclick=async()=>{if(busy)return;busy=true;try{if(await store.create(store.current(),{resolveConflict:true})){selected=store.active;render();}}finally{busy=false;}};
 store.start();
 if(db){db.auth.getSession().then(({data})=>{authReady=true;store.session(data?.session?.user);render();}).catch(()=>{authReady=true;render();});db.auth.onAuthStateChange((_event,session)=>setTimeout(()=>{authReady=true;store.session(session?.user);render();},0));}
 const refresh=()=>{if(!busy&&!store.pending)return store.refresh();};
 const activate=createVisibleRefresh({active:()=>!document.hidden&&(!root.hidden||!$('feed').hidden)&&!!state.uid&&!busy&&!store.pending,refresh,interval:5*60000});
 window.addEventListener('focus',activate);window.addEventListener('online',()=>store.refresh());setInterval(()=>{activate();runAuto();},30000);window.addEventListener('focus',runAuto);document.addEventListener('visibilitychange',runAuto);
 window.addEventListener('beforeunload',e=>{if(store.pending){e.preventDefault();e.returnValue='';}});
 return {follow,render,renderPreview,activate};
}
