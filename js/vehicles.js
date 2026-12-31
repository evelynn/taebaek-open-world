import { trafficTarget } from './hours.js';
// vehicles.js — driving model, traffic, police, train
import { carsOverlap, slotFits } from './parking.js';
import { TYPES, Fleet, decodeModel } from './cars.js';
export { TYPES, Fleet, decodeModel };
import { simCar, polyPush } from './physics.js';
export { polyPush };
import { seen, EYE } from './town.js';
import { flow, seat, choose, drivable, survey, passage } from './flow.js';
import { THREE, G, V3, std, glc, Geo, clamp, lerp, sstep, angDiff, rng, col, canvasTex, TAU } from './core.js';
import { steep, W, heightAt, groundAt, roadD, railD, polyD, polyAt, inside, segD } from './world.js';


const PAINT = ['#e8e8e6', '#e8e8e6', '#d9dadb', '#9fa3a7', '#5b5f64', '#1b1c1f', '#1b1c1f', '#23262b', '#7e1a1c', '#1d3557', '#33506e', '#6d6a5f', '#c8c2b2', '#405045'];
let vid = 0;
export function makeVehicle(type, x, z, yaw, o = {}) { const r = Math.random; const v = { type, T: TYPES[type], x, z, y: groundAt(x, z, heightAt(x, z) + .9), yaw, p: new V3(), q: new THREE.Quaternion(), vx: 0, vz: 0, vy: 0, sp: 0, steer: 0, spin: 0, id: o.id ?? (type==='bus' ? .76+.23*r() : r()), c: col(o.color || (type === 'truck' ? (r() < .5 ? '#2f5f9e' : '#e6e6e2') : type === 'city' ? ['#e8e8e6', '#d8c9a6', '#7fa7b5', '#c9ccce', '#e8e8e6', '#a8473f', '#8d9f7c', '#2b2d30'][r() * 8 | 0] : type === 'van' ? ['#e8e8e6', '#1b1c1f', '#c9ccce', '#23262b'][r() * 4 | 0] : type === 'bus' ? '#ffffff' : PAINT[r() * PAINT.length | 0])), skin: o.skin || 0, hp: 100, pitch: 0, roll: 0, n: ++vid, ...o }; if (o.skin === 1) v.c = col('#eef0f2'); if (o.skin === 2) v.c = col('#e4e6e6'); settle(v, 1); return v; }
/** seat the body on whatever its four wheels touch */
export function settle(v, k = 1) { const T = v.T, s = Math.sin(v.yaw), c = Math.cos(v.yaw), hb = T.wb / 2, ht = T.tr / 2, y = v.y + 1.2, g = (f, r) => groundAt(v.x + s * f + c * r, v.z + c * f - s * r, y), a = g(hb, -ht), b = g(hb, ht), d = g(-hb, -ht), e = g(-hb, ht); v.gy = (a + b + d + e) / 4; const pt = Math.atan2((d + e - a - b) / 2, T.wb), rl = Math.atan2((b + e - a - d) / 2, T.tr); v.gp = lerp(v.gp ?? pt, pt, k); v.gr = lerp(v.gr ?? rl, rl, k); { const q = clamp((a - b - d + e) / 4, -.10, .10), S = v.susp || (v.susp = [0, 0, 0, 0]); S[0] = S[3] = lerp(S[0], q, k); S[1] = S[2] = lerp(S[1], -q, k); } v.av = null; if (k === 1) v.y = v.gy; v.p.set(v.x, v.y, v.z); E1.set(v.gp + v.pitch, v.yaw, v.gr + v.roll, 'YXZ'); v.q.setFromEuler(E1); }
const E1 = new THREE.Euler();

/** every car that is really being driven or shoved goes through the rigid-body model */
export const drive = simCar;
export class Traffic {
  constructor(roads, n) { this.roads = roads; this.n = n; this.cars = []; this.t = 0; this.r = rng(99); this.parked = []; survey(this); this.park(); this.shut = passage(this); this.main = W.roads.filter(r => r.maj && r.len > 20); this.side = W.roads.filter(r => !r.maj && drivable(r) && r.w >= 3.2 && r.len > 34); this.sum = this.main.reduce((s, r) => s + r.len * r.lanes, 0); }
  park() { this.slots = []; this.block = new Set(); const r = this.r; const add = (x, z, yaw, car) => { const t = car ? r() * .80 : r(), v = makeVehicle(car === 'bus' ? 'bus' : t < .20 ? 'sedan' : t < .42 ? 'compact' : t < .67 ? 'suv' : t < .80 ? 'city' : t < .87 ? 'van' : 'truck', x, z, yaw); v.parked = 1; v.fixed = 0; this.parked.push(v); }; for (const R of W.roads) { if (R.maj || R.walkOnly || R.localAccess || R.len < 30) continue; for (let d = R.ta + 6; d < R.len - 6; d += 7 + r() * 34) { if (steep(R, d)) continue; const s = R.i % 2 ? -1 : 1, [x, z, tx, tz] = polyAt(R, d), o = Math.max(R.w - .75, 3.25 - R.w), a = x - tz * s * o, b = z + tx * s * o; if (r() < .45 || roadD(a, b, R) < 2.2 || railD(a, b) < 8) continue; let bad = false; for (const q of W.cellOf(W.bg, a, b)) if (polyD(q.p, a, b) < 1.05) bad = true; W.near(W.solids, a, b, k => { if (Math.hypot(k.x - a, k.z - b) < 2.6) bad = true; }); if (W.home && Math.hypot(a - W.home[0], b - W.home[1]) < 19) bad = true; if (Math.abs(heightAt(a + tz * .8, b - tx * .8) - heightAt(a - tz * .8, b + tx * .8)) > .22) bad = true; if (!bad && inside(a, b, 20)) add(a, b, Math.atan2(tx, tz) + ((s > 0) !== (r() < .12) ? 0 : Math.PI)); } } { // shop streets: kerb slots, half up on the pavement, wherever no bollard stands
    const shops = (x, z) => { let n = 0; for (const q of W.cellOf(W.bg, x, z)) if (q.t === 2 && polyD(q.p, x, z) < 15) n++; return n > 1; }; for (const R of W.roads) { if (!R.maj || R.lanes > 1 || R.len < 30) continue; for (const s of [1, -1]) for (let d = R.ta + 9; d < R.len - R.tb - 9; d += 6.1) { const [x, z, tx, tz] = polyAt(R, d), o = R.w + 1.22, a = x - tz * s * o, b = z + tx * s * o; const hole = r() < .22; if (!shops(a, b) || W.zoneAt && W.zoneAt(a, b, 9) >= 0 || roadD(a, b, R) < 3 || steep(R, d)) continue; let bad = false; W.near(W.solids, a, b, k => { const dx = k.x - a, dz = k.z - b; if (Math.abs(dx * tx + dz * tz) < (k.kind === 'bollard' || k.kind === 'pole' || k.kind === 'sign' ? 3.7 : 2.7) + k.r && Math.abs(dx * tz - dz * tx) < 1.05 + k.r) bad = true; }); for (const q of W.cellOf(W.bg, a, b)) if (polyD(q.p, a, b) < 1.25) bad = true; for (const q of W.spots || []) if ((q.type === 'bus' || q.type === 'lift') && Math.hypot(q.x - a, q.z - b) < 9) bad = true; if (!bad && inside(a, b, 20)) { const yaw = Math.atan2(tx, tz) + (s > 0 ? 0 : Math.PI), k = { R, dir: s, d: s > 0 ? d : R.len - d, o, x: a, z: b, yaw }; if (hole) this.slots.push(k); else { add(a, b, yaw); this.parked[this.parked.length - 1].kerb = k; } } } } }
    // the court of the city hall is full on a working day: three rows across it and one along the west wing
    const ch = []; for (let k = 0; k < 11; k++) { ch.push([100 + k * 2.6, 24.6, 0], [103 + k * 2.6, 32.2, Math.PI]); if (k < 9) ch.push([104 + k * 2.6, 41.5, 0]); if (k < 7) ch.push([92.4, 34 + k * 2.6, Math.PI / 2]); }
    for (const [x, z, y, car] of [...ch, ...(W.bays || []).map(q => [q[0], q[1], q[2], 1]), ...(W.pock || []), ...(W.lotC || []).map(q => [q[0], q[1], q[2], q[3] === 'bus' ? 'bus' : q[3] ? 0 : 2])]) { let bad = false; for (const q of W.cellOf(W.bg, x, z)) if (polyD(q.p, x, z) < 1.6) bad = true; { const s = Math.sin(y) * 2.2, c = Math.cos(y) * 2.2, h = [heightAt(x + s, z + c), heightAt(x - s, z - c), heightAt(x + c * .5, z - s * .5), heightAt(x - c * .5, z + s * .5)]; if (Math.max(...h) - Math.min(...h) > .75) bad = true; } if (!bad && (car === 2 || car === 'bus' || r() < .75)) add(x, z, y + (car !== 'bus' && r() < .3 ? Math.PI : 0), car); } 
    // Parallel kerb candidates along the approach to the observation tower.
    // Pass them through the normal collision, doorway and footway checks.
    const R=W.roads[1588];
    if(R?.n==='서황지로' && !R.oneWay && !R.walkOnly && !R.localAccess) {
      const row=[];
      for(let d=19;d<R.len-16;d+=6.2) {
        if(steep(R,d) || R.humps?.some(h=>Math.abs(h-d)<5))continue;
        const [x,z,tx,tz]=polyAt(R,d),o=R.w+.36;
        const v=makeVehicle(row.length%3===1?'suv':'sedan',x-tz*o,z+tx*o,
          Math.atan2(tx,tz),{color:row.length%3===0?'#3a4048':'#e1e3e2'});
        v.parked=1;
        v.fixed=0;
        v.kerb={R,dir:1,d,o,x:v.x,z:v.z,yaw:v.yaw};
        row.push(v);
      }
      this.parked.unshift(...row);
    }
    // Keep the pedestrian aisle from the street to Lotte Super clear.
    // Cull after generation so that other lots keep their original cars.
    this.parked = this.parked.filter(v => v.x<188 || v.x>204 || Math.abs(v.z-910+.087*(v.x-195))>2.7);
    // The sculpture is placed before traffic. Check the vehicle's
    // half-diagonal against its circular stone surround, including long vans.
    if (W.dropAt) {
      const [x,z]=W.dropAt;
      const keepOut = [[x,z,5.15],[-31.65,157.35,2.85],[130,148,1.4]];
      const clear = v => keepOut.every(
        ([a,b,r]) => Math.hypot(v.x-a,v.z-b)>r+Math.hypot(v.T.L,v.T.W));
      this.parked=this.parked.filter(clear);
      this.slots=this.slots.filter(p=>clear({...p,T:{L:2.7,W:1.1}}));
    }
    if (W.home) this.parked = this.parked.filter(v => Math.hypot(v.x - W.home[0], v.z - W.home[1]) > 17); this.parked.unshift(...(W.taxis || []).map(([x, z, y]) => Object.assign(makeVehicle('sedan', x, z, y, { skin: 2 }), { parked: 1, fixed: 0 }))); {
      const seen = new Map(), keep = [], gas = (W.spots || []).filter(q => q.type === 'gas');
      const cell = (a,b) => a + ',' + b;
      // A cell covers even two adjacent buses. Compare both vehicles' axes at angled bays.
      const fits = (v,i,j) => {
        for (let a=i-1; a<=i+1; a++) for (let b=j-1; b<=j+1; b++)
          for (const q of seen.get(cell(a,b)) || []) if (carsOverlap(v,q,.14)) return false;
        for (const P of W.pads || []) if (polyD(P.p, v.x, v.z) < 1) return false;
        for (const q of gas) if (Math.hypot(q.x-v.x,q.z-v.z)<12) return false;
        return slotFits(v);
      };
      for (const v of this.parked) {
        const i = Math.floor(v.x/16), j = Math.floor(v.z/16);
        if (!fits(v,i,j)) continue;
        keep.push(v);
        const k = cell(i,j);
        if (!seen.has(k)) seen.set(k,[]);
        seen.get(k).push(v);
      }
      this.parked = keep;
    }
    this.pg = new Map();
    for (const v of this.parked) this.idx(v);
  }
  idx(v) { const k = Math.floor(v.x / 60) + ',' + Math.floor(v.z / 60); let a = this.pg.get(k); if (!a) this.pg.set(k, a = []); a.push(v); v.pk = k; // A nose or tail can intrude even when the centre is outside the road.
    for (const d of [0, -v.T.L, v.T.L]) {
      const e = roadD(v.x+Math.sin(v.yaw)*d, v.z+Math.cos(v.yaw)*d);
      if (roadD.seg && drivable(roadD.seg[5]) && e < v.T.W+.08) { this.block.add(v); break; }
    } } unidx(v) { this.block.delete(v); const a = this.pg.get(v.pk); if (a) { const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); } const j = this.parked.indexOf(v); if (j >= 0) this.parked.splice(j, 1); }
  near(x, z, R, cap = 220) { const o = []; const n = Math.ceil(R / 60), i = Math.floor(x / 60), j = Math.floor(z / 60); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const c = this.pg.get((i + a) + ',' + (j + b)); if (c) for (const v of c) { const d = Math.hypot(v.x - x, v.z - z); if (d < R) { v.nd = d; o.push(v); } } } if (o.length > cap) { o.sort((a, b) => a.nd - b.nd); o.length = cap; } return o; }
  /** street points around the player, refreshed as they move */
  around(px, pz) { const c = this.ar; if (c && Math.hypot(c.x - px, c.z - pz) < 30) return c.L; const L = []; for (const R of this.main) { const a = R.p[0], b = R.p[R.p.length - 1]; if (Math.min(Math.hypot(a[0] - px, a[1] - pz), Math.hypot(b[0] - px, b[1] - pz)) > 340 + R.len) continue; for (let d = 6; d < R.len; d += 12) { const [x, z] = polyAt(R, d), q = Math.hypot(x - px, z - pz); if (q < 215) for (let k = 0; k < R.lanes; k++) L.push([R, d, q]); } } for (const R of this.side) for (let d = 10; d < R.len; d += 34) { const [x, z] = polyAt(R, d), q = Math.hypot(x - px, z - pz); if (q < 215) L.push([R, d, q]); } this.ar = { x: px, z: pz, L }; return L; }
  spawn(px, pz, any) { const L = this.around(px, pz); if (!L.length) return; for (let k = 0; k < 60; k++) { const [R, d0] = L[this.r() * L.length | 0]; let dir = R.oneWay || (R.cul && R.cul[1] !== R.cul[0] ? (R.cul[1] ? -1 : 1) : this.r() < .5 ? 1 : -1), d = Math.min(R.len, d0 + this.r() * 8), [x, z] = polyAt(R, d), q = Math.hypot(x - px, z - pz); if (R.no || q < (any ? 16 : 30) || !inside(x, z, 40)) continue; if (!any && this.need && k < 45) { const t = polyAt(R, d), gx = EYE.x + EYE.fx * 34 - x, gz = EYE.z + EYE.fz * 34 - z, g = Math.hypot(gx, gz), al = (t[2] * gx + t[3] * gz) / (g || 1); if (g > 135 || Math.abs(al) < .45) continue; if (!R.oneWay && !(R.cul && R.cul[1] !== R.cul[0])) dir = al > 0 ? 1 : -1; else if (al * dir < 0) continue; } if (!any && Math.hypot(x - EYE.x, z - EYE.z) < 210 && seen(x, z)) continue; if (any && k < 25 && this.vn < 5 && !(seen(x, z, 90))) continue; if (any && seen(x, z, 90)) this.vn++; { const u = dir > 0 ? d : R.len - d; if (u < 6 || R.len - u < (dir > 0 ? R.tb : R.ta) + 11) continue; } if (this.cars.some(c => Math.hypot(c.x - x, c.z - z) < 16) || (W.folk || []).some(p => Math.hypot(p.x - x, p.z - z) < 24 && roadD(p.x, p.z) < .4)) continue; const t = this.r(), v = makeVehicle(t < .17 ? 'sedan' : t < .36 ? 'compact' : t < .60 ? 'suv' : t < .69 ? 'city' : t < .75 ? 'van' : t < .90 ? 'truck' : 'sedan', x, z, 0, t >= .95 ? { skin: 2 } : {}); v.R = R; v.dir = dir; v.d = dir > 0 ? d : R.len - d; v.lane = R.lanes > 1 && this.r() < .6 ? 1 : 0; v.want = (R.c === 'm' ? 11 : R.maj ? 14.5 : 6.5) * (.85 + this.r() * .28); v.sp = v.want * .7; v.next = null; this.place(v, 1); if (this.near(v.x,v.z,14).some(o=>carsOverlap(v,o,.55))) continue; if (!any && Math.hypot(v.x - EYE.x, v.z - EYE.z) < 210 && seen(v.x, v.z)) continue; this.cars.push(v); return v; } }
  off(v, R) { return R.lanes > 1 ? (R.w - .5) * (v.lane ? .74 : .27) : R.w * .47; }
  pt(R, dir, d, o) { const q = polyAt(R, dir > 0 ? d : R.len - d), tx = q[2] * dir, tz = q[3] * dir; return [q[0] - tz * o, q[1] + tx * o, tx, tz]; }
  choose(v) { return choose(this, v); }
  /** cars on the move at this hour */
  want() { return trafficTarget(this.n,this.hour ?? 14); }
  place(v) { seat(this, v); }
  update(dt, pl, peds) { flow(this, dt, pl, peds); }
}

// ---------------------------------------------------------------- the train
// Horizontal sections in metres: rail height, half width, front and rear
// extents, then corner setbacks across and along the car. +Z leads the train.
// Keep the body inside the previous platform and coupler clearances.
const engineSections = [
  [.80,1.27,9.48,9.65,.24,.32],
  [1.02,1.39,9.69,9.77,.25,.38],
  [1.32,1.42,9.80,9.80,.23,.42],
  [1.79,1.42,9.76,9.80,.22,.44],
  [2.01,1.42,9.57,9.80,.21,.42],
  [3.02,1.40,9.11,9.80,.22,.31],
  [3.12,1.40,9.16,9.80,.22,.31],
  [3.43,1.36,9.13,9.78,.22,.29],
  [3.68,1.11,8.91,9.65,.19,.24],
  [3.84,.87,8.74,9.54,.16,.18],
  [3.86,.62,8.68,9.49,.13,.15]
];
const coachSections = [
  [.89,1.18,9.80,9.80,.12,.20],
  [1.05,1.35,9.92,9.92,.17,.21],
  [1.24,1.42,9.95,9.95,.19,.24],
  [2.85,1.42,9.95,9.95,.19,.24],
  [3.06,1.39,9.94,9.94,.18,.23],
  [3.24,1.31,9.91,9.91,.18,.22],
  [3.40,1.16,9.87,9.87,.16,.20],
  [3.54,.93,9.81,9.81,.14,.19],
  [3.63,.63,9.76,9.76,.11,.16],
  [3.68,.29,9.72,9.72,.08,.12]
];
function trainShell(engine) {
  const g=new Geo();
  const rings=(engine ? engineSections : coachSections).map(([y,x,front,rear,w,d])=>{
    const back=engine ? .13 : w, inset=engine ? .16 : d;
    return [
      [-x,y,-rear+inset],[-x,y,front-d],[-x+w,y,front],[x-w,y,front],
      [x,y,front-d],[x,y,-rear+inset],[x-back,y,-rear],[-x+back,y,-rear]
    ];
  });
  for(let i=1;i<rings.length;i++) {
    const lo=rings[i-1], hi=rings[i];
    for(let j=0;j<lo.length;j++) {
      const k=(j+1)%lo.length;
      g.quad(lo[j],lo[k],hi[k],hi[j]);
    }
  }
  for(const [ring,dir] of [[rings[0],-1],[rings[rings.length-1],1]]) {
    const mid=[0,ring[0][1],0];
    for(let j=0;j<ring.length;j++) {
      const k=(j+1)%ring.length;
      g.tri(mid,ring[dir>0?j:k],ring[dir>0?k:j],[0,dir,0]);
    }
  }
  return g.build();
}
function trainChassis(engine, last) {
  const g=new Geo();
  // Wheel centres follow the track gauge. The two pivots match Train.update.
  for(const pivot of [-6.6,6.6]) {
    for(const z of [pivot-1.1,pivot+1.1]) {
      for(const side of [-1,1]) {
        const x=side*.7175;
        g.tube([x-.08,.46,z],[x+.08,.46,z],.46,.46,20,true);
      }
      g.tube([-.99,.46,z],[.99,.46,z],.11,.11,8,true);
    }
    g.box(0,.76,pivot,.58,.18,1.45);
    for(const side of [-1,1]) g.box(side*.93,.59,pivot,.10,.135,1.38);
  }
  g.box(0,.85,0,1.10,.095,9.42);
  g.box(0,.55,0,.86,.235,3.34);
  // Articulated ends meet halfway across each gap, clear of the driving cab.
  for (const dir of [-1,1]) {
    if ((engine && dir===1) || (last && dir===-1)) continue;
    g.box(0,.83,dir*10.02,.22,.115,.30);
    g.box(0,2.05,dir*10.01,.58,1.075,.302);
    for (const z of [9.98,10.12,10.26]) g.box(0,2.05,dir*z,.616,1.106,.034);
  }
  if (engine) {
    const front=(x,y)=>[x,y,9.57-(y-2.01)*.46/1.01+.012];
    for(const x of [-1.12,0,1.12]) g.tube(front(x,2.05),front(x,2.95),.026,.026,6);
    for(const y of [2.05,2.95]) g.tube(front(-1.12,y),front(1.12,y),.024,.024,6);
    for(const s of [-1,1]) {
      g.tube(front(.96*s,2.04),front(.45*s,2.245),.017,.017,5);
      g.tube(front(.19*s,2.24),front(.81*s,2.29),.018,.018,5);
      g.box(.82*s,1.47,9.796,.27,.041,.028);
    }
  } else {
    for (const s of [-1,1]) for(const dir of [-1,1]) {
      g.box(s*1.28,.974,dir*9.12,.147,.045,.465);
      g.box(s*1.411,1.88,dir*8.83,.018,.146,.017);
    }
  }
  return g;
}

export class Train {
  constructor(scene, rail) {
    this.rail = rail; this.d = 300; this.dir = 1; this.v = 0; this.wait = 0; this.n = 5; this.L = 20.6; this.stops = []; const mat = (c1, c2, loco) => std({ color: 0xffffff, roughness: .38, metalness: .25 }, { key: 'train' + loco, vhead: 'varying vec3 vO,vN2;', vert: 'vO=position; vN2=normal;', head: 'varying vec3 vO,vN2;', color: `{ vec3 p=vO,n=normalize(vN2); float px=max(length(fwidth(p)),.001),a=px*.8; vec3 c=${glc(c1)}; vec3 b=${glc(c2)}; float w=0.; float ax=abs(p.x);
      if(${loco}>.5){ c=mix(b,c,smoothstep(-a,a,p.y-1.25)); c=mix(c,${glc('#d8a51f')},1.-smoothstep(.05-a,.05+a,abs(p.y-1.28))); if(abs(n.x)>.6){ float g=min(min(p.y-1.9,2.75-p.y),min(1.05-abs(p.z-7.2),1.)); w=smoothstep(-a,a,g); float v=step(abs(p.z+.6),5.4)*step(1.75,p.y)*step(p.y,2.9); c=mix(c,c*.55,v*step(.5,fract(p.y/.09))*smoothstep(.05,.015,px)); } if(n.z>.4){ w=smoothstep(-a,a,min(min(p.y-2.05,2.95-p.y),1.12-ax)-.0)*(1.-(1.-smoothstep(.03,.03+a,ax))); float lens=min(length(vec2(ax-.95,p.y-1.05)),length(vec2(p.x,p.y-3.25)));
        float hl=1.-smoothstep(.129-a,.147+a,lens);
        c=mix(c,vec3(.68),hl);
        totalEmissiveRadiance+=hl*vec3(1.,.94,.78)*(.5+uNight*8.)*(.36+1.18*exp(-lens*lens*111.)); } }
      else { float st=smoothstep(-a,a,min(p.y-1.72,2.78-p.y)); c=mix(c,b,st); c=mix(c,${glc('#c8402c')},1.-smoothstep(.035-a,.035+a,abs(p.y-1.60))); if(abs(n.x)>.6){ float u=fract((p.z+9.)/1.9)-.5; float g=min(min(p.y-1.86,2.66-p.y),min(.74-abs(u*1.9),8.0-abs(p.z))); w=smoothstep(-a,a,g); float rim=abs(min(min(p.y-1.86,2.66-p.y),min(.74-abs(u*1.9),8.0-abs(p.z))));
        c*=1.-.54*(1.-smoothstep(.015,.036+a,rim))*(1.-smoothstep(.025,.08,a));
        w*=1.-.86*(1.-smoothstep(.013,.024+a,abs(p.y-2.42)))*(1.-smoothstep(.014,.052,a));
        float dr=max(abs(abs(p.z)-9.15)-.42,abs(p.y-1.95)-1.0);
        c*=1.-.64*(1.-smoothstep(.009,.026+a,abs(dr)))*(1.-smoothstep(.02,.075,a)); c=mix(c,b*.7,smoothstep(a,-a,dr)); w=max(w,smoothstep(a,-a,max(abs(abs(p.z)-9.15)-.24,abs(p.y-2.3)-.38))); } }
      if(p.y<.92){ c=vec3(.03,.032,.035); roughnessFactor=.8; } // Surface finish stays attached to the car through curves and reversals.
      vec2 sheet=vec2(abs(n.x)>.6?p.z:p.x,p.y);
      vec4 patina=texture2D(uNoise,sheet*vec2(.29,.047)+.32);
      float spray=(1.-smoothstep(.82,1.66,p.y))*(.1+.22*patina.a);
      float roof=smoothstep(.42,.9,n.y);
      c=mix(c,vec3(.22,.23,.24)*(.85+.3*patina.r),roof*.87);
      c=mix(c,vec3(.101,.083,.068),spray);
      roughnessFactor=clamp(roughnessFactor+.20*roof+.3*spray+.07*(patina.g-.5)-.13*uWet,.18,.94);
      metalnessFactor=mix(metalnessFactor,.44,roof);
      float seat=step(.5,fract((p.z+9.)/3.8));
      vec3 glass=mix(vec3(.012,.033,.044),vec3(.036,.072,.079),.37*seat+.56*patina.b);
      c=mix(c,glass,w); roughnessFactor=mix(roughnessFactor,.078+.034*patina.g,w); metalnessFactor*=1.-w; float cabin=step(${loco},.5);
      float ceiling=smoothstep(1.96,2.66,p.y);
      vec3 cabinLight=mix(vec3(1.,.78,.52),vec3(.91,.93,1.),.46*seat);
      totalEmissiveRadiance+=w*cabinLight*(.016+uNight*(.45+.95*ceiling)*(.77+.23*seat))*cabin; float d=texture2D(uNoise,p.zy*.12).r; c*=mix(.8,1.,smoothstep(.9,1.8,p.y+d*.5)); diffuseColor.rgb=c; }` });
    const chassis = [trainChassis(true,false),trainChassis(false,false),trainChassis(false,true)].map(g=>g.build());
    const um = std({ color: 0x24262a, roughness: .7, metalness: .4 }, { key: 'std' }); this.cars = []; const mL = mat('#e6e4dc', '#1c3f78', '1.'), mC = mat('#e8e6de', '#27508a', '0.'), gL = trainShell(true), gC = trainShell(false); mL.side = mC.side = THREE.DoubleSide;
    for (let i = 0; i < this.n; i++) { const o = new THREE.Group(), b = new THREE.Mesh(i ? gC : gL, i ? mC : mL), u = new THREE.Mesh(chassis[i===0?0:i===this.n-1?2:1], um); for (const m of [b, u]) { m.castShadow = m.receiveShadow = true; o.add(m); } if (!i) { const p = new Geo(); p.tube([-.5, 3.95, -3], [0, 4.7, -2.3], .03, .03, 5); p.tube([.5, 3.95, -3], [0, 4.7, -2.3], .03, .03, 5); p.tube([0, 4.7, -2.3], [0, 5.5, -3], .03, .03, 5); p.box(0, 5.52, -3, .85, .03, .05); p.box(0, 3.95, -4, .7, .12, 1.6); o.add(new THREE.Mesh(p.build(), um)); } scene.add(o); this.cars.push(o); }
    this.track = -2.1;
  }
  setStops(a) { this.stops = a; }
  update(dt, near) { const R = this.rail, len = this.n * this.L; if (this.wait > 0) { this.wait -= dt; this.v = 0; if (this.wait <= 0) this.depart = 1; } else { let tgt = 17; const head = this.d; let go = null; for (const s of this.stops) { const q = (s - head) * this.dir; if (q > -1 && q < 260 && this.last !== s) { tgt = Math.min(tgt, Math.sqrt(Math.max(0, 2 * .75 * q)) + .25); if (q < .6) { this.wait = 26; this.v = 0; this.last = s; this.arrive = 1; } } } this.v = lerp(this.v, tgt, 1 - Math.exp(-dt * (tgt < this.v ? 2.5 : .12))); this.d += this.v * dt * this.dir; if (this.rider && (this.dir > 0 ? this.d > R.len - 46 : this.d < 46)) { this.rider(); this.dir *= -1; this.d = this.dir > 0 ? len + 40 : R.len - len - 40; this.last = null; this.v = 12; }
    if (this.dir > 0 && this.d > R.len + len + 60) { this.dir = -1; this.d = R.len + 30; this.last = null; this.v = 14; } if (this.dir < 0 && this.d < -len - 60) { this.dir = 1; this.d = -30; this.last = null; this.v = 14; } }
    this.cars.forEach((o, i) => { const c = this.d - this.dir * (i * this.L + 10), a = R.at(c + 6.6), b = R.at(c - 6.6), vis = c > 8 && c < R.len - 8; o.visible = vis; if (!vis) return; const sx = -((a.tz + b.tz) / 2) * this.track, sz = (a.tx + b.tx) / 2 * this.track; o.position.set((a.x + b.x) / 2 + sx, (a.y + b.y) / 2 + .06, (a.z + b.z) / 2 + sz); const dx = (a.x - b.x) * this.dir, dz = (a.z - b.z) * this.dir, dy = (a.y - b.y) * this.dir; o.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ'); });
    const X = R.xing; if (X) { const q = (X.d - this.d) * this.dir; W.trainNear = q < 210 && q > -len - 14 && this.v > .1 || (q < 40 && q > -len - 8); W.xing = X; } }
  hitTest(x, z, y) { if (this.v < 1) return false; for (const o of this.cars) { if (!o.visible) continue; const dx = x - o.position.x, dz = z - o.position.z, s = Math.sin(o.rotation.y), c = Math.cos(o.rotation.y); if (Math.abs(dx * s + dz * c) < 10.2 && Math.abs(dx * c - dz * s) < 1.9 && Math.abs(y - o.position.y) < 3) return true; } return false; }
}
