import { flightPose, obstaclePose } from './traversal.js';
// Authored heel strike, load, mid-stance, toe-off, swing, reach. Times are
// fractions of a complete stride, shared by both sides and both speeds.
//                             thigh / shin / foot / upper arm / forearm
import { THREE as T, clamp, sstep } from './core.js';
const walk=[
  [-.43,.11,.10,.39,-.21],[-.33,.32,.01,.32,-.21],[-.10,.19,-.09,.12,-.25],
  [.16,.09,-.21,-.10,-.32],[.34,.18,-.27,-.24,-.36],[.31,.54,-.24,-.22,-.4],
  [.02,1,-.58,.02,-.37],[-.34,.83,-.40,.17,-.29],[-.55,.49,.05,.29,-.23],[-.49,.18,.18,.38,-.21]
];
const run=[
  [-.65,.58,.12,1.01,-1.21],[-.60,.87,-.25,.85,-1.2],[-.28,.67,-.30,.52,-1.22],
  [.25,.37,-.13,.07,-1.19],[.51,.55,-.09,-.37,-1.22],[.42,1.13,-.38,-.49,-1.36],
  [.08,1.83,-.58,-.34,-1.35],[-.58,1.98,-.61,.04,-1.28],[-1.04,1.52,-.27,.51,-1.23],[-.94,.87,.08,.91,-1.22]
];
function makeClip(name, poses, twist) {
  const keys = {}, times=[];
  const rot=(key,x=0,y=0,z=0)=>{
    const q=new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));
    (keys[key]??=[]).push(...q.toArray());
  };
  for(let i=0;i<=10;i++) {
    times.push(i/10);
    const p=Math.PI*i/5, sway=Math.sin(p), swing=Math.cos(p);
    rot('hips',0,-twist*swing,twist*.36*sway);
    rot('spine',poses?twist*.73:.005*sway,twist*swing,-twist*.29*sway);
    rot('chest',poses?.012:.013*sway,twist*swing);
    rot('neck',-twist*.46,-.5*twist*swing);
    rot('head',0,-.5*twist*swing);
    for(const side of ['l','r']) {
      const sign=side==='l'?1:-1;
      const [hip,knee,ankle,arm,elbow]=poses?poses[(i+(sign<0?5:0))%10]:[-.055,.109,-.054,.055+.018*sway,-.14];
      rot(side+'th',hip,sign*.055,-sign*.035);
      rot(side+'sh',knee);
      rot(side+'ft',ankle,sign*.04);
      rot(side+'ua',arm,sign*.03,-sign*(.303-twist*.42));
      rot(side+'fa',elbow,-sign*.1);
      for (const joint of ['ha','fi','cl','toe']) rot(side+joint);
    }
  }
  return new T.AnimationClip(name,1,Object.entries(keys).map(([k,data])=>
    new T.QuaternionKeyframeTrack('rig_'+k+'.quaternion',times,data)));
}
const clips=[makeClip('rest',null,0),makeClip('stride',walk,.091),makeClip('sprint',run,.16)];
export class Locomotion {
  constructor(body) {
    this.body=body;
    for(const [name,bone] of Object.entries(body.b)) bone.name='rig_'+name;
    this.mixer=new T.AnimationMixer(body.o);
    this.actions=clips.map(clip=>this.mixer.clipAction(clip).play());
    this.time=body.ph;
    this.phase=body.ph%1;
    this.lift=0;
  }
  play(dt,s,floor) {
    const body=this.body, {b,a,g}=body, speed=Math.max(0,s.sp||0)/body.k;
    const k=1-Math.exp(-dt*13), m=s.motion;
    this.time+=dt;
    a.walk+=(sstep(0,1.19,speed)-a.walk)*k;
    a.run+=(sstep(1.86,3.6,speed)-a.run)*k;
    a.air+=((s.air?1:0)-a.air)*Math.min(1,k*1.8);
    a.wave+=((s.wave?1:0)-a.wave)*k;
    const step=Math.min(2.15,speed/((1.42+a.run*1.29)*(body.strd||1)));
    const phase=this.phase+dt*step*(1-a.air);
    g.contact=!s.air && speed>.45 && Math.floor(phase*2)!==Math.floor(this.phase*2);
    this.phase=phase%1;
    body.ph=this.phase*2*Math.PI;
    g.support=s.air?0:this.phase<.5?1:-1;
    this.actions[0].setEffectiveWeight(1-a.walk).time=(this.time*.27)%1;
    this.actions[1].setEffectiveWeight(a.walk*(1-a.run)).time=this.phase;
    this.actions[2].setEffectiveWeight(a.walk*a.run).time=this.phase;
    // Mixer caches unchanged tracks. Restore the last raw sample before applying offsets.
    if(this.raw) for(const [bone,q] of this.raw) bone.quaternion.copy(q);
    this.mixer.update(0);
    this.raw??=Object.values(b).map(bone=>[bone,bone.quaternion.clone()]);
    for(const [bone,q] of this.raw) q.copy(bone.quaternion);
    const turn=clamp(s.turn||0,-1,1), compression=m?.compression||0;
    b.spine.rotation.x+=(s.lean||0)+(body.stoop||0)*.32+compression*.18;
    b.spine.rotation.z-=turn*a.walk*.11;
    b.head.rotation.y+=clamp(s.look?.[0]??turn*.43,-.94,.94);
    b.head.rotation.x+=clamp(s.look?.[1]||0,-.46,.46);
    b.rua.rotation.z-=a.wave*1.83;
    b.rfa.rotation.x-=a.wave*1.28;
    b.rha.rotation.z+=a.wave*Math.sin(this.time*10)*.43;
    b.hips.position.set(.017*a.walk*Math.sin(body.ph),body.hy,body.pos.hips[2]);
    if(m?.action) obstaclePose(body,m.action);
    else if(a.air>.001 && m) flightPose(body,m);
    let target=-1;
    for(const side of ['l','r']) {
      const thigh=b[side+'th'], shin=b[side+'sh'], foot=b[side+'ft'];
      thigh.rotation.x-=compression*.50;
      shin.rotation.x+=compression*.96;
      foot.rotation.x-=compression*.46;
      // Evaluate sole height after blending, including slopes and toe-off.
      foot.updateWorldMatrix(true,false);
      const e=foot.matrixWorld.elements;
      let ground=0;
      if(m && floor && !s.air) {
        const d=floor(e[12],e[14],body.o.position.y+.45)-body.o.position.y;
        if(Number.isFinite(d) && Math.abs(d)<.28) ground=d/body.k;
      }
      if(m && !s.air) {
        // Share the contact point with the print and ground-shadow passes.
        const point=g.ft[side]??={};
        point.x=e[12]; point.z=e[14]; point.y=body.o.position.y+ground*body.k;
        point.yaw=body.o.rotation.y; point.sl=m.grade||0; point.bank=0;
        point.t=-1; point.th=point.toe=point.up=0;
      }
      const pitch=e[9]/body.k;
      const clearance=(e[13]-body.o.position.y)/body.k-body.pos[side+'ft'][1]+Math.min(-.074*pitch,.176*pitch);
      target=Math.max(target,ground-clearance);
    }
    const flight=Math.max(0,-Math.cos(2*body.ph-.9))*a.run*.049;
    this.lift+=(clamp(target+flight,-.13,.056)-this.lift)*Math.min(1,dt*40);
    b.hips.position.y+=this.lift*(1-a.air);
    if(body.face) {
      body.face.x=Math.max(0,1-Math.abs(this.time%3.91-2)*11);
      body.face.y+=((s.talk ? .5+.45*Math.sin(this.time*17):0)-body.face.y)*k;
      body.face.z+=(clamp((s.smile||0)+a.wave*.74)-body.face.z)*k;
    }
  }
  dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.body.o);}
}
