const temas=[
  ['deportes','Cancha de fútbol ilustrada junto a la cordillera',/\b(deportes|futbol|estadio|campeonato|volei|olimpic|libertadores|team chile)/],
  ['salud','Centro de salud de barrio ilustrado bajo los árboles',/farmac|hospital|\bsalud\b|vacun|licencia medica|doctor|hormoniza/],
  ['territorio','Paisaje urbano chileno ilustrado entre valle y cordillera',/incendio|ambient|\bclima|deshielo|lluvia|\bemergencia\b|\bminvu\b|vivienda|corte de luz|despliegue 5g|ciclovia|pedalea/],
  ['diplomacia','Mesa de reuniones ilustrada como símbolo de la diplomacia',/\b(apec|milei|japon|vaticano|paraguay|gira|groenlandia|diplomacia)\b|tratado de alta mar|ho chi minh/],
  ['economia','Puerto chileno ilustrado con grúas y contenedores',/\beconomia|presupuesto|imacec|arancel|\bmepco\b|\bcpc\b|\bpetroleo\b|\bpuerto\b|camioneros|transportistas|\binversion\b|puestos de trabajo/],
  ['congreso','Congreso Nacional en Valparaíso, ilustración arquitectónica',/senad|diputad|\bcongreso\b|camara\b|comision\b|votacion|acusacion constitucional|reforma constitucional/],
  ['justicia','Fachada de un tribunal ilustrada con una balanza de justicia',/justicia|\bcorte\b|\bfiscalia\b|fallos|\bcausa\b|rebaja.{0,15}penas|condenad|indulto|prevarica|diligencia|penitenciari/]
];

export function historicalCover(story){
  const text=(story.section+' '+story.title).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const theme=temas.find(([, ,pattern])=>pattern.test(text));
  return theme
    ?{editorial:true,asset:'tiraje-archivo-'+theme[0]+'.webp',alt:theme[1]}
    :{editorial:true,asset:'tiraje-moneda.webp',alt:'Ilustración de la fachada del Palacio de La Moneda'};
}
