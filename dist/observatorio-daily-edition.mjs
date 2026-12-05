import {montarInteracciones} from './feed-interacciones-ui.mjs';

const endpoint='/.netlify/functions/daily-edition';
const dayFormat=new Intl.DateTimeFormat('es-CL',{dateStyle:'full',timeZone:'America/Santiago'});
const clockFormat=new Intl.DateTimeFormat('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'});
const timeFormat=new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'});
const safeURL=value=>{
  try{const url=new URL(value);if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;}catch{}
  return '#';
};
const slots={manana:'Edición de la mañana',noche:'Edición de la noche'};

export function editionLink(href,day,slot) {
  const url=new URL(href);
  url.search='';
  url.searchParams.set('tiraje',day);
  if(Object.hasOwn(slots,slot))url.searchParams.set('turno',slot);
  url.hash='atlas-feed';
  return url.href;
}
function dayFromURL(href) {
  const day=new URL(href).searchParams.get('tiraje');
  return /^20\d{2}-\d{2}-\d{2}$/.test(day||'')?day:null;
}

export function initDailyEdition({root,db,esc,fetcher=fetch,interactions=montarInteracciones}) {
  if(!root||root.querySelector('#daily-edition'))return;
  const panel=document.createElement('section');
  panel.id='daily-edition';
  panel.className='daily-edition-panel';
  panel.setAttribute('aria-label','Atlas Editorial');
  (root.querySelector('.atlas-feed-heading')||root.firstElementChild)?.after(panel);
  panel.innerHTML='<div class="daily-edition-tools"><label>Buscar una edición por fecha <input type="date"></label><label>Edición <select><option value="">Disponible</option><option value="manana">Mañana · 09:00</option><option value="noche">Noche · 21:00</option></select></label><button type="button" data-edition-today>Última edición</button><button type="button" data-edition-archive hidden>Archivo histórico</button></div><p class="daily-edition-feedback" role="status"></p><div class="daily-edition-slot"></div>';
  const input=panel.querySelector('input');
  const select=panel.querySelector('select');
  const archiveButton=panel.querySelector('[data-edition-archive]');
  const status=panel.querySelector('[role=status]');
  const slot=panel.querySelector('.daily-edition-slot');
  let requested, generation=0, lastEdition, loadedAt=0, archive, refreshTimer, refreshTime;
  const stickyDay=dayFromURL(location.href);
  input.value=stickyDay||'';
  const turn=new URL(location.href).searchParams.get('turno');
  select.value=stickyDay&&Object.hasOwn(slots,turn)?turn:'';
  input.min='2026-12-05';
  input.max=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const setEdition=()=>{
    const day=input.value, turn=select.value;
    const address=new URL(location.href);
    if(day)address.searchParams.set('tiraje',day);else address.searchParams.delete('tiraje');
    if(day&&turn)address.searchParams.set('turno',turn);else address.searchParams.delete('turno');
    history.replaceState(null,'',address);
    void load(true);
  };
  input.onchange=()=>{if(!input.value)select.value='';setEdition();};
  select.onchange=()=>{if(select.value&&!input.value)input.value=input.max;setEdition();};
  panel.querySelector('[data-edition-today]').onclick=()=>{input.value='';select.value='';setEdition();};
  archiveButton.onclick=()=>{if(archive){input.value=archive.last;select.value='';setEdition();}};
  root.querySelector('#atlas-feed-refresh')?.addEventListener('click',()=>load(true));
  const open=()=>{if(!root.hidden)void load(!input.value&&Date.now()>=refreshTime);};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)open();});
  new MutationObserver(open).observe(root,{attributes:true,attributeFilter:['hidden']});
  open();

  async function load(force=false,automatic=false) {
    const day=input.value,query=new URLSearchParams();
    if(day){
      query.set('date',day);
      if(select.value)query.set('slot',select.value);
    }
    const address=endpoint+(day?'?'+query:'');
    if(!force&&requested===address&&(day||Date.now()-loadedAt<60000))return;
    loadedAt=Date.now();
    requested=address;
    const run=++generation;
    clearTimeout(refreshTimer);
    if(!automatic)status.textContent='Cargando tiraje…';
    try{
      const response=await fetcher(address,{signal:AbortSignal.timeout(12000)});
      if(!response.ok&&response.status!==404)throw Error('Tiraje no disponible');
      const data=await response.json();
      if(run!==generation)return;
      const {edition}=data;
      if(data.archive?.first&&data.archive?.last){
        archive=data.archive;
        input.min=archive.first;
        archiveButton.hidden=false;
      }
      refreshTime=Date.parse(data.refreshAt);
      if(!day&&Number.isFinite(refreshTime)){
        refreshTimer=setTimeout(()=>{
          if(!root.hidden&&!document.hidden)void load(true,true);
        },Math.max(1000,refreshTime-Date.now()+1200));
      }
      status.textContent=edition?'':day?'Esta edición aún no está disponible para la fecha seleccionada.':'Las ediciones se publican a las 09:00 y 21:00, hora de Chile.';
      if(lastEdition?.id===edition?.id)return;
      lastEdition=edition;
      render(edition);
    }catch{
      if(run!==generation)return;
      requested=undefined;
      status.textContent='No pudimos cargar el tiraje. Pulsa Actualizar para reintentar.';
    }
  }

  function render(edition) {
    slot.replaceChildren();
    if(!edition?.stories?.length)return;
    const [lead,...other]=edition.stories;
    const day=esc(dayFormat.format(new Date(edition.cutoffAt)));
    const cut=esc(clockFormat.format(new Date(edition.cutoffAt)));
    const label=slots[edition.slot]||'Edición inaugural';
    const heading=edition.historical?'Archivo · '+label:label;
    const photoQuery=new URLSearchParams({photo:edition.date});
    if(edition.slot)photoQuery.set('slot',edition.slot);
    const story=entry=>`<span class="daily-edition-section">${esc(entry.section)}</span><h3><a href="${esc(safeURL(entry.url))}" target="_blank" rel="noopener noreferrer">${esc(entry.title)}</a></h3>${entry.deck?`<p>${esc(entry.deck)}</p>`:''}<a class="daily-edition-source" href="${esc(safeURL(entry.url))}" target="_blank" rel="noopener noreferrer">${esc(entry.source)} ↗</a>`;
    const asset=edition.image?.asset;
    const art=/^tiraje-archivo-[a-z]+\.webp$/.test(asset||'')?asset:'tiraje-moneda.webp';
    const image=edition.image?.editorial
      ? `<figure><img width="1200" height="800" src="${esc(art)}" alt="${esc(edition.image.alt||'Ilustración de la fachada del Palacio de La Moneda')}"><figcaption>Ilustración editorial</figcaption></figure>`
      : edition.image?.key
        ? `<figure><img src="${endpoint}?${esc(photoQuery.toString())}" width="1200" height="800" alt="${esc(edition.image.alt)}"><figcaption><a href="${esc(safeURL(edition.image.url))}" target="_blank" rel="noopener noreferrer">Foto de ${esc(edition.image.source)} ↗</a></figcaption></figure>`
        : '';
    slot.innerHTML=`<article class="daily-edition-card" data-edition-id="${esc(edition.id)}">
      <header class="daily-edition-author"><span aria-hidden="true">A</span><div><strong>Atlas Editorial</strong><small>${esc(heading)}${edition.publishedAt?' · '+esc(clockFormat.format(new Date(edition.publishedAt))):''}</small></div></header>
      <div class="daily-edition-paper">
        <time datetime="${esc(edition.cutoffAt)}">${day} · Corte ${cut}</time>
        <div class="daily-edition-masthead"><strong>ATLAS</strong><span>Tiraje diario</span></div>
        <div class="daily-edition-grid"><section class="daily-edition-lead">${story(lead)}${image}</section><div class="daily-edition-other">${other.map(entry=>`<section>${story(entry)}</section>`).join('')}</div></div>
      </div>
      <button type="button" class="daily-edition-read">Leer edición →</button>
      <footer class="daily-edition-actions"><div class="daily-edition-social"></div><button type="button" class="daily-edition-share">↗ Compartir</button></footer>
      <p class="daily-edition-share-status" role="status"></p>
      <dialog class="daily-edition-reader" aria-label="Tiraje de Atlas"><div><form method="dialog"><button aria-label="Cerrar edición">×</button></form><span class="daily-edition-section">Atlas Editorial</span><h2>${esc(heading)}</h2><p>${day}</p><p>Corte a las ${cut}, hora de Chile</p>
        <ol>${edition.stories.map(entry=>`<li>${story(entry)}${entry.publishedAt?` · <time datetime="${esc(entry.publishedAt)}">${esc(timeFormat.format(new Date(entry.publishedAt)))}</time>`:entry.publishedOn?` · <time datetime="${esc(entry.publishedOn)}">${esc(entry.publishedOn)}</time>`:''}</li>`).join('')}</ol>
      </div></dialog>
    </article>`;
    const card=slot.firstElementChild;
    card.querySelector('img')?.addEventListener('error',event=>event.target.closest('figure').remove());
    card.querySelector('.daily-edition-read').onclick=()=>card.querySelector('dialog').showModal();
    card.querySelector('.daily-edition-share').onclick=async()=>{
      const shareStatus=card.querySelector('.daily-edition-share-status');
      const url=editionLink(location.href,edition.date,edition.slot);
      try{
        if(!navigator.clipboard?.writeText)throw Error();
        await navigator.clipboard.writeText(url);
        shareStatus.textContent='Enlace de la edición copiado.';
      }catch{
        const field=document.createElement('input');
        field.type='url';field.readOnly=true;field.value=url;field.setAttribute('aria-label','Enlace de la edición para copiar');
        shareStatus.replaceChildren(document.createTextNode('Copia el enlace de la edición '),field);
        field.focus();field.select();
      }
    };
    const social=card.querySelector('.daily-edition-social');
    if(db)void interactions(social,{sitio:'atlas',publicacion_id:edition.id,noticia_id:edition.id},db).catch(()=>{
      social.textContent='No se pudieron cargar los comentarios.';
    });
    else social.textContent='La conexión de Convergencia no está disponible.';
  }
}
