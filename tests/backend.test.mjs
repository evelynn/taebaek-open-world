import test from 'node:test';
import assert from 'node:assert/strict';
import {preference,shouldTry} from '../js/backend.js';
import {mat4} from '../vendor/wgpu-matrix/wgpu-matrix-3.4.0.js';

test('renderer preference accepts explicit links and rejects invalid settings',()=>{
  assert.equal(preference('?renderer=webgpu','webgl'),'webgpu');
  assert.equal(preference('?renderer=webgl','auto'),'webgl');
  assert.equal(preference('?renderer=unknown','webgpu'),'webgpu');
  assert.equal(preference('','toString'),'webgl');
});
test('only explicit WebGPU selection can activate the experimental backend',()=>{
  assert.equal(shouldTry('webgpu',false,false,false),false);
  assert.equal(shouldTry('webgl',true,false,false),false);
  assert.equal(shouldTry('webgpu',true,true,true),true);
  assert.equal(shouldTry('auto',true,true,false),false);
  assert.equal(shouldTry('auto',true,false,true),false);
});
test('view projection inverse is written in place without changing the world camera',()=>{
  const matrix=mat4.translation([12,61,-95]),data=new Float32Array(64);
  data.set(matrix);
  mat4.inverse(matrix,data.subarray(16,32));
  assert.deepEqual(Array.from(data.subarray(0,16)),Array.from(matrix));
  assert.deepEqual(Array.from(mat4.multiply(matrix,data.subarray(16,32))),Array.from(mat4.identity()));
});
