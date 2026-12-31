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
const {Geo}=await import('../js/core.js');
const {lampHead,transformer,signalHead}=await import('../js/streetHardware.js');

test('street hardware fits the existing fixed instance batches',()=>{
  const body=new Geo(), lens=new Geo(), signal=new Geo();
  lampHead(body,lens);
  signalHead(signal);
  for(const [g,limit] of [[body,160],[lens,32],[signal,300],[transformer(),440]]) {
    assert.ok(g.i.length>0 && g.i.length<=3*limit);
    assert.ok(g.i.every(i=>i>=0 && i<g.n));
    assert.ok(g.d.position.every(Number.isFinite));
    assert.ok(g.d.normal.every(Number.isFinite));
  }
  assert.ok(Math.abs(Math.max(...lens.d.position.filter((v,i)=>i%3===1))-8.863)<1e-6);
});
