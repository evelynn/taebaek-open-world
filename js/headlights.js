// Direct beams are evaluated on the actual receiving surfaces in core.js.
// Query the centre and edges of each cone for an inexpensive soft occlusion mask.
import { G, sstep } from './core.js';
import { W, heightAt, polyD } from './world.js';

export function beamRange(p, d, side, cars, source) {
  const sx = d.x + d.z * side, sz = d.z - d.x * side;
  let end = 46;
  for (const car of cars) {
    if (car === source || !car.T || Math.abs(car.x-p.x)>50 || Math.abs(car.z-p.z)>50) continue;
    const x = car.x-p.x, z = car.z-p.z;
    const t = (x*sx+z*sz)/(sx*sx+sz*sz || 1);
    if (t <= 0 || t > end + car.T.L || Math.abs(p.y+t*d.y-car.y-1) > 1.65) continue;
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
    const half = car.T.W * Math.abs(c*sz+s*sx) + car.T.L * Math.abs(c*sx-s*sz);
    if (Math.abs(x*sz-z*sx) < half) end = Math.min(end,t);
  }
  for (let t=1; t<end; t+=1.25) {
    const x = p.x+t*sx, z = p.z+t*sz, y = p.y+t*d.y;
    if (heightAt(x,z) > y+.8) return t;
    for (const b of W.cellOf(W.bg,x,z))
      if (b.y+(b.h||4)>y && polyD(b.p,x,z)<0) return t;
  }
  return end;
}

function mask(out,p,d,cars,car,dt) {
  // Close a shadow immediately. Reopen gradually when a moving edge clears a sample.
  const rise = 1 - Math.exp(-dt*12);
  const fade = (old, next) => next < old ? next : old + (next-old)*rise;
  out.set(fade(out.x,beamRange(p,d,-.25,cars,car)),
    fade(out.y,beamRange(p,d,0,cars,car)),fade(out.z,beamRange(p,d,.25,cars,car)));
}

// Keep the same slots across frames. A replacement fades in as the old source fades out.
export class Headlights {
  constructor() { this.slots = G.uCarP.value.map(()=>({car:null, weight:0})); }
  update(list, eye, dt) {
    const own = G.uHdP.value;
    if (own.w > 0) mask(G.uHdRange.value,own,G.uHdD.value,list,list.find(v=>v.player),dt);
    if (G.uNight.value < .01) return;
    const nearby = [];
    for (const v of list) {
      if (!v.lights || v.player) continue;
      const d = Math.hypot(v.x-eye.x, v.z-eye.z, v.y-eye.y);
      if (d < 95) nearby.push({v,d,rank:d-(this.slots.some(s=>s.car===v) ? 7 : 0)});
    }
    nearby.sort((a,b)=>a.rank-b.rank);
    nearby.length = Math.min(nearby.length,this.slots.length);
    for (let i=0; i<this.slots.length; i++) {
      const slot = this.slots[i], p = G.uCarP.value[i], dir = G.uCarD.value[i];
      let target = nearby.find(q=>q.v===slot.car);
      if (!target && slot.weight < .01) {
        target = nearby.find(q=>!this.slots.some(s=>s.car===q.v));
        slot.car = target?.v; slot.weight = 0;
        G.uCarRange.value[i].setScalar(46);
      }
      slot.weight += ((target ? 1 : 0)-slot.weight)*(1-Math.exp(-dt*18));
      const v = slot.car;
      if (!v || slot.weight < .001) { p.w = 0; continue; }
      const s = Math.sin(v.yaw), c = Math.cos(v.yaw), pitch = -Math.sin((v.gp||0)+(v.pitch||0));
      const nose = v.T.L+.06;
      p.set(v.x+s*nose,v.y+(v.T.kind > 1 ? .95 : .72)+nose*pitch,v.z+c*nose,
        slot.weight*sstep(95,58,Math.hypot(v.x-eye.x,v.z-eye.z)));
      dir.set(s,pitch-.03,c).normalize();
      mask(G.uCarRange.value[i],p,dir,list,v,dt);
    }
  }
}
