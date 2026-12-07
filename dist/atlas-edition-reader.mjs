const readers=new WeakMap();
const dayFormat=new Intl.DateTimeFormat('es-CL',{dateStyle:'long',timeZone:'America/Santiago'});
const icons={
  'cnnchile.com':'cnn.ico','cooperativa.cl':'cooperativa.png','t13.cl':'t13.png',
  'biobiochile.cl':'biobio.png','defonline.com.ar':'def.png','alairelibre.cl':'aire.svg',
  'elpais.com':'elpais.ico','unitel.bo':'unitel.png','elautomata.mx':'automata.png',
  'amp.dw.com':'dw.png','pauta.cl':'pauta.ico','montevideo.com.uy':'montevideo.png',
  'vaticannews.va':'vatican.png','resumen.cl':'resumen.png','milenio.com':'milenio.png',
  'es.euronews.com':'euronews.png','labatalla.cl':'batalla.png','ladiscusion.cl':'discusion.png',
  'tudn.com':'tudn.ico','americamonumental.bolavip.com':'monumental.ico'
};

function publicLink(value){
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url:null;}
  catch{return null;}
}

export function openEditionReader({document:d,edition,shareURL,trigger}){
  const create=(tag,className,text)=>{
    const node=d.createElement(tag);
    if(className)node.className=className;
    if(text)node.textContent=text;
    return node;
  };
  let dialog=readers.get(d);
  if(!dialog){
    dialog=create('dialog','atlas-edition-reader');
    dialog.setAttribute('aria-labelledby','atlas-edition-reader-title');
    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
    d.body.append(dialog);
    readers.set(d,dialog);
  }
  const frame=create('section','atlas-edition-reader-frame');
  const header=create('header','atlas-edition-reader-header');
  const close=create('button','atlas-edition-reader-close','Cerrar');
  close.type='button';close.autofocus=true;close.onclick=()=>dialog.close();
  header.append(create('strong','','Atlas Editorial'),close);
  const title=create('h2','',edition.heading);
  title.id='atlas-edition-reader-title';
  const date=create('time','',dayFormat.format(new Date(edition.cutoffAt||edition.date+'T12:00:00Z')));
  date.dateTime=edition.cutoffAt||edition.date;
  frame.append(header,title,date);
  if(edition.cover?.src){
    const figure=create('figure','atlas-edition-reader-cover');
    const img=create('img');img.src=edition.cover.src;img.alt=edition.cover.alt||'';
    img.onerror=()=>figure.remove();
    figure.append(img);
    if(edition.cover.caption)figure.append(create('figcaption','',edition.cover.caption));
    frame.append(figure);
  }
  const list=create('ol','atlas-edition-reader-stories');
  const update=edition.stories.map(story=>{
    const item=create('li','atlas-edition-reader-story');
    item.append(create('small','atlas-edition-reader-section',story.section),create('h3','',story.title));
    const published=story.publishedAt||(story.publishedOn&&story.publishedOn+'T12:00:00Z');
    if(Number.isFinite(Date.parse(published))){
      const timestamp=create('time','atlas-edition-reader-published',dayFormat.format(new Date(published)));
      timestamp.dateTime=story.publishedAt||story.publishedOn;item.append(timestamp);
    }
    const details=create('div','atlas-edition-reader-details');
    const render=detail=>{
      const paragraphs=detail?.paragraphs?.length?detail.paragraphs:story.deck?[story.deck]:[];
      const source=detail?.source||{name:story.source,url:story.url};
      const candidate=publicLink(source.url);
      const url=candidate?.hostname==='news.google.com'?publicLink(story.sourceUrl):candidate;
      const outlet=create(url?'a':'div','atlas-edition-reader-source');
      if(url){outlet.href=url.href;outlet.target='_blank';outlet.rel='noopener noreferrer';}
      const host=url?.hostname.replace(/^www\./,'');
      const filename=icons[host]|| (source.name==='DefOnline'?icons['defonline.com.ar']:null);
      const initial=(source.name||'?').trim()[0]?.toUpperCase();
      const badge=create('span','atlas-edition-reader-icon',initial);
      badge.setAttribute('aria-hidden','true');
      if(filename){
        const icon=create('img');icon.alt='';icon.src=new URL('tiraje-fuente-'+filename,import.meta.url).href;
        icon.onerror=()=>badge.replaceChildren(initial);
        badge.replaceChildren(icon);
      }
      const credit=create('span');
      const label=source.homepage||url&&url.pathname==='/'?'Visitar el medio':'Fuente recomendada';
      credit.append(create('small','',label),create('strong','',source.name));
      outlet.append(badge,credit);
      if(url){const arrow=create('span','atlas-edition-reader-arrow','↗');arrow.setAttribute('aria-hidden','true');outlet.append(arrow);}
      details.replaceChildren();
      if(paragraphs.length){
        details.append(create('small','atlas-edition-reader-excerpt',detail?.label||'Resumen editorial'));
        for(const paragraph of paragraphs)details.append(create('p','',paragraph));
      }
      details.append(outlet);
    };
    render();item.append(details);list.append(item);return render;
  });
  frame.append(list);
  if(shareURL){
    const share=create('button','atlas-edition-reader-share','Compartir edición');share.type='button';
    const status=create('p','atlas-edition-reader-status');status.setAttribute('role','status');
    share.onclick=async()=>{
      try{await d.defaultView.navigator.clipboard.writeText(shareURL);status.textContent='Enlace de la edición copiado.';}
      catch{
        const input=create('input');input.type='url';input.readOnly=true;input.value=shareURL;
        input.setAttribute('aria-label','Enlace de la edición');status.replaceChildren(input);input.focus();input.select();
      }
    };
    frame.append(share,status);
  }
  dialog.replaceChildren(frame);
  dialog.onclose=()=>{if(!dialog.open&&trigger?.isConnected)trigger.focus({preventScroll:true});};
  if(!dialog.open)dialog.showModal();
  if(edition.stories.every(story=>story.deck&&publicLink(story.url)?.hostname!=='news.google.com'))return;
  const status=create('p','atlas-edition-reader-status','Cargando detalles de la edición…');
  status.setAttribute('role','status');list.before(status);
  const endpoint=new URL('.netlify/functions/daily-edition',import.meta.url);
  endpoint.search=new URLSearchParams({reading:'1',date:edition.date});
  if(edition.slot)endpoint.searchParams.set('slot',edition.slot);
  void d.defaultView.fetch(endpoint.href,{credentials:'omit',signal:AbortSignal.timeout(10000)}).then(response=>{
    if(!response.ok)throw Error('Detalles no disponibles');
    return response.json();
  }).then(({details})=>{
    for(const [index,render] of update.entries())render(details[index]);
  }).catch(()=>{}).finally(()=>status.remove());
}
