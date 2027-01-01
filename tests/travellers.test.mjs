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

for(const fem of [false,true]){
  test('Three-view projection stays on the correct atlas panels through a jump '+fem,()=>{
    const body=model(fem), hero=traveller(body), anim=new Locomotion(body);
    const meshes=body.o.children.filter(o=>o.isSkinnedMesh);
    assert.equal(meshes[0].material.map,meshes[1].material.map);
    for(const mesh of meshes){
      const {uv,tailUV,viewMix,position}=mesh.geometry.attributes;
      assert.equal(tailUV.count,position.count);
      assert.equal(viewMix.count,position.count);
      let side=false,rear=false,front=false;
      for(let i=0;i<position.count;i++){
        assert.ok(uv.getY(i)>2/3&&uv.getY(i)<1);
        assert.ok(tailUV.getY(i)>1/3&&tailUV.getY(i)<2/3);
        assert.ok(tailUV.getW(i)>0&&tailUV.getW(i)<1/3);
        const s=viewMix.getX(i),b=viewMix.getY(i);
        assert.ok(s>=-1e-6&&b>=-1e-6&&s+b<=1.000001);
        front ||= s+b<.1; side ||= s>.9; rear ||= b>.9;
      }
      assert.ok(front && side && rear);
    }
    for(let j=0;j<30;j++){
      anim.play(1/30,{sp:4,air:j>4&&j<23,motion:{}},()=>0);
      body.o.updateMatrixWorld(true);
      const p=new T.Vector3();
      for(const mesh of meshes){
        const {position}=mesh.geometry.attributes;
        for(let i=0;i<position.count;i+=41){
          mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i));
          assert.ok(p.y>-.25&&p.y<2.05&&Math.abs(p.z)<1.5&&Math.abs(p.x)<1);
        }
      }
    }
    anim.dispose();hero.dispose();
  });
}

const {sampleAction}=await import('../js/traversal.js');
for(const fem of [false,true]) test('Wrist contact on the ledge in a rotated scene '+fem,()=>{
  const body=model(fem), anim=new Locomotion(body);
  body.o.scale.setScalar(body.k=fem?.96:1.015);
  body.o.position.set(123,15,39);
  body.o.rotation.y=.9;
  for(const kind of ['vault','climb']){
    const plan={kind,edge:1,end:kind==='vault'?2.15:1.63,rise:1.2,dy:kind==='vault'?0:1.2};
    for(const t of kind==='vault'?[.24,.29,.32]:[.28,.35,.42,.47]){
      const action=sampleAction(plan,t);
      anim.play(1/30,{sp:2,air:true,motion:{action}});
      for(const side of kind==='vault'?['r']:['l','r']){
        const at=body.o.worldToLocal(body.b[side+'ha'].getWorldPosition(new T.Vector3())).multiplyScalar(body.k);
        const error=Math.hypot(at.y-action.handY-.055,at.z-action.handZ);
        assert.ok(error<.065,kind+' '+t+' '+side+' '+error);
      }
    }
  }
});

for(const fem of [false,true]) test('Boots clear the coping before crossing, then contact the top '+fem,()=>{
  const body=model(fem), anim=new Locomotion(body);
  body.o.scale.setScalar(body.k=fem?.96:1.015);
  for(const kind of ['vault','climb']){
    const plan={kind,edge:1,end:kind==='vault'?2.29:1.63,rise:1.2,dy:kind==='vault'?0:1.2};
    let crossings=0;
    for(let i=1;i<=90;i++){
      const action=sampleAction(plan,i/100);
      anim.play(.01,{sp:2,air:true,motion:{action}});
      for(const side of ['l','r']){
        const pos=body.b[side+'ft'].getWorldPosition(new T.Vector3());
        if(Math.abs(pos.z-action.handZ)<.1){
          crossings++;
          assert.ok(pos.y-action.handY>.08,kind+' '+i+' '+side);
        }
        if(kind==='climb' && i===72 && side==='l'){
          assert.ok(Math.abs(pos.y-action.handY-.07)<.035);
          assert.ok(Math.abs(pos.z-action.handZ-.3)<.035);
        }
      }
    }
    assert.ok(crossings>=4);
  }
});
