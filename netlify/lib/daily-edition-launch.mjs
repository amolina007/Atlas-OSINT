import {cutoffFor,editionId} from './daily-edition.mjs';

const date='2026-12-05';
const slot='manana';
// Keep the original ID so shared links, reactions and comments remain connected.
// The 09:00 timestamp is the editorial cut, while this launch is manual.
export const launchEdition={
  id:editionId(date),
  date,
  slot,
  inaugural:true,
  cutoffAt:cutoffFor(date,slot).toISOString(),
  publishedAt:null,
  image:{editorial:true},
  stories:[
    {section:'Política',title:'Kast pide la renuncia de Iván Poduje',deck:'El Gobierno anunció que la subsecretaria Natalia Aguilar quedaría a cargo de Vivienda tras la salida de Poduje, quien había cuestionado las cifras presupuestarias de la Dipres.',source:'T13',publishedAt:'2026-12-04T23:20:00.000Z',url:'https://www.t13.cl/noticia/politica/el-trabajo-ministerial-se-hace-equipo-gobierno-explica-salida-ministro-poduje-4-12-2026'},
    {section:'Economía',title:'El CFA advierte que la deuda podría superar el 45% del PIB',deck:'El Consejo Fiscal Autónomo estima una probabilidad superior al 50% de cruzar ese umbral en 2029.',source:'BioBioChile',publishedAt:'2026-12-04T15:24:00.000Z',url:'https://www.biobiochile.cl/noticias/economia/actualidad-economica/2026/12/04/cfa-no-descarta-que-la-deuda-publica-supere-el-nivel-prudente-del-45-en-el-corto-plazo.shtml'},
    {section:'Región',title:'Mercosur reafirma su compromiso democrático en Montevideo',deck:'El comunicado de la cumbre también saludó a Argentina, que asume la presidencia temporal del bloque.',source:'Mercosur',publishedOn:'2026-12-04',url:'https://www.mercosur.int/comunicado-conjunto-de-los-presidentes-de-los-estados-partes-del-mercosur-y-estados-asociados-5'},
    {section:'Deportes',title:'La final de Copa Chile sigue sin sede',deck:'La Delegación del Biobío descartó el Ester Roa tras un informe de Carabineros. La ANFP aún debe definir estadio y fecha.',source:'Al Aire Libre',publishedAt:'2026-12-05T02:15:00.000Z',url:'https://www.alairelibre.cl/futbol/copa-chile/final-copa-chile-ester-roa-rechazo-delegacion-biobio/'}
  ]
};
