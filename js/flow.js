// flow.js — how the town's traffic drives. A car's front axle runs along its lane and, at junctions, along a smooth curve from one lane into the
// next; the back axle is pulled along behind it, so nothing slides or pivots. Speed comes from what lies on that path: bends, lights, other
// cars, people on a crossing. Junctions are taken by reservation: whoever's curve crosses one that is already taken waits at the line.
import { carsOverlap, slotFits } from './parking.js';
import { G, clamp, lerp, angDiff } from './core.js';
import { W, roadD, polyAt, polyD, groundAt, heightAt, inside } from './world.js';
import { settle, drive } from './vehicles.js';
import { dropCar } from './phys.js';
import { road, seen } from './town.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** streets wide enough for two cars to meet */
export const drivable = r => !r.walkOnly && !r.localAccess && (r.maj || r.c === 'r' && r.w >= 3 && r.len > 9 && !r.k);
/** which way every drivable road leads: a road whose far end goes nowhere is only entered by somebody who wants to stop there */
export function survey(T) { T.res = new Map(); T.byR = new Map(); { const C = T.cl = W.nodes.map((_, i) => i), find = i => C[i] === i ? i : C[i] = find(C[i]); for (const r of W.roads) if (drivable(r) && (r.len < 18 || r.len - r.ta - r.tb < 10)) C[find(r.a)] = find(r.b); T.big = new Map(); for (let i = 0; i < C.length; i++) { const c = find(i); T.big.set(c, (T.big.get(c) || 0) + 1); } } const L = T.net = [...W.roads, ...W.over].filter(drivable), deg = W.nodes.map((_, i) => W.inc[i].filter(([r]) => drivable(r)).length), edge = i => !inside(W.nodes[i][0], W.nodes[i][1], 70); let more = 1; for (const r of L) r.cul = [0, 0]; while (more) { more = 0; for (const r of L) for (const [e, n] of [[1, r.b], [0, r.a]]) { if (r.cul[e]) continue; if (edge(n)) continue; if (!W.inc[n].some(([q, s]) => q !== r && drivable(q) && !(q.cul && q.cul[s > 0 ? 1 : 0]))) { r.cul[e] = 1; more = 1; } } }
  for (const r of L) if ((r.cul[0] || r.cul[1]) && r.len < 34) r.no = 1; /* a stub too short to turn in is left to those who live there */
  // Roads.paint registers each crossing only after closely spaced duplicates are discarded.
  for (const r of L) r.zeb ??= [0,0];
  T.deg = deg;
}

/** cubic from pose to pose, sampled by length */
export function curve(p0, t0, p3, t3) { const D = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]), th = Math.abs(angDiff(Math.atan2(t0[0], t0[1]), Math.atan2(t3[0], t3[1]))), h = D * (th < .1 ? .333 : Math.min(.667, .6667 * Math.tan(th / 4) / Math.sin(th / 2))), a = [p0[0] + t0[0] * h, p0[1] + t0[1] * h], b = [p3[0] - t3[0] * h, p3[1] - t3[1] * h], n = Math.max(5, Math.min(20, Math.ceil(D / 1.4))), P = []; let s = 0; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t, x = c0 * p0[0] + c1 * a[0] + c2 * b[0] + c3 * p3[0], z = c0 * p0[1] + c1 * a[1] + c2 * b[1] + c3 * p3[1]; if (i) s += Math.hypot(x - P[i - 1][0], z - P[i - 1][1]); P.push([x, z, 0, 0, s]); } for (let i = 0; i <= n; i++) { const p = P[Math.max(0, i - 1)], q = P[Math.min(n, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; P[i][2] = (q[0] - p[0]) / l; P[i][3] = (q[1] - p[1]) / l; } P[0][2] = t0[0]; P[0][3] = t0[1]; P[n][2] = t3[0]; P[n][3] = t3[1]; return { P, L: s }; }
const along = (c, u, o) => { const P = c.P; let k = 1; while (k < P.length - 1 && P[k][4] < u) k++; const a = P[k - 1], b = P[k], t = clamp((u - a[4]) / (b[4] - a[4] || 1)); o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; o[3] = a[3] + (b[3] - a[3]) * t; const l = Math.hypot(o[2], o[3]) || 1; o[2] /= l; o[3] /= l; return o; };

/** lane centre, metres right of the middle line */
const lane = (T, v, R) => { let o = T.off(v, R); if (v.type === 'bus' && R.lanes < 2) o = Math.min(o, R.w - v.T.W - .25); return o; };
const pt = (R, dir, d, o) => { const q = polyAt(R, clamp(dir > 0 ? d : R.len - d, 0, R.len)), x = q[2] * dir, z = q[3] * dir; return [q[0] - z * o, q[1] + x * o, x, z]; };
const setBack = (R, e) => e ? R.tb : R.ta;
// The next reservation is requested only after leaving the current turn.
// Look through the turn so a short block still gets a braking approach.
export function nextApproach(v, approach, reaction) {
  const turn=v.con || v.cn;
  if (!turn || turn.join || !turn.nx?.[0]) return Infinity;
  const [road,dir]=turn.nx;
  const end=dir>0?1:0, node=end?road.b:road.a;
  if (road.len>70 || (W.inc[node].length<3 && !W.signalAt.has(node))) return Infinity;
  const start=v.con ? -v.cu : v.R.len-turn.a1-v.d;
  const line=Math.max(2.75,(setBack(road,end)||0)+(road.zeb[end]?5.9:.7));
  const room=start+turn.L+road.len-turn.a2-line-(v.T.L-v.T.wbz[0])-v.sp*reaction;
  // Keep rolling through the current junction. Its exit must not be blocked.
  return Math.sqrt(3.4**2+2*approach*Math.max(0,room));
}
/** the curve through the junction ahead: how far before the node it starts, how far after it ends, and its shape */
export function plan(T, v, R, dir, o1, nx) { const [N, d2] = nx, h0 = T.roads.dir([R, dir > 0 ? -1 : 1]), h1 = T.roads.dir([N, d2]), i0 = [-h0[0], -h0[1]], cr = i0[0] * h1[1] - i0[1] * h1[0], dt = i0[0] * h1[0] + i0[1] * h1[1], th = Math.atan2(cr, dt), at = Math.abs(th), big = v.T.kind === 3 ? 1.6 : v.T.kind === 2 ? 1.1 : 1; // Match the lane actually reached, including when an adjacent car prevented a lane change.
  let o2 = lane(T, v, N);
  if (R.lanes > 1 && N.lanes > 1) {
    const from = o1 > (R.w-.5)*.505 ? 1 : 0;
    o2 = T.off({lane:from},N);
  }
  let A = setBack(R, dir > 0 ? 1 : 0), B = setBack(N, d2 > 0 ? 0 : 1), a1 = Math.max(A, 2.5), a2 = Math.max(B, 2.5); if (at > .35) { const k = Math.tan(Math.min(at, 2.4) / 2) * 4.6 * big, r = th > 0; if (r) { a1 = Math.max(a1, k + o2 * .75); a2 = Math.max(a2, k + o1 * .75); } } a1 = Math.min(a1, R.len * .46); a2 = Math.min(a2, N.len * .46); const p = pt(R, dir, R.len - a1, o1), q = pt(N, d2, a2, o2), c = curve(p, [p[2], p[3]], q, [q[2], q[3]]); c.a1 = a1; c.a2 = a2; c.o1 = o1; c.o2 = o2; c.th = th; c.nx = nx; // Allow for rear-wheel offtracking and the front overhang of a bus.
  c.W = v.T.W + (v.type === 'bus' ? .65 : 0); let k = 0; for (let i = 1; i < c.P.length; i++) { const g = Math.abs(wrap(Math.atan2(c.P[i][2], c.P[i][3]) - Math.atan2(c.P[i - 1][2], c.P[i - 1][3]))) / Math.max(.4, c.P[i][4] - c.P[i - 1][4]); k = Math.max(k, g); } c.v = Math.sqrt(2.3 / Math.max(k, .012)); return c; }

/** a point u metres further along what lies ahead */
const O4 = [0, 0, 0, 0];
function ahead(v, u, o = O4, fixedLane = false) { if (v.con) { const r = v.con.L - v.cu; if (u <= r) return along(v.con, v.cu + u, o); u -= r; const p = pt(v.con.nx[0], v.con.nx[1], v.con.a2 + u, v.con.o2); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = p[3]; return o; } const r = v.R.len - (v.cn ? v.cn.a1 : 0) - v.d; if (u <= r || !v.cn) { const w = fixedLane ? 0 : v.sl * Math.max(0, u), e = v.to - v.o, p = pt(v.R, v.dir, v.d + u, v.o + (e > w ? w : e < -w ? -w : e)); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = p[3]; return o; } u -= r; if (u <= v.cn.L) return along(v.cn, u, o); u -= v.cn.L; const p = pt(v.cn.nx[0], v.cn.nx[1], v.cn.a2 + u, v.cn.o2); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = p[3]; return o; }

/** put a car on its lane with both axles in line */
export function seat(T, v) { v.o = lane(T, v, v.R); const f = v.T.wbz[0], p = pt(v.R, v.dir, v.d, v.o); v.yaw = Math.atan2(p[2], p[3]); v.x = p[0] - p[2] * f; v.z = p[1] - p[3] * f; v.rx = v.x + p[2] * v.T.wbz[1]; v.rz = v.z + p[3] * v.T.wbz[1]; v.y = groundAt(v.x, v.z, heightAt(v.x, v.z) + .9); v.to = v.o; v.sl = .2; v.con = v.cn = null; v.vx = Math.sin(v.yaw) * v.sp; v.vz = Math.cos(v.yaw) * v.sp; settle(v, 1); }
/** pick up the lane again from wherever the car happens to stand */
export function rejoin(T, v, reach = 11) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), f = v.T.wbz[0], x = v.x + s * f, z = v.z + c * f; let b = null, bd = 14; for (const e of W.cellOf(W.rg, x, z)) { const r = e[5]; if (!drivable(r)) continue; const dx = e[2] - e[0], dz = e[3] - e[1], t = clamp(((x - e[0]) * dx + (z - e[1]) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(x - e[0] - dx * t, z - e[1] - dz * t), al = (dx * s + dz * c) / (Math.hypot(dx, dz) || 1), w = d + (1 - Math.abs(al)) * 6; if (r.oneWay && al*r.oneWay<0) continue; if (w < bd) { bd = w; b = [r, r.s[e[6]] + t * (r.s[e[6] + 1] - r.s[e[6]]), al >= 0 ? 1 : -1]; } } if (!b) return false; const [r, d, dir] = b; v.to = v.o; v.sl = .2; v.R = r; v.dir = dir; const d0 = dir > 0 ? d : r.len - d, to = Math.min(d0 + reach, r.len - Math.min(r.len * .3, setBack(r, dir > 0 ? 1 : 0) + 1)); if (to < d0 + 3.5) return false; v.lane = 0; v.next = null; v.cn = null; const o = v.o = v.to = lane(T, v, r), q = pt(r, dir, to, o); if (Math.abs(angDiff(v.yaw, Math.atan2(q[2], q[3]))) > 1.9) return false; const C = curve([x, z], [s, c], q, [q[2], q[3]]); C.nx = [r, dir]; C.a2 = to; C.o2 = o; C.v = 3.6; C.join = 1; v.con = C; v.cu = 0; v.d = d0; v.rx = v.x + s * v.T.wbz[1]; v.rz = v.z + c * v.T.wbz[1]; return true; }

/** do two curves come within a car's width of each other? */
const HIT = new Map(); const key = (R, dir, c) => R.i * 4 + (dir > 0 ? 0 : 2) + '>' + c.nx[0].i + (c.nx[1] > 0 ? 'a' : 'b') + (c.o1 * 4 | 0) + '.' + (c.o2 * 4 | 0) + '/' + c.W + '/' + c.a1.toFixed(1) + '/' + c.a2.toFixed(1);
function cross(a, b) { if (a.src === b.src) {
    if (Math.abs(a.o1-b.o1)<1) return false;
    if (a.nx[0] === b.nx[0]) return (a.o1-b.o1)*(a.o2-b.o2) <= 0 || Math.abs(a.o2-b.o2)<a.W+b.W+.2;
  }
  const k = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id; let h = HIT.get(k); if (h !== undefined) return h; h = false; const m = a.W+b.W+.32 + .32*Math.max(Math.abs(a.th),Math.abs(b.th)); for (const p of a.P) { for (const q of b.P) if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < m * m) { h = true; break; } if (h) break; } if (HIT.size > 6000) HIT.clear(); HIT.set(k, h); return h; }

/** may this car go into the junction now? */
/** Do not reserve a turn into a queue that leaves the rear of this vehicle in the junction. */
export function exitClear(T, v, c) {
  const [road, dir] = c.nx;
  const edge = Math.max(c.a2, setBack(road, dir > 0 ? 0 : 1) || 0);
  // Cars already committed to this exit are still indexed under their old road.
  // Count the space they will take before admitting another vehicle to the same lane.
  let committed = 0;
  for (const o of T.cars) {
    if (o === v || o.dead) continue;
    const turn = o.con || (o.at !== undefined && T.res.get(o.at)?.get(o));
    if (!turn || turn.nx[0] !== road || turn.nx[1] !== dir ||
        Math.abs(turn.o2-c.o2) > o.T.W+v.T.W+.25) continue;
    if (turn.src === c.src && !o.con && o.d < v.d) continue;
    committed += 2*o.T.L + 1.9;
  }
  if (committed && committed+edge+2*v.T.L > road.len) return false;
  for (const o of T.byR.get(road) || []) {
    if (o === v || o.dir !== dir || o.con || o.dead) continue;
    if (road.lanes > 1 && Math.abs(o.o-c.o2) > o.T.W+v.T.W+.25) continue;
    const rear = o.d - o.T.wbz[0] - o.T.L;
    const room = o.sp < 1.5 ? 2*v.T.L + 1.9 : 2.5 + Math.max(0,v.sp-o.sp)*1.6;
    if (rear < edge+room+committed) return false;
  }
  return true;
}

// When an exit has stayed full for most of a signal cycle, try a legal
// alternative before the turn starts. It must still obtain a reservation.
function divert(T,v,n) {
  const R = v.R;
  let best, score = -Infinity;
  for (const [road,dir] of W.inc[n]) {
    if (road.oneWay && dir!==road.oneWay || road === R || road === v.next[0] || road.no || !drivable(road) ||
        road.cul?.[dir>0?1:0] || (v.type==='bus' && (!road.maj || road.w<3.4))) continue;
    const turn = plan(T,v,R,v.dir,v.o,[road,dir]);
    if (Math.abs(turn.th)>2.4 || R.len-v.d < turn.a1+v.T.L-v.T.wbz[0]+.25) continue;
    if (R.lanes>1 && Math.abs(turn.th)>.45 && (turn.th>0)!==!!v.lane) continue;
    turn.src = v.cn.src;
    if (!exitClear(T,v,turn)) continue;
    const weight = (road.maj ? 1 : 0) + Math.cos(turn.th);
    if (weight > score) { best = turn; score = weight; }
  }
  if (!best) return;
  best.id = key(R,v.dir,best);
  v.next = best.nx; v.cn = best;
  v.scan = v.nodeT = 0; v.g0 = null;
}

function enter(T, v, n, c) {
  const one = T.big.get(n) > 1;
  const S = T.res.get(n) || T.res.set(n,new Map()).get(n);
  if (S.has(v)) return true;
  for (const [o,q] of S) if (!o.dead && (one && q.src !== c.src || cross(c,q))) return false;
  // Allow a waiting approach to take the next gap even in a continuous stream.
  // The winner still has to pass the exit, signal and crossing checks.
  for (const o of T.cars) {
    if (o === v || o.dead || o.con || !o.cn || o.at === n || !(o.nodeT > 2) ||
        o.why !== 'node' || o.nodeT < (v.nodeT || 0) ||
        o.nodeT === v.nodeT && o.n > v.n || T.cl[o.dir>0 ? o.R.b : o.R.a] !== n) continue;
    if ((one ? o.cn.src !== c.src : cross(c,o.cn)) && exitClear(T,o,o.cn)) return false;
  }
  if (!exitClear(T,v,c)) return false;
  const [N,d2] = c.nx;
  if (!one && N.len < v.T.L*2+9 && drivable(N)) {
    const far = T.cl[d2 > 0 ? N.b : N.a], Q = T.res.get(far);
    if (far !== n && Q) for (const o of Q.keys()) if (o !== v && o.sp < .3) return false;
  }
  S.set(v,c);
  if (v.at !== undefined && v.at !== n) {
    if (v.at0 !== undefined) drop(T,v,v.at0);
    v.at0 = v.at; v.at0R = v.R;
  }
  v.at = n; v.atT = T.t;
  return true;
}

const drop = (T, v, n) => { const S = T.res.get(n); if (S) S.delete(v); };
/** where this car will be u metres from now */
export const predict = (v, u, o) => ahead(v, u, o);
export function leave(T, v) { if (v.at0 !== undefined) { drop(T, v, v.at0); v.at0 = undefined; } if (v.at === undefined) return; drop(T, v, v.at); v.at = undefined; }

/** people on, or about to step on, a crossing */
export const ZEB = new Map(), zk = (r, e) => r.i * 2 + e;

// Stable preferences follow the driver across short links. Weather only
// increases the gap and reduces cruising speed, never the emergency brake.
export function driverStyle(v) {
  const calm=clamp(v.id??.5), long=v.T.L>2.7;
  return {
    cruise:1.06-.18*calm-(long?.045:0),
    seconds:1.08+.49*calm+(long?.24:0),
    accel:(long?1.60:2.05)-.42*calm,
    reaction:.15+.41*calm,
    approach:1.85-.40*calm
  };
}
export function flow(T, dt, pl, peds) {
  const wet=clamp(G.uWet.value*.63+G.uRain.value*.5+G.uSnow.value*.65);
  const dark=G.uNight.value;
  if (!T.stops) T.stops = (W.spots || []).filter(s => s.type === 'bus'); T.t += dt; W.simT = T.t; if ((T.gc = (T.gc || 0) - dt) < 0) { T.gc = 2; const S = new Set(T.cars); for (const m of T.res.values()) for (const v of m.keys()) if (!S.has(v)) m.delete(v); } const px = pl.x, pz = pl.z, all = T.cars, F = W.trainNear, X = W.xing, hr = T.hour === undefined ? 14 : T.hour;
  const want0 = T.want(); if ((T.jt = (T.jt || 0) - dt) < 0) { T.jt = 1; knots(T,pl,peds); } T.curb = roadD(px, pz, null, true) > .1 && roadD(px, pz) > -.4; road(T, dt, px, pz); if (all.length < want0 + (T.need ? 4 : 0) && T.r() < dt * (T.need ? 9 : 2)) T.spawn(px, pz); kerbLife(T, dt, px, pz);
  const B = T.byR = new Map(); for (const v of all) if (v.R) (B.get(v.R) || B.set(v.R, []).get(v.R)).push(v);
  for (let i = all.length - 1; i >= 0; i--) { const v = all[i], D = Math.hypot(v.x - px, v.z - pz); if (D > 380 || v.dead || D > 255 && !v.vs && T.r() < dt * .5 && !seen(v.x, v.z)) { leave(T, v); all.splice(i, 1); continue; } v.lights = G.uNight.value > .25 || G.uRain.value > .4 || G.uFogD.value.x > .0012;
    if (v.hit > 0) { v.hit -= dt; leave(T, v); drive(v, { steer: 0, gas: 0, brake: .5, hand: 0 }, dt, null); v.sp = Math.max(0, v.fw); v.off = 1; if (v.hit <= 0) { if (v.sp > 1 || v.up !== undefined && v.up < .8) v.hit = .4; else { dropCar(v); v.honk = .6; v.sp = 0; v.hold = 1.2; v.pitch = v.roll = 0; if (!rejoin(T, v)) { v.lost = 1; } } } continue; }
    if (v.rx === undefined) seat(T, v); if (v.lost) { v.sp = 0; v.blink = Math.floor(T.t) % 2 ? 1 : -1; if ((v.lost += dt) > 3 && (v.lost > 12 && D > 45 || !(W.inView && W.inView(v.x, v.z)))) v.dead = 1; else if (v.lost > 5 && rejoin(T, v, 16)) v.lost = 0; settle(v, 1 - Math.exp(-dt * 12)); continue; }
    const R = v.R, end = v.dir > 0 ? 1 : 0, n = end ? R.b : R.a, nc = T.cl[n]; if (!v.next) { v.next = T.choose(v); v.cn = null; if (R.lanes > 1 && v.next[0]) { const h0 = T.roads.dir([R, end ? -1 : 1]), h1 = T.roads.dir(v.next), c = -(h0[0] * h1[1] - h0[1] * h1[0]); if (Math.abs(c) > .45 && R.len-v.d > 28) v.lane = c > 0 ? 1 : 0; } }
    const stopping = v.next[0] === null || v.park; // the lateral place in the road: lane, pull-in at a stop, a wide berth round whatever stands in the way
    if (v.yieldT > 0 && (v.yieldT -= dt) <= 0) v.pull = 0;
    const oldOffset = v.o;
    let to = lane(T, v, R); if (v.con || v.d > v.berthE || v.berthR !== R) v.berth = undefined; if (v.berth !== undefined) to = v.berth; if (v.pull) to = Math.min(R.w - v.T.W - .25, to + v.pull); if (v.park && v.park.d - v.d < 15) to = v.park.o; if (v.cn && !v.con && !v.park && R.len - v.cn.a1 - v.d < 9) { if (v.berth === undefined && !(v.yieldT > 0)) to = v.o; if (Math.abs(v.cn.o1 - v.o) > .04) v.cn = null; } if (!v.con && R.lanes > 1 && Math.abs(to - v.o) > .8) for (const o of T.byR.get(R) || []) if (o !== v && o.dir === v.dir && crossesLane(v, o, to) && Math.abs(o.d - v.d) < (o.T.L + v.T.L) + 2 + Math.max(0, (o.d < v.d ? o.sp - v.sp : v.sp - o.sp)) * 2) { to = Math.abs(v.o - lane(T, { lane: 0, type: v.type, T: v.T }, R)) < Math.abs(v.o - lane(T, { lane: 1, type: v.type, T: v.T }, R)) ? lane(T, { lane: 0, type: v.type, T: v.T }, R) : lane(T, { lane: 1, type: v.type, T: v.T }, R); break; } v.to = to; v.sl = v.park ? .36 : v.berth !== undefined ? (v.sp < 2.5 ? .6 : .34) : .16; if (!v.con && Math.abs(to - v.o) > .005) { const m = v.rev > 0 ? 0 : v.sp * v.sl * dt; // Modulate lateral speed at the beginning and end of a lane change.
        const laneMove=R.lanes>1 && !v.park && v.berth===undefined && !v.pull;
        const rate=laneMove ? Math.min(1,Math.sqrt(Math.abs(to-v.o)*1.3)) : 1;
        v.laneEase=laneMove ? lerp(v.laneEase||0,rate,1-Math.exp(-dt*4)) : 1;
        const amount=m*v.laneEase;
        v.o += clamp(to - v.o, -amount, amount); }
    if(Math.abs(to-v.o)<.01 || v.con) v.laneEase=0;
    if (!v.con && !stopping && !v.cn) { v.cn = plan(T, v, R, v.dir, v.con ? v.o : Math.abs(v.o - to) > .25 && R.len - v.d > 25 ? to : v.o, v.next); v.cn.src = R.i * 2 + end; v.cn.id = key(R, v.dir, v.cn); }
    // --- speed limits: the street, the zone in front of a school, humps, the bend ahead
    const style=v.driver??=driverStyle(v);
    const roadSpeed=R.c==='m'?11:R.maj?14.5:6.5;
    const cruise=roadSpeed*style.cruise*(1-.15*wet-.035*dark);
    // A change of road class is approached progressively.
    v.cruise=lerp(v.cruise??v.want,cruise,1-Math.exp(-dt*.9));
    let want=Math.min(v.cruise,roadSpeed*1.07);
    if (W.zoneAt && W.zoneAt(v.x, v.z) >= 0) want = Math.min(want, 8.1); if (!R.maj) want = Math.min(want, 6.5); if (R.humps) for (const b of R.humps) { const q = (end ? b : R.len - b) - v.d; if (q > -3 && q < 30) want = Math.min(want, 4.2 + Math.max(0, q) * .40); } const br = style.approach*(1-.18*wet), lim = (vc, u) => { want = Math.min(want, Math.sqrt(vc * vc + 2 * br * Math.max(0, u))); }; if (v.con) { lim(v.con.v, 0); if (v.con.join) want = Math.min(want, 3.4); } else if (v.cn) lim(v.cn.v, R.len - v.cn.a1 - v.d - 1); if (v.berth !== undefined) want = Math.min(want, 4.5); if (v.bend) want = Math.min(want, Math.max(2.2, v.bend));   if (v.sirenT > 0) { v.sirenT -= dt; want = Math.min(want, 3); }
    want=Math.min(want,nextApproach(v,br,style.reaction));
    // --- what stands on the path
    let gap = 99, gv = 0, by = null; const ov = v.T.L - v.T.wbz[0], put = (g, sp, w) => { if (g < gap) { gap = g; gv = sp; by = w; } };
    if ((v.scan = (v.scan || 0) - dt) <= 0) { v.scan = v.sp<.12 && v.wait>1 ? .13+v.id*.05 : .075+v.id*.025; look(T, v, pl, peds, D); } else if (v.g0) v.g0[0] += (v.g0[1] - v.sp) * dt; if (v.g0) put(v.g0[0], v.g0[1], v.g0[2]);
    // --- the junction: stop line, lights, reservation, people crossing
    const needsTurn = !v.con && v.cn && (W.inc[n].length>2 || R.lanes>1 && v.cn.nx[0].lanes<2);
    // A new curve after avoiding a parked vehicle can cross a previously
    // compatible lane. Reserve the actual curve before entering.
    if (needsTurn && v.at === nc) {
      const reserved = T.res.get(nc)?.get(v);
      if (reserved?.src === v.cn.src && reserved.id !== v.cn.id) {
        drop(T,v,nc); v.at = undefined;
      }
    }
    if (!v.con && v.cn) { const ta = setBack(R, end), zeb = R.zeb[end], line = Math.max(zeb ? ta + 5.9 : ta + .7, v.cn.a1 + .25) + ov, u = R.len - line - v.d, sg = W.signalAt.get(n); if (u < 46 && (u > -2.6 || needsTurn && v.at !== nc)) { let ok = true, why = ''; if (sg && v.at === nc && u > -.4) { const L = T.roads.light(sg, R.i, G.uTime.value); if (L && u > v.sp * v.sp / (L === 2 ? 11 : 7) - .1) leave(T, v); } const mine = v.at === nc;
        // Approach an unreserved junction ready to stop, especially when
        // its exit is occupied. Keep the normal reservation distance.
        if (needsTurn && !mine && u>0) {
          if (v.checkedTurn!==v.cn || T.t>=v.checkExit) {
            v.checkedTurn=v.cn;
            v.checkExit=T.t+.24;
            v.exitBusy=!exitClear(T,v,v.cn);
          }
          // Leave room for the driver's reaction before a reservation is
          // confirmed. The stop line itself stays in its original position.
          lim(v.exitBusy?1.4:sg?5:3.4,u-v.sp*style.reaction);
        }
        if (sg && !mine) { const L = T.roads.light(sg, R.i, G.uTime.value); if (L === 2 || L === 1 && u > v.sp * v.sp / 7 && !(v.cn.th < -.4 && u < 1.5 && v.sp < 1)) { ok = false; why = 'light'; } }
        // A turning vehicle must wait outside the box if people are still crossing its exit.
        const [outRoad,outDir] = v.cn.nx, outEnd = outDir > 0 ? 0 : 1;
        const crossing = outRoad.zeb?.[outEnd] && ZEB.get(zk(outRoad,outEnd));
        if (ok && crossing?.on && crossing.t > T.t-.3 && u > v.sp*v.sp/7) {
          ok = false; why = 'zebra';
          if (mine && v.at0 === undefined) leave(T,v);
        }
        if (ok && zeb && u > -1) {
          const z = ZEB.get(zk(R,end));
          // After a queue builds, group new requests at the kerb. Anyone
          // already crossing keeps priority until the road is clear.
          if (!sg && z && z.t > T.t-.3 && v.wait>8 && v.why==='zebra' &&
              u<6 && (z.resume || 0)<T.t-8) z.resume=T.t+4;
          if (z && z.t > T.t-.3 && (z.on || !sg && u > v.sp*v.sp/5.5)) {
            ok = false; why = 'zebra';
            if (mine && u > 0 && v.at0 === undefined) leave(T,v);
          }
        }
        // A stopped follower should never book the entire intersection from behind a queue.
        if (ok && u > 0 && by && gap < u+1.5 && gv < .5 && v.sp < .5) {
          if (mine && v.at0 === undefined) leave(T,v);
          ok = false; why = 'queue';
        }
        if (ok && mine && v.at0 === undefined && u > .1 && v.sp < .3 && !exitClear(T,v,v.cn)) { leave(T,v); ok = false; why = 'node'; }
        if (ok && !mine && u < Math.max(7, v.sp*1.5 + v.sp*v.sp/5)) {
          if (needsTurn) {
            if (v.hold > 0 || !enter(T,v,nc,v.cn)) { ok = false; why = 'node'; }
          }
        }

        if (why === 'node' && !mine && v.wait > 18 && u > 0 && v.sp < .1 &&
            T.t > (v.retryAt || 0) && !exitClear(T,v,v.cn)) {
          v.retryAt = T.t + 8;
          divert(T,v,n);
        }
        v.nodeT = why === 'node' && v.sp < .3 ? (v.nodeT || 0) + dt : 0; if (!ok && why !== 'queue') put(Math.max(.05, u), 0, why); if (mine && v.sp < .2 && u > 0 && T.t - v.atT > 10) leave(T, v); } }
    { const c = v.con && !v.con.join ? v.con : v.cn, N = c && c.nx[0], e = c && (c.nx[1] > 0 ? 0 : 1); if (N && N.zeb && N.zeb[e]) { const z = ZEB.get(zk(N, e)); if (z && z.on && z.t > T.t - .3) { const u = (v.con ? v.con.L - v.cu : R.len - c.a1 - v.d + c.L) + N.zeb[e] - 2.6 - c.a2 - ov; if (u > -1 && u < 22) put(Math.max(.05, u), 0, 'zebra'); } } }
    if (stopping && !v.con) { const u = (v.park ? v.park.d : R.len - 7) - v.d; lim(1, u); put(Math.max(.05, u + .3), 0, 'park'); }
    // --- buses call at their stops, trains go first, the police want through
    if (v.type === 'bus' && !v.con) { if (v.dwell > 0) { v.dwell -= dt; put(.05, 0, 'stop'); v.blink = 1; v.pull = .8; if (v.dwell <= 0) { v.dwell = -.01; v.pull = v.call = 0; } } else if (!(v.dwell < 0 && (v.dwell -= dt) > -20)) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); let hit = 0; const last = v.served; if (!(last && Math.hypot(last.x - v.x, last.z - v.z) < 110 && T.t - v.servedT < 90)) for (const q of T.stops) { const dx = q.x - v.x, dz = q.z - v.z, f = dx * s + dz * c, l = dx * c - dz * s; if (l > 1 || l < -8.5 || f < -1 || f > 34 || all.some(o => o !== v && o.type === 'bus' && !o.dead && (o.dwell > 0 || o.call) && Math.hypot(o.x - q.x, o.z - q.z) < 42)) continue; hit = v.call = 1; v.pull = f < 22 ? .8 : 0; if (f < 2.6 && v.sp < 1.2) { v.dwell = 5 + T.r() * 5; v.served = q; v.servedT = T.t; } else put(Math.max(.05, f - .4), 0, 'stop'); break; } if (!hit) v.pull = v.call = 0; if (!v.dwell) v.dwell = 0; } }
    if (F && X) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = X.x - v.x, dz = X.z - v.z, f = dx * s + dz * c; if (f > 5 && f < 45 && Math.abs(dx * c - dz * s) < 6) put(Math.max(.05, f - 9 - v.T.L), 0, 'train'); } if (v.hold > 0) { v.hold -= dt; put(.05, 0, 'hold'); }
    // --- follow: the intelligent-driver rule, with a limit on how hard the pedal is stamped
    const s0 = by === 'light' || by === 'node' || by === 'zebra' || by === 'stop' || by === 'park' ? .35 : 1.9, ss = s0 + Math.max(0, v.sp * (style.seconds+.46*wet) + v.sp * (v.sp - gv) / 4.6); let a = style.accel * (1 - Math.pow(v.sp / Math.max(want, .5), 4) - (gap < 90 ? Math.pow(ss / Math.max(gap, .25), 2) : 0)); if (gap < .4) a = Math.min(a, -4); // Avoid treating a lower target on the next link like an obstacle.
    // Preserve full braking when the stopping room is genuinely short.
    const fixedStop=by==='node' || by==='light';
    if (fixedStop && gap>s0 && v.sp>.3) {
      // Approach a known stop line with a continuous deceleration profile.
      // Leave a response interval, and retain the stronger emergency request
      // whenever there is not enough space for a comfortable stop.
      const room=gap-s0-.18*v.sp;
      const stop=v.sp*v.sp/(2*Math.max(.05,room));
      if (stop<3 && room>.1) {
        const cruise=style.accel*(1-Math.pow(v.sp/Math.max(want,.5),4));
        a=Math.min(cruise,-stop*1.12);
      }
    }
    if (a < -3.3 && gap > 2.5) {
      const closing=Math.max(0,v.sp*v.sp-gv*gv);
      const needed=closing/(2*Math.max(.1,gap-s0-.3*v.sp));
      const bend=v.cn ? Math.max(0,v.sp*v.sp-v.cn.v*v.cn.v)/
        (2*Math.max(1,R.len-v.cn.a1-v.d)) : 0;
      if (by!=='ped' && by!=='player' && by!=='zebra') {
        const curve=v.bend && v.bend<v.sp ? (v.sp-v.bend)*.9 : 0;
        a=Math.max(a,-Math.max(3.3,needed*1.18,bend*1.18,curve));
      }
    }
    a = clamp(a, -8.5, 2.2); 
    // Hold the brake at a settled stop instead of creeping millimetres
    // every frame. Release once, after an individual observation delay.
    if (!v.con && !v.park && !(v.rev>0) && v.sp<.19 && gap<s0+.28 && gv<.18 && a<.34) {
      v.sp=0; v.ac=0; v.release=style.reaction;
    } else if (v.release>0) v.release=Math.max(0,v.release-dt);
    if (v.release>0 && !v.sp) a=Math.min(a,0);
    // Ease into normal braking. Never delay hard braking at a short gap.
    const prev = v.ac || 0, urgent = gap < .4 || a < -3.5 || gap < v.sp*.6;
    const response = lerp(prev, a, gap < .4 ? 1 : 1 - Math.exp(-dt * (a < prev ? 16 : 4)));
    v.ac = urgent ? response : clamp(response, prev - 5*dt, prev + 3.8*dt);
    if (!v.sp && v.ac < 0) v.ac = 0;
    v.brake = lerp(v.brake || 0, v.ac < -.6 ? 1 : v.sp < .3 ? .7 : 0, 1 - Math.exp(-dt*10)); v.sp = Math.max(0, v.sp + v.ac * dt); if (v.sp < .06 && a <= 0) v.sp = 0; v.why = by;
    const waiting = v.wait || 0;
    if (v.sp < .2 && gap < 6) { v.wait = (v.wait || 0) + dt; const thing = by && by.T ? by : by === 'player' && v.wait > 5 ? { x: pl.x, z: pl.z, yaw: v.yaw, T: { W: .5, L: .5 }, player: 1 } : null; if (thing && thing.dwell > 0 && v.wait > 11) thing.dwell = Math.min(thing.dwell, .02); /* the driver sees the queue in the mirror */ if (thing && (thing.parked || thing.player || thing.lost || thing.hit > 0 || thing.dwell > 0) && !v.con) { if (v.wait > (thing.parked ? .8 : thing.dwell > 0 ? 1.2 : 3) && v.berth === undefined) { berth(T, v, thing); if (v.berth !== undefined) v.wait = 0; } if (v.wait > 4 && T.r() < dt * .35) v.honk = .5; } else if (by === 'player' && v.wait > 3 && T.r() < dt * .3) v.honk = .5; if (v.wait > 40 && D > 70 && !(W.inView && W.inView(v.x, v.z)) && by !== 'light') v.dead = 1; } else v.wait = 0;

    if (v.sp > .6) v.jamT = Math.max(0, (v.jamT || 0) - dt * 2); else if (by && by !== 'light' && by !== 'zebra' && by !== 'stop' && by !== 'park' && by !== 'train' && by !== 'hold') { v.jamT = (v.jamT || 0) + dt; if (v.jamT > 20 && !seen(v.x, v.z)) v.dead = 1; if (v.berth !== undefined && !v.con && v.wait > 1.2 && !(v.rev > 0) && !(v.reverseDelay > 0) && canBack(T,v,pl,peds)) { v.rev = 2.2; v.reverseDelay = 8; } }
    const c0 = v.con || v.cn, tn = c0 && !c0.join ? c0.th : 0; if (v.type !== 'bus' || !(v.dwell > 0)) v.blink = v.park ? 1 : v.con && v.con.join ? -1 : Math.abs(tn) > .4 && (v.con || R.len - v.d < 48) ? Math.sign(tn) : v.berth !== undefined ? -1 : 0;
    // --- move: the front axle along the path, the back axle after it
    if (v.reverseDelay > 0) v.reverseDelay -= dt;
    if (v.rev > 0 && !canBack(T,v,pl,peds)) v.rev = 0;
    let m = v.sp * dt;
    // A short link can start beyond the painted stop line. Never enter the
    // turn on residual speed when the next junction has not granted entry.
    if (needsTurn && v.at !== nc && !stopping && m >= R.len-v.cn.a1-v.d) {
      m = Math.max(0,R.len-v.cn.a1-v.d-.02);
      v.sp = 0; v.ac = 0; v.scan = 0;
    }
    if (m > 0 && !(v.rev > 0)) {
      const obstacle = blockedMove(T,v,m);
      if (obstacle) {
        v.o=oldOffset; v.why=obstacle; v.brake=1; v.scan=0;
        // Include close-range stops in back-up and diversion decisions.
        v.wait=waiting+dt;
        m=v.sp=v.ac=0;
      }
    }
    if (v.rev > 0 && !v.con) { v.rev -= dt; m = -1.1 * dt; v.sp = 0;
      // Steer toward the free shoulder while actually backing, never slide in place.
      const lateral = v.yieldT > 0 ? clamp(v.to-v.o,0,.46*dt) : 0;
      v.o += lateral;
      v.rx += Math.sin(v.yaw)*m - Math.cos(v.yaw)*lateral;
      v.rz += Math.cos(v.yaw)*m + Math.sin(v.yaw)*lateral; v.wait = 0; v.g0 = null; v.scan = 0; } if (m) { if (v.con) { v.cu += m; if (v.cu >= v.con.L) { const c = v.con, x = v.cu - c.L; if (c.join) { v.d = c.a2 + x; v.con = null; v.o = v.to = c.o2; } else { v.from = n; v.R = c.nx[0]; v.dir = c.nx[1]; v.d = c.a2 + x; v.o = v.to = c.o2; v.con = v.cn = null; v.next = null; const S = v.R; v.lane = S.lanes > 1 && v.o > (S.w-.5)*.505 ? 1 : 0; v.want = (S.c === 'm' ? 11 : S.maj ? 14.5 : 6.5) * (.85 + T.r() * .28); } } } else { v.d += m; if (v.cn && v.d >= R.len - v.cn.a1 && !stopping) { v.cu = v.d - (R.len - v.cn.a1); v.con = v.cn; v.cn = null; } }
      const p = ahead(v, 0), f = v.T.wbz[0], b = v.T.wbz[1], wb = f - b; let dx = p[0] - v.rx, dz = p[1] - v.rz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; v.rx = p[0] - dx * wb; v.rz = p[1] - dz * wb; const y1 = Math.atan2(dx, dz); v.yr = angDiff(v.yaw, y1) / dt; v.yaw = y1; v.x = v.rx - dx * b; v.z = v.rz - dz * b; v.steer = lerp(v.steer, clamp(angDiff(y1, Math.atan2(p[2], p[3])), -.66, .66), 1 - Math.exp(-dt * 12)); } else v.yr = 0;
    v.fw = m / Math.max(dt,1e-5);
    v.vx = Math.sin(v.yaw) * v.fw; v.vz = Math.cos(v.yaw) * v.fw;
    if (v.at0 !== undefined && (v.R !== v.at0R || v.con || v.d > v.T.wbz[0] + v.T.L + 3)) { drop(T, v, v.at0); v.at0 = undefined; } if (v.at !== undefined && !v.con && v.at !== nc && v.d > v.T.wbz[0] + v.T.L + .6 + (setBack(v.R, v.dir > 0 ? 0 : 1) || 0) * .6) leave(T, v); if (v.at !== undefined && v.at === nc && v.sp < .1 && T.t - v.atT > 30) leave(T, v);
    if (stopping && !v.con && v.sp < .25 && v.d > (v.park ? v.park.d : R.len - 7) - 1.6) arrive(T, v, i, D);
    const damp = 1 - Math.exp(-dt*6.3); v.spin += m / v.T.wr; v.pitch = lerp(v.pitch, clamp(-v.ac * .004, -.03, .03), damp); v.roll = lerp(v.roll, clamp(v.steer * v.sp * .006, -.04, .04), damp); if (D < 160 || (v.n + (T.t * 20 | 0)) % 4 === 0) { settle(v, 1 - Math.exp(-dt * 12)); v.y = lerp(v.y, v.gy, 1 - Math.exp(-dt * 16)); v.p.y = v.y; } else { v.p.x = v.x; v.p.z = v.z; } } }

/** the nearest thing on the path: cars as three discs, people where they will be in a second */
// The coarse path samples can miss a bumper sweeping across a tight
// bend. Check the actual next chassis pose before advancing either axle.
const nextPose = {}, front = [0,0,0,0];
function blockedMove(T,v,m) {
  let ready=false;
  for (const q of T.cars) {
    if (q===v || q.dead || Math.abs(q.y-v.y)>2) continue;
    const reach=v.T.L+q.T.L+1.5+m;
    if (Math.abs(q.x-v.x)>reach || Math.abs(q.z-v.z)>reach) continue;
    if (!ready) {
      const p=ahead(v,m,front,true), dx=p[0]-v.rx, dz=p[1]-v.rz;
      const k=v.T.wbz[0]/(Math.hypot(dx,dz)||1);
      nextPose.T=v.T; nextPose.yaw=Math.atan2(dx,dz);
      nextPose.x=p[0]-dx*k; nextPose.z=p[1]-dz*k;
      ready=true;
    }
    if (carsOverlap(nextPose,q,.02) && !carsOverlap(v,q,.02)) return q;
  }
}
const CIR = []; function look(T, v, pl, peds, D) { const H = Math.max(12, v.sp * v.sp / 4.4 + 9), n = Math.ceil(H / 1.5) + 1, ov = v.T.L - v.T.wbz[0], mw = v.T.W, P = v.pp || (v.pp = []); for (let i = 0; i < n; i++) ahead(v, i * 1.5, P[i] || (P[i] = [0, 0, 0, 0])); v.bend = 99; for (let i = 1; i < n - 2; i++) { const a = P[i - 1], b = P[i + 2], th = Math.abs(angDiff(Math.atan2(a[2], a[3]), Math.atan2(b[2], b[3]))); if (th > .06) v.bend = Math.min(v.bend, Math.sqrt(2.4 * 4.5 / th + 3 * Math.max(0, i * 1.5 - 1.5))); } let g = 99, gv = 0, who = null; const hx = Math.sin(v.yaw), hz = Math.cos(v.yaw), test = (x, z, r, sp, w) => { if (Math.abs(x - v.x) > H + 9 || Math.abs(z - v.z) > H + 9) return; for (let i = 0; i < n; i++) { const p = P[i], dx = x - p[0], dz = z - p[1], f = dx * p[2] + dz * p[3], l = Math.abs(dx * p[3] - dz * p[2]); if (l > r || f > 1.5 && i < n - 1 || f < (i ? -r : -ov * .5)) continue; const q = i * 1.5 + f - ov - (w.T ? w.T.W * .9 : .4); if (q < g) { g = q; gv = sp; who = w; } return; } };
  const car = (o, sp, m) => { const s = Math.sin(o.yaw), c = Math.cos(o.yaw), al = s * hx + c * hz, k = o.T.L - o.T.W * .9, r = mw + o.T.W + (al < -.6 && !o.parked ? .02 : m); for (const e of [-1, 0, 1]) test(o.x + s * k * e, o.z + c * k * e, r, Math.max(0, sp * al), o); };
  for (const o of T.cars) { if (o === v || Math.abs(o.x - v.x) > H + 9 || Math.abs(o.z - v.z) > H + 9) continue; car(o, o.sp, .20); } for (const o of pl.cars) { if (o === v) continue; car(o, Math.max(0, o.fw || 0), .28); if (o.skin === 1 && !o.player && !o.parked && Math.hypot(o.x - v.x, o.z - v.z) < 38 && (o.x - v.x) * hx + (o.z - v.z) * hz < 4) { v.sirenT = 1.6; if (v.R.w - v.T.W - .3 > v.o && !v.con) v.pull = .9; } else if (!(v.yieldT > 0) && v.pull && v.type !== 'bus' && !(v.sirenT > 0)) v.pull = 0; } for (const o of T.block || []) if (o !== v) car(o, 0, v.con ? -.12 : .12);
  const man = (x, z, vx, vz, w, wide) => { test(x, z, mw + wide, 0, w); test(x + vx * .7, z + vz * .7, mw + wide * .7, 0, w); test(x + vx * 1.4, z + vz * 1.4, mw + wide * .5, 0, w); if (v.con || Math.abs(v.steer) > .12) { const dx = x - v.x, dz = z - v.z, f = dx * hx + dz * hz, l = dx * hz - dz * hx; if (Math.abs(l) < mw + 1.1 && Math.abs(f) < v.T.L + 1.6) v.bend = Math.min(v.bend, 2.2); } }; if (!pl.inCar) man(pl.x, pl.z, pl.vx || 0, pl.vz || 0, 'player', T.curb ? .4 : .62); if (D < 130) for (const p of peds) if (!p.hidden && Math.abs(p.x - v.x) < H + 6 && Math.abs(p.z - v.z) < H + 6) { const sp = p.moved ?? p.sp ?? 0, al = Math.abs(Math.sin(p.yaw) * hx + Math.cos(p.yaw) * hz); if (!p.go && (sp < .3 || al > .8)) { const o = p.ob || (p.ob = { T: { W: .3, L: .3 }, parked: 1, ped: 1, yaw: 0 }); o.x = p.x; o.z = p.z; test(p.x, p.z, mw + .34, al > .8 ? sp * Math.sign(Math.sin(p.yaw) * hx + Math.cos(p.yaw) * hz) : 0, o); } else man(p.x, p.z, p.vx ?? Math.sin(p.yaw) * sp, p.vz ?? Math.cos(p.yaw) * sp, 'ped', .5); } if (who && who.T && (who.parked || who.lost) && !v.con && !v.park) { berth(T, v, who); if (v.berth === undefined && g > 3) g -= 3; } v.g0 = g < 90 ? [g, gv, who] : null; }


// A detour around a stationary obstacle can span more than one lane.
// Include intermediate lanes, even if the target itself is unoccupied.
export function crossesLane(v, other, target) {
  const clearance=Math.max(2, v.T.W+other.T.W+.12);
  return Math.abs(other.o-target)<clearance ||
    (other.o-v.o)*(other.o-target)<0;
}

// Never remove the obstacle from perception to get out of a deadlock.
function canBack(T, v, pl, peds) {
  if (v.con || v.park || v.d < v.T.L+v.T.wbz[0]+3 || v.sp > .25) return false;
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
  const behind = o => {
    if (v === o || o.hidden || Math.abs(o.y-v.y)>2) return false;
    const x = o.x-v.x, z = o.z-v.z, f = -x*s-z*c;
    if (f <= 0) return false;
    // Project the other vehicle on both axes. A parallel parked car
    // beside the lane should not occupy its full length across the lane.
    const a = (o.yaw ?? 0)-v.yaw, sn = Math.abs(Math.sin(a)), cs = Math.abs(Math.cos(a));
    const length = o.T ? cs*o.T.L+sn*o.T.W : .55;
    const width = o.T ? cs*o.T.W+sn*o.T.L : .55;
    const lateral = x*c-z*s;
    return f < v.T.L+length+3.4 && lateral < v.T.W+width+.5 &&
      lateral > -v.T.W-width-.5-side;
  };
  const tail = v.T.L + 1.2, side = Math.min(.85,Math.max(0,v.R.w-v.T.W-.35-v.o));
  const x = v.x-s*tail-c*side, z = v.z-c*tail+s*side;
  for (const b of W.cellOf(W.bg,x,z)) if (polyD(b.p,x,z) < v.T.W+.3) return false;
  let unsafe = false;
  W.near(W.solids,x,z,k => { if (!k.off && Math.hypot(k.x-x,k.z-z) < k.r+v.T.W+.3) unsafe = true; });
  return !unsafe && (pl.inCar || !behind(pl)) && !peds.some(behind) && !pl.cars.some(behind) &&
    !T.cars.some(behind) && !T.near(v.x,v.z,18).some(behind);
}

function knots(T, pl, peds) {
  for (const v of T.cars) {
    if (!(v.wait > 2.5)) continue;
    const chain = [v];
    let q = v.why;
    while (q?.T && q.R && !q.parked && q.wait > 2 && chain.length < 12 && !chain.includes(q)) {
      chain.push(q); q = q.why;
    }
    if (!chain.includes(q)) continue;
    const ring = chain.slice(chain.indexOf(q));
    if (ring.length < 2 || ring.some(c => c.dead || c.rev > 0)) continue;
    // Pick just one driver to yield.
    const give = ring.sort((a,b)=>b.n-a.n).find(c => canBack(T,c,pl,peds));
    if (give) {
      leave(T,give); give.rev = 1.9; give.hold = 3.4;
      give.pull = Math.max(0,give.R.w-give.T.W-.35-lane(T,give,give.R));
      give.yieldT = 4.5;
    } else {
      const out = ring.find(c => c.wait > 12 && !seen(c.x,c.z));
      if (out) out.dead = 1;
    }
    return;
  }
}

/** round something that will not move: only when nobody is coming the other way */
function berth(T, v, o) { const R = v.R, q0 = polyAt(R, clamp(v.dir > 0 ? v.d : R.len - v.d, 0, R.len)), du = clamp((o.x - q0[0]) * q0[2] * v.dir + (o.z - q0[1]) * q0[3] * v.dir, 0, 40), q = polyAt(R, clamp(v.dir > 0 ? v.d + du : R.len - v.d - du, 0, R.len)), tx = q[2] * v.dir, tz = q[3] * v.dir, lat = (o.x - q[0]) * -tz + (o.z - q[1]) * tx, al = Math.abs(Math.sin(o.yaw) * tx + Math.cos(o.yaw) * tz), ho = o.T.W * al + o.T.L * Math.sqrt(Math.max(0, 1 - al * al)), to = lat - ho - v.T.W - (o.ped ? .5 : .34); if (to < -(R.w - v.T.W) - .4) return; if (to < v.o - .1 && to < 1.4) for (const k of T.cars) if (k !== v && k.R === R && k.dir !== v.dir && !k.con && to + k.o < v.T.W + k.T.W + .12) { const f = R.len - k.d - v.d; if (f > -4 && f < 16 + k.sp * 4) return; } if (R.len - v.d < 9 && !(v.wait > 3)) return; const E = v.d + du + (o.x - q[0]) * tx + (o.z - q[1]) * tz + o.T.L * al + o.T.W * Math.sqrt(Math.max(0,1-al*al)) + v.T.wbz[0] - v.T.wbz[1] + .8; if (v.berth === undefined || v.berthR !== R) { v.berth = to; v.berthE = E; v.berthR = R; } else { v.berth = Math.min(v.berth, to); v.berthE = Math.max(v.berthE, E); } }

/** end of the line: the car is left at the kerb and somebody gets out */
function arrive(T, v, i, D) { if (!v.park) { // a street that ends: round and back again, or simply gone where nobody is looking; never left standing in the way
    const R = v.R, d0 = R.len - v.d, nd = -v.dir; if (D > 230 || !inside(v.x, v.z, 60) || v.type === 'bus' && D > 40 || !seen(v.x, v.z)) { v.dead = 1; return; } if (d0 + 7 > R.len * .8) { if (!(v.hold > 0)) v.hold = 2; return; } const s = Math.sin(v.yaw), c = Math.cos(v.yaw), o = lane(T, v, R), q = pt(R, nd, d0 + 7, o), C = curve([v.x + s * v.T.wbz[0], v.z + c * v.T.wbz[0]], [s, c], q, [q[2], q[3]]); C.nx = [R, nd]; C.a2 = d0 + 7; C.o2 = o; C.v = 2.2; C.join = 1; v.dir = nd; v.d = d0; v.o = v.to = o; v.con = C; v.cu = 0; v.next = v.cn = null; return; }
  // Another car or pedestrian can occupy a space after it was selected.
  // Check the final pose before converting the moving car to a parked obstacle.
  if (!slotFits(v) || T.near(v.x,v.z,16).some(o=>o!==v && carsOverlap(v,o,.15)) ||
      (W.folk || []).some(p=>!p.hidden && Math.abs(p.y-v.y)<2 &&
        carsOverlap(v,{x:p.x,z:p.z,yaw:0,T:{W:.35,L:.35}}))) {
    T.slots.push(v.kerb);
    v.park = v.kerb = v.cn = v.g0 = null;
    v.scan = v.wait = 0;
    return;
  }
  leave(T, v); T.cars.splice(i, 1); v.park = null; v.vx = v.vz = v.sp = v.fw = 0; v.parked = 1; v.blink = 0; v.brake = 0; v.lights = false; v.con = v.cn = v.next = null; v.rx = undefined; v.steer = 0; T.parked.push(v); T.idx(v); if (T.onArrive && D < 90) T.onArrive(v); }

/** the kerb is alive: now and then a parked car pulls out, and one that is passing takes an empty place */
function kerbLife(T, dt, px, pz) { if (!T.slots) T.slots = []; T.kt = (T.kt === undefined ? 4 : T.kt) - dt; if (T.kt > 0) return; T.kt = 5 + T.r() * 9; const clear = (x, z, yaw, skip) => { const s = Math.sin(yaw), c = Math.cos(yaw); for (const o of T.near(x + s * 4, z + c * 4, 14)) { if (o === skip) continue; const dx = o.x - x, dz = o.z - z, f = dx * s + dz * c, l = dx * c - dz * s; if (Math.abs(l) < 1.7 && f > -5.2 && f < 11.5) return false; } return true; };
  if (T.r() < .5) { const L = T.near(px, pz, 120).filter(v => v.kerb && !v.own && !v.keep && !v.ghost && !(v.hit > 0) && Math.hypot(v.x - px, v.z - pz) > 9); for (let k = 0; k < 8 && L.length; k++) { const v = L[T.r() * L.length | 0]; if (!clear(v.x, v.z, v.yaw, v)) continue; const s = Math.sin(v.yaw), c = Math.cos(v.yaw); if (T.cars.some(o => { const dx = o.x - v.x, dz = o.z - v.z, f = dx * s + dz * c; return Math.abs(dx * c - dz * s) < 6 && f > -26 && f < 16; })) continue; if (T.cars.length >= T.n + 3) return; v.sp = 0; if (!rejoin(T, v, 13)) continue; dropCar(v); if (T.loose) T.loose.delete(v); T.unidx(v); v.parked = 0; T.slots.push(v.kerb); v.kerb = undefined; v.hold = 2.2; v.want = 11; v.wait = 0; v.susp = v.susp || [0, 0, 0, 0]; T.cars.push(v); return; } }
  else { const C = T.cars.filter(v => v.type !== 'bus' && v.skin !== 1 && !v.con && !v.park && v.R.maj && v.R.lanes < 2 && Math.hypot(v.x - px, v.z - pz) < 170); for (const v of C) for (let k = 0; k < T.slots.length; k++) { const q = T.slots[k]; if (q.R !== v.R || q.dir !== v.dir) continue; const u = q.d - v.d; if (u < 16 + v.sp * 2 || u > 60 || !clear(q.x - Math.sin(q.yaw) * 6, q.z - Math.cos(q.yaw) * 6, q.yaw)) continue; const parked = { ...q, T:v.T, y:heightAt(q.x,q.z) };
    if (!slotFits(parked,q) || T.near(q.x,q.z,16).some(o=>carsOverlap(parked,o,.35))) continue;
    T.slots.splice(k, 1); v.park = { ...q, d: q.d + v.T.wbz[0] }; v.kerb = q; return; } } }

/** which way next: mostly straight on, rarely into a street that leads nowhere; buses keep to the wide ones */
export function choose(T, v) { const end = v.dir > 0 ? 1 : 0, n = end ? v.R.b : v.R.a; if (!inside(W.nodes[n][0], W.nodes[n][1], 45)) return [null, 0]; const h = T.roads.dir([v.R, end ? -1 : 1]), bus = v.type === 'bus'; let best = null, bw = 0; for (const e of W.inc[n]) { const [r, s] = e; if (r.oneWay && s!==r.oneWay || r === v.R || r.no || !drivable(r)) continue; const d = T.roads.dir(e), al = -(h[0] * d[0] + h[1] * d[1]); if (al < -.8) continue; let w = Math.pow(Math.max(.03, (al + 1) / 2), 1.3) * (.35 + T.r()) * (r.w / 5) * (r.maj ? 1 : .16); if (r.cul && r.cul[s > 0 ? 1 : 0]) w *= .02; { let k = 0; for (const o of T.byR.get(r) || []) if (o.sp < .3 && o.wait > 3) k++; if (k > 1) w *= .08; } /* nobody turns into a queue */ if (bus) w *= r.w < 3.4 || !r.maj ? .001 : al < .7 && r.w < 4.4 ? .1 : 1; if (w > bw) { bw = w; best = e; } } return best ? [best[0], best[1] > 0 ? 1 : -1] : [null, 0]; }

/** no street that carries traffic may be shut by what is parked in it: one car's width stays open past every one of them */
export function passage(T) { let n = 0; const L = new Map(); for (const v of [...T.block]) { const e = roadD(v.x, v.z), s = roadD.seg; if (!s) continue; const r = s[5], d = r.s[s[6]] + roadD.t * (r.s[s[6] + 1] - r.s[s[6]]), q = polyAt(r, d), lat = (v.x - q[0]) * -q[3] + (v.z - q[1]) * q[2], al = Math.abs(Math.sin(v.yaw) * q[2] + Math.cos(v.yaw) * q[3]), hw = v.T.W * al + v.T.L * Math.sqrt(Math.max(0, 1 - al * al)), hl = v.T.L * al + v.T.W * Math.sqrt(Math.max(0, 1 - al * al)), a = lat - hw, b = lat + hw, room = Math.max(a + r.w, r.w - b), A = L.get(r) || L.set(r, []).get(r); let bad = room < 2.5 || !r.maj && (d - hl < 18 && r.ta || r.len - d - hl < 18 && r.tb); for (const o of A) if (!bad && Math.abs(o.d - d) < o.hl + hl + 4) { const lo = Math.max(a, o.a), hi = Math.min(b, o.b), g1 = lo - hi, all = [-r.w, Math.min(a, o.a)], g2 = all[1] - all[0], g3 = r.w - Math.max(b, o.b); if (Math.max(g1, g2, g3) < 2.5) bad = true; } if (bad) { T.unidx(v); n++; } else A.push({ d, hl, a, b }); } return n; }
