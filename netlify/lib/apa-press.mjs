import {articleKey} from './headlines.mjs';

export const apaPublisher={id:'apa',name:'Agencia de Prensa de Aura',kind:'state',label:'APA · Medio estatal de Aura'};
export const apaTopic={id:'nacion-aura',label:'Nación Aura'};
export const apaURL='https://dev.convergenciaaura.cl/atlas/.netlify/functions/apa';
const ficha='https://dev.convergenciaaura.cl/pueblo-aura/nacion/';
const publishedAt='2026-12-08T15:20:00.000Z';

export const apaNotes=[
  {
    slug:'carteras-de-gobierno',
    simulation:'cabinet',
    title:'Nación Aura publica las asignaciones de sus siete carteras',
    document:'Organigrama de Nación Aura',
    reference:ficha+'#organigrama',
    what:'El organigrama de Nación Aura identifica a las personas titulares de las siete carteras del Ejecutivo, bajo la Presidencia de 00. Las asignaciones ministeriales corresponden a cuentas de simulación.',
    context:'Valentina Ríos figura en Gobierno y Ciudadanía, Tomás Araya en Relaciones Exteriores y Camila Soto en Hacienda y Economía. El registro también detalla las funciones y los equipos de cada cartera.',
    assignments:[
      ['Gobierno y Ciudadanía','Valentina Ríos'],
      ['Relaciones Exteriores','Tomás Araya'],
      ['Hacienda y Economía','Camila Soto'],
      ['Trabajo y Protección Social','Fernanda León'],
      ['Salud y Cuidados','Javiera Solís'],
      ['Educación, Cultura y Ciencia','Nicolás Campos'],
      ['Territorio, Infraestructura y Espacio','Sebastián Mena']
    ],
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
      ...(note.simulation&&{simulation:note.simulation}),
      reading:{status:'ready',what:[{source:1,text:note.what}],context:[{source:1,text:note.context}],source,sources:[source]}};
  });
}
