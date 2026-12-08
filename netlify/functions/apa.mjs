import {devEditionHost} from '../lib/daily-edition-store.mjs';
import {apaNotes,apaPublisher,apaURL} from '../lib/apa-press.mjs';

const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const format=new Intl.DateTimeFormat('es-CL',{dateStyle:'long',timeZone:'America/Santiago'});

export default function(request,context){
  if(!devEditionHost(request,context))return new Response('Not found',{status:404});
  if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
  const slug=new URL(request.url).searchParams.get('nota');
  const notes=apaNotes.filter(entry=>Date.parse(entry.publishedAt)<=Date.now());
  const note=notes.find(entry=>entry.slug===slug);
  if(slug!==null&&!note)return new Response('Comunicado no encontrado',{status:404});
  const assignments=note?.assignments?`<h2>Titulares de la simulación</h2><dl>${note.assignments.map(([cartera,nombre])=>`<dt>${esc(cartera)}</dt><dd>${esc(nombre)}</dd>`).join('')}</dl>`:'';
  const content=note
    ?`<article><time datetime="${esc(note.publishedAt)}">${esc(format.format(new Date(note.publishedAt)))}</time><h1>${esc(note.title)}</h1>${note.simulation==='cabinet'?'<p><strong>Gabinete de simulación</strong></p>':''}<p>${esc(note.what)}</p><p>${esc(note.context)}</p>${assignments}<p><a href="${esc(note.reference)}">${esc(note.document)} ↗</a></p></article>`
    :`<h1>Agencia de Prensa de Aura</h1><ul>${notes.map(entry=>`<li><a href="${esc(apaURL+'?nota='+entry.slug)}">${esc(entry.title)}</a></li>`).join('')}</ul>`;
  const html=`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${esc(note?.title||apaPublisher.name)} · APA</title>
    <style>body{margin:0;background:#f8f5eb;color:#142a25;font:1.05rem/1.6 system-ui,sans-serif}main{width:min(100% - 2.5rem,42rem);margin:2rem auto}header{border-bottom:2px solid #245343;padding:.75rem 0;display:flex;align-items:center;gap:.75rem}.marca{background:#174b39;color:#fff;font:bold 1.5rem Georgia,serif;border-radius:6px;padding:.6rem}h1{font:700 clamp(1.85rem,5vw,3.1rem)/1.1 Georgia,serif;margin:.5rem 0 1.25rem}article{margin-top:1.5rem}time{color:#425d51;font-size:.875rem}a{color:#16503c}dt{font-weight:700}dd{margin:0 0 .65rem}footer{border-top:1px solid #b1c0b5;margin-top:2rem;padding-top:1rem}li+li{margin-top:.5rem}</style>
    <main><header><span class="marca" aria-hidden="true">APA</span><strong>${esc(apaPublisher.label)}</strong></header>${content}
    <footer><a href="https://dev.convergenciaaura.cl/atlas/#feed">Volver al periódico Atlas</a>${note?' · <a href="'+esc(apaURL)+'">Noticias de APA</a>':''}</footer></main></html>`;
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
}
