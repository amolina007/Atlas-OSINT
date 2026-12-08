import {articleKey} from './headlines.mjs';

export const apaPublisher={id:'apa',name:'Agencia de Prensa de Aura',kind:'state',label:'APA · Medio estatal de Aura'};
export const apaTopic={id:'nacion-aura',label:'Nación Aura'};
export const apaURL='https://dev.convergenciaaura.cl/atlas/.netlify/functions/apa';
const ficha='https://dev.convergenciaaura.cl/pueblo-aura/nacion/';
const publishedAt='2026-12-08T15:20:00.000Z';

export const apaNotes=[
  {
    slug:'carteras-de-gobierno',
    title:'00 coordina las siete carteras de Nación Aura',
    document:'Divisiones ministeriales de Pueblo Aura',
    reference:ficha+'#ministerios',
    what:'El fundador 00 coordina las siete carteras del Ejecutivo. La ficha pública de Pueblo Aura también lo identifica como Comandante y señala que ejerce los poderes Ejecutivo, Legislativo y Judicial.',
    context:'Las carteras abarcan Gobierno y Ciudadanía, Relaciones Exteriores, Hacienda y Economía, Trabajo y Protección Social, Salud y Cuidados, Educación, Cultura y Ciencia, y Territorio, Infraestructura y Espacio. La información describe la estructura vigente de la ficha.',
    publishedAt
  },
  {
    slug:'sucesion-presidencial',
    title:'Cómo se decide la sucesión presidencial en Nación Aura',
    document:'Constitución y sucesión de Pueblo Aura',
    reference:ficha+'#constitucion-y-sucesion',
    what:'La ficha establece que 00 puede ceder la Presidencia si lo reta una persona ganadora de un ciclo bimestral de la Liga de EXP. Si cede el cargo, conserva de por vida el de Comandante.',
    context:'Si 00 se retira o queda imposibilitado de ejercer, la ciudadanía elige a su sucesor. La ficha prevé la separación de poderes después de la sucesión cuando haya al menos 100 personas ciudadanas inscritas con derecho a voto.',
    publishedAt
  }
];

export function apaArticles(now=Date.now()){
  return apaNotes.filter(note=>Date.parse(note.publishedAt)<=now).map(note=>{
    const url=apaURL+'?nota='+note.slug;
    const source={id:1,name:apaPublisher.label,url,publishedAt:note.publishedAt,title:note.title};
    return {id:articleKey(url),title:note.title,url,source:source.name,sourceUrl:apaURL,
      publisher:apaPublisher,publishedAt:note.publishedAt,topics:[apaTopic.id,'politica'],via:'APA',
      reading:{status:'ready',what:[{source:1,text:note.what}],context:[{source:1,text:note.context}],source,sources:[source]}};
  });
}
