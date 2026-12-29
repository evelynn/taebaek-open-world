// Vehicle dimensions from cars.json are half extents, measured from the body centre.
import { W, polyD, roadD, heightAt } from './world.js';

export function carsOverlap(a, b, pad = 0) {
  const x = a.x-b.x, z = a.z-b.z;
  const s = Math.abs(Math.sin(a.yaw-b.yaw)), c = Math.abs(Math.cos(a.yaw-b.yaw));
  const overlaps = (v, other) => {
    const f = Math.sin(v.yaw), r = Math.cos(v.yaw);
    return Math.abs(x*f+z*r) < v.T.L + other.T.L*c + other.T.W*s + pad &&
           Math.abs(x*r-z*f) < v.T.W + other.T.W*c + other.T.L*s + pad;
  };
  return overlaps(a,b) && overlaps(b,a);
}

export function slotFits(v, kerb = v.kerb) {
  const { x, z, yaw, T } = v, s = Math.sin(yaw), c = Math.cos(yaw);
  let hit = false;
  W.near(W.solids, x, z, k => {
    if (hit || k.off || k.kind === 'stair' || k.y0 > v.y+2 || k.y1 < v.y) return;
    const dx = k.x-x, dz = k.z-z;
    const a = Math.max(0, Math.abs(dx*s+dz*c) - T.L);
    const b = Math.max(0, Math.abs(dx*c-dz*s) - T.W);
    if (a*a+b*b < (k.r+.05)**2) hit = true;
  });
  if (hit) return false;
  // Sample along the full body, including the bumpers. Keep door approaches open.
  const n = Math.ceil(T.L * 2);
  for (let i=0; i<=n; i++) {
    const d = T.L*(2*i/n-1), u = x+s*d, w = z+c*d;
    if (W.nearDoor?.(u,w,T.W+.45)) return false;
    for (const b of W.cellOf(W.bg,u,w)) if (polyD(b.p,u,w)<T.W+.06) return false;
    if (roadD(u,w,null,true) < T.W-.08) return false;
    // A parking court or a kerb candidate can overlap a *different* alley.
    // Keep a clear passage past both ends, including on bends.
    const edge=roadD(u,w), road=roadD.seg?.[5];
    if(road && !road.maj && edge<T.W) {
      if(road.walkOnly || road.localAccess || 2*road.w+edge-T.W<2.8) return false;
      // On a two-way collector, leave space for the opposing lane as
      // well. A single-car gap can trap two drivers at a bend (연지로).
      if (road.c==='r' && road.w>=3 && !road.oneWay && edge<0) {
        const seg=roadD.seg, j=seg[6], along=road.s[j]+roadD.t*(road.s[j+1]-road.s[j]);
        if (Math.min(along,road.len-along)<15 || road.w+edge-T.W<2.35) return false;
      }
      if(edge<0 && Math.abs(heightAt(u+s,w+c)-heightAt(u-s,w-c))>.30) return false;
    }
    // An unbroken walking strip on the pavement side of a kerb space.
    if (kerb) {
      const px = u-c*(T.W+.62), pz = w+s*(T.W+.62);
      for (const b of W.cellOf(W.bg,px,pz)) if (polyD(b.p,px,pz)<.42) return false;
      W.near(W.solids,px,pz,k => {
        if (!k.off && Math.hypot(k.x-px,k.z-pz)<k.r+.4) hit = true;
      });
      if (hit) return false;
    }
  }
  if (kerb) {
    const {R, dir, d} = kerb;
    const u = dir > 0 ? d : R.len-d;
    if (u-T.L < (R.zeb?.[0] || R.ta)+2.5 || R.len-u-T.L < (R.zeb?.[1] || R.tb)+2.5) return false;
  }
  return true;
}
