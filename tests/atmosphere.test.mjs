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
  assert.deepEqual(budgets.map(b=>b.drops),[3200,4200,5400,7000]);
  assert.ok(budgets.every(b=>b.leaves<=420 && b.stacks<=26));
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
  assert.equal(spray.geometry.instanceCount,605);
  queries=0;
  spray.update(p,rain,3200,ground);
  assert.equal(queries,1);
  p.x+=1.12;
  spray.update(p,rain,3200,ground);
  assert.equal(queries,13);
  spray.update(p,rain,7000,ground);
  assert.equal(spray.geometry.instanceCount,1445);
  for(const w of [{rain:0,snowfall:0},{rain:.24,snowfall:1},rain]) {
    if(w===rain)p.y=15;
    spray.update(p,w,7000,ground);
    assert.equal(spray.visible,false);
    assert.equal(spray.geometry.instanceCount,0);
  }
});
