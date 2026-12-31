import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

registerHooks({ resolve(id, context, next) {
  if (id==='three') id=new URL('../vendor/three/build/three.module.js',import.meta.url).href;
  if (id.startsWith('three/addons/')) id=new URL('../vendor/three/examples/jsm/'+id.slice(13),import.meta.url).href;
  return next(id,context);
}});
globalThis.self=globalThis;
globalThis.document={createElement:()=>({})};
const T=await import('three');
T.TextureLoader.prototype.load=()=>new T.Texture();
const { traveller }=await import('../js/traveller.js');
const { Locomotion }=await import('../js/locomotion.js');
const { PAR }=await import('../js/people_gait.js');
const data=JSON.parse(readFileSync(new URL('../data/people.json',import.meta.url)));
function model(fem) {
  const bones=data.o[fem?'f2':'m9'].bones, o=new T.Group(), b={}, pos={};
  const list=bones.map(([name,...p])=>{pos[name]=p;return b[name]=new T.Bone();});
  for (const [name,...p] of bones) {
    const parent=PAR[name];
    b[name].position.fromArray(p);
    if(parent) b[name].position.sub(new T.Vector3(...pos[parent]));
    (b[parent]||o).add(b[name]);
  }
  o.updateMatrixWorld();
  const sk=new T.Skeleton(list);
  return {bones,o,b,pos,sk,fem,face:new T.Vector3(),ph:0,k:1,hy:pos.hips[1],g:{ft:{}},a:{walk:0,run:0,air:0,wave:0}};
}

for(const fem of [false,true]) {
  test('All traveller vertices are bound to their rig and react to wardrobe changes '+fem,()=>{
    const body=model(fem), hero=traveller(body);
    const meshes=body.o.children.filter(c=>c.isSkinnedMesh);
    assert.equal(meshes.length,2);
    for(const m of meshes) {
      const a=m.geometry.attributes;
      for(const attr of Object.values(a)) assert.ok(attr.array.every(Number.isFinite));
      for(let i=0;i<a.position.count;i++) {
        assert.ok(a.skinIndex.getX(i)<body.bones.length && a.skinIndex.getY(i)<body.bones.length);
        assert.ok(Math.abs(1-a.skinWeight.getX(i)-a.skinWeight.getY(i))<1e-6);
      }
    }
    const attr=meshes[1].geometry.attributes.color, old=attr.array.slice();
    hero.style('#345567','#885446');
    assert.ok(attr.array.some((x,i)=>x!==old[i]));
    const attrP=meshes[1].geometry.attributes.position, rest=attrP.array.slice();
    body.face.set(1,.3,.6);
    hero.update();
    assert.ok(attrP.array.some((x,i)=>x!==rest[i]));
    body.face.setScalar(0);
    hero.update();
    assert.deepEqual(attrP.array,rest);
    hero.dispose();
    assert.ok(!body.o.children.some(c=>c.isSkinnedMesh));
  });
  test('Walk, run, land and idle blend with alternating footprints '+fem,()=>{
    const body=model(fem), anim=new Locomotion(body), contacts=[];
    let prev=body.b.lth.quaternion.clone();
    for(let i=0;i<440;i++){
      const air=i>=200&&i<234;
      anim.play(1/60,{sp:i<100?1.48:i<340?4.4:0,air,motion:{grade:0,compression:i===235?.2:0}},()=>0);
      const {b,g}=body;
      assert.ok(Number.isFinite(b.hips.position.y));
      assert.ok(prev.angleTo(b.lth.quaternion)<.55);
      prev.copy(b.lth.quaternion);
      if(g.contact) {
        assert.ok(!air);
        const f=g.ft[g.support>0?'l':'r'];
        assert.ok(Number.isFinite(f.x+f.y+f.z));
        if(i<200) contacts.push(g.support);
      }
    }
    assert.ok(contacts.length>=6);
    assert.ok(contacts.every((v,i)=>!i||v!==contacts[i-1]));
    assert.ok(body.a.walk<1e-5);
    anim.dispose();
    assert.equal(anim.mixer.stats.actions.inUse,0);
  });
}
