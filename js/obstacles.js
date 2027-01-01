// A query never pushes a vehicle, knocks a prop over or moves the actor.
import { W, heightAt, groundAt, platformsIn, polyD, pondD, riverD } from './world.js';
import { separateCar } from './walk.js';
import { sampleAction } from './traversal.js';

const hurdle=o=>!o.off && !o.soft && o.y0===undefined &&
  ['fence','wall','bench'].includes(o.kind) && o.h>=.4 && o.h<=1.26 && o.r<=.65;

export function carAt(x,y,z,cars) {
  const q={x,y,z};
  for(const car of cars) {
    separateCar(q,car,.36);
    if(q.x!==x || q.z!==z) return true;
  }
  return false;
}

export function planAction(p,yaw,cars){
  const {x,y,z,sp}=p, dx=Math.sin(yaw), dz=Math.cos(yaw);
  const reach=Math.min(1.62,1.13+sp*.08);
  const X=(d,u=0)=>x+dx*d+dz*u, Z=(d,u=0)=>z+dz*d-dx*u;
  const floor=(d,u=0)=>groundAt(X(d,u),Z(d,u),y+.75);
  let edge=Infinity, rise=0, end, kind;
  const solids=[];
  W.near(W.solids,x,z,o=>{
    if(o.off) return;
    const along=(o.x-x)*dx+(o.z-z)*dz, side=Math.abs((o.x-x)*dz-(o.z-z)*dx);
    if(side>o.r+.36 || along< -o.r-.36 || along>reach+o.r+1.6) return;
    solids.push(o);
    if(hurdle(o) && side<=o.r+.11 && along>=.32 && along<=reach && along<edge){
      rise=heightAt(o.x,o.z)+o.h-y;
      edge=along;
      kind='vault';
    }
  });
  const slabs=platformsIn(x-3.4,z-3.4,x+3.4,z+3.4);
  // Require a sharp riser, not accumulated elevation on a hill or staircase.
  if(slabs.size) {
    let last=y;
    for(let d=.04;d<=reach && d<edge;d+=.10) {
      const h=floor(d);
      if(h-last>.52 && h-y>.52){
        edge=Math.max(.04,d-.05); rise=h-y; kind='climb'; break;
      }
      last=h;
    }
  }
  if(!kind || rise<.36 || rise>(kind==='vault'?1.31:1.55)) return null;
  const climb=kind==='climb';
  end=edge+(climb?.63:1.03+Math.min(.32,sp*.055));
  const dy=floor(end)-y;
  if(!Number.isFinite(dy) || Math.abs(dy-(climb?rise:0))>(climb?.13:.43)) return null;
  // Support across both feet, and enough depth for the next step.
  for(const u of [-.26,0,.26]) {
    for(const d of [end-.27,end,end+.33]){
      if(Math.abs(floor(d,u)-y-dy)>.16 || X(d,u)<W.x0+12 || X(d,u)>W.x1-12 ||
         Z(d,u)<W.z0+12 || Z(d,u)>W.z1-12 ||
         pondD(X(d,u),Z(d,u))<0 || riverD(X(d,u),Z(d,u))<0) return null;
    }
    if(climb && Math.abs(floor(edge+.11,u)-y-rise)>.15) return null;
  }
  const plan={kind,x,y,z,dx,dz,yaw,edge,end,rise,dy,elapsed:0,
    duration:climb?.84+.27*rise:.54+rise*.13+Math.max(0,edge-1)*.11,
    exit:Math.min(sp,climb?1.6:4.6)};
  // Sweep a capsule along the actual animation, including overhead decks.
  for(let i=0;i<=20;i++){
    const a=sampleAction(plan,i/20), px=X(a.d), pz=Z(a.d), py=y+a.y;
    const ground=floor(a.d);
    if(ground>py+.24 || ground<y-.65 || carAt(px,ground,pz,cars)) return null;
    for(const wall of W.cellOf(W.bg,px,pz))
      if(polyD(wall.p,px,pz)<.35 && py<(wall.top??wall.y+(wall.h||6))) return null;
    for(const slab of slabs){
      const h=slab.f?slab.f(px,pz):slab.y;
      if(h>y+Math.max(.25,dy+.16) && h<py+1.95 && polyD(slab.p,px,pz)<.34) return null;
    }
    for(const o of solids) {
      if(Math.hypot(o.x-px,o.z-pz)>o.r+.339) continue;
      if(o.y0!==undefined && (py+1.95<o.y0 || py>o.y1)) continue;
      if(!climb && hurdle(o) && Math.abs((o.x-x)*dx+(o.z-z)*dz-edge)<.48 &&
         Math.abs(heightAt(o.x,o.z)+o.h-y-rise)<.19 && i!==20) continue;
      return null;
    }
  }
  return plan;
}
