import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

registerHooks({ resolve(id, context, next) {
  if (id === 'three') id = new URL('../vendor/three/build/three.module.js', import.meta.url).href;
  if (id.startsWith('three/addons/')) id = new URL('../vendor/three/examples/jsm/' + id.slice(13), import.meta.url).href;
  return next(id, context);
}});
globalThis.self = globalThis;
globalThis.document = {createElement: () => ({})};
const T=await import('three');
const { bodyKit,hubKit,joinParts,treadPattern,CloseTyres }=await import('../js/coachwork.js');
const { TYPES,decodeModel }=await import('../js/cars.js');
const models=JSON.parse(readFileSync(new URL('../data/cars.json',import.meta.url)));
const tri=g=>g.index.count/3;
function check(g){
  const p=g.attributes.position;
  for(const a of Object.values(g.attributes)){
    assert.equal(a.count,p.count);
    assert.ok(a.array.every(Number.isFinite));
  }
  assert.ok(g.index.array.every(i=>i<p.count));
}
test('close fittings preserve car data and double near geometry across all models',()=>{
  const tread=treadPattern();
  check(tread);
  for(const [k,t] of Object.entries(TYPES)){
    const m=models[k],wh=models['w_'+m.w];
    const base=decodeModel(m.lod[0]),wheel=decodeModel(wh[0]);
    const body=joinParts(base,bodyKit(k,{...t,belt:m.belt,wbz:m.wb,wr:m.wr})),rim=joinParts(wheel,hubKit(m.w));
    check(body);check(rim);
    const extra=(t.kind>1?2:0)*tri(decodeModel(wh[1]));
    const before=tri(base)+4*tri(wheel)+extra,after=tri(body)+4*(tri(rim)+tri(tread))+extra;
    console.log(k,before,after,(after/before).toFixed(2),tri(body)-tri(base));
    assert.ok(after>=2*before);
    assert.ok(body.attributes.aAo.normalized);
    assert.equal(body.attributes.aAo.getX(base.attributes.position.count),1);
    body.computeBoundingBox();base.computeBoundingBox();
    assert.ok(body.boundingBox.max.z<=base.boundingBox.max.z+.04&&body.boundingBox.min.z>=base.boundingBox.min.z-.04);
  }
});
test('tyre batch is bounded and rejects distant or invisible wheels',()=>{
  const batch=new CloseTyres(new T.MeshBasicMaterial()),cam=new T.Vector3(),m=new T.Matrix4();
  const fr={intersectsSphere:()=>true};
  batch.put(m.makeTranslation(8,0,0),'bus',cam,fr,true);
  batch.put(m.identity(),'city',cam,{intersectsSphere:()=>false},true);
  assert.equal(batch.count,0);
  for(let i=0;i<24;i++)batch.put(m.makeTranslation(6-i*.2,0,0),'suv',cam,fr,true);
  assert.equal(batch.count,6);
  assert.ok(batch.distance.slice(0,6).every(v=>v<=6));
  assert.equal(batch.castShadow,false);
});

test('chassis hides far-side treads but keeps both sides at a head-on angle',()=>{
  const batch=new CloseTyres(new T.MeshBasicMaterial()),body=new T.Matrix4();
  const fr={intersectsSphere:()=>true},m=new T.Matrix4();
  for(const camera of [new T.Vector3(4,1,0),new T.Vector3(0,1,4)]){
    batch.count=0;
    for(const side of [-1,1])batch.put(m.makeTranslation(side,0,0),'suv',camera,fr,true,body,side);
    assert.equal(batch.count,camera.x?1:2);
  }
});

const {windowKit,shopKit,doorKit,apartmentWindows,planFacade,FacadeParts}=await import('../js/facadeParts.js');
const { openings }=await import('../js/trim.js');
const { W }=await import('../js/world.js');
const building={i:9999,fn:[0,1],p:[[0,0],[9,0],[9,6],[0,6]],frs:[true,false,false,false],
  t:2,sd:.4,f:2,h:7.2,y:2,g0:3.9,ten:[{i:0,s:.5,w:5,door:{offset:.73},t:{tk:1}}]};
test('indexed window and door fittings have usable geometry',()=>{
  const fittings=[windowKit(),shopKit(),doorKit(false),doorKit(true)];
  for(const g of fittings)check(g);
  console.log('window, storefront, home, shop door',fittings.map(tri));
  const barredWindow=(4+9+3+6)*12;
  assert.ok(tri(fittings[0])>=barredWindow);
});
test('tenant offsets, blocked walls and surveyed upper floors',()=>{
  const plan=planFacade(building,openings,()=>false);
  const door=plan.find(p=>p.kind==='entry');
  assert.deepEqual([door.x,door.y,door.z,door.nx,door.nz],[5.73,2,0,0,1]);
  assert.equal(plan.find(p=>p.kind==='shop').x,5);
  assert.equal(planFacade(building,openings,()=>true).length,0);
  assert.deepEqual(planFacade({...building,streetDetail:true},openings,()=>false).map(p=>p.kind),['shop','entry']);
  assert.equal(planFacade({...building,t:1},openings,()=>false).filter(p=>p.kind==='home').length,1);
});
test('apartment stair bays follow storey spacing and blank end walls',()=>{
  const a=apartmentWindows(21,8,22.4,.05);
  assert.equal(a.length,40);
  assert.equal(a.filter(w=>w.w===.62).length,16);
  assert.ok(Math.abs(a[1].y0-a[0].y0-2.8)<1e-6);
  assert.deepEqual(apartmentWindows(10,8,22.4,.05),[]);
  assert.deepEqual(apartmentWindows(16.8,3,8.4,.05),[]);
});
test('facade rendering deduplicates cells, respects facing, distance and frustum',t=>{
  const saved={near:W.near,cellOf:W.cellOf,lowq:W.lowq};
  t.after(()=>Object.assign(W,saved));
  W.near=(grid,x,z,cb)=>{cb(building);cb(building);};
  W.cellOf=()=>[];
  W.lowq=true;
  const scene=new T.Scene(),parts=new FacadeParts(scene,openings);
  function draw(z,visible=true){
    parts.update({position:new T.Vector3(5,3,z)},{intersectsSphere:()=>visible});
    return parts.meshes.entry.count;
  }
  assert.equal(draw(3),1);
  assert.equal(draw(-3),0);
  assert.equal(draw(19),0);
  W.lowq=false;
  assert.equal(draw(19),1);
  assert.equal(draw(3,false),0);
  assert.ok(scene.children.every(m=>!m.visible));
});
test('ribbon windows and warehouses leave storefronts and loading doors clear',()=>{
  assert.equal(openings(2,.61,3,true,16.2,10.5).length,0);
  const ribbon=openings(2,.61,3,true,16.2,10.5,true);
  assert.equal(ribbon.length,20);
  assert.ok(ribbon.every(p=>p.y0>3.9 && p.w<.61));
  const warehouse=openings(5,.1,1,true,23,6,true);
  assert.ok(warehouse.length && warehouse.every(p=>p.u!==11.5 && p.y0>3.9));
});

const {facadeProfile,snapShadow,GpuWorld}=await import('../js/webgpu.js');
const {SHADE}=await import('../js/core.js');
const {bayKit}=await import('../js/facadeParts.js');

test('commercial glass profiles track physical bays, including ribbon windows',()=>{
  for(const seed of [.07,.23,.61,.96])for(const length of [5.4,12.3,16.2,38.75]){
    const bits=facadeProfile(length,Math.fround(seed),3);
    const first=openings(2,seed,3,true,length,10.5,true).filter(p=>p.f===1);
    assert.equal(Math.fround(bits),bits);
    assert.equal(bits&127,3);
    assert.equal((bits>>8)&255,first.length);
    assert.ok(first.every(p=>Math.abs((bits>>16)/100-p.w)<=.00501));
  }
});
test('projecting trim has a lighter intermediate mesh and no duplicate close windows',t=>{
  const bay=bayKit(),shop=shopKit();
  check(bay);shop.computeBoundingBox();
  assert.ok(tri(bay)<tri(windowKit())/4);
  assert.ok(shop.boundingBox.max.z>.35 && shop.boundingBox.max.z<.41);
  const saved={near:W.near,cellOf:W.cellOf,lowq:W.lowq};
  t.after(()=>Object.assign(W,saved));
  W.lowq=true;W.near=(grid,x,z,cb)=>cb(building);W.cellOf=()=>[];
  const parts=new FacadeParts(new T.Scene(),openings);
  function count(z){
    parts.update({position:new T.Vector3(5,4,z)},{intersectsSphere:()=>true});
    return [parts.meshes.window.count,parts.meshes.bay.count];
  }
  const close=count(10),mid=count(24);
  assert.ok(close[0]>0 && close[1]===0);
  assert.deepEqual(mid,[0,close[0]]);
  assert.deepEqual(count(55),[0,0]);
});
test('subtexel camera motion does not move the shadow grid or quantize depth',()=>{
  for(const res of [1024,2048,3072]){
    const m=new T.Matrix4().makeTranslation(30.2/res,-20.1/res,.397);
    const a=snapShadow(m.elements,res);
    assert.equal(a[12],30*(1/res));
    assert.equal(a[13],-20*(1/res));
    assert.equal(a[14],.397);
  }
});
test('shadow-only leaf batches use their alpha masks, light bounds and triangle budget',t=>{
  const s=new T.Scene(),m=new T.MeshBasicMaterial({alphaTest:.4,map:new T.Texture()});
  const leaves=new T.InstancedMesh(new T.PlaneGeometry(1,1),m,3);
  leaves.name='tree3';leaves.userData.sh=true;leaves.visible=false;
  s.add(leaves);
  [2,6,42].forEach((x,i)=>leaves.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,0)));
  const prev=SHADE.set;
  t.after(()=>{SHADE.set=prev;});SHADE.set=[leaves];
  const ctx={app:{q:{pixels:true}},bounds:new T.Sphere(),treeModel:new T.Matrix4(),
    lightFrustum:{intersectsSphere:b=>b.center.x<5},frameList:[],data:new Float32Array(24),
    geometry:()=>({}),texture:t=>t};
  const project=()=>GpuWorld.prototype.treeShadows.call(ctx,s,{position:new T.Vector3()},0);
  assert.equal(project(),1);
  const batch=ctx.frameList[0];
  assert.ok(batch.leaf && batch.shadow);
  assert.equal(batch.map,m.map);
  assert.equal(batch.count,0);assert.equal(batch.casters,1);
  assert.equal(ctx.data[21],Math.fround(.4));
  leaves.geometry=new T.PlaneGeometry(1,1,140,140);
  assert.equal(project(),0);
});
