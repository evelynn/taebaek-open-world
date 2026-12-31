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

import { openAt, shopHours, trafficTarget } from '../js/hours.js';
test('shop hours, midnight, critical services and opening boundaries', () => {
  const food={type:'shop',kind:'food'};
  assert.equal(openAt(food,9.49),false);
  assert.equal(openAt(food,9.5),true);
  assert.equal(shopHours(food,22).next,'내일 09:30');
  assert.equal(shopHours(food,0).next,'오늘 09:30');
  for (const kind of ['heal','stay','car']) assert.ok(openAt({type:'shop',kind},3));
  assert.ok(openAt({type:'shop',kind:'goods',name:'GS25 황지점'},3));
  assert.ok(openAt({type:'market'},2));
});
test('rush hour interpolates and wraps at midnight', () => {
  assert.equal(trafficTarget(100,7.5),93);
  assert.equal(trafficTarget(100,8),100);
  assert.equal(trafficTarget(100,23.999),25);
  assert.equal(trafficTarget(100,24),25);
});

import { photoTrips } from '../js/photoTrips.js';
test('the three trips cover all 12 subjects, retaining existing progress', () => {
  const keys=photoTrips({}).flatMap(t=>t.keys);
  assert.equal(new Set(keys).size,12);
  const trips=photoTrips({market:1,station:1,train:1,unrelated:1});
  assert.equal(trips[0].count,2);
  assert.equal(trips[0].next,'pond');
  assert.equal(trips[2].next,'mungok');
  assert.ok(photoTrips(Object.fromEntries(keys.map(k=>[k,1]))).every(t=>!t.next));
});

test('every panorama can be reached manually and via the 24 hourly slots', () => {
  const js=readFileSync(new URL('../js/highland.js',import.meta.url),'utf8');
  const slots=JSON.parse(js.match(/const slots=(\[.*?\]);/)[1]);
  const views=Array.from(js.matchAll(/^  \['([^']+)',/gm), m=>m[1]);
  assert.equal(views.length,19);
  assert.equal(slots.length,24);
  assert.equal(new Set(slots).size,views.length);
  assert.ok(slots.every(i=>views[i]));
  assert.equal(views.at(-1),'태백산 능선');
});
