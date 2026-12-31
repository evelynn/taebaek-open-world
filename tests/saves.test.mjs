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
const { Game } = await import('../js/game.js');
const { W } = await import('../js/world.js');
Object.assign(W, {x0:-100,z0:-100,x1:100,z1:100,g:200,nx:2,nz:2,H:new Float32Array(4),
  ponds:[], cellOf:()=>[], near:()=>{}});
const save = {m:50000, x:0, z:0, s:['station'], l:[0,19]};
const noop = () => {};
function fixture() {
  return Object.assign(Object.create(Game.prototype), {
    transit:{}, story:{restore:noop,S:{cars:[]}}, cop:[], stamps:new Set(), lampGot:new Set(),
    pl:{tp:noop,b:{o:{}}}, snapCam:noop, next:noop, style:noop, changeAvatar:noop,
    sky:{}, set:{}, au:{}, mode:'title'
  });
}

test('legacy saves at zero and JSON / code round trips', () => {
  const g=fixture();
  assert.equal(g.valid(save), true);
  assert.deepEqual(g.uncode(g.code(save)),save);
  assert.deepEqual(g.uncode(JSON.stringify(save)),save);
  assert.equal(g.uncode('TAEBAEK2.broken'),null);
});
test('restore actual sedan with legacy or empty tank', () => {
  for (const [f,expected] of [[undefined,.5],[null,.5],[0,0],[.25,.25],[3,1],[-1,0]]) {
    const g=fixture(), d={...save,car:{t:'sedan',f}};
    assert.equal(g.valid(d),true);
    g.apply(d);
    assert.equal(g.car.fuel,expected);
  }
});
test('reject broken snapshots before changing progress', () => {
  const g=fixture();
  for (const patch of [{x:97},{z:NaN},{l:[20]},{s:[{}]},{st:{cars:[{t:'unknown'}]}},
    {car:{t:'constructor'}},{st:{biz:[]}}, {set:{mus:'bad'}},{se:'bad'},{yaw:Infinity},
    {st:{n:{trip:{}}}}, {car:{t:'suv',own:1}}, {lk:{hair:{}}}]) {
    assert.equal(g.valid({...save,...patch}),false,JSON.stringify(patch));
  }
});
test('allow owned cars, collected items and cosmetics together', () => {
  const g=fixture(), d={...save,v:2,avatar:'f',se:'winter',w:'snow',lk:{top:'#fff000'},
    st:{cars:[{t:'suv',e:1,g:2}],shots:{pond:1}},car:{t:'suv',own:0,f:0}};
  assert.deepEqual(g.uncode(g.code(d)),d);
});

test('walkers load clear of an obstruction while clear positions stay put', () => {
  for (const blocked of [false,true]) {
    const g=fixture();
    g.pl.tp = (x,z) => Object.assign(g.pl,{x,z,y:0});
    g.traffic={near:()=>[]};
    g.access={safe:()=>[4,6,0]};
    W.near = (grid,x,z,visit) => { if(blocked) visit({x,z,r:.4}); };
    g.apply(save);
    assert.deepEqual([g.pl.x,g.pl.z],blocked ? [4,6] : [0,0]);
  }
});

test('soles follow side slopes but reject a sharp kerb', async () => {
  const {Gait}=await import('../js/people_gait.js');
  const pose={ft:{},b:{k:1,o:{position:{y:0}}},gy:(x,z)=>.1*x+.2*z};
  const f=Gait.prototype.plant.call(pose,'l',0,0,0,true);
  assert.ok(Math.abs(Math.tan(f.bank)-.1)<1e-6);
  assert.ok(Math.abs(Math.tan(f.sl)-.2)<1e-6);
  pose.gy=x=>x>0?.15:0;
  assert.equal(Gait.prototype.plant.call(pose,'l',0,0,0,true).bank,0);
});
test('tyre traces stay bounded and do not join jumps or car changes', () => {
  const g=fixture();
  g.scene={add:noop};
  g.skid=g.skids();
  g.car={y:0};
  for(let i=0;i<2000;i++) g.skidMark(0,0,i*.5,0,1,-.32);
  assert.equal(g.skid.g.drawRange.count,6*g.skid.n);
  const before=g.skid.i;
  g.skidMark(0,0,0,0,1,-.32);
  g.car={y:0};
  g.skidMark(0,0,.5,0,1,-.32);
  assert.equal(g.skid.i,before);
});
