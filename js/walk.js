// walk.js — where people on foot go: along the pavement, round the corner on their own side, over the road only at a crossing,
// and round a car that is parked half on the kerb
import { G, clamp, lerp } from './core.js';
import { W, roadD, polyAt, polyD } from './world.js';
import { ZEB, zk, predict } from './flow.js';
// Both people and vehicles use metres. T.W / T.L are already half extents.
export function separateCar(p, car, radius) {
  const dx = p.x - car.x, dz = p.z - car.z;
  if (Math.abs(dx) > car.T.L + 1 || Math.abs(dz) > car.T.L + 1 ||
      p.y > car.y + 1.3 || p.y < car.y - 2) return;
  const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
  const x = dx * c - dz * s, z = dx * s + dz * c;
  const ex = car.T.W + radius - Math.abs(x), ez = car.T.L + radius - Math.abs(z);
  if (ex <= 0 || ez <= 0) return;
  const side = ex < ez ? (x < 0 ? -ex : ex) : 0;
  const end = ex < ez ? 0 : (z < 0 ? -ez : ez);
  p.x += c * side + s * end;
  p.z += c * end - s * side;
}

// Check a short arc of possible paths, keeping the chosen side until past the obstacle.
// A crossing keeps its original signal and destination even during a detour.
const aim = [0, 0, 1];
export function steerWalk(v, tx, tz, dt, cars, people, pl) {
  const dx = tx - v.x, dz = tz - v.z, dist = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);
  v.avoidTime = (v.avoidTime || 0) - dt;
  if (v.avoidTime <= 0 || Math.cos(angle - v.aimAngle) < .65) {
    v.avoidTime = .13; v.aimAngle = angle;
    const reach = Math.min(dist, 1.45 + Math.min(v.sp, 2) * .52);
    const boxes = [], discs = [];
    for (const c of cars) {
      if (Math.abs(c.x-v.x) > reach+c.T.L+1 || Math.abs(c.z-v.z) > reach+c.T.L+1 ||
          Math.abs(v.y-c.y) > 2 || Math.abs(c.fw ?? c.sp) > 1.2) continue;
      boxes.push([c.x-v.x,c.z-v.z,Math.sin(c.yaw),Math.cos(c.yaw),c.T.W+.43,c.T.L+.43]);
    }
    W.near(W.solids,v.x,v.z,o => {
      if (!o.off && Math.abs(o.x-v.x) < reach+o.r+.5 && Math.abs(o.z-v.z) < reach+o.r+.5 &&
          (o.y0 === undefined || v.y > o.y0-.3 && v.y < o.y1)) discs.push([o.x-v.x,o.z-v.z,o.r+.37]);
    });
    // Start easing off before a crossing walker enters the hard clearance
    // radius. Test relative motion, so companions moving together keep pace.
    const pace = Math.max(.95, v.sp), ux = Math.sin(angle)*pace, uz = Math.cos(angle)*pace;
    let courtesy = 1;
    const person = p => {
      const x = p.x-v.x, z = p.z-v.z;
      if (p === v || p.hidden || Math.abs(x)>3 || Math.abs(z)>3 || Math.abs(v.y-p.y)>1.5) return;
      const vx=p.vx || 0, vz=p.vz || 0, rx=ux-vx, rz=uz-vz;
      const t=(x*rx+z*rz)/Math.max(.001,rx*rx+rz*rz);
      if (t>0 && t<1.25 && x*ux+z*uz>0 && Math.abs(vx*uz-vz*ux)>.35) {
        const miss=Math.hypot(x-rx*t,z-rz*t);
        if (miss<1) courtesy=Math.min(courtesy,.45+.55*Math.max(miss,t/1.25));
      }
      discs.push([x,z,p === pl ? .79 : .68,vx,vz]);
    };
    for (const p of people) person(p);
    if (!pl.inCar) person(pl);
    const clearance = yaw => {
      const sx = Math.sin(yaw), sz = Math.cos(yaw);
      const n = Math.ceil(reach / .34);
      for (let i=1; i<=n; i++) {
        const f = reach*i/n, x = sx*f, z = sz*f;
        for (const [cx,cz,s,c,w,l] of boxes) {
          const a = Math.abs((x-cx)*c-(z-cz)*s)-w, b = Math.abs((x-cx)*s+(z-cz)*c)-l;
          if (a<0 && b<0 && Math.max(a,b) <= Math.max(Math.abs(cx*c-cz*s)-w,Math.abs(cx*s+cz*c)-l)) return f-.001;
        }
        for (const [cx,cz,r,vx=0,vz=0] of discs) {
          const t = Math.min(.78, f/Math.max(.85,v.sp)), a = x-cx-vx*t, b = z-cz-vz*t;
          if (a*a+b*b < Math.min(r*r,cx*cx+cz*cz)) return f-.001;
        }
        if (i%2 || i===n) for (const b of W.cellOf(W.bg,v.x+x,v.z+z))
          if (polyD(b.p,v.x+x,v.z+z)<.34 && polyD(b.p,v.x+x,v.z+z)<polyD(b.p,v.x,v.z)) return f-.001;
      }
      return reach;
    };
    let best = clearance(angle), score = best, turn = 0;
    if (best < reach) {
      for (const a of [.37,.72,1.10,1.53,1.98]) {
        for (const side of [-1,1]) {
          const d = clearance(angle+side*a);
          const q = d - a*.24 + (side === v.passSide ? .18 : 0) + (d === reach ? .35 : 0);
          if (q > score) { score = q; turn = side*a; best = d; }
        }
        if (best === reach) break;
      }
    }
    if (turn) { v.passSide = Math.sign(turn); v.passUntil = 1.2; }
    else if (v.passUntil > 0 && (v.passUntil -= .13) <= 0) v.passSide = 0;
    v.avoidTurn = turn;
    v.avoidPace = best < reach ? clamp((best-.27)/.85,.12,courtesy) : courtesy;
  }
  const a = angle + v.avoidTurn;
  aim[0] = v.x + Math.sin(a); aim[1] = v.z + Math.cos(a); aim[2] = v.avoidPace;
  return aim;
}


const oOf = r => r.maj ? r.w + 1.5 : Math.max(.5, r.w - .42);
/** a point beside road r: s=1 right of its own direction */
const beside = (r, s, d, o) => { const [x, z, tx, tz] = polyAt(r, clamp(d, 0, r.len)); return [x - tz * s * o, z + tx * s * o]; };
/** the streets that meet at a node in the order you pass them walking round it */
const ARMS = new Map(); function arms(n) { let A = ARMS.get(n); if (A) return A; A = W.inc[n].filter(([r]) => !r.k && r.len > 5).map(([r, sg]) => { const p = polyAt(r, sg > 0 ? Math.min(9, r.len) : Math.max(0, r.len - 9)), q = W.nodes[n], x = p[0] - q[0], z = p[1] - q[1], l = Math.hypot(x, z) || 1, e = sg > 0 ? 0 : 1, zb = r.zeb && r.zeb[e]; return { r, sg, e, x: x / l, z: z / l, a: Math.atan2(z, x), zb, d: Math.min(zb || (e ? r.tb : r.ta) + 1.4, r.len * .45) }; }).sort((a, b) => a.a - b.a); ARMS.set(n, A); return A; }
const at = (a, so, o) => beside(a.r, so * a.sg, a.e ? a.r.len - a.d : a.d, o ?? oOf(a.r));
/** where the two pavements meet at a corner */
function corner(n, a, so, b) { const N = W.nodes[n], oa = oOf(a.r), ob = oOf(b.r), p = [N[0] - a.z * so * oa, N[1] + a.x * so * oa], q = [N[0] + b.z * so * ob, N[1] - b.x * so * ob], det = a.x * b.z - a.z * b.x; if (Math.abs(det) < .3) return null; const u = ((q[0] - p[0]) * b.z - (q[1] - p[1]) * b.x) / det; if (u < -1 || u > 14) return null; const k = [p[0] + a.x * u, p[1] + a.z * u]; for (const c of W.cellOf(W.bg, ...k)) if (polyD(c.p, ...k) < .4) return null; return k; }

/** at the end of a street: a list of points to walk through, some of them across a road, and the street to go on along */
export function route(C, v) { const R = v.R, e = v.dir > 0 ? 1 : 0, n = e ? R.b : R.a, A = arms(n), i = A.findIndex(a => a.r === R && a.e === e), q = v.q = []; v.node = n; const turn = () => { v.dir *= -1; v.d = clamp(v.d, .5, R.len - .5); v.q = null; }; if (i < 0 || A.length < 2) return turn(); let so = v.s * A[i].sg, k = i; const go = (a, s2) => { v.nx = [a.r, s2 * a.sg, a.e ? a.r.len - a.d : a.d, a.sg]; };
  const over = (a, s0) => { const p = at(a, s0), t = at(a, -s0); q.push([p[0], p[1]], [t[0], t[1], a.r, a.e, p[0], p[1]]); }; if (C.r() < .22 && (A[i].zb || !R.maj)) { over(A[i], so); so = -so; if (C.r() < .3) { go(A[i], so); return; } }
  const W0 = A.map((a, j) => j === i ? 0 : (a.r.maj ? 3 : a.r.w > 2 ? 1.4 : .5) * (.3 + C.r())); let t = 0; W0.forEach((w, j) => { if (w > W0[t]) t = j; }); for (let g = 0; g < A.length; g++) { const j = (k + so + A.length) % A.length, a = A[k], b = A[j], c = A.length > 1 && corner(n, a, so, b); if (c) q.push(c); if (j === t || j === i) { const near = j === i ? 0 : C.r() < .7 || !(b.zb || !b.r.maj); q.push(at(b, -so)); if (!near && j !== i) { over(b, -so); go(b, so); } else go(b, -so); return; } if (b.zb || !b.r.maj) over(b, -so); else { q.push(at(b, -so)); go(b, -so); return; } k = j; } turn(); }

/** may somebody step off the kerb? green man, or nobody close enough to matter */
const PP = [0, 0, 0, 0]; function clearRoad(r, e, n, mx, mz, cars, ax, az, bx, bz, pace) { const sg = W.signalAt.get(n), need = Math.hypot(bx-ax,bz-az) / pace; if (sg && r.maj && W.lightOf) { if (W.lightOf(sg, r.i, G.uTime.value) !== 2 || W.walkLeft && W.walkLeft(sg, r.i, G.uTime.value) < need + 1) return false; } for (const c of cars) { if (c.parked) continue; const dx = mx - c.x, dz = mz - c.z, sp = Math.abs(c.fw ?? c.sp ?? 0); if (sp < .4 && !(c.ac > .4)) continue; if (!c.player && c.rx !== undefined && c.R && !(c.hit > 0) && Math.hypot(dx, dz) < 45) { if (c.why === 'zebra' && sp < 1) continue; const H = Math.max(sp, 2.5) * Math.min(need, 3) + c.T.L + 1, ex = bx - ax, ez = bz - az, ll = ex * ex + ez * ez || 1; let bad = false; for (let u = 0; u < H && !bad; u += 1.6) { predict(c, u, PP); const t = clamp(((PP[0] - ax) * ex + (PP[1] - az) * ez) / ll); if (Math.hypot(PP[0] - ax - ex * t, PP[1] - az - ez * t) < c.T.W + .7) bad = true; } if (bad) return false; continue; } const s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = dx * s + dz * k, l = Math.abs(dx * k - dz * s); if (l < r.w + 1.5 && f > -4 && f < (c.T ? c.T.L : 2) + 1.5 + sp * Math.min(need, 2.6) && !(!c.player && c.why === 'zebra' && f > 4 + sp * sp / 5)) return false; } return true; }
const mark = (r, e, on) => { if (!r.zeb || !r.zeb[e]) return; const k = zk(r, e), t = W.simT || 0; let z = ZEB.get(k); if (!z) ZEB.set(k, z = { t: -9, on: 0 }); if (z.t !== t) { z.t = t; z.on = 0; } if (on) z.on = 1; };

/** the player counts too */
export function playerAt(x, z) { const d = roadD(x, z, null, true), s = roadD.seg; if (!s || d > 2) return; const r = s[5]; if (!r.zeb) return; const u = r.s[s[6]] + roadD.t * (r.s[s[6] + 1] - r.s[s[6]]); for (const e of [0, 1]) if (r.zeb[e] && Math.abs((e ? r.len - u : u) - r.zeb[e]) < 2.3) mark(r, e, d < .1); }

const T2 = [0, 0, 0]; /** one step for one walker: target and pace */
export function walk(C, v, dt, cars, pl) { const R = v.R; let want = v.want; if (v.lead) { T2[0] = v.lead[0]; T2[1] = v.lead[1]; T2[2] = want; return T2; }
  if (!v.q) {
    // Reproject onto nearby segments of this road. The inside pavement travels
    // less distance than its centreline on a bend. Never jump to a distant hairpin.
    const moved = Math.hypot(v.vx || 0, v.vz || 0) * dt;
    if (moved > .0001) {
      let nearest = Infinity, along = v.d;
      for (let i=1; i<R.s.length; i++) {
        if (R.s[i] < v.d-8 || R.s[i-1] > v.d+8) continue;
        const a = R.p[i-1], b = R.p[i], dx = b[0]-a[0], dz = b[1]-a[1];
        const x = v.x-a[0], z = v.z-a[1], len = R.s[i]-R.s[i-1];
        const t = clamp((x*dx+z*dz)/(dx*dx+dz*dz || 1));
        const error = (x-t*dx)**2+(z-t*dz)**2;
        if (error < nearest) { nearest = error; along = R.s[i-1]+len*t; }
      }
      v.d += clamp(along-v.d,-moved*2.5,moved*2.5);
    }


    const e = v.dir > 0 ? 1 : 0, A = arms(e ? R.b : R.a), a = A.find(q => q.r === R && q.e === e), stop = a ? a.d : .6; if ((e ? R.len - v.d : v.d) < stop + .1 || R.len < 9) { if (A.length === 1 || !a) { v.dir *= -1; v.d = clamp(v.d, .6, R.len - .6); } else route(C, v); } }
  if (v.q) { const p = v.q[0]; if (!p) { v.q = null; if (v.nx) { [v.R, v.s, v.d, v.dir] = v.nx; v.nx = null; v.of = (C.r() - .5) * .9; v.sd = undefined; } return walk2(C, v, dt, want); } let tx = p[0], tz = p[1]; const near = Math.hypot(tx - v.x, tz - v.z); if (!p[2] && (v.ck = (v.ck || .4) - dt) <= 0) { v.ck = .4; const mv = v.wx === undefined ? 9 : Math.hypot(v.x - v.wx, v.z - v.wz); v.wx = v.x; v.wz = v.z; v.jam = mv < .12 && want > .3 ? (v.jam || 0) + 1 : Math.max(0, (v.jam || 0) - .25); if (v.jam > 5) { v.jam = 0; v.q.shift(); v.go = 0; } } if (p[2]) { const r = p[2], e = p[3]; if (!v.go) { const mx = (p[4] + p[0]) / 2, mz = (p[5] + p[1]) / 2; v.kerb = (v.kerb || 0) + dt; // After waiting for an unsafe approach at an uncontrolled crossing, allow a short gap
          // for the queued cars, then request another crossing. Never clear an occupied crossing.
          const request = W.signalAt.has(v.node) ||
            (v.kerb % 12 < 8 && !(ZEB.get(zk(r,e))?.resume > W.simT));
          if (request) mark(r,e,0);
          if (request && v.kerb > .35 + (v.b.st.x || 0) * .8 && clearRoad(r, e, v.node, mx, mz, cars, v.x, v.z, p[0], p[1], v.b.ag===2 ? Math.max(1.12,near/20) : Math.max(1.4,near/20))) { v.go = 1; v.crossPace = Math.max(v.b.ag===2 ? 1.12 : 1.4, near/20); mark(r,e,1); v.kerb = 0; } else { const l = Math.hypot(p[0] - v.x, p[1] - v.z) || 1; T2[0] = v.x + (p[0] - v.x) / l * 3; T2[1] = v.z + (p[1] - v.z) / l * 3; T2[2] = 0; return T2; } } else { want = Math.max(want, v.crossPace || 1.4); mark(r, e, near > .9); } }
    if (near < (p[2] ? .5 : .9)) { v.q.shift(); v.go = 0; v.kerb = 0; } v.qt = near < (v.qn ?? 1e9) - .02 ? 0 : (v.qt || 0) + dt; v.qn = v.qt === 0 ? near : v.qn; if (v.q && v.q[0] !== p) { v.qn = undefined; v.qt = 0; } if (v.qt > 6 && v.go !== 0 || v.qt > 9) { v.q.shift(); v.go = 0; v.qt = 0; v.qn = undefined; } T2[0] = tx; T2[1] = tz; T2[2] = want; return T2; }
  return walk2(C, v, dt, want); }
/** along the street; a car up on the kerb is passed on whichever side leaves room */
function walk2(C, v, dt, want) { const R = v.R, o0 = oOf(R) + (v.of || 0) * (R.maj ? .8 : .4); if ((v.ck = (v.ck || C.r() * .4) - dt) <= 0) { v.ck = .4; v.sd = undefined; const mv = v.wx === undefined ? 9 : Math.hypot(v.x - v.wx, v.z - v.wz); v.wx = v.x; v.wz = v.z; v.jam = mv < .12 && want > .3 ? (v.jam || 0) + 1 : Math.max(0, (v.jam || 0) - .25); if (v.jam > 6) { v.jam = 0; v.avoidTime = 0; v.dir *= -1; } const [x, z, tx, tz] = polyAt(R, clamp(v.d, 0, R.len)), nx = -tz * v.s, nz = tx * v.s; if (v.sd === undefined) for (const c of W.parkedNear ? W.parkedNear(v.x, v.z, 7) : []) { const dx = c.x - x, dz = c.z - z, f = (dx * tx + dz * tz) * v.dir, l = dx * nx + dz * nz, al = Math.abs(Math.sin(c.yaw) * tx + Math.cos(c.yaw) * tz), ac = Math.sqrt(Math.max(0, 1 - al * al)), hl = c.T.L * al + c.T.W * ac, hw = c.T.W * al + c.T.L * ac; if (f < -hl - .4 || f > hl + 3.7 || Math.abs(o0 - l) > hw + .42) continue; const out = l + hw + .60, inn = l - hw - .60, q = beside(R, v.s, v.d + v.dir * Math.max(0, f), out); let ok = true; for (const b of W.cellOf(W.bg, q[0], q[1])) if (polyD(b.p, q[0], q[1]) < .34) { ok = false; break; } if (ok) W.near(W.solids, q[0], q[1], k => { if (!k.off && Math.hypot(k.x - q[0], k.z - q[1]) < k.r + .3) ok = false; }); v.sd = ok ? out : Math.max(.2, inn); break; } }
  v.co = lerp(v.co ?? o0, v.sd ?? o0, 1 - Math.exp(-dt * 2.4)); const q = beside(R, v.s, v.d + v.dir * 1.5, v.co); T2[0] = q[0]; T2[1] = q[1]; T2[2] = want; return T2; }
export const place = (R, s, d, of) => beside(R, s, d, oOf(R) + of * (R.maj ? .8 : .4));

/** how many people are about: the walk to school, noon, the market before supper, bars in the evening, nobody at three */
export const bustle = (h, rain, snow) => { const H = [.18, .1, .06, .06, .08, .15, .35, .7, 1, .8, .82, .92, 1, .92, .86, .98, 1, 1, 1, .92, .78, .6, .42, .28], i = Math.floor(h) % 24; return lerp(H[i], H[(i + 1) % 24], h % 1) * (1 - .4 * clamp(rain) - .15 * clamp(snow)); };

/** give somebody who has lost their way the nearest street to walk along */
export function attach(v) { roadD(v.x, v.z); const s = roadD.seg; if (!s) return; const r = s[5]; v.R = r; v.d = r.s[s[6]] + roadD.t * (r.s[s[6] + 1] - r.s[s[6]]); v.s = (s[2] - s[0]) * (v.z - s[1]) - (s[3] - s[1]) * (v.x - s[0]) > 0 ? 1 : -1; v.of = 0; v.co = undefined; v.q = null; v.lead = null; v.go = 0; }
