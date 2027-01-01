import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(id,context,next){
  if(id==='three')id=new URL('../vendor/three/build/three.module.js',import.meta.url).href;
  if(id.startsWith('three/addons/'))id=new URL('../vendor/three/examples/jsm/'+id.slice(13),import.meta.url).href;
  return next(id,context);
}});
globalThis.self=globalThis;
globalThis.document={createElement:()=>({})};
await import('../js/game.js');
const {Player}=await import('../js/people.js');
const {W}=await import('../js/world.js');
const {G}=await import('../js/core.js');
const {planAction}=await import('../js/obstacles.js');
const {Vector3,Euler}=await import('three');
G.uSnow.value=0;
const fence={kind:'fence',x:0,z:.91,r:.42,h:1.2};
const car={x:0,y:0,z:3,yaw:0,T:{L:1,W:.85}};
const ledge=(y=1.35,end=3)=>({y,p:[[-2,.8],[2,.8],[2,end],[-2,end]]});
function setup(solids=[],platforms=[]){
  Object.assign(W,{x0:-100,z0:-100,x1:100,z1:100,g:200,nx:2,nz:2,H:new Float32Array(4),
    ponds:[],platforms,solids,cellOf:()=>[],near:(list,x,z,cb)=>{if(list===solids)solids.forEach(cb);}});
  const b={g:{},a:{},o:{position:new Vector3(),rotation:new Euler()},pose(){}};
  const p=Object.assign(Object.create(Player.prototype),{b,stam:1});
  p.tp(0,0,0);
  const events=[];
  const step=(input={},cars=[],dt=1/60)=>p.update(dt,{x:0,z:1,...input},0,cars,e=>events.push(e));
  return {step,p,events};
}
test('sprint gives greater apex and retains forward travel, one jump per press',()=>{
  for(const fps of [20,60,120])for(const run of [false,true]){
    const {p,step,events}=setup();
    for(let i=0;i<fps;i++)step({run},[],1/fps);
    const start=p.z;
    let apex=0,range=0;
    for(let i=0;i<1.5*fps;i++){
      step({run,jump:true},[],1/fps);
      apex=Math.max(apex,p.y);
      if(!p.ground)range=p.z-start;
    }
    assert.ok(run?apex>.98 && range>5:apex<.72 && apex>.67 && range<2.6);
    assert.equal(events.filter(e=>e==='jump').length,1);
    assert.equal(events.filter(e=>e==='land').length,1);
  }
});
for(const kind of ['vault','climb'])test(kind+' ends on a supported surface at 20/60/120 Hz',()=>{
  for(const fps of [20,60,120]){
    const {p,step,events}=kind==='climb'?setup([],[ledge()]):setup([fence]);
    step({jump:true},[],1/fps);
    assert.equal(p.action?.kind,kind);
    for(let i=0;i<2*fps && p.action;i++)step({jump:true},[],1/fps);
    assert.ok(!p.action && p.ground && p.z>1.2);
    assert.equal(p.y,kind==='climb'?1.35:0);
    assert.deepEqual(events,['jump','land']);
  }
});
test('rejects thin ledges, high walls, posts, overhead slabs and occupied exits',()=>{
  for(const [props,slabs,cars=[]] of [[[],[ledge(1,1.3)]],[[],[ledge(1.7)]],
    [[{...fence,h:1.55}],[]],[[{...fence,kind:'post'}],[]],[[fence],[ledge(2.45)]],
    [[fence],[],[car]],[[fence,{...fence,z:2}],[]]]){
    assert.equal(planAction(setup(props,slabs).p,0,cars),null);
  }
});
test('traffic arriving during vault reverses safely and teleport cancels a climb',()=>{
  const {p,step}=setup([fence]);
  step({jump:true});
  for(let i=0;i<20;i++)step();
  for(let i=0;i<30 && p.action;i++)step({},[car]);
  assert.ok(!p.action && p.ground && p.z===0);
  const c=setup([],[ledge()]);
  c.step({jump:true});
  c.p.tp(8,8);
  assert.ok(!c.p.action && !c.p.actionHint && c.p.ground);
});
test('a sprint vault keeps forward speed, tapping in midair cannot start another action',()=>{
  const {p,step,events}=setup([{...fence,z:1.4}]);
  p.sp=p.vz=6.4;
  step({run:true,jump:true});
  assert.equal(p.action?.kind,'vault');
  for(let i=0;i<60 && p.action;i++)step({run:true,jump:i===4});
  assert.ok(p.vz>4 && p.ground);
  assert.deepEqual(events,['jump','land']);
});
test('a normal stair does not trigger climbing and a blocked landing cancels the hint',()=>{
  const {p,step}=setup([],[ledge(.32)]);
  assert.equal(planAction(p,0,[]),null);
  W.platforms=[ledge(1.2)];
  step({z:0});
  assert.equal(p.actionHint,'climb');
  step({z:0,jump:true},[{...car,z:2.2,y:1.2}]);
  assert.ok(!p.actionHint && !p.action);
});
