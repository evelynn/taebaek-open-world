// Dedicated player meshes, authored in metres around the physics joints.
import { THREE as T, clamp, sstep } from './core.js';
import { surface, bell, curve, samples, mix } from './hikerMesh.js';
import { wardrobe } from './hikerWardrobe.js';
export { portraits } from './hikerMesh.js';

export function traveller(body) {
  const portrait=surface(body,true), suit=surface(body), expressions=[];
  const f=body.fem, [,hy,hz]=body.pos.head;
  const eyes=hy+.037, origin=hz-.039, unit=f?1480:1420;
  const cx=f?373:365, cy=f?707:192, sy=f?705:194;
  // Cranium and jaw planes. The chin moves forward independently of the
  // neck, keeping the silhouette intact as the player turns their head.
  const faceRows=curve([[-151,.4,1,-1],[-137,62,71,-82],[-102,99,105,-125],
    [-77,108,115,-150],[-47,112,120,-158],[-18,112,122,-158],[0,112,115,-155],
    [23,111,119,-145],[47,107,121,-132],[62,105,122,-119],[76,102,120,-105],
    [101,96,119,-81],[122,89,116,-44],[143,72,118,8],[160,50,116,45],
    [172,26,103,71],[177,1,90,87]],4);
  portrait.rings(faceRows,88,([v,w,front,back],s,c,a,j,i)=>{
    const x=w*s*(f?.966:1), ax=Math.abs(x), mid=(front+back)*.5;
    let z=mid+(front-mid)*c;
    if(c>0) {
      const bridge=bell(x,15)*(18*bell(v-30,45)+23*bell(v-55,15));
      const alae=bell(ax-16,10)*10*bell(v-61,9);
      const cheek=bell(ax-52,32)*(13*bell(v-39,28)-5*bell(v,13)+5*bell(v+20,9));
      const lip=bell(x,34)*(6*bell(v-100,6)+7*bell(v-112,6)-3*bell(v-128,8));
      z+=c*(bridge+alae+cheek+lip);
      const lid=bell(ax-47,21)*bell(v,14), talk=bell(x,32)*bell(v-106,18);
      const corner=bell(ax-34,12)*bell(v-106,18);
      if(c>.4 && lid+talk+corner>.012) expressions.push({i,v,lid,lip:talk,corner});
    }
    const edge=sstep(.22,.51,c);
    const u=cx+mix(Math.sign(x)*68,x*.99,edge);
    const profile=clamp(358+z*1.07,362,465);
    const blend=(1-sstep(.19,.54,c))*(1-sstep(100,145,v));
    return [x/unit,eyes-v/unit,origin+z/unit,'head',[u,cy+mix(66,v,Math.max(edge,sstep(99,148,v)))],
      [profile,sy+clamp(v,-55,112)],[354,244],blend,0,0,1,.53];
  });
  // Sculpt a cupped auricle with its own antihelix and lobe.
  for(const sign of [-1,1]){
    portrait.rings(samples(10),22,(t,s,c,a)=>{
      const r=.005+.995*t;
      const y=.029*Math.cos(a)*r,z=.018*s*r-.006*y/.029;
      const x=.073+.01*bell(t-.76,.17)+.005*bell(t-.34,.13)-.011*t**8;
      return [sign*x,eyes-.03+sign*y,origin-.013+z,'head',
        [cx+sign*117,cy+46],[326+z*1470,(f?766:235)-sign*y*1440],[355,262],1,0,0,1,.55];
    });
  }
  // Variable-length swept locks. The crown, fringe, temples and nape have
  // distinct profiles. The inner return closes the cut edge against the scalp.
  portrait.rings(samples(41),112,(t,s,c,a)=>{
    const side=sstep(f?.74:.75,f?.39:.31,c), rear=sstep(.34,f?-.58:-.33,c);
    const part=bell(s+(f?.13:.06),f?.51:.31);
    const height=f?.135:.136;
    const fringe=f?-.018-.071*part:-.026-.047*part+.005*Math.cos(19*a);
    const end=mix(fringe,mix(f?.115:-.006,f?.114:.076,rear),side)
      +(f?.015:.012)*bell(c-.49,.16);
    const wave=Math.sin(13*a+3*t)+.5*Math.sin(31*a-5*t)+.28*Math.sin(61*a+5*t);
    const fall=Math.min(t/.92,1);
    const d=-height+(height+end+.003*wave)*(1-Math.cos(fall*Math.PI*.5));
    const u=(d+height)/height;
    const cap=Math.sqrt(Math.max(.0001,1-(Math.min(u,1)-1)**2));
    const close=sstep(.94,1,t);
    const radius=(f?.093:.096)+.002*wave+.005*bell(u-.61,.37)
      +(f?.009:-.023)*sstep(-.057,.033,d)-.023*sstep(f?.066:.014,f?.125:.085,d)-.037*close;
    const x=radius*cap*s-.003*(1-cap)+.0015*Math.sin(12*a+4*t)*cap, z=-.01+cap*c*(radius*1.16+.003*part)
      -(f?.003:-.006)*sstep(.004,.105,d)*(1-sstep(-.1,.7,c));
    const X=x*unit, v=d*unit;
    const tuft=sstep(.31,.82,c);
    const sw=(1-tuft)*sstep(-.93,-.33,c);
    const bw=1-sw-tuft;
    const sampleX=cx+X*.77;
    const low=sstep(-106,12,v);
    const sideX=f ? 314+103*c-99*low : 334+104*c-low*(74+44*c);
    const adjustedSideY=sy+(f?-141:-132)+(d+height)*(f?1130:971);
    const rearY=(f?545:36)+clamp((d+height)/(height+(f?.126:.081)),0,1)*(f?269:226);
    return [x,eyes-d+.009*close,origin+z,'head',
      [sampleX,mix(cy-159,cy-(f?147:129)+Math.min(1,Math.abs(X)/108)*(f?42:45),fall)],
      [sideX,adjustedSideY],
      [(f?364:354)-X*.75,rearY],sw,bw,2,.95+.043*wave,.59];
  });
  // Layered forelocks follow an arc from the part, turning toward the ear.
  for (const sign of [-1,1]) for(let j=0;j<8;j++) {
    const strand=j/7;
    const root=[sign*.008-.006,eyes+.109+.008*strand,origin+.033];
    const temple=[sign*(.063+strand*.019),eyes+.044+.019*strand,origin+.067-.021*strand];
    const end=[sign*(f?.079+.006*strand:.074+.01*strand),eyes+(f?-.072-.033*strand:-.004+.018*strand),origin+(f?.033-.028*strand:.013-.035*strand)];
    const path=curve([root,[sign*.037,eyes+.09+.01*strand,origin+.071-.018*strand],temple,end],6);
    portrait.rings(path,7,([x,y,z],s,c,a,k)=>{
      const t=k/(path.length-1);
      const width=(.005-.001*strand)*Math.sin(.1+t*3.03);
      return [x+width*s,y+.006*c*(1-t),z+width*c,'head',
        [cx+sign*(34+43*t+6*s),cy-145+43*t],[245+22*s+26*strand,sy-121+116*t],
        [352,116],.56,0,2,.95+.16*s,.58];
    });
  }
  // Underlying volume at the nape closes the space under the longer outer locks.
  portrait.rings(samples(22),52,(t,s,c)=>{
    const theta=.01+3.12*t, r=Math.sin(theta);
    const x=(f?.089:.075)*r*s;
    const y=eyes+.006+(f?.112:.089)*Math.cos(theta);
    return [x,y,origin-.042+(f?.076:.066)*r*c,'head',
      [cx,cy-144],[247+s*20,sy-55+94*t],
      [(f?364:354)-x*1110,(f?558:38)+t*(f?243:224)],.15,.85,2,.82,.61];
  });
  portrait.rings(curve([[eyes-.031,origin,.048,.046],[1.519,.08,.053,.054],[1.477,.079,.059,.065],[1.407,.062,.077,.078]]),28,
    ([y,z,w,d],s,c)=>[w*s,y,z+c*d,'neck',[cx+55*s,cy+176+12*c],[377,sy+159],[352,300],.45,0,0,.89,.58,'head',sstep(1.478,1.556,y)]);
  wardrobe(suit,body);
  const parts=[suit.finish(),portrait.finish()];
  const position=parts[1].geometry.attributes.position;
  const face=expressions.map(p=>({...p,y:position.getY(p.i),z:position.getZ(p.i)}));
  let last=0;
  return {
    update(){
      const {x:blink,y:talk,z:smile}=body.face;
      const weight=blink+talk+smile;
      if(weight<.001 && last<.001)return;
      last=weight;
      for(const {i,y,z,v,lid,lip,corner} of face){
        position.setY(i,y+(v*lid*blink*.93-8*lip*talk*Math.tanh((v-105)/7)+corner*smile*8)/unit);
        position.setZ(i,z+.002*lid*blink+.0015*lip*talk);
      }
      position.clearUpdateRanges();
      position.addUpdateRange(face[0].i*3,(face.at(-1).i-face[0].i+1)*3);
      position.needsUpdate=true;
    },
    style(top,locks){
      const ratios=[null,new T.Color(top),new T.Color(locks)];
      for(const [index,base] of [[1,f?'#b66642':'#595c4c'],[2,'#312524']]){
        const c=new T.Color(base);
        for(const k of ['r','g','b'])ratios[index][k]/=c[k];
      }
      for(const mesh of parts){
        const attr=mesh.geometry.attributes.color,dyes=mesh.userData.dyes;
        for(let q=0;q<dyes.length;q+=3){
          const c=ratios[dyes[q+1]],v=dyes[q+2];
          attr.setXYZ(dyes[q],v*c.r,v*c.g,v*c.b);
        }
        attr.needsUpdate=true;
      }
    },
    dispose(){for(const m of parts){m.material.dispose();m.geometry.dispose();body.o.remove(m);}}
  };
}
