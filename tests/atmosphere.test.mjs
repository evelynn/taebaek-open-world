import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Same Three.js modules as the browser import map. No GPU required.
registerHooks({ resolve(id, context, next) {
  if (id === 'three') id = new URL('../vendor/three/build/three.module.js', import.meta.url).href;
  if (id.startsWith('three/addons/')) id = new URL('../vendor/three/examples/jsm/' + id.slice(13), import.meta.url).href;
  return next(id, context);
}});
globalThis.self = globalThis;
globalThis.document = {createElement: () => ({})};

const { Precipitation, weatherBudget } = await import('../js/weatherParticles.js');
const { scatteringRow } = await import('../js/sky.js');
const { Air } = await import('../js/air.js');
const { Vector3, InstancedBufferAttribute } = await import('three');

test('rain and snow draw only a stable prefix of one GPU buffer', () => {
  const p=new Precipitation(), seeds=p.geometry.attributes.o;
  for(const [rain,snowfall,limit,count] of [
    [0,0,7000,0], [.02,0,3200,0], [.25,0,3200,800],
    [.25,.5,4200,2100], [0,1,5400,5400], [1,0,7000,7000], [0,0,3200,0]
  ]) {
    p.update({rain,snowfall},limit);
    assert.equal(p.visible,count>0);
    assert.equal(p.geometry.instanceCount,count);
    assert.equal(seeds,p.geometry.attributes.o);
    assert.equal(seeds.version,0);
    assert.ok(count<=seeds.count);
    if(count) assert.equal(p.material.uniforms.uFlake.value,+(snowfall>rain));
  }
});

test('cloud and particle ceilings scale with the active graphics preset', () => {
  const budgets=[{pixels:500000},{bloom:false},{bloom:true},{bloom:true,ao:true}].map(weatherBudget);
  assert.deepEqual(budgets.map(b=>b.cloud),[22,26,34,44]);
  assert.deepEqual(budgets.map(b=>b.drops),[4608,6656,10240,16384]);
  assert.ok(budgets.every(b=>b.leaves<=672 && b.stacks<=26));
});

test('smoke selects nearest active stacks, drops distant instances and clears on travel', () => {
  const smoke={
    src:[250,21,43,1,260,11].map(x=>[x,5,0,.5]),
    nearest:[], dist2:new Float64Array(3), smokeAt:new Vector3(),
    sA:new InstancedBufferAttribute(new Float32Array(12),4,false,10),
    K:10, smoke:{geometry:{}}
  };
  const refresh=x=>Air.prototype.refreshSmoke.call(smoke,new Vector3(x,0,0),3);
  refresh(0);
  assert.deepEqual([0,1,2].map(i=>smoke.sA.getX(i)),[1,11,21]);
  assert.equal(smoke.smoke.geometry.instanceCount,30);
  refresh(510);
  assert.equal(smoke.smoke.geometry.instanceCount,10);
  refresh(1000);
  assert.equal(smoke.smoke.geometry.instanceCount,0);
});

test('sky table keeps its solar symmetry, including the wrap at azimuth zero', () => {
  const a=new Float64Array(192), b=new Float64Array(192);
  for(const h of [0,.25,1]) {
    scatteringRow(h,{x:.8,y:.6,z:0},4.5e-6,a);
    scatteringRow(h,{x:0,y:.6,z:.8},4.5e-6,b);
    assert.ok(a.some(x=>x>0));
    for(let i=0;i<64;i++) for(let k=0;k<3;k++) {
      const v=a[3*i+k];
      assert.ok(Number.isFinite(v) && v>=0);
      assert.equal(v,a[3*((64-i)%64)+k]);
      assert.equal(v,b[3*((16+i)%64)+k]);
    }
  }
});

test('off-grid sun positions keep the table finite at dusk and after sunset', () => {
  const a=new Float64Array(192);
  for(const y of [-.16,-.03,0,.03]) for(const h of [0,.001,.3,1]) {
    scatteringRow(h,new Vector3(-1,y,.018).normalize(),7e-6,a.fill(NaN));
    assert.ok(a.every(x=>Number.isFinite(x) && x>=0));
  }
});

test('splash cells reuse heights and disappear on dry, snowy or aerial views', async()=>{
  const {RainImpacts}=await import('../js/weatherParticles.js');
  const spray=new RainImpacts(), p=new Vector3(.5,2,.3);
  let queries=0;
  const ground=()=>{queries++;return 0;};
  const rain={rain:1,snowfall:0};
  spray.update(p,rain,3200,ground);
  assert.equal(spray.geometry.instanceCount,968);
  queries=0;
  spray.update(p,rain,3200,ground);
  assert.equal(queries,1);
  p.x+=.94;
  spray.update(p,rain,3200,ground);
  assert.equal(queries,13);
  spray.update(p,rain,7000,ground);
  assert.equal(spray.geometry.instanceCount,2312);
  for(const w of [{rain:0,snowfall:0},{rain:.24,snowfall:1},rain]) {
    if(w===rain)p.y=15;
    spray.update(p,w,7000,ground);
    assert.equal(spray.visible,false);
    assert.equal(spray.geometry.instanceCount,0);
  }
});

test('all quality levels fit the fixed weather buffers including ripple instances',async()=>{
  const {RainImpacts}=await import('../js/weatherParticles.js');
  const p=new Precipitation(),hits=new RainImpacts(),cam=new Vector3(-4,1,5);
  const rain={rain:1,snowfall:0};
  for(const [drops,diameter] of [[4608,11],[6656,13],[10240,17],[16384,21],[4608,11]]){
    p.update(rain,drops);hits.update(cam,rain,drops,()=>0);
    assert.equal(p.geometry.instanceCount,drops);
    assert.equal(hits.geometry.instanceCount,8*diameter**2);
    const a=hits.geometry.attributes.hit;
    assert.ok(hits.geometry.instanceCount<=a.count*a.meshPerAttribute);
    assert.equal(a.meshPerAttribute,8);
    assert.equal(p.geometry.attributes.o.version,0);
  }
});

test('traffic spray follows both wheel positions, respects reverse gear, precipitation and caps',async()=>{
  const {WheelSpray}=await import('../js/wheelSpray.js');
  const {G}=await import('../js/core.js');
  const {Quaternion}=await import('three');
  const spray=new WheelSpray(),cam=new Vector3(0,1,0);
  const vehicle={x:0,y:0,z:0,gy:0,sp:16,yaw:0,id:.42,p:new Vector3(),q:new Quaternion(),
    T:{tr:1.6,wbz:[1.32,-1.4]}};
  const {hub,axis}=spray.geometry.attributes;
  spray.update([vehicle],cam);
  assert.equal(spray.visible,false);
  G.uWet.value=1;
  spray.update([vehicle],cam);
  assert.equal(spray.geometry.instanceCount,224);
  assert.ok(Math.abs(hub.getZ(0)+1.4)<1e-5 && hub.getX(0)<0 && hub.getX(1)>0);
  spray.update([{...vehicle,fw:-10}],cam);
  assert.ok(hub.getZ(0)>1.3 && axis.getY(0)<0);
  spray.update(Array(30).fill(vehicle),cam,10);
  assert.equal(spray.geometry.instanceCount,1120);
  spray.update(Array(30).fill(vehicle),cam);
  assert.equal(spray.geometry.instanceCount,hub.count*hub.meshPerAttribute);
  spray.update([{...vehicle,parked:true},{...vehicle,sp:0},{...vehicle,x:50},{...vehicle,y:1}],cam);
  assert.equal(spray.geometry.instanceCount,0);
  G.uWet.value=0;
});

test('map uses the crossed road geometry and registered entrances, without a second projection',async()=>{
  const {MapUI}=await import('../js/map.js');
  const {W}=await import('../js/world.js');
  const paths=[],dots=[];
  const ctx={save(){},restore(){},setLineDash(){},beginPath(){},stroke(){},fill(){},
    moveTo(...p){paths.push(p)},lineTo(...p){paths.push(p)},arc(x,y){dots.push([x,y])}};
  Object.assign(W,{x0:0,z0:0,x1:100,z1:100,pits:[[88,87,0]],
    zebP:[[[2,8],[3,8],[4,8],[5,8],[6,8]]]});
  const map=new MapUI();
  map.landmarks(ctx,[{door:[9,7]},{retired:true,door:[2,2]}],[],false,3,[0,0,10,10]);
  assert.deepEqual(paths,[[map.X(2),map.Z(8)],[map.X(6),map.Z(8)]]);
  assert.deepEqual(dots,[[map.X(9),map.Z(7)]]);
});

test('a zoomed footprint routes to its registered entrance, without moving the road or POI',async()=>{
  const {MapUI}=await import('../js/map.js');
  const {W}=await import('../js/world.js');
  const b={p:[[0,0],[0,8],[10,8],[10,0]],door:[10.3,5],f:3,t:2,n:'검증 상가'};
  W.cellOf=()=>[b];W.poi=[];
  const map=new MapUI();
  assert.equal(map.entranceAt(4,4,.9),null);
  assert.equal(map.entranceAt(-3,4,4),null);
  const pin=map.entranceAt(4,4,4);
  assert.deepEqual(map.destination(pin),[10.3,5]);
  assert.ok(pin[1].includes('검증 상가')&&pin[1].includes('3층'));
  b.retired=true;
  assert.equal(map.entranceAt(4,4,4),null);
});

test('district cache follows panning and invalidates at zoom, resize and the edge of the margin',async()=>{
  const {MapUI}=await import('../js/map.js');
  const map=new MapUI(), frames=[];
  const ctx={canvas:{width:960,height:544},drawImage(_,x,z){frames.push([x,z])}};
  const prev=document.createElement;
  document.createElement=()=>({getContext:()=>({clearRect(){}})});
  try{
    let draws=0;
    map.detail=()=>draws++;
    for(let i=0;i<10;i++)map.district(ctx,100+i,3,5);
    assert.equal(draws,1);
    assert.equal(frames.at(-1)[0]-frames[0][0],-45);
    map.district(ctx,145,3,5);
    map.district(ctx,145,3,3);
    ctx.canvas.width=680;
    map.district(ctx,145,3,3);
    assert.equal(draws,4);
    ctx.canvas.width=4000;
    map.district(ctx,145,3,3);
    assert.equal(map.districtCache,null);
  }finally{document.createElement=prev;}
});
