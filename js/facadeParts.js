// Fittings follow the same wall planes and openings as the procedural glass.
import { THREE, G, Geo, std, col } from './core.js';
import { W, polyD } from './world.js';
import { panelled } from './namedPlaces.js';

function kit(){
  const g=new Geo({position:3,normal:3,color:3});
  g.finish=c=>{g.cur.color=col(c).toArray();return g;};
  return g;
}
const rubber='#252931',satin='#a4a9aa',shadow='#464b50',edge='#dbdcd7',steel='#747b82';

// Width and height are one unit. Depth stays in metres.
export function windowKit(){
  const g=kit();
  for(const s of [-1,1]){
    g.finish(shadow).box(s*.505,0,.016,.018,.506,.024);
    g.finish(satin).box(s*.506,0,.041,.012,.498,.008);
    g.finish(edge).box(s*.515,0,.050,.002,.498,.002);
    g.finish(rubber).box(s*.488,0,.032,.004,.495,.009);
    g.finish(shadow).box(0,s*.50,.017,.49,.015,.021);
    g.finish(satin).box(0,s*.50,.039,.49,.009,.006);
    g.finish(rubber).box(0,s*.483,.025,.489,.004,.009);
    // Drain slots and folded covers.
    g.finish(rubber).box(s*.35,-.496,.047,.027,.005,.003);
    g.finish(edge).box(s*.35,-.49,.051,.029,.002,.006);
    g.finish(steel).box(s*.503,.52,.059,.008,.03,.055);
    for(const y of [-.41,.41])
      g.finish(steel).tube([s*.505,y,.048],[s*.505,y,.052],.0035,.003,6,true);
  }
  // Two overlapping sliding sashes. Recess the inner rail behind the lip.
  g.finish(rubber).box(-.005,0,.019,.010,.482,.012);
  g.finish(satin).box(.004,0,.036,.006,.482,.012);
  g.finish(edge).box(.010,0,.049,.002,.482,.002);
  g.finish(steel).box(0,.522,.049,.516,.008,.062);
  g.finish(edge).box(0,.515,.109,.518,.014,.005);
  g.finish(shadow).box(0,.505,.102,.505,.004,.005);
  g.finish(satin).box(0,-.503,.063,.51,.005,.056);
  g.finish(steel).box(0,-.512,.119,.51,.012,.004);
  return g.build();
}

// Keep the silhouette of the projecting head and sill after the close kit drops out.
export function bayKit(){
  const g=kit();
  for(const s of [-1,1])g.finish(steel).box(s*.501,0,.027,.014,.51,.033);
  g.finish(shadow).box(0,.505,.048,.516,.023,.061);
  g.finish(satin).box(0,-.504,.057,.515,.019,.061);
  g.finish(steel).box(0,0,.026,.009,.50,.018);
  return g.build();
}

export function shopKit(){
  const g=kit();
  for(const s of [-1,1]){
    g.finish(rubber).box(s*.493,.5,.016,.008,.5,.02);
    g.finish(steel).box(s*.492,.5,.041,.006,.5,.016);
    g.finish(satin).box(s*.487,.5,.058,.0015,.494,.003);
    g.finish(shadow).box(s*.49,.05,.052,.01,.05,.01);
  }
  // Folded metal lintel, underside and drip edge, separate jamb returns.
  g.finish(shadow).box(0,.998,.205,.501,.015,.156);
  g.finish(steel).box(0,1.014,.202,.503,.012,.176);
  g.finish(satin).box(0,1.001,.382,.503,.024,.008);
  g.finish(edge).box(0,1.023,.391,.504,.003,.006);
  for(const s of [-1,1]){
    g.finish(steel).box(s*.497,.499,.102,.006,.493,.064);
    g.finish(edge).box(s*.493,.499,.167,.002,.492,.004);
    g.finish(shadow).box(s*.497,.057,.116,.008,.054,.061);
    g.finish(steel).box(s*.419,.959,.184,.005,.025,.144);
  }
  g.finish(shadow).box(0,1,.044,.5,.015,.055);
  g.finish(satin).box(0,.987,.101,.5,.004,.003);
  g.finish(steel).box(0,0,.032,.5,.009,.035);
  g.finish(edge).box(0,.007,.069,.5,.002,.003);
  return g.build();
}

// Door dimensions stay in metres even when the storefront stretches.
export function doorKit(shop){
  const g=kit(),w=shop?.47:.55,h=shop?2.12:2.15;
  for(const s of [-1,1]){
    g.finish(rubber).box(s*w,h/2,.018,.033,h/2,.024);
    g.finish(steel).box(s*w,h/2,.046,.022,h/2,.009);
    g.finish(satin).box(s*(w-.018),h/2,.057,.004,h/2,.002);
    if(shop || s<0)for(const y of [.25,1.8]){
      g.finish(shadow).box(s*w,y,.064,.036,.06,.009);
      g.finish(satin).tube([s*w,y-.065,.077],[s*w,y+.065,.077],.012,.012,8,true);
    }
    if(shop){
      const x=s*.35;
      for(const y of [.79,1.37]){
        g.finish(shadow).tube([x,y,0],[x,y,.022],.034,.034,12,true);
        g.finish(satin).tube([x,y,.018],[x,y,.104],.014,.014,10,true);
      }
      g.finish(edge).tube([x,.743,.105],[x,1.417,.105],.017,.017,12,true);
      g.finish(steel).tube([x,.84,.105],[x,1.32,.105],.018,.018,12);
    }
  }
  g.finish(shadow).box(0,h,.024,w+.032,.029,.033);
  g.finish(satin).box(0,h+.017,.058,w+.032,.006,.003);
  g.finish(steel).box(0,.06,.022,w-.03,.054,.018);
  g.finish(edge).box(0,.013,.064,w+.03,.009,.068);
  for(const z of [.068,.094,.12])g.finish(shadow).box(0,.024,z,w-.025,.002,.004);
  if(shop){
    g.finish(shadow).box(-.27,h-.065,.042,.127,.028,.033);
    g.finish(steel).tube([-.22,h-.048,.072],[-.08,h-.018,.135],.011,.011,8,true);
    g.finish(satin).tube([-.08,h-.018,.135],[.107,h+.021,.062],.008,.008,8,true);
  }else{
    g.finish(steel).box(.418,1.02,.018,.042,.129,.022);
    g.finish(rubber).tube([.418,.97,.04],[.418,.97,.052],.022,.022,10,true);
    g.finish(satin).tube([.418,1.086,.039],[.418,1.086,.102],.017,.017,10,true);
    g.finish(edge).tube([.418,1.086,.102],[.278,1.086,.102],.014,.012,10,true);
    g.finish(steel).box(-.22,1.31,.026,.145,.024,.027);
  }
  return g.build();
}

export function apartmentWindows(length,floors,height,seed){
  const n=Math.max(1,Math.floor(length/4.1+.15)),pitch=height/floors,span=length/n,out=[];
  for(let i=0;i<n;i++){
    const end=length<17;
    if(end && (i!==Math.floor(n/2) || i%2===0 || floors>5))continue;
    const stair=length>17 && n>=5 && floors>=5 && (i+Math.floor(seed*9))%4===0;
    const w=end?.5:stair?.62:Math.min(1.72,span/2-.22);
    if(w<.2)continue;
    const low=stair?1.3:end?1.1:.98,high=stair?2.3:end?2.2:2.42;
    const scale=stair||end?1:pitch/2.8;
    for(let f=0;f<floors;f++)out.push({u:(i+.5)*span,w,y0:f*pitch+low*scale,y1:f*pitch+high*scale});
  }
  return out;
}

export function planFacade(b,openings,blocked){
  const out=[];
  if(!b.frs || !b.fn || b.extra || b.t>5 || b.st===9 || b.retired ||
    b.s==='gas0' || b.s==='mart' || b.s==='deck' || b.s==='stage' || !Number.isFinite(b.sd))return out;
  const H=b.hb||b.h,floors=b.tf||b.f;
  for(let i=0;i<b.p.length;i++){
    if(panelled(b,i))continue;
    const [x,z]=b.p[i],[ex,ez]=b.p[(i+1)%b.p.length],length=Math.hypot(ex-x,ez-z);
    if(length<1.4)continue;
    const nx=(z-ez)/length,nz=(ex-x)/length;
    function place(kind,u,dy,w,h,tk=1){
      const X=x+nz*u,Z=z-nx*u;
      if(u<.49*w || u+.49*w>length || dy+h*.5>H+.04 ||
         blocked(X+nx*.13,Z+nz*.13,b))return;
      out.push({kind,x:X,y:b.y+dy,z:Z,nx,nz,w,h,tk});
    }
    const front=b.streetDetail?b.ten?.some(e=>e.i===i):!!b.frs[i];
    // Preserve custom upper floors. The ground floor still uses tenant data.
    const windows=b.streetDetail?[]:b.t===3?apartmentWindows(length,floors,H,b.apartmentSeed??b.sd)
      :openings(b.t,b.sd,floors,front,length,H,true);
    for(const o of windows){
      if(o.door)place('home',o.u,0,1,1);
      else if(o.y1-o.y0>.45)place('window',o.u,(o.y0+o.y1)*.5,o.w*2,o.y1-o.y0);
    }
    if(b.t!==2 || !front)continue;
    for(const e of b.ten||[]){
      if(e.i!==i || !e.door || e.w<1.2)continue;
      const middle=length*.5+e.s,top=Math.min(2.77,b.g0-.78);
      if(top<2.2)continue;
      place('shop',middle,.07,e.w-.19,top-.07);
      if(Math.abs(e.door.offset)+.52<=e.w*.5)
        place('entry',middle+e.door.offset,0,1,1,e.t.tk??1);
    }
  }
  return out;
}
const blocked=(x,z,b)=>W.cellOf(W.bg,x,z).some(q=>q!==b && polyD(q.p,x,z)<.035);

export class FacadeParts {
  constructor(scene,openings){
    this.cache=new Map();
    this.openings=openings;
    this.seen=new Set();
    this.items=[];
    this.m=new THREE.Matrix4();
    this.sphere=new THREE.Sphere();
    this.meshes={};
    const mat=std({vertexColors:true,roughness:.42,metalness:.45},{key:'facadeHardware',snow:false,
      color:`float bareMetal=smoothstep(.04,.34,diffuseColor.g);
      roughnessFactor=mix(.79,.32-.13*uWet,bareMetal);
      metalnessFactor=.68*bareMetal;`});
    for(const [type,geo,cap] of [['bay',bayKit(),160],['window',windowKit(),144],['shop',shopKit(),42],
        ['home',doorKit(false),16],['entry',doorKit(true),28]]){
      const mesh=new THREE.InstancedMesh(geo,mat,cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name='close-'+type;
      mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.receiveShadow=true;
      scene.add(mesh);
      this.meshes[type]=mesh;
    }
  }
  update(cam,fr){
    const cp=cam.position,items=this.items,mesh=this.meshes;
    this.seen.clear();
    items.length=0;
    for(const k in mesh)mesh[k].count=0;
    W.near(W.bg,cp.x,cp.z,b=>{
      if(this.seen.has(b))return;
      this.seen.add(b);
      let plan=this.cache.get(b);
      if(!plan){
        plan=planFacade(b,this.openings,blocked);
        if(this.cache.size>=256)this.cache.delete(this.cache.keys().next().value);
        this.cache.set(b,plan);
      }
      for(const a of plan){
        const dx=cp.x-a.x,dz=cp.z-a.z;
        if(dx*a.nx+dz*a.nz<.02 || a.tk<Math.max(.12,G.uNight.value*.34))continue;
        const r2=dx*dx+dz*dz+(cp.y-a.y)**2;
        const nearby=r2<=(W.lowq?18*18:24*24);
        if(!nearby && (a.kind!=='window' || r2>(W.lowq?32*32:48*48)))continue;
        a.batch=nearby?a.kind:'bay';
        this.sphere.center.set(a.x,a.y,a.z);
        this.sphere.radius=Math.max(2.4,a.w*.55+a.h);
        if(fr.intersectsSphere(this.sphere)){a.dist=r2;items.push(a);}
      }
    });
    items.sort((a,b)=>a.dist-b.dist);
    for(const a of items){
      const batch=mesh[a.batch];
      if(batch.count>=batch.instanceMatrix.count*(W.lowq?.5:1))continue;
      const {x,y,z,nx,nz,w,h}=a;
      this.m.set(nz*w,0,nx,x, 0,h,0,y, -nx*w,0,nz,z, 0,0,0,1);
      batch.setMatrixAt(batch.count++,this.m);
    }
    for(const k in mesh){
      const batch=mesh[k];
      batch.visible=batch.count>0;
      if(batch.visible)batch.instanceMatrix.needsUpdate=true;
    }
  }
}
