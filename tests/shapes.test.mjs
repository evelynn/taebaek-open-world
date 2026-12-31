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

const T = await import('three');
const { traveller } = await import('../js/heroes.js');
const { Train } = await import('../js/vehicles.js');

for (const fem of [false, true]) test('traveller expressions return to rest (' + (fem ? 'f' : 'm') + ')', () => {
  const head = new T.Group(), neck = new T.Group();
  const body = {
    fem, b: {head, neck}, pal: [null, null, null, new T.Color(), new T.Color()],
    face: new T.Vector3(), gaze: new T.Vector2(), dist: 1, ph: 0, g: {},
    a: {walk: 0, run: 0, air: 0, sit: 0}
  };
  const hero = traveller(body);
  const expressions = head.children.find(m => m.geometry.attributes.position.usage === T.DynamicDrawUsage);
  const positions = expressions.geometry.attributes.position.array;
  const rest = positions.slice();
  for (const pose of [[1,0,0], [0,1,0], [0,0,1]]) {
    body.face.fromArray(pose);
    hero.update(.016);
    assert.ok(positions.every(Number.isFinite));
    assert.notDeepEqual(positions, rest);
  }
  body.face.set(0,0,0);
  body.gaze.set(.4,-.25);
  hero.update(.016);
  assert.notDeepEqual(positions, rest);
  body.gaze.set(0,0);
  hero.update(.016);
  assert.deepEqual(positions, rest);
  hero.dispose();
  assert.equal(head.children.length + neck.children.length, 0);
});

test('train bodies clear platforms, expose wheels and follow the rail in both directions', () => {
  const rail = {len: 2000, at: z => ({x:0, y:0, z, tx:0, tz:1})};
  const train = new Train(new T.Scene(), rail);
  assert.equal(train.cars.length, 5);
  for (const dir of [1, -1]) {
    train.dir = dir;
    train.update(.25);
    train.cars.forEach((car, i) => {
      assert.ok(car.visible);
      assert.ok(Math.abs(car.position.z - (train.d - dir * (i * train.L + 10))) < 1e-6);
      const [body, chassis] = car.children;
      body.geometry.computeBoundingBox();
      chassis.geometry.computeBoundingBox();
      const {min, max} = body.geometry.boundingBox;
      assert.ok(min.x >= -1.421 && max.x <= 1.421);
      assert.ok(min.z > -10 && max.z < 10);
      assert.ok(min.y > .7 && min.y < chassis.geometry.boundingBox.max.y);
      assert.ok(Math.abs(chassis.geometry.boundingBox.min.y) < 1e-5);
      if (i) assert.equal(body.geometry, train.cars[1].children[0].geometry);
    });
  }
  const [engine, coach] = train.cars.map(c => c.children[0].geometry);
  assert.ok(engine.boundingBox.max.y > coach.boundingBox.max.y);
  const noseAtRoof = geo => {
    const p = geo.attributes.position;
    let z = -Infinity;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 3) z = Math.max(z,p.getZ(i));
    return z;
  };
  assert.ok(noseAtRoof(coach) - noseAtRoof(engine) > .5);
});

test('only coupled train ends extend to the centre of the gap', () => {
  const train = new Train(new T.Scene(), {});
  const ends = train.cars.map(car => {
    const chassis = car.children[1].geometry;
    chassis.computeBoundingBox();
    const {min,max} = chassis.boundingBox;
    assert.ok(chassis.attributes.position.array.every(Number.isFinite));
    assert.ok(min.x >= -1.43 && max.x <= 1.43);
    return [-min.z,max.z];
  });
  assert.ok(ends[0][1] < 10 && ends.at(-1)[0] < 10);
  for (let i=1;i<ends.length;i++) {
    const overlap = ends[i-1][0] + ends[i][1] - train.L;
    assert.ok(overlap >= 0 && overlap < .04);
  }
  assert.equal(train.cars[1].children[1].geometry,train.cars[3].children[1].geometry);
});

test('taxi sign and emergency light shells fit the roof and have closed ends', async () => {
  const { Fleet } = await import('../js/cars.js');
  const scene = new T.Scene();
  const parts = Fleet.prototype.extra.call({scene}, 'sedan', {}, 1);
  for (const key of ['taxi','red','blue']) {
    const geom = parts[key].geometry;
    const p = geom.attributes.position;
    assert.ok(p.array.every(Number.isFinite));
    geom.computeBoundingBox();
    const {min,max} = geom.boundingBox;
    assert.ok(min.y>1.4 && max.y<1.61 && min.x>-.56 && max.x<.56);
    const edges=new Map(), vertex=i=>[p.getX(i),p.getY(i),p.getZ(i)].join(',');
    for (let i=0; i<geom.index.count; i+=3) {
      const tri = [0,1,2].map(j=>vertex(geom.index.getX(i+j)));
      for (let j=0;j<3;j++) {
        const edge=[tri[j],tri[(j+1)%3]].sort().join('|');
        edges.set(edge,(edges.get(edge)||0)+1);
      }
    }
    assert.ok(edges.size>0 && [...edges.values()].every(n=>n===2));
  }
});

test('software render limits preserve temporal AA and leave GPU presets alone', async () => {
  const { Render, PRESETS } = await import('../js/render.js');
  Object.assign(globalThis, {innerWidth:800, innerHeight:450, devicePixelRatio:1});
  try {
    for (const software of [true,false]) for (const name of ['low','mid','high','mobile']) {
      const q={...PRESETS[name]};
      // Match an already allocated viewport, avoiding a real GL context here.
      const uniforms={uFx:{},uRays:{},uSh:{}};
      const state={software,rt:{},viewportQ:q,vw:800,vh:450,pr:1,final:{uniforms}};
      Render.prototype.setQuality.call(state,q);
      if(!software || name==='mobile') assert.deepEqual(q,PRESETS[name]);
      else {
        assert.equal(q.pixels,800000);
        assert.equal(q.msaa,0);
        assert.equal(q.mir,0);
        assert.equal(q.taa,PRESETS[name].taa);
        assert.equal(q.bloom,PRESETS[name].bloom);
      }
    }
  } finally {
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
    delete globalThis.devicePixelRatio;
  }
});
