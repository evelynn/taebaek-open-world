import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeBytes } from '../js/geometryBytes.js';
import { phonePacer, pixelRatio } from '../js/mobile.js';
import { diagnostics } from '../js/diagnostics.js';

test('native and chunked decoders preserve model bytes across block boundaries', () => {
  const native = Uint8Array.fromBase64;
  try {
    for (const n of [0,1,2,3,49152,49153,100000]) {
      const bytes = Uint8Array.from({length:n},(_,i)=>i%251);
      const encoded = Buffer.from(bytes).toString('base64');
      for (const fn of [native,undefined]) {
        Uint8Array.fromBase64 = fn;
        assert.deepEqual(decodeBytes(encoded),bytes);
        if (n%2===0) assert.deepEqual(decodeBytes(encoded,Uint16Array),new Uint16Array(bytes.buffer));
      }
    }
  } finally { Uint8Array.fromBase64=native; }
});
test('mobile pacing respects the pixel budget, slows down and recovers', () => {
  const pace=phonePacer(), q={px:1.1,pixels:500000};
  let t=0;
  const step = ms => pace(t+=ms,q,(px,pixels)=>Object.assign(q,{px,pixels}));
  for(let i=0;i<125;i++) step(50);
  assert.ok(q.px<1.1 && q.pixels<500000);
  for(let i=0;i<2400;i++) step(1000/60);
  assert.equal(q.px,1.1);
  assert.ok(1080*1920*pixelRatio(q,1080,1920,3)**2<=500001);
});
test('diagnostics reuses one element and works when memory is unavailable', () => {
  const nodes=[];
  globalThis.document={createElement:()=>({style:{}}),body:{append:n=>nodes.push(n)},addEventListener:()=>{}};
  const panel=diagnostics({domElement:{width:640,height:360},info:{memory:{textures:5,geometries:9}}},0);
  assert.equal(panel.active,false);
  panel.ready();
  for(let i=0;i<500;i++){panel.show(true);panel.show(false);}
  panel.show(true);
  panel.frame(performance.now()+1200,'모바일');
  assert.equal(nodes.length,1);
  assert.match(nodes[0].textContent,/FPS.*모바일.*640×360/);
  assert.match(nodes[0].textContent,/텍스처 5.*지오메트리 9/);
});
test('import map and stylesheet references resolve to checked-in files', () => {
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const {imports}=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  for(const path of [...Object.values(imports), ...Array.from(html.matchAll(/(?:src|href)="(js\/[^"]+)"/g),m=>m[1])]) {
    if(!path.endsWith('/')) assert.ok(readFileSync(new URL('../'+path,import.meta.url)).length,path);
  }
});
