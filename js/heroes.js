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
const width=y=>97*sqrt(Math.max(0,1-((y-5)/115)**2))*(1-.19*clamp((-y-32)/66));
const depth=y=>104*sqrt(Math.max(0,1-((y-5)/115)**2));
const chin=y=>24*clamp((-y-53)/57)**2;
const surface=(x,y)=>chin(y)+depth(y)*sqrt(Math.max(0,1-(x/width(y))**2));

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
  part(head,centre,(patch,oval)=>{
    patch(40,26,(u,v)=>{
      const y=5+115*sin((v-.5)*PI),a=tau*(u-.5);
      return [width(y)*sin(a),y,chin(y)+depth(y)*cos(a)];
    },(u,v)=>{
      const blush=Math.exp(-((Math.abs(u-.5)-.091)**2/.0011+(v-.37)**2/.0026));
      return skin.clone().lerp(color(0xf07a7a),blush*.51).multiplyScalar(.84+.22*sin(PI*v));
    });
    for(const side of [-1,1]) {
      oval(side*91,-21,-2,14,23,12,skin);
      oval(side*95,-21,6,7,13,6,0xd9837a);
      oval(side*95,-43,6,5,6,5,gold,7,4);
      if(f) oval(side*95,-58,6,4,11,4,ice,5,2);
      patch(12,1,(u,v)=>{
        const x=side*(17+48*u),y=(f?17:10)+sin(PI*u)*6+(f?0:7)*u+v*(4-2*u);
        return [x,y,surface(x,y)+1.8];
      },ink);
    }
    oval(0,-43,93,6,8,8,skin.clone().lerp(color(0xef9380),.24));
  });
  // The neck overlaps both the chin and the coat at full head rotation.
  part(neck,[0,0,0],(patch,oval)=>{
    oval(0,43,16,38,99,45,skin,16);
    for(let i=0;i<3;i++) patch(28,5,(u,v)=>{
      const a=u*tau,r=100+13*sin(v*PI)-i*6;
      return [r*sin(a),-57+i*24+v*32+10*sin(a+i*.6),r*cos(a)-7];
    },(u,v)=>i===0 && v<.21?gold:v<.21?hem:silk);
    oval(-47,-16,98,17,22,9,gold,6,2);
    oval(-47,-16,104,11,16,6,gem,6,2);
  });
  // Eye drawings wrap the cheek in three dimensions. Reproject after a blink
  // rather than flattening the entire eye into the curved skin.
  const irisRanges=[];
  const eyes=part(head,centre,(patch,oval,offset)=>{
    for(const side of [-1,1]) {
      const h=f?15:12;
      const lid=(u,v)=>{
        const x=side*(13+51*u),y=-22+5*u+Math.sin(PI*u)**.72*((2*h-1)*v-h+3);
        return [x,y,surface(x,y)+2];
      };
      patch(18,5,lid,(u,v)=>v>.84?0xc6bdcf:0xfffcfa);
      const disc=(x,y,w,h,d,tint)=>patch(16,3,(u,v)=>{
        const a=x+sin(u*tau)*w*v,b=y+cos(u*tau)*h*v;
        return [a,b,surface(a,b)+d];
      },tint);
      const x=side*37, start=offset();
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
      const z=rest[i+2]-surface(x,y);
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
  hairMat.onBeforeCompile=mat.onBeforeCompile;
  hairMat.customProgramCacheKey=mat.customProgramCacheKey;
  const dye=body.pal[4];
  // Layered, curved locks with narrow painted specular bands.
  const lockShade=(u,v)=>new THREE.Color(.66,.68,.80).multiplyScalar(
    .63+.44*sin(u*PI)+.97*Math.exp(-(((v-.52+.09*u)/.061)**2))+.36*(u>.78));
  const hair=sculpt(head,hairMat,centre,(patch,oval)=>{
    patch(36,17,(u,v)=>{
      const a=tau*(u-.5),q=v*((f?2.35:2.20)-1.07*clamp((cos(a)-.18)*1.45));
      return [105*sin(a)*sin(q),132*cos(q),-10+118*cos(a)*sin(q)];
    },0xffffff);
    for(let i=0;i<20;i++) {
      const base=(i+.25)*tau/20,front=cos(base)>.63;
      const length=front?(f?1.36:1.45)+.12*sin(2*i):(f?2.36:2.26)+.22*sin(i*3);
      patch(6,12,(u,v)=>{
        const a=base+(u-.5)*.53*(1-v**4)+(f?-.21:.28)*sin(v*PI)+.12*v;
        const t=.09+(length-.09)*v;
        const r=sin(t)*(1.04+.064*sin(u*PI))+(f?0:.15)*v**6;
        return [105*r*sin(a),132*cos(t)+5*sin(PI*u)+6*sin(i)+(f?0:17)*v**4,-9+116*r*cos(a)];
      },lockShade);
    }
    for(const side of [-1,1]) {
      // Temple locks and asymmetric swept bangs.
      patch(6,11,(u,v)=>{
        const x=side*(80+18*sin(PI*v)+(u-.5)*26*(1-v**3));
        return [x,77-(f?196:126)*v,39+22*sin(PI*v)+7*sin(PI*u)+19*v];
      },lockShade);
    }
    for(let i=0;i<7;i++) {
      const end=(i-3)*25+6;
      patch(6,12,(u,v)=>{
        const x=lerp(f?-39:35,end,v)+27*sin(v*PI)*(f?-1:1)+(u-.5)*47*(1-v**3);
        const y=118-v*((f?109:104)+16*sin(i*3.6)-Math.abs(end)*.13);
        const z=114*sqrt(Math.max(.01,1-(x/119)**2-((y-5)/150)**2))+4+6*sin(u*PI)+2*(i%2);
        return [x,y,z];
      },lockShade);
    }
  });
  parts.push(hair);
  const jewel=part(head,centre,(patch,oval)=>{
    const sign=f?1:-1;
    oval(sign*85,35,76,13,20,15,gold,4,2);
    oval(sign*88,35,89,7,13,5,gem,4,2);
    oval(sign*74,47,98,4,7,4,gold,4,2);
    if(f) {
      oval(0,94,-104,41,33,35,silk);
      oval(0,104,-109,40,9,35,gold);
    }
  });
  let pony;
  if(f) {
    pony=sculpt(head,hairMat,[0,164,-117],patch=>{
      for(let i=-2;i<=2;i++) patch(7,14,(u,v)=>{
        const a=tau*u,r=26*(1+.38*sin(v*PI*2))*(1-v**6);
        return [i*(13+12*sin(PI*v))+r*sin(a)+16*sin(v*6),-v*(375-13*i*i)+39*sin(PI*v*2),-r*cos(a)-58*sin(PI*v)-74*v];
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
