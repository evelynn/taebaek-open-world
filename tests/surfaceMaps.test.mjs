import test from 'node:test';
import assert from 'node:assert/strict';
import {packSheet,halfMap} from '../js/surfaceMaps.js';

test('surface sheet preserves the four linear planes in texel order',()=>{
  const src=new Uint8Array(4*4*4);
  for(let i=0;i<16;i++)src[i*4]=i;
  assert.deepEqual([...packSheet(src,2)],[0,2,8,10,1,3,9,11,4,6,12,14,5,7,13,15]);
});

test('distant surface mips average slopes, colour and cavity independently',()=>{
  const data=new Uint8Array(16*4);
  for(let i=0;i<16;i++)data.set([i%2?0:255,128,Math.floor(i/4)*40,i<8?42:242],4*i);
  const half=halfMap(data,4);
  assert.deepEqual([...half],[128,128,20,42,128,128,20,42,128,128,100,242,128,128,100,242]);
  assert.deepEqual([...halfMap(half,2)],[128,128,60,142]);
});
