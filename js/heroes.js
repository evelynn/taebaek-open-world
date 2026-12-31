// Two original highland travellers. Model in millimetres around the head pivot.
// Batch all the patches that move together; no image fetch or extra render pass.
import {THREE, std, clamp, lerp} from './core.js';

const {sin,cos,PI,sqrt}=Math, tau=PI*2;
const color=c=>c.isColor?c:new THREE.Color(c);
function sculpt(parent,material,origin,draw) {
  const pos=[],rgb=[],idx=[];
  function patch(n,m,point,tint) {
    const start=pos.length/3;
    for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
      const u=i/n,v=j/m;
      pos.push(...point(u,v));
      const c=color(typeof tint==='function'?tint(u,v):tint);
      rgb.push(c.r,c.g,c.b);
      if(i<n && j<m) {
        const a=start+j*(n+1)+i,b=a+n+1;
        idx.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const oval=(x,y,z,w,h,d,tint,n=10,m=7)=>patch(n,m,(u,v)=>{
    const a=tau*u,t=(v-.5)*PI;
    return [x+w*sin(a)*cos(t),y+h*sin(t),z+d*cos(a)*cos(t)];
  },tint);
  draw(patch,oval,()=>pos.length);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,material);
  mesh.position.fromArray(origin).multiplyScalar(.001);
  mesh.scale.setScalar(.001);
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

const gold=0xffcc69, ice=0x8bffff, rose=0xffbac0, ink=0x28192e;
// Cross sections in head space (height, half-width, front, back).
// The jaw turns forward below the ears while the cranium continues behind them.
const headSections=[
  [-110,0,56,56],[-107,16,70,36],[-98,34,78,13],
  [-83,51,82,-18],[-65,63,86,-46],[-44,73,89,-76],
  [-22,78,92,-96],[0,80,95,-105],[25,81,96,-107],
  [51,78,92,-103],[76,70,83,-91],[96,55,64,-73],
  [111,36,41,-49],[118,18,20,-27],[120,0,-4,-4]
];
function section(y,i) {
  let j=1;
  while(j<headSections.length-1 && y>headSections[j][0]) j++;
  const a=headSections[j-1], b=headSections[j];
  return lerp(a[i],b[i],clamp((y-a[0])/(b[0]-a[0])));
}
const mound=(x,y)=>Math.exp(-x*x-y*y);
function headShape(f) {
  const width=y=>section(y,1)*(f ? .976-.085*clamp((-y-28)/65) : 1+.055*clamp((-y-36)/48));
  // Keep the eyes, mouth and brows on the same surface used by the skin mesh.
  function front(x,y,c) {
    const nose=(f?10:12)*mound(x/11,(y+42)/12)+6*mound(x/9,(y+24)/28);
    const cheek=4*mound((Math.abs(x)-41)/23,(y+40)/17);
    const orbit=4*mound((Math.abs(x)-33)/20,(y+15)/14);
    const lips=3*mound(x/22,(y+67)/9);
    const z=section(y,2), mid=(z+section(y,3))*.5;
    return mid+(z-mid)*c*(1+.29*(1-c*c))+c*(nose+cheek+lips-orbit);
  }
  const surface=(x,y)=>front(x,y,sqrt(Math.max(0,1-(x/Math.max(.01,width(y)))**2)));
  function point(u,v) {
    // Spend more of the same horizontal samples near the nose.
    const q=tau*(u-.5), a=q-.60*sin(q);
    const y=5+115*sin((v-.5)*PI), x=width(y)*sin(a), c=cos(a);
    if(c>=0) return [x,y,front(x,y,c)];
    const back=section(y,3);
    return [x,y,back+.5*(section(y,2)-back)*(1+c)];
  }
  return {point,surface};
}

export function traveller(body) {
  const f=body.fem, head=body.b.head, neck=body.b.neck;
  const skin=body.pal[3], gem=f?rose:ice, silk=f?0xb72c61:0x157eab, hem=f?0x671d48:0x18366a;
  const mat=std({vertexColors:true,roughness:.72,side:THREE.DoubleSide},{
    key:'highlandTravellers',snow:false,
    color:'totalEmissiveRadiance+=diffuseColor.rgb*(.11+.21*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.));'
  });
  const parts=[];
  const part=(parent,xyz,draw)=>{
    const m=sculpt(parent,mat,xyz,draw);
    parts.push(m);
    return m;
  };
  const centre=[0,60,-4];
  const {point,surface}=headShape(f);
  part(head,centre,(patch,oval)=>{
    patch(48,38,point,(u,v)=>{
      // Use the actual cheek positions, independent of nose tessellation.
      const [x,y,z]=point(u,v);
      const blush=z>0 ? Math.exp(-(((Math.abs(x)-43)/19)**2+((y+37)/14)**2)) : 0;
      return skin.clone().lerp(color(0xf07a7a),blush*.32).multiplyScalar(.84+.22*sin(PI*v));
    });
    for(const side of [-1,1]) {
      oval(side*77,-19,-6,12,25,14,skin);
      oval(side*82,-19,3,7,13,6,0xd9837a);
      oval(side*81,-43,4,5,6,5,gold,7,4);
      if(f) oval(side*81,-58,4,4,11,4,ice,5,2);
      patch(12,1,(u,v)=>{
        const x=side*(13+44*u),y=(f?17:10)+sin(PI*u)*6+(f?0:7)*u+v*(4-2*u);
        return [x,y,surface(x,y)+1.8];
      },ink);
    }
  });
  // The neck overlaps both the chin and the coat at full head rotation.
  part(neck,[0,0,0],(patch,oval)=>{
    patch(20,8,(u,v)=>{
      const angle=tau*u, base=(1-v)**3;
      const rx=(f?34:39)+19*base+5*v**3, rz=(f?38:43)+12*base;
      return [rx*sin(angle),-39+176*v,rz*cos(angle)+33*v-8];
    },skin);
    for(let i=0;i<3;i++) patch(28,5,(u,v)=>{
      const a=u*tau,r=96+9*sin(v*PI)-i*8;
      return [r*sin(a),-55+i*25+v*32+9*sin(a+i*.6)-17*cos(a),r*.88*cos(a)+6];
    },(u,v)=>color(i===0 && v<.21?gold:v<.21?hem:silk)
      .multiplyScalar(.72+.28*sin(v*PI)+.045*cos(12*PI*u+i)));
    // Turn the upper edge of each fold inward so the scarf stays closed from above.
    for(let i=0;i<3;i++) patch(28,3,(u,v)=>{
      const a=tau*u,r=96-i*8-(i===2?41:13)*v;
      const y=-23+i*25+9*sin(a+i*.6)-17*cos(a);
      return [r*sin(a),y-5*v+2.6*sin(v*PI),r*.88*cos(a)+6];
    },silk);
    oval(-41,-24,82,17,22,9,gold,6,2);
    oval(-41,-24,88,11,16,6,gem,6,2);
  });
  // Eye drawings wrap the cheek in three dimensions. Reproject after a blink
  // rather than flattening the entire eye into the curved skin.
  const irisRanges=[];
  const eyes=part(head,centre,(patch,oval,offset)=>{
    for(const side of [-1,1]) {
      const h=f?15:12;
      const lid=(u,v)=>{
        const x=side*(11+45*u),y=-22+5*u+Math.sin(PI*u)**.72*((2*h-1)*v-h+3);
        return [x,y,surface(x,y)+2];
      };
      patch(18,5,lid,(u,v)=>v>.84?0xc6bdcf:0xfffcfa);
      const disc=(x,y,w,h,d,tint)=>patch(16,3,(u,v)=>{
        const a=x+sin(u*tau)*w*v,b=y+cos(u*tau)*h*v;
        return [a,b,surface(a,b)+d];
      },tint);
      const x=side*33, start=offset();
      disc(x,-17,h-1,h,3,ink);
      disc(x,-17,h-3,h-2,4,(u,v)=>color(f?0x6b2055:0x103f70).lerp(color(f?0xffab63:ice),clamp(.25-.82*cos(u*tau)*v)));
      disc(x,-14,5,h*.53,5,0x180f2a);
      disc(x-4,-11,3.6,3.6,6,0xffffff);
      disc(x+4,-22,1.6,2,6,0xfffbc9);
      irisRanges.push([start,offset()]);
      patch(18,2,(u,v)=>{
        const [x,y]=lid(u,1),a=x+side*5*u**8,b=y+v*(1+4*sin(u*PI*.7))+u**6*6;
        return [a,b,surface(a,b)+7];
      },ink);
      patch(10,1,(u,v)=>{
        const [x,y]=lid(.51+.49*u,0);
        return [x,y-v*1.4,surface(x,y)+3];
      },ink);
    }
    patch(14,3,(u,v)=>{
      const x=32*(u-.5),y=-69+4*(2*u-1)**2+3*v*sin(u*PI);
      return [x,y,surface(x,y)+2];
    },0xa24250);
  });
  eyes.castShadow=false;
  const vertices=eyes.geometry.attributes.position,rest=vertices.array.slice();
  // Store the offsets once, so a blink needs only one projection per vertex.
  for(let i=0;i<rest.length;i+=3) rest[i+2]-=surface(rest[i],rest[i+1]);
  vertices.setUsage(THREE.DynamicDrawUsage);
  let last=-Infinity;
  function express() {
    const {x:blink,y:talk,z:smile}=body.face;
    const dx=Math.round(body.gaze.x*10),dy=Math.round(body.gaze.y*12);
    const code=dx+dy*16+256*(Math.round(blink*64)+128*(Math.round(talk*64)+128*Math.round(smile*64)));
    if(last===code) return;
    last=code;
    for(let i=0;i<rest.length;i+=3) {
      let x=rest[i],y=rest[i+1];
      const z=rest[i+2];
      if(y<-55) y+=smile*(x*x/55)-talk*clamp((-66-y)/3)*8;
      else {
        if((i>=irisRanges[0][0] && i<irisRanges[0][1]) || (i>=irisRanges[1][0] && i<irisRanges[1][1])) { x+=dx; y+=dy; }
        y=lerp(y,-19+4*(x/65)**2,blink*(z>6.5?.80:.99));
      }
      vertices.setXYZ(i/3,x,y,surface(x,y)+z);
    }
    vertices.needsUpdate=true;
  }
  const hairMat=mat.clone();
  hairMat.roughness=.49;
  hairMat.onBeforeCompile=mat.onBeforeCompile;
  hairMat.customProgramCacheKey=mat.customProgramCacheKey;
  const dye=body.pal[4];
  // Layered, curved locks with narrow painted specular bands.
  const lockShade=(u,v)=>new THREE.Color(.66,.68,.80).multiplyScalar(
    .59+.51*sin(u*PI)+.45*Math.exp(-(((v-.52+.09*u)/.103)**2))+.15*clamp((u-.69)/.24));
  const hair=sculpt(head,hairMat,centre,(patch,oval)=>{
    const hairline=a=> {
      const front=clamp((cos(a)-.33)/.51);
      return lerp((f?2.38:2.22)+.10*cos(a),1.25,front*front*(3-2*front));
    };
    // Carry both styles over the skull. The sides drop behind the jaw,
    // leaving the face exposed between the temples.
    patch(40,18,(u,v)=>{
      const a=tau*(u-.5), t=v*hairline(a);
      return [91*sin(a)*sin(t),127*cos(t),-8+110*cos(a)*sin(t)];
    },0xffffff);
    for(let i=0;i<20;i++) {
      const base=(i+.25)*tau/20;
      const length=hairline(base)+.08+.09*sin(i*3);
      patch(6,12,(u,v)=>{
        const a=base+(u-.5)*.49*(1-v**5)+(f?-.14:.21)*sin(v*PI)+.05*v;
        const t=.04+(length-.04)*v;
        const r=sin(t)*(1.025+.052*sin(u*PI))+(f?.04:.11)*v**6;
        return [92*r*sin(a),130*cos(t)+4*sin(PI*u)+3*sin(i)+(f?0:9)*v**4,-8+112*r*cos(a)];
      },lockShade);
    }
    for(const side of [-1,1]) {
      patch(6,11,(u,v)=>{
        const x=side*(66+16*sin(PI*v*.86)+(u-.5)*27*(1-v**3));
        return [x,78-(f?184:117)*v,32+19*sin(PI*v)+6*sin(PI*u)+12*v];
      },lockShade);
    }
    for(let i=0;i<7;i++) {
      const end=(i-3)*21+4;
      patch(6,12,(u,v)=>{
        const x=lerp(f?-29:28,end,v)+17*sin(v*PI)*(f?-1:1)+(u-.5)*36*(1-v**3);
        const y=113-v*((f?94:91)+13*sin(i*3.6)-Math.abs(end)*.08);
        const z=107*sqrt(Math.max(.01,1-(x/103)**2-((y-3)/140)**2))+2+4*sin(u*PI)+2*(i%2);
        return [x,y,z];
      },lockShade);
    }
  });
  parts.push(hair);
  const jewel=part(head,centre,(patch,oval)=>{
    const sign=f?1:-1;
    oval(sign*72,35,69,13,20,15,gold,4,2);
    oval(sign*75,35,82,7,13,5,gem,4,2);
    oval(sign*63,47,85,4,7,4,gold,4,2);
    if(f) {
      oval(0,94,-104,41,33,35,silk);
      oval(0,104,-109,40,9,35,gold);
    }
  });
  let pony;
  if(f) {
    pony=sculpt(head,hairMat,[0,154,-103],patch=>{
      for(let i=-2;i<=2;i++) patch(7,14,(u,v)=>{
        const a=tau*u,r=(19+12*sin(PI*v))*(1-v**3);
        return [i*(9+8*sin(PI*v))+r*sin(a)+13*sin(v*6),-v*(359-14*i*i)+20*sin(PI*v*2),-r*cos(a)-72*sin(PI*v)-49*v];
      },lockShade);
    });
    parts.push(pony);
  }
  const tails=part(neck,[-51,-19,-93],patch=>{
    for(const s of [-1,1]) patch(8,15,(u,v)=>{
      const w=u-.5;
      return [s*(16+48*v)+w*67+13*sin(PI*v),-(s===1?372:295)*v+28*(1-2*Math.abs(w))*v**8,
        -85*sin(v*2.5)-29*v+7*sin(u*PI*2+v*6)-11*s];
    },(u,v)=>u<.12||u>.88||Math.abs(v-.87)<.025?gold:v>.89?hem:silk);
  });
  let sway=0,lift=0;
  function update(dt) {
    if(body.dist<12) express();
    hairMat.color.copy(dye);
    const {walk,run,air,sit}=body.a,t=body.t||0;
    const blend=1-Math.exp(-9*dt);
    sway+=blend*((body.g.leadTurn||0)*.44+sin(t*2)*.041+sin(body.ph-.8)*walk*.095-sway);
    lift+=blend*(walk*(.26+.66*run)+air*.75-lift);
    tails.rotation.set(lift,sway,sway);
    tails.visible=sit<.3;
    hair.scale.set(.001,body.capped ? .00079 : .001,.001);
    jewel.visible=!body.capped;
    if(pony) {
      pony.visible=!body.capped;
      pony.rotation.set(.16+.52*lift,sway*.6,sway*1.35);
    }
  }
  update(0);
  return {update,dispose(){
    for(const m of parts) { m.removeFromParent(); m.geometry.dispose(); }
    mat.dispose(); hairMat.dispose();
  }};
}
