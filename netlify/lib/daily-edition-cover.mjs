import {createHash} from 'node:crypto';
import {crc32,deflateSync} from 'node:zlib';

const width=960,height=600,stride=1+width*3;
const palettes=[
  [[16,30,54],[37,80,96],[239,171,113],[255,231,184]],
  [[32,40,30],[67,89,62],[237,186,109],[248,225,168]],
  [[50,26,42],[114,56,72],[240,149,116],[253,225,183]],
  [[28,29,53],[65,65,109],[209,155,200],[246,221,222]],
  [[15,38,37],[39,100,92],[222,160,98],[244,225,180]],
  [[49,29,24],[116,58,42],[237,146,98],[251,217,171]]
];

const subjects=[
  [/\b(incendios?|forestales?|fuego)\b/,'fire'],
  [/\b(documental|pelicula|cine|exposicion|museo|arte)\b/,'culture'],
  [/\b(lluvias?|temporales?|tormentas?|inundacion(?:es)?|huracan(?:es)?|clima|nevadas?)\b/,'weather'],
  [/\b(viviendas?|arriendos?|inmobiliari\w+|habitacional)\b/,'housing'],
  [/\b(empleos?|pro[- ]empleo|trabajadores?|desempleo|jornada laboral|salario)\b/,'jobs'],
  [/\b(elecciones|votacion(?:es)?|urna|plebiscito|electoral(?:es)?)\b/,'vote'],
  [/\b(francia|frances[ae]s?|le pen)\b/,'france'],
  [/\b(tribunal(?:es)?|suprema|fiscalia|judicial|condena(?:do)?|sentencia)\b/,'justice'],
  [/\b(inflacion|bencinas?|dolar|monetaria|bolsa|mercados?|precios?)\b/,'economy'],
  [/\b(hospital(?:es)?|vacunas?|cirugias?|medicina|salud)\b/,'health'],
  [/\b(inteligencia artificial|chips?|tecnologia|robot\w*)\b/,'tech'],
  [/\b(futbol|gol(?:es)?|goleada|campeonato|final de la liga)\b/,'sport'],
  [/\b(apagon(?:es)?|eolic\w+|electric\w+|energia)\b/,'energy'],
  [/\b(metro|trenes?|ferrocarril|transporte)\b/,'transport']
];

const investigation=/\b(investig\w*|audit\w*|indag\w*|escrutinio)\b/;
const technology=/\b(microsoft|google|amazon|apple|openai|software|tecnolog\w*|algoritm\w*|datos personales|vigilancia digital)\b/;

const sectionSubject={Política:'politics',Economía:'economy',Deportes:'sport',Mundo:'world',
  'Ciencia y ambiente':'science',Tecnología:'tech',Sociedad:'health',Cultura:'culture','Nación Aura':'politics'};
const descriptions={
  fire:'bosque y llamas',culture:'un rollo de película y un haz de proyección',weather:'nubes y lluvia',
  housing:'casas y edificios',jobs:'un reloj y un documento laboral',vote:'una papeleta y una urna',
  france:'una tribuna y los colores de Francia',justice:'una balanza',economy:'un gráfico abstracto y monedas',
  techInquiry:'una lupa, un microprocesador y un expediente',
  health:'un botiquín y un pulso',tech:'un microprocesador',sport:'un estadio y un balón',energy:'una torre eléctrica',
  transport:'un tren sobre vías',politics:'una tribuna y un micrófono',world:'un globo y rutas',
  science:'un telescopio y estrellas',news:'páginas de periódico'
};

function pngChunk(name,data){
  const chunk=Buffer.allocUnsafe(data.length+12);
  chunk.writeUInt32BE(data.length,0);
  chunk.write(name,4,'ascii');
  data.copy(chunk,8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4,-4)),chunk.length-4);
  return chunk;
}

function encodePng(pixels){
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width,0);
  header.writeUInt32BE(height,4);
  header[8]=8;
  header[9]=2;
  // PNG's Sub filter encodes each channel relative to the previous pixel.
  for(let start=0;start<pixels.length;start+=stride){
    pixels[start]=1;
    for(let index=start+stride-1;index>=start+4;index--)pixels[index]-=pixels[index-3];
  }
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    pngChunk('IHDR',header),
    pngChunk('IDAT',deflateSync(pixels)),
    pngChunk('IEND',Buffer.alloc(0))
  ]);
}

function canvas(seed){
  const pixels=Buffer.alloc(stride*height);
  let state=seed.readUInt32BE()||1;
  function random(){
    state^=state<<13;
    state^=state>>>17;
    state^=state<<5;
    return (state>>>0)/2**32;
  }
  function paint(x,y,color,alpha,grain=0){
    const offset=y*stride+1+x*3;
    for(let channel=0;channel<3;channel++){
      const value=color[channel]+grain;
      pixels[offset+channel]=Math.min(255,Math.max(0,pixels[offset+channel]*(1-alpha)+value*alpha));
    }
  }
  function shape(left,top,right,bottom,color,opacity,coverage){
    for(let y=Math.max(0,Math.floor(top));y<Math.min(height,Math.ceil(bottom));y++){
      for(let x=Math.max(0,Math.floor(left));x<Math.min(width,Math.ceil(right));x++){
        const alpha=coverage(x+.5,y+.5);
        if(alpha>0)paint(x,y,color,Math.min(1,alpha)*opacity);
      }
    }
  }
  function ellipse(x,y,rx,ry,color,opacity=1){
    shape(x-rx-1,y-ry-1,x+rx+1,y+ry+1,color,opacity,
      (px,py)=>(1-Math.hypot((px-x)/rx,(py-y)/ry))*Math.min(rx,ry)+.5);
  }
  function polygon(points,color,opacity=1){
    const low=Math.max(0,Math.floor(Math.min(...points.map(p=>p[1]))));
    const high=Math.min(height,Math.ceil(Math.max(...points.map(p=>p[1]))));
    for(let y=low;y<high;y++){
      const scan=y+.5,edges=[];
      for(let i=0;i<points.length;i++){
        const [x1,y1]=points[i], [x2,y2]=points[(i+1)%points.length];
        if((scan>=y1&&scan<y2)||(scan>=y2&&scan<y1))edges.push(x1+(scan-y1)*(x2-x1)/(y2-y1));
      }
      edges.sort((a,b)=>a-b);
      for(let i=0;i<edges.length;i+=2){
        const start=edges[i],end=edges[i+1];
        for(let x=Math.max(0,Math.floor(start));x<Math.min(width,Math.ceil(end));x++){
          paint(x,y,color,Math.max(0,Math.min(end,x+1)-Math.max(start,x))*opacity);
        }
      }
    }
  }
  function line(x1,y1,x2,y2,color,weight=2,opacity=1){
    const radius=weight/2,dx=x2-x1,dy=y2-y1,length=dx*dx+dy*dy||1;
    shape(Math.min(x1,x2)-radius-1,Math.min(y1,y2)-radius-1,Math.max(x1,x2)+radius+1,Math.max(y1,y2)+radius+1,
      color,opacity,(x,y)=>{
        const fraction=Math.min(1,Math.max(0,((x-x1)*dx+(y-y1)*dy)/length));
        return radius+.5-Math.hypot(x-x1-fraction*dx,y-y1-fraction*dy);
      });
  }
  return {pixels,random,paint,ellipse,polygon,line};
}

function drawSubject(drawing,subject,cx,cy,scale,[ink,shade,accent,paper]){
  const P=(points,color,opacity)=>drawing.polygon(points.map(([x,y])=>[cx+x*scale,cy+y*scale]),color,opacity);
  const E=(x,y,a,b,color,opacity)=>drawing.ellipse(cx+x*scale,cy+y*scale,a*scale,b*scale,color,opacity);
  const L=(x,y,x2,y2,color,weight=4)=>drawing.line(cx+x*scale,cy+y*scale,cx+x2*scale,cy+y2*scale,color,weight*scale);
  const R=(x,y,w,h,color)=>P([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],color);
  const house=(x,y,w,h)=>{
    R(x,y,w,h,paper);
    P([[x-9,y+2],[x+w/2,y-w*.51],[x+w+9,y+2]],accent);
    R(x+w*.36,y+h*.53,w*.25,h*.47,shade);
  };
  const podium=()=>{
    P([[-123,-36],[117,-36],[87,15],[-95,15]],paper);
    P([[-95,15],[87,15],[62,149],[-71,149]],shade);
    L(-104,148,100,148,accent,8);
    L(9,-36,9,-77,paper,7);
    L(9,-77,50,-105,paper,7);
    E(58,-108,16,10,accent);
    for(const y of [36,60,84,108])L(-55,y,51,y,paper,2);
  };

  switch(subject){
    case 'france':
      [ [42,75,137], [245,233,204], [180,63,66] ].forEach((color,i)=>
        P([[-172+115*i,-174],[-57+115*i,-156],[-57+115*i,-65],[-172+115*i,-83]],color));
      podium();
      break;
    case 'politics':
      podium();
      break;
    case 'vote':
      P([[-157,-21],[147,-21],[118,138],[-127,138]],shade);
      P([[-178,-36],[164,-36],[149,-1],[-163,-1]],accent);
      L(-75,-20,68,-20,ink,12);
      P([[-64,-164],[85,-142],[63,-24],[-76,-24]],paper);
      L(-34,-92,-4,-63,ink,7); L(-4,-63,45,-111,ink,7);
      break;
    case 'fire':
      for(const x of [-139,-91,-46,45,99,145]){
        const y=Math.abs(x)*.24-22;
        P([[x,y-83],[x-30,y],[x+31,y]],shade);
        P([[x,y-65],[x-44,y+33],[x+43,y+33]],shade);
        L(x,y,x,y+82,shade,9);
      }
      P([[-181,123],[-101,59],[-133,14],[-49,62],[-18,-70],[14,25],[78,-118],[68,18],[125,-18],[171,116]],accent);
      P([[-97,123],[-26,59],[3,89],[56,16],[54,86],[103,120]],paper);
      break;
    case 'weather':
      E(-54,-42,98,61,shade); E(42,-71,91,88,paper); E(115,-26,89,54,paper);
      R(-59,-36,179,63,paper);
      for(const x of [-129,-77,-25,27,79,131])L(x,52+Math.abs(x%3)*11,x-37,119,accent,8);
      break;
    case 'housing':
      R(46,-143,88,250,shade);
      for(const y of [-123,-82,-41,0,41,82])for(const x of [62,94])R(x,y,17,19,paper);
      house(-147,7,95,96); house(-48,-36,103,139);
      L(-173,106,163,106,accent,8);
      break;
    case 'jobs':
      P([[-143,-142],[23,-142],[70,-94],[70,146],[-143,146]],paper);
      P([[23,-142],[23,-94],[70,-94]],accent);
      for(const y of [-80,-40,0,40,80])L(-109,y,15,y,shade,5);
      E(86,24,88,88,ink); E(86,24,73,73,accent); E(86,24,62,62,shade);
      L(86,-14,86,24,paper,7); L(86,24,119,41,paper,7);
      break;
    case 'justice':
      L(0,-122,0,134,paper,11); L(-90,134,90,134,paper,10); L(-145,-70,145,-70,accent,9);
      for(const x of [-112,112]){
        L(x,-70,x-41,32,paper); L(x,-70,x+41,32,paper);
        P([[x-46,32],[x+46,32],[x+20,66],[x-20,66]],accent);
      }
      E(0,-124,13,13,paper);
      break;
    case 'economy':
      [[-154,67,56],[-103,28,95],[-52,-18,141],[-1,-58,181]].forEach(([x,y,h])=>R(x,y,36,h,shade));
      L(-171,123,85,123,paper,5);
      L(-153,27,-85,-29,accent,8); L(-85,-29,-49,-12,accent,8); L(-49,-12,36,-103,accent,8);
      E(112,42,63,62,paper); E(112,42,51,51,accent); E(112,42,42,42,shade);
      L(86,42,138,42,paper,6);
      break;
    case 'health':
      R(-169,-98,338,215,paper); R(-41,-145,82,56,paper); R(-27,-131,54,32,ink);
      R(-118,-58,27,97,shade); R(-152,-23,95,27,shade);
      for(const [x,y,ex,ey] of [[-40,30,5,30],[5,30,31,-39],[31,-39,56,66],[56,66,76,30],[76,30,136,30]])L(x,y,ex,ey,accent,6);
      break;
    case 'techInquiry':
      P([[-172,-117],[-52,-117],[-23,-90],[148,-90],[148,116],[-172,116]],accent);
      P([[-158,-70],[134,-70],[119,105],[-146,105]],paper);
      for(const y of [-36,-6,24,54,84])L(-132,y,-38,y,shade,4);
      for(const i of [10,32,54,76,98]){
        L(i,-47,i,68,ink,4); L(-5,i-42,113,i-42,ink,4);
      }
      R(1,-40,106,106,shade); R(15,-26,78,78,ink);
      for(const x of [29,47,65,83])for(const y of [-13,4,21,38])E(x,y,3.5,3.5,accent);
      L(108,-65,179,-141,ink,30); L(110,-67,176,-137,paper,14);
      for(let angle=0;angle<360;angle+=3){
        const a=angle*Math.PI/180;
        E(55+78*Math.cos(a),14+78*Math.sin(a),6,6,ink);
      }
      break;
    case 'tech':
      for(const i of [-82,-41,0,41,82]){
        L(i,-102,i,-165,accent,7); L(i,102,i,165,accent,7);
        L(-109,i,-176,i,paper,7); L(109,i,176,i,paper,7);
      }
      R(-111,-110,222,220,paper); R(-93,-92,186,184,shade); R(-50,-50,100,100,accent);
      for(let i=-33;i<45;i+=21)for(let j=-33;j<45;j+=21)E(i,j,5,5,ink);
      break;
    case 'sport':
      E(0,77,194,82,shade); E(0,54,177,54,paper); E(0,54,146,36,ink);
      E(3,-32,99,99,accent); E(3,-41,94,92,paper);
      P([[0,-86],[47,-51],[28,2],[-26,2],[-42,-51]],ink);
      for(const [x,y,ex,ey] of [[0,-86,-8,-132],[47,-51,83,-59],[28,2,54,36],[-26,2,-56,33],[-42,-51,-82,-61]])L(x,y,ex,ey,ink,5);
      break;
    case 'energy':
      P([[-103,149],[-49,-64],[0,-166],[49,-64],[103,149],[69,149],[28,-44],[0,-105],[-28,-44],[-69,149]],paper);
      for(const y of [-55,13,83])L(-151+y*.4,y,151-y*.4,y,accent,7);
      break;
    case 'transport':
      P([[-168,91],[-143,-82],[-109,-111],[109,-111],[144,-76],[167,91]],paper);
      P([[-121,-69],[120,-69],[137,12],[-137,12]],shade);
      L(0,-70,0,15,paper,6);
      E(-102,58,13,13,accent); E(102,58,13,13,accent);
      L(-80,91,-137,145,accent,8); L(80,91,137,145,accent,8);
      break;
    case 'culture':
      P([[-29,-66],[194,-125],[194,107],[-29,58]],accent);
      E(-53,8,115,115,paper); E(-53,8,99,99,shade);
      for(let i=0;i<5;i++){
        const angle=i*Math.PI*.4;
        E(-53+55*Math.cos(angle),8+55*Math.sin(angle),21,21,ink);
      }
      E(-53,8,13,13,accent);
      break;
    case 'world':
      E(0,0,133,133,paper); E(0,0,125,125,shade); E(-19,-5,63,112,accent);
      E(0,0,125,37,paper,.85); E(0,0,125,29,shade);
      L(-182,82,181,-87,paper,6);
      E(-96,42,11,11,accent); E(79,-41,11,11,accent);
      break;
    case 'science':
      P([[-94,23],[84,-109],[117,-66],[-61,66]],paper);
      L(-11,-3,-65,135,accent,10); L(-11,-3,48,135,accent,10);
      for(const [x,y] of [[-113,-86],[28,-116],[135,38],[63,83]]){
        L(x-12,y,x+12,y,paper,3); L(x,y-12,x,y+12,paper,3);
      }
      break;
    default:
      P([[-135,-94],[101,-133],[141,118],[-101,153]],shade);
      P([[-123,-126],[101,-107],[114,124],[-123,105]],paper);
      R(-102,-97,185,30,ink); R(-102,-46,70,72,accent);
      for(const y of [-40,-12,16,44,72])L(-10,y,85,y,shade,4);
      break;
  }
}

export function renderEditionCover(edition,story){
  const seed=createHash('sha256').update(JSON.stringify([edition,story.id,story.title])).digest();
  const title=story.title.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
  const subject=investigation.test(title)&&technology.test(title)
    ?'techInquiry':subjects.find(([pattern])=>pattern.test(title))?.[1]??sectionSubject[story.section]??'news';
  const palette=palettes[seed[4]%palettes.length];
  const [ink,shade,accent,paper]=palette;
  const drawing=canvas(seed);
  const {pixels,random,paint,ellipse,polygon,line}=drawing;
  const direction=seed[7]%2===0?1:-1;
  const cx=width/2+direction*(45+seed[5]%88),cy=263+seed[6]%50;
  const glow=140+seed[9]%96;
  const mix=(a,b,value)=>a.map((channel,i)=>channel+(b[i]-channel)*value);
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      const light=Math.max(0,1-Math.hypot((x-cx)/650,(y-cy)/535));
      paint(x,y,mix(ink,shade,light),1,(random()-.5)*11);
    }
  }
  switch(seed[12]%3){
    case 0:
      ellipse(cx-15*direction,cy-14,glow,glow,accent,.82);
      ellipse(cx-22*direction,cy-19,glow-12,glow-12,shade,.85);
      break;
    case 1:
      polygon([[cx-190,cy-155],[cx+226,cy-186],[cx+172,cy+168],[cx-234,cy+208]],accent,.42);
      polygon([[cx-206,cy-142],[cx+197,cy-172],[cx+143,cy+144],[cx-253,cy+184]],shade,.9);
      break;
    case 2:
      for(let ray=0;ray<24;ray++){
        const angle=ray*Math.PI/12;
        const inner=glow*.62,outer=glow+40+(seed[ray]%33);
        const x=Math.cos(angle),y=Math.sin(angle);
        line(cx+x*inner,cy+y*inner,cx+x*outer,cy+y*outer,accent,3,.59);
      }
      ellipse(cx,cy,glow*.81,glow*.81,shade,.94);
      break;
  }
  const horizon=height-112-seed[11]%45;
  polygon([[0,horizon-78*direction],[width,horizon+78*direction],[width,height],[0,height]],ink,.74);
  for(let band=0;band<7;band++){
    const base=horizon+band*15;
    let last=base;
    for(let x=0;x<width;x+=48){
      const next=base+Math.sin(x/136+seed[10])*(16+band*3);
      line(x,last,x+48,next,accent,1.3,.34);
      last=next;
    }
  }
  for(let y=38;y<height-20;y+=7){
    for(let x=21;x<width-12;x+=7){
      const distance=Math.hypot(x-cx,y-cy);
      const size=(1-distance/(glow+90))*2+.2;
      if(size>0&&distance>glow*.69)ellipse(x,y,size,size,paper,.31);
    }
  }
  drawSubject(drawing,subject,cx,cy,1.02+seed[8]/850,palette);
  // The fine grain continues across the foreground, like ink on paper.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const grain=(random()-.5)*12,offset=y*stride+1+x*3;
    for(let channel=0;channel<3;channel++)pixels[offset+channel]=Math.min(255,Math.max(0,pixels[offset+channel]+grain));
  }
  return {bytes:encodePng(pixels),alt:'Ilustración editorial de '+descriptions[subject],digest:seed.toString('hex')};
}

export async function saveEditorialCover(store,{id,date,slot,story}){
  const cover=renderEditionCover(id,story);
  const key='covers/'+date+'/'+(slot??'diaria')+'/'+cover.digest+'.png';
  await store.set(key,new Blob([cover.bytes],{type:'image/png'}),{metadata:{type:'image/png'},onlyIfNew:true});
  return {key,alt:cover.alt,caption:'Ilustración editorial'};
}
