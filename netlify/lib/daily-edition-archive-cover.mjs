import catalog from './daily-edition-cover-catalog.json' with {type:'json'};

const descriptions={
  apagones:'Barrio de noche y líneas eléctricas durante un corte de suministro',
  apa:'Pabellón cívico de Nación Aura con la cordillera al fondo',
  apec:'Foro diplomático de Asia-Pacífico con micrófonos y banderas',
  argentina:'Banderas de Chile y Argentina en una mesa diplomática',
  asia:'Mesa diplomática con una bandera chilena y un mapa de Asia',
  atletismo:'Atleta con una medalla junto a una pista de atletismo',
  avion:'Avión cisterna lanzando agua sobre terreno forestal',
  bicicletas:'Ciclistas en una vía señalizada del Parque Metropolitano',
  boca:'Partido de fútbol en La Bombonera, Buenos Aires',
  gabinete:'Silla y documentos en una sala de reuniones de gobierno',
  camioneros:'Camiones de carga estacionados junto a una carretera',
  chips:'Procesador sobre un circuito con referencias a Estados Unidos y China',
  ciudades:'Calle de Santiago con fachadas y peatones',
  clima:'Estación meteorológica en un valle chileno',
  comercio:'Cargamento agrícola junto a un puerto de exportación',
  computadores:'Estudiante trabajando con un computador portátil en el aula',
  crecimiento:'Comercio urbano y documentos de análisis económico',
  derechos:'Carpeta de bienestar infantil junto a un parque',
  deportes:'Cancha de fútbol junto a la cordillera',
  deshielos:'Nieve acumulada y un arroyo de deshielo en la cordillera',
  elecciones:'Urna de votación y bandera de España',
  empleo:'Documentos de empleo y un calendario de turnos',
  encuestas:'Cuestionario de opinión y un grupo de encuestados',
  expedientes:'Carpetas judiciales y expedientes sobre un escritorio',
  farmacia:'Mostrador y estanterías de una farmacia',
  folklore:'Agrupación folclórica chilena en una ribera de Valdivia',
  fronteras:'Puesto fronterizo y documentos de control',
  galeria:'Galería con retratos ilustrativos de mujeres parlamentarias',
  groenlandia:'Barco de prospección entre aguas e hielos de Groenlandia',
  japon:'Banderas de Chile y Japón junto a una carta marítima',
  justicia:'Tribunal y balanza de justicia',
  knesset:'Parlamento de Israel y bancas parlamentarias',
  madrid:'Palacio de las Cortes y una carpeta diplomática en Madrid',
  mineria:'Planos de un proyecto minero junto a muestras de mineral y la costa',
  moneda:'Fachada del Palacio de La Moneda',
  paraguay:'Palacio de López en Asunción y bandera de Paraguay',
  parlamentar:'Bancas y micrófono en la sala del Congreso chileno',
  pensiones:'Documentos de un fondo de pensiones y una calculadora',
  pesca:'Embarcaciones y redes de pesca en la costa de Chile',
  presupuestos:'Carpetas ministeriales y documentos de presupuesto público',
  protestas:'Concentración de personas en una avenida de Santiago',
  redes:'Teléfono con mensajes que representan una discusión en redes',
  saludrecetas:'Formulario médico y estetoscopio en un consultorio',
  seguridad:'Plaza al anochecer con una patrulla de seguridad',
  telecom:'Antena de telefonía junto a cerros del norte de Chile',
  trenes:'Tren y vías férreas en el valle central chileno',
  vaticano:'Plaza y basílica de San Pedro, en el Vaticano',
  vietnam:'Ofrenda floral junto al mausoleo de Ho Chi Minh',
  voceria:'Micrófonos en una sala de prensa del Gobierno',
  volei:'Partido de vóleibol playa en una cancha de arena'
};

// For an unpublished title, use artwork only when it has a concrete subject in common.
const subjects=[
  ['apa',/\bnacion aura\b.*\b(?:carteras|gobierno|sucesion|presiden\w*)\b|\b(?:carteras|gobierno|sucesion|presiden\w*)\b.*\bnacion aura\b/],
  ['chips',/\b(?:nvidia|semiconductores)\b.*\bchina\b|\bchina\b.*\b(?:nvidia|semiconductores)\b/],
  ['knesset',/\bknesset\b|\beisenkot\b.*\b(?:minoria|gobierno)\b/],
  ['elecciones',/\beleccion(?:es)?\b.*\bespan(?:a|ol[ae]?s?)\b/],
  ['folklore',/\bfolclor\w*\b.*\bvaldivia\b|\bdacafochi\b/],
  ['encuestas',/\b(?:cadem|criteria|encuesta)\b|\bcep\b.*\baprobacion\b/],
  ['apagones',/\bcorte de luz\b|\bapagon(?:es)?\b/],
  ['avion',/\b(?:hercules|avion cisterna|tanquero)\b.*\b(?:incendios?|agua|forestal(?:es)?)\b/],
  ['deshielos',/\bdeshielos?\b/],
  ['clima',/\bemergencia climat\w*\b/],
  ['pesca',/\bcuotas? de captura\b|\bvedas? pesqueras?\b/],
  ['computadores',/\byo elijo mi pc\b/],
  ['telecom',/\b5g\b.*\b(?:despliegue|tarapaca|antenas?)\b|\bdespliegue 5g\b/],
  ['trenes',/\b(?:trenes?|ferroviari[ao]s?)\b/],
  ['camioneros',/\bcamioneros?\b|\bparo de transportistas\b|\bmepco\b/],
  ['bicicletas',/\bpedalea seguro\b|\bciclovias?\b/],
  ['presupuestos',/\bpresupuesto\b.*\b(?:senado|ministerios|202[67])\b|\bsenado\b.*\bpresupuesto\b/],
  ['empleo',/\bpuestos de trabajo\b|\bcontrato por horas\b|\bagenda pro-empleo\b/],
  ['pensiones',/\bfondo e\b|\bmultifondos\b/],
  ['vaticano',/\b(?:papa|vaticano)\b.*\baudiencia\b|\baudiencia\b.*\b(?:papa|vaticano)\b/],
  ['groenlandia',/\bgroenlandia\b.*\b(?:petroleo|gas|exploracion)\b|\bexploracion\b.*\bgroenlandia\b/],
  ['volei',/\bvoleibol playa\b|\bvolei playa\b/],
  ['boca',/\bboca\b.*\b(?:torneo|triunfo|liga|tabla)\b|\b(?:torneo|triunfo|liga|tabla)\b.*\bboca\b/],
  ['deportes',/\bfutbol chileno\b|\bcampeonato nacional\b.*\bfutbol\b/],
  ['farmacia',/\bfarmacias?\b|\bfarmaceutic[oa]s?\b/],
  ['saludrecetas',/\blicencias? medicas?\b/],
  ['parlamentar',/\bacusacion constitucional\b|\bcongreso nacional\b|\bsenado\b.*\bvot\w+\b/],
  ['gabinete',/\bcambio de gabinete\b|\b(?:renuncia|salida)\b.*\bminist\w*\b|\bminist\w*\b.*\b(?:renuncia|remocion)\b/],
  ['justicia',/\b(?:corte suprema|tribunal)\b.*\b(?:fallo|sentencia|rebaja)\w*\b/],
  ['moneda',/\b(?:segundo piso de la moneda|fachada de la moneda)\b/]
];

export function historicalCover(story,{onlyCurated=false}={}){
  if(typeof story?.title!=='string')return null;
  const exact=Object.hasOwn(catalog,story.title)?catalog[story.title]:null;
  const title=story.title.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const name=exact||(onlyCurated?null:subjects.find(([,pattern])=>pattern.test(title))?.[0]);
  if(!name||!Object.hasOwn(descriptions,name))return null;
  return {editorial:true,asset:name==='moneda'?'tiraje-moneda.webp':'tiraje-archivo-'+name+'.webp',
    alt:'Ilustración editorial. '+descriptions[name]};
}
