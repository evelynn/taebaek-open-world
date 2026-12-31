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
import {readFileSync} from 'node:fs';
import {correctStreets} from '../js/mapCorrections.js';
import {localStreets} from '../js/localStreets.js';
import {correctBends} from '../js/bends.js';
const {prepareRoad,polyAt}=await import('../js/world.js');
const w=JSON.parse(readFileSync(new URL('../data/world.json',import.meta.url)));
correctStreets(w);
localStreets(w);
const before=structuredClone(w.roads);
correctBends(w);
const R=w.roads.filter(r=>!r.dk);
w.roads.forEach(prepareRoad);

test('road corrections retain every graph endpoint, ID and travel direction',()=>{
  assert.equal(R.length,2127);
  assert.equal(w.roads.length,before.length);
  w.roads.forEach((r,i)=>{
    for(const k of ['a','b','oneWay','n','c']) assert.equal(r[k],before[i][k]);
    assert.deepEqual(r.p[0],w.nodes[r.a]);
    assert.deepEqual(r.p.at(-1),w.nodes[r.b]);
    assert.ok(r.len>0 && r.s.every((d,j)=>!j||d>r.s[j-1]),String(i));
  });
});
test('through roads meet smoothly at selected junctions',()=>{
  for(const [i,j,n] of [[482,7,303],[7,803,304],[1031,51,45],[51,738,46],
    [32,498,193],[32,324,189],[334,134,182],[338,170,439],[193,1789,1573]]) {
    const dir=r=>{
      const sign=r.a===n?1:-1;
      return polyAt(r,sign>0?0:r.len).slice(2).map(x=>sign*x);
    };
    const a=dir(R[i]), b=dir(R[j]);
    assert.ok(a[0]*b[0]+a[1]*b[1]<-.99999,String(n));
  }
});
test('vehicle and kerb offsets have no lateral step at internal samples',()=>{
  for(const r of R) {
    for(const d of r.s.slice(1,-1)) {
      const a=polyAt(r,d-1e-6), b=polyAt(r,d+1e-6);
      assert.ok(Math.abs(Math.hypot(a[2],a[3])-1)<1e-6);
      assert.ok(Math.hypot(a[2]-b[2],a[3]-b[3])*(r.w+r.walk)<.003,String(r.i));
    }
  }
});
