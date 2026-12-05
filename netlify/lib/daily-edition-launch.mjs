import {editionId} from './daily-edition.mjs';

const date='2026-12-05';
// Initial edition selected from sources available before the 08:00 Chile cut-off.
// No retroactive claim that Atlas published on the scheduled minute.
export const launchEdition={
  id:editionId(date),
  date,
  cutoffAt:'2026-12-05T11:00:00.000Z',
  publishedAt:null,
  image:{editorial:true},
  stories:[
    {section:'Política',title:'Kast pide la renuncia de Iván Poduje',deck:'El Gobierno anunció que Natalia Aguilar quedaría a cargo de Vivienda de forma interina.',source:'T13',publishedAt:'2026-12-04T23:20:00.000Z',url:'https://www.t13.cl/noticia/politica/el-trabajo-ministerial-se-hace-equipo-gobierno-explica-salida-ministro-poduje-4-12-2026'},
    {section:'Economía',title:'El CFA advierte que la deuda podría superar el 45% del PIB',source:'BioBioChile',publishedAt:'2026-12-04T15:24:00.000Z',url:'https://www.biobiochile.cl/noticias/economia/actualidad-economica/2026/12/04/cfa-no-descarta-que-la-deuda-publica-supere-el-nivel-prudente-del-45-en-el-corto-plazo.shtml'},
    {section:'Región',title:'Mercosur reafirma su compromiso democrático en Montevideo',source:'Mercosur',publishedOn:'2026-12-04',url:'https://www.mercosur.int/comunicado-conjunto-de-los-presidentes-de-los-estados-partes-del-mercosur-y-estados-asociados-5'},
    {section:'Deportes',title:'La final de Copa Chile sigue sin sede',source:'Al Aire Libre',publishedAt:'2026-12-05T02:15:00.000Z',url:'https://www.alairelibre.cl/futbol/copa-chile/final-copa-chile-ester-roa-rechazo-delegacion-biobio/'}
  ]
};
