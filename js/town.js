// town.js — how full the streets are and what people are about: shop streets by day, the market early and before supper, buses, doors, a chat;
// nobody ever appears where the camera could see it happen
import { clamp, lerp } from './core.js';
import { W, heightAt, groundAt, roadD, polyD, polyAt, inside } from './world.js';
import { place, attach } from './walk.js';
import { chat } from './streetLife.js';
import { free } from './access.js';

export const EYE = { x: 0, y: 0, z: 0, fx: 0, fz: 1, c: .74, on: 0 };
export function eye(cam) { const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; EYE.x = cam.position.x; EYE.y = cam.position.y; EYE.z = cam.position.z; EYE.fx = -e[8] / l; EYE.fz = -e[10] / l; EYE.c = Math.cos(Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect)); EYE.on = 1; }
/** inside the picture itself, with no margin round it */
const shown = (x, z, far) => { const dx = x - EYE.x, dz = z - EYE.z, d = Math.hypot(dx, dz) || 1; return d < far && (dx * EYE.fx + dz * EYE.fz) / d > EYE.c && seen(x, z); };
/** can the camera see somebody standing here? a house in between counts, not only the edge of the picture */
export function seen(x, z, far = 1e9) { const dx = x - EYE.x, dz = z - EYE.z, d = Math.hypot(dx, dz); if (d > far) return false; if (d < 3) return true; if ((dx * EYE.fx + dz * EYE.fz) / d < .50) return false; const n = Math.min(56, Math.ceil(d / 1.8)), y1 = heightAt(x, z) + 1.3; for (let i = 1; i < n; i++) { const t = i / n, a = EYE.x + dx * t, b = EYE.z + dz * t, y = lerp(EYE.y, y1, t); for (const q of W.cellOf(W.bg, a, b)) { const e = q.bb; if (a > e[0] && a < e[2] && b > e[1] && b < e[3] && y < (q.top || q.y + (q.h || 6)) && polyD(q.p, a, b) < 0) return false; } } return true; }

const at = (H, h) => { const i = Math.floor(h) % 24; return lerp(H[i], H[(i + 1) % 24], h % 1); };
const SHOP = [.10, .05, .03, .03, .03, .06, .18, .40, .70, .85, 1, 1, 1, 1, .95, 1, 1, 1, 1, .92, .75, .55, .34, .20], MART = [.02, .02, .02, .02, .05, .15, .45, .85, 1, 1, .9, .75, .7, .6, .6, .75, 1, 1, .9, .5, .25, .10, .04, .02], HOME = [.06, .04, .03, .03, .04, .10, .35, .80, 1, .5, .4, .4, .45, .4, .4, .7, .85, .9, .8, .6, .45, .3, .2, .1];
/** shops per street, counted once */
function survey(C) { for (const R of C.roads) R.sh = 0; const A = W.lanes || []; for (const s of W.spots || []) { if (s.type !== 'shop' && s.type !== 'market') continue; for (const l of A) { const a = l.p[0], b = l.p[1], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((s.x - a[0]) * ex + (s.z - a[1]) * ez) / (ex * ex + ez * ez || 1)); if (Math.hypot(s.x - a[0] - ex * t, s.z - a[1] - ez * t) < 4) l.sh++; } if (roadD(s.x, s.z) < 9 && roadD.seg) roadD.seg[5].sh = (roadD.seg[5].sh || 0) + 1; } for (const R of C.roads) R.den = Math.min(1, R.sh * 13 / R.len); C.sv = 1; }

/** twice a second: what each stretch of pavement near the player should hold, and how many people the picture should have */
export function plan(C, px, pz, wet) { if (!C.sv) survey(C); const h = C.hour ?? 14, sh = at(SHOP, h), mt = at(MART, h), hm = at(HOME, h), L = [], vis = []; let all = 0, sum = 0; for (const R of C.roads) { const a = R.p[0]; if (Math.hypot(a[0] - px, a[1] - pz) > 100 + R.len) continue; const w = (R.arcade ? 3 * mt : R.den * 2.6 * sh + (R.maj ? .75 : .3) * hm); for (let d = 3; d < R.len - 1; d += 7) { const [x, z] = polyAt(R, d), q = Math.hypot(x - px, z - pz); if (q > 95) continue; const s = seen(x, z), p = { R, d, x, z, q, w, s }; L.push(p); if (q < 72) { all += w; if (s) { sum += w; vis.push(p); } } } }
  const k = 1 - .4 * clamp(wet), full = clamp(all / 34) * k * lerp(.04, 1, Math.max(sh, hm * .8)), G = C.n >= 30 ? 15 : C.n >= 16 ? 12 : 7; let n = 0; for (const v of C.p) if (Math.hypot(v.x - px, v.z - pz) < 75 && seen(v.x, v.z)) { v.vs = 1; if (shown(v.x, v.z, 78)) n++; } else v.vs = 0; for (const p of L) if (!p.s) { let b = 1e9, bp = null; for (const v of vis) { const d = Math.hypot(v.x - p.x, v.z - p.z); if (d < b) { b = d; bp = v; } } p.near = b; p.to = bp; }
  let bus = null; return C.pl = { L, vis, seen: n, goal: Math.round(Math.min(G * full, sum * .8)), most: Math.max(Math.round(C.n * full), hm > .3 ? 2 : 0), sh, x: px, z: pz, bus }; }

const pickW = (r, L, f) => { let t = 0; for (const p of L) t += p.f = f(p); if (!(t > 0)) return null; t *= r(); for (const p of L) if ((t -= p.f) <= 0) return p; return null; };
/** where a shop is entered: a step outside the door and a step inside */
function door(s) { if (s.dr !== undefined) return s.dr; let b = null, bd = 2.3; for (const q of W.cellOf(W.bg, s.x, s.z)) { const P = q.p; for (let i = 0; i < P.length; i++) { const u = P[i], v = P[(i + 1) % P.length], ex = v[0] - u[0], ez = v[1] - u[1], l = Math.hypot(ex, ez); if (l < 1.6) continue; const t = clamp(((s.x - u[0]) * ex + (s.z - u[1]) * ez) / (l * l), .8 / l, 1 - .8 / l), x = u[0] + ex * t, z = u[1] + ez * t, d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = [x, z, -ez / l, ex / l]; } } } if (!b) return s.dr = null; const o = [b[0] + b[2] * .75, b[1] + b[3] * .75]; return s.dr = free(o[0], o[1], heightAt(o[0], o[1]), [], .3) ? { o, i: [b[0] - b[2] * .9, b[1] - b[3] * .9] } : null; }
const OPEN = (s, h) => s.kind === 'food' ? h > 9.5 && h < 22 : s.kind === 'market' || s.kind === 'goods' ? h > 7 && h < 20.5 : s.kind === 'play' ? h > 11 && h < 24 : h > 8.5 && h < 19.5;
const near = (C, P, f) => (W.spots || []).filter(s => Math.abs(s.x - P.x) < 72 && Math.abs(s.z - P.z) < 72 && f(s));

/** one more person: round a corner, beyond sight, out of a shop; after a cut simply where people would be */
export function more(C, any) { C.any = any; const P = C.pl; if (!P || !P.L.length) return; const r = C.r, h = C.hour ?? 14, short = P.seen < P.goal; if (r() < .3) { const v = stroller(C, any); if (v) return v; } if (any || r() < .22) { const v = C.stander(P.x, P.z, any, any && !short); if (v) return v; }
  if (!any && short && r() < .45) { if (!P.doors) P.doors = near(C, P, s => s.type === 'shop' && OPEN(s, h)); for (let k = 0; k < 6 && P.doors.length; k++) { const s = P.doors[r() * P.doors.length | 0], D = door(s); if (!D || Math.hypot(s.x - EYE.x, s.z - EYE.z) < 9 || !seen(D.o[0], D.o[1], 72) || !C.clear(D.o[0], D.o[1])) continue; const v = C.add(D.i[0], D.i[1], { thru: 1, lead: D.o, err: 'out', errT: 6 }); v.yaw = Math.atan2(D.o[0] - D.i[0], D.o[1] - D.i[1]); v.b.o.visible = false; return v; } }
  for (let k = 0; k < 14; k++) { const p = pickW(r, P.L, p => any ? (short ? (p.s && p.q < 72 ? p.w : 0) : p.q < 85 && !p.s ? p.w : p.s ? 0 : p.w * .3) : p.s ? (p.q > 86 ? p.w : 0) : p.q < 7 ? 0 : p.w * (short ? (p.near < 24 ? 8 : p.near < 45 ? 2 : .1) : 1)); if (!p) return; const R = p.R, s = r() < .5 ? 1 : -1, d = clamp(p.d + (r() - .5) * 6, 1, R.len - 1), of = (r() - .5) * .9, [x, z] = place(R, s, d, of), q = Math.hypot(x - P.x, z - P.z); if (!inside(x, z, 20) || q < 3.5 || !C.clear(x, z) || R.maj && roadD(x, z, R) < .8) continue; if (!any && seen(x, z) && Math.hypot(x - EYE.x, z - EYE.z) < 84) continue;
    let dir = r() < .5 ? 1 : -1; if (!any && r() < .85) { const g = p.to || P, a = polyAt(R, clamp(d + 9, 0, R.len)), b = polyAt(R, clamp(d - 9, 0, R.len)); dir = Math.hypot(a[0] - g.x, a[1] - g.z) < Math.hypot(b[0] - g.x, b[1] - g.z) ? 1 : -1; } const v = C.walker(x, z, { R, s, d, of, dir }); if (any) { v.sp = v.want; const t = polyAt(R, d); v.yaw = Math.atan2(t[2] * dir, t[3] * dir); if (seen(x, z, 75)) { P.seen++; v.vs = 1; } } return v; } }

/** the path round a pond: a few people walk it, one way or the other */
function ring(P) { if (P.ring !== undefined) return P.ring; const c = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]), O = []; for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2, s = Math.sin(a), u = Math.cos(a); let d = 1; while (d < 60 && polyD(P, c[0] + s * d, c[1] + u * d) < 1.8) d += .5; for (let e = 0; e < 5; e += .7) { const x = c[0] + s * (d + e), z = c[1] + u * (d + e); if (roadD(x, z) > .6 && free(x, z, groundAt(x, z), [], .4)) { O.push([x, z]); break; } } } return P.ring = O.length > 20 ? O : null; }
function stroller(C, any) { const P = C.pl; if ((C.hour ?? 14) < 7 || (C.hour ?? 14) > 21.5) return; for (const q of W.ponds || []) { if (Math.hypot(q[0][0] - P.x, q[0][1] - P.z) > 75) continue; const O = ring(q); if (!O || C.p.filter(v => v.loop === O).length >= Math.min(6, C.n * .22)) continue; for (let k = 0; k < 6; k++) { const i = C.r() * O.length | 0, [x, z] = O[i]; if (!any && seen(x, z) || !C.clear(x, z)) continue; const s = C.r() < .5 ? 1 : -1; return C.add(x, z, { loop: O, li: i, ls: s, lead: O[(i + s + O.length) % O.length], want: .85 + C.r() * .35 }); } } }

/** too many somewhere nobody looks while the street ahead is empty: one of them is let go */
export function spare(C) { const P = C.pl; if (!P || P.seen >= P.goal || C.p.length < P.most || (C.sp = (C.sp || 0) - .5) > 0 || !P.L.some(p => !p.s && p.near < 24 && p.q > 9 && p.w > .1)) return; C.sp = 5; let b = -1, bd = 24, hid = 0; C.p.forEach((v, i) => { if (v.vs || v.age < 30 || v.fest || v.lead || v.keep || v.talk > 0 || v.down > 0 || v.say && v.sayT > 0) return; hid++; const d = Math.hypot(v.x - EYE.x, v.z - EYE.z); if (d > bd && !seen(v.x, v.z)) { bd = d; b = i; } }); if (b >= 0 && hid > C.n * .22) { C.p[b].b.dispose(C.scene); C.p.splice(b, 1); } }

/** small errands along the way; answers true when the person has gone indoors or aboard */
// Stops are placed on the pavement, while buses follow the lane centre.
function curbOffset(bus,s,c) {
  const side=(bus.atStop.z-bus.z)*s-(bus.atStop.x-bus.x)*c;
  return clamp(side-.73,bus.T.W+.54,bus.T.W+2.6);
}
export function passengers(C,dt,cars,pl) {
  for(let i=C.riders.length-1;i>=0;i--){
    const v=C.riders[i], b=v.aboard;
    if(!cars.includes(b) || v.season!==W.season || Math.hypot(pl.x-b.x,pl.z-b.z)>142) {
      C.riders.splice(i,1);
      v.b.dispose(C.scene);
      continue;
    }
    if (!b.atStop || b.atStop===v.waitStop || b.dwell<1 || b.sp>.1) continue;
    if ((v.exitIn-=dt)>0) continue;
    v.exitIn=.35;
    const s=Math.sin(b.yaw), c=Math.cos(b.yaw), w=curbOffset(b,s,c);
    for (const offset of [.15,-.18,.48]) {
      const x=b.x+s*offset-c*w,z=b.z+c*offset+s*w;
      const y=groundAt(x,z,b.y+.8);
      if (roadD(x,z)<.12 || Math.abs(y-b.y)>.85 || !free(x,z,y,cars,.36) ||
          Math.hypot(x-pl.x,z-pl.z)<1 || C.p.some(q=>Math.hypot(q.x-x,q.z-z)<1.05)) continue;
      Object.assign(v,{x,y,z,yaw:b.yaw-1.18,sp:0,vx:0,vz:0,err:null,aboard:null,
        dir:v.life.r()<.5?1:-1,waitStop:null,lk:10,avoidTime:0,jam:0,spinRate:0});
      attach(v);
      v.b.g.ft={l:null,r:null};
      v.b.g.on=0;
      v.b.o.position.set(x,y,z);
      C.riders.splice(i,1); C.p.push(v);
      break;
    }
  }
}

export function boardAtStop(v,cars) {
  if (!v.waitStop || v.flee>0 || v.talk>0 || v.down>0) return false;
  for (const b of cars) {
    if (!b.service || b.atStop!==v.waitStop || !(b.dwell>1) || Math.abs(b.sp)>.1) continue;
    const s=Math.sin(b.yaw), c=Math.cos(b.yaw);
    if ((v.x-b.x)*-c+(v.z-b.z)*s<b.T.W+.25 || Math.abs(v.y-b.y)>2) continue;
    // Centres of the front and middle doors on the bus mesh are at
    // +4.335 and +0.15 m on the local Z axis.
    const f=4.335, w=b.T.W+.52;
    const x=b.x+s*f-c*w, z=b.z+c*f+s*w, dist=Math.hypot(x-v.x,z-v.z);
    const limit=Math.min(8,(b.dwell-1.25)*v.want);
    if (dist>limit) continue;
    const clear=(ax,az,bx,bz)=>{
      const steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/.25));
      for(let j=1;j<=steps;j++){
        const u=lerp(ax,bx,j/steps), h=lerp(az,bz,j/steps);
        if (!free(u,h,groundAt(u,h,v.y+.6),cars)) return false;
      }
      return true;
    };
    v.doorGoal=null;
    if (!clear(v.x,v.z,x,z)) {
      // Try a short dogleg on the door side. Never walk through the bus
      // or round the far side of a shelter when its path is blocked.
      let via=null;
      for(const along of [0,1,2.4,3.6]) {
        const u=b.x+s*along-c*(w+.26),h=b.z+c*along+s*(w+.26);
        if(Math.hypot(u-v.x,h-v.z)+Math.hypot(u-x,h-z)>limit ||
           !clear(v.x,v.z,u,h) || !clear(u,h,x,z)) continue;
        via=[u,h]; break;
      }
      if(!via) continue;
      v.lead=via; v.doorGoal=[x,z];
    } else v.lead=[x,z];
    v.err='boarding'; v.errT=b.dwell; v.boarding=b;
    v.until=undefined; v.stand=v.stop=0; v.activity=null;
    return true;
  }
  return false;
}
export function errand(C, v, dt, cars) { const r = C.r; v.age = (v.age || 0) + dt; if (v.loop) { if (v.down > 0) v.loop = v.lead = null; else if (Math.hypot(v.lead[0] - v.x, v.lead[1] - v.z) < 1 || (v.lt = (v.lt || 0) + dt) > 12) { v.li = (v.li + v.ls + v.loop.length) % v.loop.length; v.lead = v.loop[(v.li + v.ls + v.loop.length) % v.loop.length]; v.lt = 0; } return false; } if (v.until !== undefined) { v.until -= dt; if (v.stop && (v.busT = (v.busT || 0) - dt) < 0) { v.busT = .5; if(boardAtStop(v,cars)) return false; } if (v.until <= 0 || !v.stand) { v.until = undefined; v.stand = v.chat = v.stop = 0; v.face = undefined; if (!v.R) attach(v); } return false; }
  if (v.err==='boarding') {
    const b=v.boarding;
    v.errT-=dt;
    if (b.atStop!==v.waitStop || b.sp>.1 || !cars.includes(b) || v.errT<=0 ||
        v.down>0 || v.flee>0 || v.talk>0) {
      v.err=v.lead=v.boarding=v.doorGoal=null; v.stepIn=0;
      v.stand=v.stop=1; v.until=12;
    } else if (v.stepIn>0 || Math.hypot(v.lead[0]-v.x,v.lead[1]-v.z)<.48) {
      if(v.doorGoal) {
        v.lead=v.doorGoal; v.doorGoal=null;
        return false;
      }
      v.stepIn=(v.stepIn||0)+dt;
      if(v.stepIn<.5) return false;
      v.stepIn=0;
      b.boarded=(b.boarded||0)+1;
      v.aboard=b;
      v.boarding=null;
      return true;
    }
    return false;
  }
  if (v.err) { v.errT -= dt; const d = v.lead ? Math.hypot(v.lead[0] - v.x, v.lead[1] - v.z) : 0; if (d < .55 || v.errT < 0) { if (v.err === 'door' && d < .55) { v.err = 'in'; v.lead = v.inn; v.thru = 1; v.errT = 4; return false; } if (v.err === 'in' && d < .55) return true; v.err = 0; v.lead = null; v.thru = 0; attach(v); if (!v.R) v.stand = 1; } return false; }
  if (v.stand || v.fest || v.lead || v.q || v.mate || v.kid || !v.R || v.flee > 0 || v.talk > 0 || (v.lk = (v.lk ?? r() * 2) - dt) > 0) return false; v.lk = 1; const P = C.pl; if (!P) return false;
  if (v.pal) { if (r() < .035 && C.p.includes(v.pal) && Math.hypot(v.pal.x - v.x, v.pal.z - v.z) < 1.6 && roadD(v.x, v.z) > .4) { const p = v.pal, t = 9 + r() * 18; for (const [a, b] of [[v, p], [p, v]]) { a.stand = a.chat = 1; a.face = Math.atan2(b.x - a.x, b.z - a.z); a.until = t; } chat(v,p); } return false; }
  if (!P.doors) P.doors = near(C, P, s => s.type === 'shop' && OPEN(s, C.hour ?? 14)); if (!P.stops) P.stops = near(C, P, s => s.type === 'bus');
  for (const s of P.stops) if (Math.hypot(s.x - v.x, s.z - v.z) < 5 && r() < .3) { let n = 0; for (const q of C.p) if (q.stop && Math.hypot(q.x - s.x, q.z - s.z) < 6) n++; if (n > 3) continue; roadD(v.x, v.z); const g = roadD.seg, t = roadD.t; v.stand = v.stop = 1; v.waitStop=s; v.until = 25 + r() * 50; v.face = g ? Math.atan2(g[0] + (g[2] - g[0]) * t - v.x, g[1] + (g[3] - g[1]) * t - v.z) : v.yaw; return false; }
  if (r() < .5) for (const s of P.doors) { if (Math.abs(s.x - v.x) > 5 || Math.abs(s.z - v.z) > 5 || r() > .05) continue; const D = door(s); if (!D || Math.hypot(D.o[0] - v.x, D.o[1] - v.z) > 5 || [.25, .5, .75, 1].some(k => roadD(lerp(v.x, D.o[0], k), lerp(v.z, D.o[1], k)) < (v.R.maj ? .1 : -.6))) continue; v.err = 'door'; v.lead = D.o; v.inn = D.i; v.errT = 10; break; } return false; }

/** which traffic the picture lacks: looked at twice a second */
export function road(T, dt, px, pz) { if ((T.vt = (T.vt || 0) - dt) > 0) return; T.vt = .5; let n = 0; for (const v of T.cars) { v.vs = Math.hypot(v.x - EYE.x, v.z - EYE.z) < 95 && seen(v.x, v.z) ? 1 : 0; if (v.vs && v.sp > .8 && shown(v.x, v.z, 95)) n++; } const h = T.hour ?? 14; T.goal = h > 6.8 && h < 21 ? (T.n >= 40 ? 7 : T.n >= 25 ? 6 : 4) : h > 5.5 && h < 23 ? 2 : 0; if (T.calm) T.goal = 0; /* a race: the street stays as empty as it was made */ T.need = n < T.goal; if (T.cars.length > T.want() + 5) { const v = T.cars.find(v => !v.vs && v.type !== 'bus' && Math.hypot(v.x - EYE.x, v.z - EYE.z) > 40 && !seen(v.x, v.z)); if (v) v.dead = 1; } if (T.need && T.cars.length > T.n * .8) for (let k = Math.min(3, T.goal - n); k > 0; k--) { let b = -1, bd = 85; T.cars.forEach((v, i) => { const d = Math.hypot(v.x - EYE.x, v.z - EYE.z); if (!v.vs && !v.dead && d > bd && v.type !== 'bus' && !seen(v.x, v.z)) { bd = d; b = i; } }); if (b >= 0) T.cars[b].dead = 1; } }
