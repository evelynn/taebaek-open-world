// Source coordinates in metres, +Z forward. Match existing material IDs,
// paint, baked occlusion and instanced wheel transforms.
import { THREE, Geo, TAU } from './core.js';

function fittings(){
  const g=new Geo({position:3,normal:3,aPt:1,aAo:1});
  g.part=(id,light=1)=>{g.cur.aPt=[id];g.cur.aAo=[light];return g;};
  return g;
}

// Attach once, before allocating the renderer's per-instance attributes.
export function joinParts(model,trim){
  const offset=model.attributes.position.count;
  const geo=new THREE.BufferGeometry();
  for(const name of ['position','normal','aPt','aAo']){
    const a=model.attributes[name],b=trim.attributes[name];
    const data=new a.array.constructor(a.array.length+b.array.length);
    data.set(a.array);
    if(a.normalized){
      for(let i=0;i<b.count;i++)data[a.count+i]=Math.round(255*b.getX(i));
    }else data.set(b.array,a.array.length);
    geo.setAttribute(name,new THREE.BufferAttribute(data,a.itemSize,a.normalized));
  }
  const Index=offset+trim.attributes.position.count>65535?Uint32Array:Uint16Array;
  const index=new Index(model.index.count+trim.index.count);
  index.set(model.index.array);
  for(let i=0;i<trim.index.count;i++)index[model.index.count+i]=offset+trim.index.array[i];
  geo.setIndex(new THREE.BufferAttribute(index,1));
  geo.computeBoundingSphere();
  return geo;
}

// Half width, centre cap depth, lip radius and lip depth in wheel radii.
const wheels={
  sedan:[.338,.234,.705,.308],compact:[.325,.238,.675,.295],
  suv:[.335,.252,.670,.305],city:[.299,.277,.664,.277],
  steel:[.301,.238,.624,.273],bus:[.288,.313,.605,.228]
};
export function hubKit(k){
  const [,x,r,lip]=wheels[k],g=fittings();
  function ring(id,depth,radius,size,steps=64){
    const line=[];
    for(let i=0;i<=steps;i++)line.push([depth,radius*Math.cos(i*TAU/steps),radius*Math.sin(i*TAU/steps)]);
    g.part(id).path(line,line.map(()=>size),6);
  }
  ring(22,lip-.006,r-.011,.016);
  ring(21,lip,r,.009);
  const axle=(id,a,b,ra,rb)=>g.part(id).tube([a,0,0],[b,0,0],ra,rb,24,true);
  axle(22,x-.035,x+.009,.109,.100);
  axle(24,x+.008,x+.018,.082,.072);
  ring(21,x+.012,.089,.007,32);
  for(let i=0;i<3;i++){
    const theta=i*TAU/3;
    g.part(21).tube([x+.019,0,0],[x+.019,.061*Math.cos(theta),.061*Math.sin(theta)],.011,.004,6,true);
  }
  g.part(13).tube([lip-.044,r-.006,0],[lip-.022,r-.071,0],.012,.012,9,true);
  g.part(24).tube([lip-.025,r-.063,0],[lip-.017,r-.086,0],.016,.016,9,true);
  return g.build();
}

// Leave the four original drainage channels open. Offset the twin sipes
// across five strips, roll the shoulders and bevel the individual blocks.
export function treadPattern(){
  const g=fittings(),pitches=50,step=TAU/pitches;
  const rows=[[-.295,-.155],[-.126,-.061],[-.032,.032],[.061,.126],[.155,.295]];
  const corners=[[-1,-.70],[-.82,-1],[.82,-1],[1,-.70],[1,.70],[.82,1],[-.82,1],[-1,.70]];
  for(const [row,[x0,x1]] of rows.entries()){
    const mid=(x0+x1)*.5,span=(x1-x0)*.5,slope=mid<0?-.014:.014;
    for(let j=0;j<pitches*2;j++){
      const angle=step*(j*.5+row*.17);
      for(let layer=0;layer<3;layer++){
        const start=g.n,inset=[0,.001,.004][layer];
        g.part(20,[.38,.73,.99][layer]);
        for(const [u,v] of corners){
          const x=mid+(span-inset)*u,theta=angle+slope*u+(step*.215-inset)*v;
          const sy=Math.cos(theta),sz=Math.sin(theta);
          const shoulder=Math.max(0,Math.abs(x)-.216);
          const radius=[.989,1.004,1.010][layer]-shoulder*shoulder*5.1;
          const bevel=[3,.72,.06][layer];
          const nx=bevel*u+Math.sign(x)*shoulder*8,tangent=v*bevel;
          const inv=1/Math.hypot(nx,tangent,1);
          g.v([x,radius*sy,radius*sz],[nx*inv,(sy-sz*tangent)*inv,(sz+sy*tangent)*inv]);
        }
        if(layer)for(let k=0;k<8;k++){
          const a=start+k,b=start+(k+1)%8;
          g.i.push(a-8,a,b,b,b-8,a-8);
        }
        if(layer===2)for(let k=1;k<7;k++)g.i.push(start,start+k+1,start+k);
      }
    }
  }
  for(const [r,x] of [[.833,.333],[.862,.335],[.898,.330]]){
    const P=[];
    for(let j=0;j<=96;j++)P.push([x,r*Math.cos(j*TAU/96),r*Math.sin(j*TAU/96)]);
    g.part(20).path(P,P.map(()=>.006),5);
  }
  return g.build();
}

export class CloseTyres extends THREE.InstancedMesh {
  constructor(material){
    super(treadPattern(),material,16);
    this.frustumCulled=false;
    this.receiveShadow=true;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.name='close-tyres';
    this.count=0;
    this.visible=false;
    this.distance=new Float32Array(16);
    this.local=new THREE.Matrix4();
    this.probe=new THREE.Sphere();
  }
  put(matrix,k,cp,fr,small,body,side){
    const e=matrix.elements;
    const d=(cp.x-e[12])**2+(cp.y-e[13])**2+(cp.z-e[14])**2;
    if(d>7.5**2)return;
    // Only the chassis can hide a tread. The steering angle of an isolated
    // wheel cannot tell us which side of the vehicle faces the camera.
    if(body){
      const b=body.elements;
      const across=b[0]*(cp.x-b[12])+b[1]*(cp.y-b[13])+b[2]*(cp.z-b[14]);
      if(across*side<-.36*Math.sqrt(d))return;
    }
    this.probe.center.setFromMatrixPosition(matrix);
    this.probe.radius=.54;
    if(!fr.intersectsSphere(this.probe))return;
    let slot=this.count;
    if(slot>=(small?6:16)){
      slot=0;
      for(let i=1;i<this.count;i++)if(this.distance[i]>this.distance[slot])slot=i;
      if(this.distance[slot]<=d)return;
    }else this.count++;
    this.distance[slot]=d;
    const m=this.local.copy(matrix),width=wheels[k][0]/.338;
    for(let j=0;j<3;j++)m.elements[j]*=width;
    this.setMatrixAt(slot,m);
  }
}

// Sampled belt lines every 30 cm. Pull coordinates follow each handle face.
const fit={
  sedan:{plate:[2.460,2.445],sill:.889,belt:[.887,.888,.883,.875,.870,.864,.858,.847],
    pulls:[[.940,.842,-1.005],[.936,.825,-.125]]},
  compact:{plate:[2.366,2.337],sill:.873,belt:[.869,.873,.866,.860,.855,.850,.842,.830],
    pulls:[[.921,.851,-.990],[.920,.831,-.120]]},
  suv:{plate:[2.412,2.401],sill:.894,belt:[.916,.915,.912,.906,.900,.895,.889,.883,.873],
    pulls:[[.966,.936,-1.020],[.962,.916,-.125]]},
  city:{plate:[1.809,1.797],sill:.767,belt:[.743,.758,.759,.759,.758,.756,.755,.752,.744],
    pulls:[[.816,.850,-.90],[.816,.845,.020]]},
  van:{plate:[2.588,2.578],sill:.959,belt:[.954,.956,.955,.954,.953,.952,.950,.947,.943,.936],
    pulls:[[1.012,.945,.32],[1.011,.945,.655]]},
  truck:{plate:[2.596,2.577],pulls:[[.885,.995,1.317]]},
  bus:{plate:[5.444,5.445],pulls:[]}
};
export function bodyKit(k,T){
  const g=fittings(),spec=fit[k];
  for(const s of [1,-1]){
    const z=s*spec.plate[+(s<0)],y=T.py[+(s<0)];
    const w=k==='compact'?.256:.261;
    for(const t of [-1,1]){
      g.part(2).box(0,y+t*.059,z,w+.011,.005,.007);
      g.part(16).box(0,y+t*.061,z+s*.007,w+.007,.0018,.0018);
      g.part(2).box(t*(w+.005),y,z,.006,.056,.007);
      g.part(16).tube([t*(w-.017),y,z],[t*(w-.017),y,z+s*.005],.008,.006,8,true);
    }
    if(s<0 && k!=='bus'){
      g.part(2).box(0,y+.071,z+.008,.037,.012,.025);
      g.part(10).tube([0,y+.071,z-.015],[0,y+.071,z-.020],.011,.008,12,true);
    }
    if(spec.belt){
      const points=spec.belt.map((a,i)=>[s*(a+.003),T.belt-.02,i*.3-1.5]);
      for(const [id,r,dy] of [[2,.015,0],[16,.007,.009]]){
        const edge=points.map(([x,y,z])=>[x+(id===16?.011*s:0),y+dy,z]);
        g.part(id).path(edge,edge.map((_,i)=>i===0||i===edge.length-1?r*.34:r),8);
      }
      const z0=T.wbz[1]+T.wr+.105,z1=T.wbz[0]-T.wr-.105;
      const mid=(z0+z1)/2,h=(z1-z0)/2,foot=k==='suv'||k==='van';
      g.part(2).box(s*spec.sill,.289,mid,foot?.044:.018,.026,h);
      g.part(19).box(s*(spec.sill+(foot?.043:.018)),.298,mid,.004,.008,h-.043);
      if(foot)for(let j=0;j<13;j++)g.part(19).box(s*(spec.sill+.027),.316,mid+h*(j-6)/7,.015,.003,.009);
    }
    for(const [x,py,pz] of spec.pulls){
      const a=k==='truck'||k==='city'?.075:.089;
      const strip=[[-.009,-a],[0,-a+.014],[.004,-a*.55],[.004,a*.55],[0,a-.014],[-.009,a]];
      g.part(19).path(strip.map(([dx,dz])=>[s*(x+dx),py,pz+dz]),[.004,.008,.009,.009,.008,.004],8);
      g.part(13).tube([s*x,py,pz+a*.62],[s*(x+.014),py,pz+a*.62],.006,.005,8,true);
    }
    if(k==='truck'){
      for(let i=0;i<5;i++){
        const q=-2.29+i*.701;
        g.part(2).box(s*.87,.856,q,.014,.033,.09);
        for(const a of [-.054,0,.054])g.part(19).tube([s*.889,.856,q+a-.024],[s*.889,.856,q+a+.024],.016,.016,10,true);
        g.part(16).tube([s*.889,.856,q-.094],[s*.889,.856,q+.094],.008,.008,8,true);
      }
      g.part(7).box(s*.88,1.025,-2.44,.004,.022,.046);
    }
    if(k==='bus'){
      const x=s*1.245;
      for(const z of [-4.66,-3.94,-1.79,-1.1,1.36,3.56]){
        if(s<0 && z>3)continue;
        g.part(2).box(x,.805,z,.009,.028,.080);
        g.part(19).box(x+s*.01,.810,z,.005,.008,.063);
        g.part(9).box(x,.477,z,.008,.019,.049);
      }
      for(let i=0;i<9;i++)g.part(19).box(x,.661+i*.049,-4.52,.011,.008,.47);
    }
  }
  return g.build();
}
