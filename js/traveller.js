// The two climbers share a portrait atlas and a bind pose with the physics rig.
// Loft all clothing in bind space so cuffs, seams and fasteners follow the same joints.
import { THREE as T, std, clamp } from './core.js';
let atlas;
export function portraits() {
  if (!atlas) {
    atlas = new T.TextureLoader().load(new URL('../data/travellers.webp', import.meta.url).href);
    atlas.colorSpace = T.SRGBColorSpace;
    atlas.anisotropy = 4;
  }
  return atlas;
}

export function traveller(body) {
  const expressions=[];
  const female = body.fem, rest = body.pos, parts = [], bones = {};
  body.bones.forEach(([key], i) => bones[key] = i);
  const stone = '#313137', leather = '#644d40', shell = female ? '#b66642' : '#595c4c';
  const hair = '#312524', skin = female ? '#e3bba1' : '#dcb196';
  const mix = T.MathUtils.lerp, tau = Math.PI * 2;
  function batch(mapped = false) {
    const dyes = [], xyz = [], rgb = [], uv = [], joints = [], weights = [], indices = [];
    // Each row runs left to right around the body, starting at the centre front.
    function rings(rows, n, sample) {
      const start = xyz.length / 3;
      rows.forEach((row, j) => {
        for (let i=0; i<n; i++) {
          const a = tau*i/n;
          const [x,y,z,c,k,l=k,w=0,u=0,v=0] = sample(row,Math.sin(a),Math.cos(a),a,j);
          xyz.push(x,y,z);
          if (c.dye) dyes.push([rgb.length/3,c.dye,c.r,c.g,c.b]);
          rgb.push(c.r,c.g,c.b);
          uv.push(u/1536,1-v/1024);
          joints.push(bones[k],bones[l],0,0);
          weights.push(1-w,w,0,0);
          if (j) {
            const p = start+(j-1)*n+i, q = start+(j-1)*n+(i+1)%n;
            indices.push(p,p+n,q,q,p+n,q+n);
          }
        }
      });
    }
    function finish() {
      const g = new T.BufferGeometry();
      for (const [key,arr,size] of [['position',xyz,3],['color',rgb,3],['uv',uv,2],['skinWeight',weights,4]])
        g.setAttribute(key,new T.Float32BufferAttribute(arr,size));
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
      // Wardrobe dyes stay linear and mutable through the static memory packer.
      g.attributes.color.setUsage(T.DynamicDrawUsage);
      if(mapped) g.attributes.position.setUsage(T.DynamicDrawUsage);
      g.setIndex(indices);
      g.computeVertexNormals();
      const m = std({map:mapped?portraits():null,vertexColors:true,roughness:mapped?.78:.86},{snow:false});
      const mesh = new T.SkinnedMesh(g,m);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      body.o.add(mesh);
      mesh.bind(body.sk,new T.Matrix4());
      parts.push(mesh); mesh.userData.dyes = dyes;
    }
    return {rings,finish};
  }
  const cloth = batch(), photo = batch(true);
  function shade(colour,factor,source) {
    const c=colour.clone().multiplyScalar(factor);
    c.dye=source===shell?1:source===hair?2:0;
    return c;
  }
  function tube(key, colour, rows, n=16, folds=0) {
    const tint = new T.Color(colour);
    cloth.rings(rows,n,([x,y,z,w,d,l=key,t=0],s,c,a,j)=>{
      const ripple = folds*(Math.sin(a*7+j*.41)+.45*Math.cos(a*12-j*.78));
      return [x+s*w*(1+ripple),y,z+c*d*(1+ripple),shade(tint,1+ripple*1.6,colour),key,l,t];
    });
  }
  function oval(key,colour,x,y,z,w,h,d,n=14) {
    tube(key,colour,Array.from({length:11},(_,i)=>{
      const a=.002+i*(Math.PI-.004)/10;
      return [x,y+h*Math.cos(a),z,w*Math.sin(a),d*Math.sin(a)];
    }),n);
  }
  const [,hy,hz] = rest.head, eyes=hy+.041, scale=female?1480:1400;
  const cx=female?373:365, cy=female?707:192;
  const gauss=(x,w)=>Math.exp(-x*x/(w*w));
  // Horizontal sections through the cranium, cheekbones, mandible and chin.
  const contour=[[-159,2,0,-10],[-145,60,70,-82],[-112,96,102,-125],
    [-77,110,115,-150],[-44,112,119,-159],[-18,112,122,-158],[0,112,117,-155],
    [24,111,121,-144],[49,108,122,-127],[74,104,122,-105],[103,98,121,-79],
    [124,91,119,-43],[143,73,119,9],[160,52,117,47],[173,26,105,73],[178,2,90,86]];
  const sections=[];
  contour.slice(1).forEach((r,i)=>{
    for(let k=0;k<5;k++) sections.push(r.map((v,j)=>mix(contour[i][j],v,k/5)));
  });
  const white=new T.Color(0xffffff);
  photo.rings(sections,96,([v,w,front,back],s,c)=>{
    const x=w*s, ax=Math.abs(x), mid=(front+back)/2;
    let z=mid+(c>=0?front-mid:mid-back)*c;
    if(c>0) {
      const nose=gauss(x,16)*(18*gauss(v-29,45)+25*gauss(v-57,15))+9*gauss(x,29)*gauss(v-61,11);
      const cheek=gauss(ax-53,34)*(12*gauss(v-41,30)-7*gauss(v,13));
      const mouth=gauss(x,37)*(6*gauss(v-100,6)+6*gauss(v-112,6)-3*gauss(v-128,7));
      z+=c*(nose+cheek+mouth);
    }
    // Fade the UV at the temples toward a clean skin sample behind the ears.
    const lid=gauss(ax-47,20)*gauss(v,14);
    const lip=gauss(x,32)*gauss(v-106,18);
    const corner=gauss(ax-34,12)*gauss(v-106,18);
    if(c>.45 && (lid+lip+corner)>.014) {
      expressions.push({v,lid,lip,corner});
    } else expressions.push(null);
    const edge=clamp((.36-c)*3);
    return [x/scale,eyes-v/scale,hz+z/scale,white,'head','head',0,
      cx+mix(x*.97,Math.sign(x)*66,edge),cy+mix(v,52,edge)];
  });
  for(const sign of [-1,1]) {
    oval('head',skin,sign*.076,eyes-.032,hz+.002,.014,.029,.016);
    oval('head','#c5917b',sign*.086,eyes-.031,hz+.004,.005,.016,.009);
  }
  const bob=female?.091:0;
  // Swept cap with an asymmetric part. The back extends over the nape.
  cloth.rings(Array.from({length:24},(_,i)=>i/23),80,(t,s,c,a)=>{
    const side=clamp((.75-c)*2.9), rear=clamp((.25-c)*2.4);
    const fringe=gauss(s+(female?.16:.11),.32);
    const length=1.39-.46*fringe+side*.67+rear*.73;
    const theta=.012+t*length;
    const strand=Math.sin(32*a+5*t)+.5*Math.cos(57*a+8*t);
    const r=Math.sin(theta)*(.098+.003*strand+.004*Math.cos(7*a+4*t))+.009*side*t*t-.014*t**7;
    const drop=bob*side*t*t;
    return [r*s-.007*(1-t),eyes+.013+.119*Math.cos(theta)-drop+.003*t*strand,
      hz-.012+r*c*1.17,shade(new T.Color(hair),.91+.2*strand,hair),'head'];
  });
  if(female) for(const sign of [-1,1])
    oval('head',hair,sign*.073,eyes-.049,hz-.023,.029,.104,.068,22);
  oval('head',hair,0,eyes-.016-bob*.45,hz-.062,.087,.104+bob*.41,.058,28);
  tube('neck',skin,[[0,eyes-.034,hz,.052,.052,'head',.9],[0,1.492,.089,.056,.059],[0,1.41,.073,.071,.07]]);
  // Jacket front is projected from the outfit reference. The back uses a cloth swatch.
  const x0=female?1257:905, y0=female?201:142, bottom=female?482:474;
  const width=female?.91:1;
  const coat=[[1.451,.082,.079],[1.43,.158,.103],[1.39,.208,.115],[1.332,.207,.137],
    [1.27,.196,.141],[1.19,.183,.132],[1.118,.17,.125],[1.07,.174,.13],
    [.998,.185,.136],[.911,.195,.139],[.902,.192,.133],[.901,.003,.003]];
  photo.rings(coat,48,([y,w,d],s,c,a,j)=>{
    const x=s*w*width, z=.066+c*d+.003*Math.sin(10*a+j*.72);
    const u=c>.37?x0+s*(female?80:91)*(.52+.48*clamp((1.45-y)/.09)):x0+32+14*s;
    const v=c>.37?mix(y0,bottom,clamp((1.451-y)/.55)): (female?348:320)+12*c;
    return [x,y,z,shade(white,1,shell),'chest','hips',clamp((1.2-y)/.25),u,v];
  });
  oval('chest',shell,0,1.392,.06,.188,.064,.103,28);
  tube('chest',shell,[[0,1.465,.031,.005,.005],[0,1.461,.031,.094,.071],[0,1.443,.034,.134,.096],[0,1.405,.033,.153,.107],[0,1.297,-.023,.14,.087],[0,1.233,-.056,.084,.051],[0,1.226,-.05,.003,.003]],32,.035);
  tube('neck',female?'#484836':'#994f33',[[0,1.504,.094,.061,.061],[0,1.499,.093,.074,.073],[0,1.494,.091,.072,.07],[0,1.487,.087,.082,.083],[0,1.47,.085,.078,.078],[0,1.459,.082,.09,.09],[0,1.419,.081,.095,.094]],32,.03);
  oval('hips',stone,0,.89,.067,.184,.081,.122,24);
  for(const side of ['l','r']) {
    const sign=side==='l'?1:-1;
    const arm=side+'ua', fore=side+'fa', hand=side+'ha', thigh=side+'th', shin=side+'sh', boot=side+'ft';
    const [A,E,H,U,K,F]=[arm,fore,hand,thigh,shin,boot].map(k=>rest[k]);
    function limb(a,b,c,t,r,d,w,key) {
      const p=t<=1?a:b,q=t<=1?b:c,u=t<=1?t:t-1;
      return [mix(p[0],q[0],u),mix(p[1],q[1],u),mix(p[2],q[2],u),r,d,key,w];
    }
    tube(arm,shell,[[-.2,.005],[-.16,.045],[-.09,.066],[.02,.077],[.33,.073],[.72,.062],[.87,.065],[.96,.059],[1,.064],[1.09,.062],[1.31,.059],[1.68,.052],[1.83,.054],[1.87,.046],[1.99,.044],[2,.023]].map(([t,r])=>limb(A,E,H,t,r,r*1.07,clamp((t-.77)/.46),fore)),22,.041);
    const [x,y,z]=H;
    oval(hand,skin,x+sign*.012,y-.04,z,.024,.063,.043);
    for(let i=0;i<4;i++) oval(hand,skin,x-sign*.001,y-.099+.003*i,z+.028-.018*i,.011,.046-.003*i,.011,10);
    oval(hand,skin,x-sign*.008,y-.057,z+.04,.014,.036,.015);
    tube(thigh,stone,[[-.03,.058],[.09,.092],[.26,.093],[.56,.081],[.81,.073],[.91,.076],[1,.071],[1.05,.073],[1.13,.064],[1.31,.071],[1.56,.064],[1.74,.059],[1.8,.063],[1.86,.057],[1.9,.058]].map(([t,r])=>limb(U,K,F,t,r,r*1.14,clamp((t-.79)/.42),shin)),22,.04);
    oval(thigh,'#39393e',U[0]+sign*.082,U[1]-.173,U[2],.021,.095,.065);
    const [bx,,bz]=F;
    tube(boot,leather,[[bx,.167,bz,.052,.067],[bx,.109,bz,.058,.076],[bx,.075,bz+.031,.063,.109],[bx,.063,bz+.056,.065,.143],[bx,.027,bz+.057,.065,.145]],20);
    tube(boot,'#252323',[[bx,.034,bz+.057,.065,.146],[bx,.009,bz+.057,.067,.147],[bx,.002,bz+.057,.063,.143],[bx,.002,bz+.057,.001,.001]],20);
    for(let i=0;i<4;i++) oval(boot,'#b29b80',bx,.119-i*.012,bz+.073+i*.017,.036,.004,.005);
  }
  cloth.finish();
  photo.finish();
  const position=parts[1].geometry.attributes.position;
  const face=expressions.flatMap((p,i)=>p?[{...p,i,y:position.getY(i),z:position.getZ(i)}]:[]);
  let last=0;
  return {update() {
    const {x:blink,y:talk,z:smile}=body.face;
    const weight=blink+talk+smile;
    if(weight<.001 && last<.001) return;
    last=weight;
    for(const {i,y,z,v,lid,lip,corner} of face) {
      const close=v*lid*blink*.93;
      position.setY(i,y+(close-8*lip*talk*Math.tanh((v-105)/7)+corner*smile*8)/scale);
      position.setZ(i,z+.002*lid*blink+.0015*lip*talk);
    }
    position.clearUpdateRanges();
    position.addUpdateRange(face[0].i*3,(face.at(-1).i-face[0].i+1)*3);
    position.needsUpdate=true;
  },style(top,locks) {
    const ratios = [null,new T.Color(top),new T.Color(locks)];
    for (const [index,base] of [[1,shell],[2,hair]]) {
      const c = new T.Color(base);
      for (const k of ['r','g','b']) ratios[index][k]/=c[k];
    }
    for (const mesh of parts) {
      const attr=mesh.geometry.attributes.color;
      for (const [i,index,r,g,b] of mesh.userData.dyes) {
        const c=ratios[index];
        attr.setXYZ(i,r*c.r,g*c.g,b*c.b);
      }
      attr.needsUpdate=true;
    }
  },dispose(){for(const mesh of parts){mesh.material.dispose();mesh.geometry.dispose();body.o.remove(mesh);}}};
}
