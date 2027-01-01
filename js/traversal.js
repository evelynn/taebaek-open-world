// Metres, seconds. Both the playable controller and the studio sample these curves.
import { THREE as T, clamp, sstep } from './core.js';

export function takeoff(speed) {
  const drive=sstep(3.1,5.9,speed);
  return {drive,launch:3.7+.72*drive};
}

const rotation=new T.Quaternion(), euler=new T.Euler();
function bend(bone,weight,x,y=0,z=0) {
  bone.quaternion.slerp(rotation.setFromEuler(euler.set(x,y,z,'YXZ')),weight);
}

// Blend to absolute joint targets, independent of where the stride was interrupted.
export function flightPose(body,m) {
  const {a,b}=body, w=a.air, drive=m.drive||0;
  const vy=m.vy||0;
  const extend=sstep(-.5,-3.8,vy);
  const tuck=(1-extend)*sstep(4.4,1.3,vy);
  bend(b.spine,w,.09+.16*drive+.12*tuck);
  bend(b.chest,w,.04,(m.lead||1)*drive*.15);
  bend(b.neck,w,-.12-.11*drive);
  bend(b.hips,w,0,-(m.lead||1)*drive*.14);
  for(const side of ['l','r']){
    const sign=side==='l'?1:-1;
    const lead=sign===(m.lead||1);
    const split=drive*(lead?1:-1);
    const knee=.31+(lead?.76:1.08)*tuck+.38*drive*(1-extend);
    bend(b[side+'th'],w,-.23-.52*tuck-split*(.26+.51*tuck),sign*.06,-sign*.07);
    bend(b[side+'sh'],w,knee);
    bend(b[side+'ft'],w,-.16-.29*tuck+.13*split);
    bend(b[side+'ua'],w,-.56+.88*extend+split*(.92-.6*extend),0,sign*(.22+.39*extend));
    bend(b[side+'fa'],w,-.51-.67*drive*(1-extend),-sign*.13);
  }
}

// edge = forward distance to handhold, end = forward distance to foot plant.
// A vault carries momentum through the apex. A climb lifts before moving in.
export function sampleAction(plan,t) {
  const {kind,edge,end,rise,dy}=plan;
  const climb=kind==='climb';
  const load=sstep(0,.22,t), pull=sstep(.17,.68,t), over=sstep(.43,1.08,t)/sstep(.43,1.08,1);
  const reach=.38;
  const d=climb?(edge-reach)*load+reach*sstep(.35,.71,t)+(end-edge)*over:
    t<.5?edge*2*t:edge+(end-edge)*(2*t-1);
  const y=climb?rise*(.14*load+.86*pull)+.06*Math.sin(Math.PI*t):
    dy*t+4*t*(1-t)*(rise+.08-dy*.5);
  return {kind,t,d,y,rise,handZ:edge-d,handY:rise-y};
}

// Two-link limb IK in world space. The pole keeps the elbow outside the jacket.
// Measure bone lengths from the active skeleton, including avatar scale.
function aim(bone,child,direction,weight) {
  const inv=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
  const target=direction.applyQuaternion(inv).normalize();
  const initial=child.position.clone().normalize().applyQuaternion(bone.quaternion);
  rotation.setFromUnitVectors(initial,target).multiply(bone.quaternion);
  bone.quaternion.slerp(rotation,weight);
}
function twoBone({o,k},upperBone,lowerBone,tip,target,pole,weight){
  const origin=upperBone.getWorldPosition(new T.Vector3());
  const axis=target.clone().sub(origin);
  const upper=lowerBone.position.length()*k, lower=tip.position.length()*k;
  const d=clamp(axis.length(),Math.abs(upper-lower)+.001,upper+lower-.001);
  axis.normalize();
  pole.transformDirection(o.matrixWorld);
  pole.addScaledVector(axis,-axis.dot(pole)).normalize();
  const along=(upper*upper-lower*lower+d*d)/(2*d);
  const elbow=pole.multiplyScalar(Math.sqrt(Math.max(0,upper*upper-along*along))).addScaledVector(axis,along);
  aim(upperBone,lowerBone,elbow,weight);
  aim(lowerBone,tip,target.sub(lowerBone.getWorldPosition(new T.Vector3())),weight);
}

function brace(body,side,pose,weight) {
  const {b,o,k}=body, sign=side==='l'?1:-1;
  const arm=b[side+'ua'], fore=b[side+'fa'], wrist=b[side+'ha'];
  const target=o.localToWorld(new T.Vector3(sign*.254,(pose.handY+.055)/k,pose.handZ/k));
  twoBone(body,arm,fore,wrist,target,new T.Vector3(sign*.72,-.26,-1),weight);
  // Fingers point over the lip instead of extending down through it.
  const q=wrist.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(o.quaternion);
  wrist.quaternion.slerp(q.multiply(rotation.setFromEuler(euler.set(-1.32,0,0))),weight);
}

// Lift each boot on the near side before swinging it over the coping.
// Keep the loaded foot still in world coordinates while the hips pass it.
function foothold(body,side,pose) {
  const {b,o,k}=body, {kind,t,handY,handZ,rise}=pose;
  const climb=kind==='climb', lead=side==='l', sign=lead?1:-1;
  const start=climb?(lead?.24:.36):(lead?.09:.18);
  const cross=climb?(lead?.49:.57):(lead?.33:.43);
  const w=sstep(Math.max(0,start-.13),start+.03,t)*(1-sstep(climb?.78:.58,climb?.96:.77,t));
  if(w===0)return;
  const up=sstep(start-.06,cross,t), swing=sstep(cross-.035,cross+.135,t);
  const plant=climb?sstep(cross+.05,cross+.17,t):0;
  const u=sign*(.13+.10*up*(1-plant));
  const z=handZ-.27+swing*(lead?.57:.43)+(climb?0:sstep(.51,.74,t)*.55);
  const y=handY-(rise-.13)*(1-up)+.17*up-.10*plant;
  const foot=b[side+'ft'], target=o.localToWorld(new T.Vector3(u/k,y/k,z/k));
  twoBone(body,b[side+'th'],b[side+'sh'],foot,target,new T.Vector3(sign*.58,.2,1),w);
  const q=foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(o.quaternion);
  foot.quaternion.slerp(q.multiply(rotation.setFromEuler(euler.set(.12*(1-up),sign*.08,0))),w);
}

export function obstaclePose(body,pose) {
  const {b}=body, {kind,t}=pose, climb=kind==='climb';
  const w=sstep(0,.15,t)*(1-sstep(.81,1,t));
  const fold=sstep(.04,climb?.36:.267,t)*(1-sstep(.5,.87,t));
  const plant=sstep(.10,climb?.28:.21,t)*(1-sstep(climb?.47:.32,climb?.63:.48,t));
  const tuck=sstep(.1,.43,t)*(1-sstep(.62,.95,t));
  b.hips.position.y-=fold*(climb?.375:.5);
  b.hips.position.z-=fold*.15;
  bend(b.hips,w,0,climb?.14:-.26,-.09*fold);
  bend(b.spine,w,.19+fold*(climb?.54:.84),0,climb?0:-.17*fold);
  bend(b.chest,w,.10*fold,climb?-.14:.25);
  bend(b.neck,w,-.49*fold);
  bend(b.head,w,-.2*fold);
  for(const side of ['l','r']){
    const lead=side==='l', sign=lead?1:-1;
    const leg=lead?tuck:sstep(.18,.54,t)*(1-sstep(.69,.99,t));
    bend(b[side+'th'],w,-.18-leg*(lead?1.91:1.49),sign*.18,sign*leg*(climb?.24:.48));
    bend(b[side+'sh'],w,.32+leg*(lead?1.56:1.95));
    bend(b[side+'ft'],w,-.14+(lead?.21:-.43)*leg);
    bend(b[side+'ua'],w,-1.12+1.91*sstep(.31,.79,t),0,sign*.32);
    bend(b[side+'fa'],w,-.69,-sign*.12);
    foothold(body,side,pose);
    if(plant>0 && (climb || !lead)) brace(body,side,pose,plant);
  }
}
