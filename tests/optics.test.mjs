import test from 'node:test';
import assert from 'node:assert/strict';
import { WetLens } from '../js/optics.js';

test('film accumulation is independent of frame rate and dries after rain',()=>{
  const run=fps=>{
    const lens=new WetLens();
    for(let i=0;i<fps*3;i++) lens.update(1/fps,1);
    return lens;
  };
  const a=run(30), b=run(144);
  assert.ok(a.amount>.8 && a.amount<1);
  assert.ok(Math.abs(a.amount-b.amount)<1e-10);
  assert.ok(a.update(.1,0)>0);
  for(let i=0;i<600;i++)a.update(1/30,0);
  assert.equal(a.amount,0);
});

test('wipe stays clear during rain and the preference disables residual wetness',()=>{
  const lens=new WetLens();
  lens.update(5,1);
  lens.wipe();
  assert.equal(lens.update(2,1),0);
  assert.ok(lens.update(.6,1)>0);
  assert.equal(lens.update(.1,1,false),0);
  assert.equal(lens.update(.1,0),0);
});
