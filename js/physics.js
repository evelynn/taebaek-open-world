// physics.js — the parts of the world that obey Newton: a sprung six-degree-of-freedom car on four tyres,
// loose street furniture as tumbling rigid boxes, and people who go limp when something hits them
import { THREE, G, V3, clamp, lerp, sstep, angDiff } from './core.js';
import { PH, dropCar, carBody, advance, addBody, freeBody, Limp, GR, v3 } from './phys.js';
import { W, groundAt, heightAt, roadD, railD, riverD } from './world.js';

const g0 = 9.81, X = new V3(), Y = new V3(), Z = new V3(), C = new V3(), V = new V3(), O = new V3(), F = new V3(), T = new V3(), r = new V3(), P = new V3(), vc = new V3(), dF = new V3(), dS = new V3(), N = new V3(), f1 = new V3(), dq = new THREE.Quaternion(), iq = new THREE.Quaternion(), tl = new V3();

// Both physics paths use the same road wheel angle in radians.
// Shared by the native and JS solvers. The reverse delay only applies after
// braking a moving car. Releasing and tapping again selects reverse directly.
export function pedals(v, inp, fw, off, dt) {
  const t=v.T, gas=clamp(inp.gas||0), brake=clamp(inp.brake||0);
  const tune=v.tune||1;
  if (!brake) v.stopTimer=0;
  else if (fw>.35 || gas || inp.hand) v.stopTimer=.34;
  else v.stopTimer=Math.max(0,(v.stopTimer||0)-dt);
  const reversing=brake && !v.stopTimer && !gas && !inp.hand;
  const target=reversing ? -brake : brake ? 0 : gas;
  if (v.pedal*target<0) v.pedal=0;
  // Remove thrust immediately on lift, smooth initial torque at low speed.
  v.pedal=target ? lerp(v.pedal||0,target,1-Math.exp(-dt*(reversing?9:13))) : 0;
  if (brake && !reversing) return {acc:0,bra:12.5*brake};
  if (gas && fw<-.45) return {acc:0,bra:12*gas};
  if (!target) return {acc:0,bra:Math.abs(fw)<.7?6:0};
  if (reversing) return {acc:t.acc*.55*v.pedal*(1-clamp(-fw/10)),bra:0};
  const fraction=clamp(fw/(t.top*(1+(tune-1)*.5)));
  return {acc:t.acc*tune*v.pedal*(1-fraction*fraction)*(1-off*.45)*(inp.boost?1.35:1),bra:0};
}

export function steerWheel(angle, inp, speed, dt) {
  const stick = clamp(inp.steer || 0, -1, 1);
  const fast = sstep(4,24,speed);
  const lock = .10 + .50 / (1 + (speed / (inp.hand ? 18 : 12)) ** 2);
  const target = lock * stick * (1 - .32 * fast * (1 - Math.abs(stick)));
  const rate = Math.abs(target) < Math.abs(angle) || target * angle < 0 ? 12 : 8 - 2 * fast;
  return lerp(angle, target, 1 - Math.exp(-dt * rate));
}

/** what a chassis is made of, worked out once per type */
const rig = t => { if (t.rig) return t.rig; const m = t.mass * 1000, H = [1.42, 1.62, 1.95, 3.1][t.kind], hc = [.50, .60, .74, 1.15][t.kind], a = 2 * t.L, b = 2 * t.W, w = t.wbz, f = [1.55, 1.45, 1.6, 1.15][t.kind] * Math.PI * 2, x0 = g0 / (f * f), L = w[0] - w[1]; const q = [-w[1] / L, w[0] / L]; // static load split front/rear
  return t.rig = { m, H, hc, Ix: m * (a * a + H * H) / 12, Iy: m * (a * a + b * b) / 12, Iz: m * (b * b + H * H) / 12 * 1.15, x0, k: [m * q[0] / 2 * f * f, m * q[1] / 2 * f * f], c: [m * q[0] * f * .42, m * q[1] * f * .42], w, ht: t.tr / 2, wb: L, top: H }; };

const addF = (fx, fy, fz) => { F.x += fx; F.y += fy; F.z += fz; T.x += r.y * fz - r.z * fy; T.y += r.z * fx - r.x * fz; T.z += r.x * fy - r.y * fx; };

function simCarJS(v, inp, dt, others, onHit, pairs) {
  const t = v.T, R = rig(t); if (!v.av) { v.av = new V3(0, v.w || 0, 0); v.lw = v.w || 0; v.vy = 0; v.pitch = v.roll = 0; v.susp = v.susp || [0, 0, 0, 0]; v.cp = [R.x0, R.x0, R.x0, R.x0]; if (!v.p.x && !v.p.z) v.p.set(v.x, v.y, v.z); }
  const w = v.av; if (v.w !== undefined && v.w !== v.lw) w.y += v.w - v.lw; // somebody else spun us
  const n = clamp(Math.ceil(dt * 125), 1, 8), h = dt / n, inv = 1 / h; O.set(v.x, v.p.y, v.z); X.set(1, 0, 0).applyQuaternion(v.q); Y.set(0, 1, 0).applyQuaternion(v.q); Z.set(0, 0, 1).applyQuaternion(v.q); C.copy(O).addScaledVector(Y, R.hc); V.set(v.vx, v.vy || 0, v.vz);
  let fw = V.x * Z.x + V.y * Z.y + V.z * Z.z; const sf = Math.abs(fw), wet = G.uWet.value * .22 + G.uSnow.value * .40, off = roadD(v.x, v.z) > 1 ? .28 : 0, mu0 = 1.12 * (1 - wet - off * .4) * (v.gripK || 1);
  v.steer = steerWheel(v.steer || 0, inp, sf, dt);
  const {acc,bra} = pedals(v,inp,fw,off,dt);
  v.brake = lerp(v.brake || 0, bra > 0 && (inp.gas || inp.brake) || inp.hand ? 1 : 0, 1 - Math.exp(-dt * 30)); const Fd = acc * R.m, Fb = bra * R.m, vol0 = V.length(); let contact = 0, hitI = 0, slipMax = 0, gy = 0;
  for (let s = 0; s < n; s++) {
    F.set(0, -g0 * R.m, 0); T.set(0, 0, 0); const gh = [0, 0, 0, 0], cx = v.cp; let nc = 0; if (Math.abs(Y.y) > .2) for (let i = 0; i < 4; i++) { const f = i < 2 ? 0 : 1, sd = i & 1 ? 1 : -1; P.copy(O).addScaledVector(X, sd * R.ht).addScaledVector(Z, R.w[f]); gh[i] = groundAt(P.x, P.z, P.y + .75); const pen = (gh[i] - P.y) * Y.y; cx[i] = Y.y > .2 ? R.x0 + pen : 0; if (cx[i] > 0) nc++; } else { for (let i = 0; i < 4; i++) { gh[i] = heightAt(O.x, O.z); cx[i] = 0; } }
    // a kerb or bank too tall for the springs lifts the whole car instead of swallowing it
    { const mx = Math.max(...cx) - R.x0; if (mx > .34) { const up = (mx - .34) * .5; O.y += up; C.y += up; } }
    N.set((gh[0] + gh[2] - gh[1] - gh[3]) / 2 / (2 * R.ht), 1, 0); { const gx = (gh[1] + gh[3] - gh[0] - gh[2]) / 2 / (2 * R.ht), gz = (gh[0] + gh[1] - gh[2] - gh[3]) / 2 / R.wb, hl = Math.hypot(X.x, X.z) || 1, zl = Math.hypot(Z.x, Z.z) || 1; N.set(-(gx * X.x / hl + gz * Z.x / zl), 1, -(gx * X.z / hl + gz * Z.z / zl)).normalize(); }
    const Nl = [0, 0, 0, 0]; let sum = 0; for (let i = 0; i < 4; i++) { if (cx[i] <= 0) continue; const f = i < 2 ? 0 : 1, sd = i & 1 ? 1 : -1; P.copy(O).addScaledVector(X, sd * R.ht).addScaledVector(Z, R.w[f]); r.subVectors(P, C); vc.crossVectors(w, r).add(V); const vn = vc.dot(N), bump = Math.max(0, cx[i] - R.x0 - .11); let q = R.k[f] * (cx[i] + bump * 3) - R.c[f] * vn + R.k[f] * .22 * (cx[i] - Math.max(0, cx[i ^ 1])); q = clamp(q, 0, R.m * g0 * 2.2); Nl[i] = q; sum += q; }
    contact += nc > 1 ? 1 : 0; let yawed = 0; for (let i = 0; i < 4; i++) { const Fz = Nl[i]; if (Fz <= 0) continue; const f = i < 2 ? 0 : 1, sd = i & 1 ? 1 : -1; P.copy(O).addScaledVector(X, sd * R.ht).addScaledVector(Z, R.w[f]); r.subVectors(P, C); addF(N.x * Fz, N.y * Fz, N.z * Fz); vc.crossVectors(w, r).add(V);
      const st = f ? 0 : v.steer, cs = Math.cos(st), sn = Math.sin(st); dF.copy(Z).multiplyScalar(cs).addScaledVector(X, sn); dF.addScaledVector(N, -dF.dot(N)).normalize(); dS.crossVectors(N, dF).normalize(); const vl = vc.dot(dF), vs = vc.dot(dS), mq = Fz / g0, sh = Fz / (sum || 1), mu = mu0; let fx = Fd * sh, fy; if (Fb > 0) { const b = Fb * (f ? .40 : .60) * .5; fx -= Math.sign(vl) * Math.min(b, Math.abs(vl) * mq * inv * .9); } fx -= Math.sign(vl) * Math.min(Fz * (.013 + off * .20), Math.abs(vl) * mq * inv * .5);
      if (f && inp.hand) { const sl = Math.hypot(vl, vs), k = Math.min(mu * .60 * Fz, sl * mq * inv * .8) / (sl || 1); fx = -vl * k; fy = -vs * k; slipMax = Math.max(slipMax, sl); }
      else { const al = Math.atan2(vs, Math.max(Math.abs(vl), 1.6)); fy = -mu * Fz * Math.sin(1.42 * Math.atan(9.5 * al)); const cap = Math.abs(vs) * mq * inv * .8; fy = clamp(fy, -cap, cap); fx = clamp(fx, -mu * Fz, mu * Fz); const lim = Math.sqrt(Math.max(.06, 1 - (fx / (mu * Fz + 1)) ** 2)) * mu * Fz; fy = clamp(fy, -lim, lim); slipMax = Math.max(slipMax, Math.abs(vs)); }
      r.addScaledVector(Y, R.hc * (t.kind > 1 ? .42 : .22)); addF(dF.x * fx + dS.x * fy, dF.y * fx + dS.y * fy, dF.z * fx + dS.z * fy); }
    // air drag, and the body itself touching down
    const sp = V.length(), dr = R.m * (.0008 * sp * (t.kind === 3 ? 1.6 : 1) + .010); F.x -= V.x * dr; F.z -= V.z * dr; if (Y.y < .93 || nc < 4) for (let i = 0; i < 8; i++) { P.copy(O).addScaledVector(X, (i & 1 ? 1 : -1) * t.W * .94).addScaledVector(Y, i & 2 ? R.H * .96 : .24).addScaledVector(Z, (i & 4 ? 1 : -1) * t.L * .93); const gp = groundAt(P.x, P.z, P.y + .9), d = gp - P.y; if (d <= 0) continue; r.subVectors(P, C); vc.crossVectors(w, r).add(V); const vn = vc.y; if (vn < -2.6) hitI = Math.max(hitI, -vn); const fn = Math.max(0, R.m * (95 * Math.min(d, .4) - 5.5 * vn)), vt = Math.hypot(vc.x, vc.z) || 1, fr = Math.min(.55 * fn, vt * R.m * .12 * inv); addF(-vc.x / vt * fr, fn, -vc.z / vt * fr); }
    V.addScaledVector(F, h / R.m); tl.copy(T).applyQuaternion(iq.copy(v.q).invert()); tl.set(tl.x / R.Ix, tl.y / R.Iy, tl.z / R.Iz).applyQuaternion(v.q); w.addScaledVector(tl, h); w.multiplyScalar(Math.exp(-h * (nc ? .9 : .35)));
    // steering aid: the car wants to turn as fast as its front wheels point, unless the handbrake is up
    if (nc > 1) { fw = V.dot(Z); const yr = fw * Math.tan(v.steer) / R.wb, mx = g0 * 1.02 * mu0 / Math.max(Math.abs(fw), 3), want = clamp(yr, -mx, mx) * (inp.hand && sf > 5 ? 1.35 : 1), wy = w.dot(Y), k = 1 - Math.exp(-h * (inp.hand ? 2.6 : 5.5)); w.addScaledVector(Y, (want - wy) * k); if (inp.hand) V.addScaledVector(X, 0); }
    if (w.lengthSq() > 64) w.setLength(8); C.addScaledVector(V, h); const wl = w.length(); if (wl > 1e-6) { dq.setFromAxisAngle(tl.copy(w).multiplyScalar(1 / wl), wl * h); v.q.premultiply(dq).normalize(); } X.set(1, 0, 0).applyQuaternion(v.q); Y.set(0, 1, 0).applyQuaternion(v.q); Z.set(0, 0, 1).applyQuaternion(v.q); O.copy(C).addScaledVector(Y, -R.hc);
    if (sp > .25 || s === 0) { const I = walls(v, R, sp, h); if (I > hitI && I > 1.5) hitI = Math.max(hitI, I); if (I > 1.5) v.wallHit = I; } gy = (gh[0] + gh[1] + gh[2] + gh[3]) / 4; }
  C.x = clamp(C.x, W.x0 + 14, W.x1 - 14); C.z = clamp(C.z, W.z0 + 14, W.z1 - 14); O.copy(C).addScaledVector(Y, -R.hc); { const g = heightAt(O.x, O.z); if (O.y < g - 2.5 && riverD(O.x, O.z) > 0) { O.y = g; C.y = g + R.hc; V.y = 0; } }
  for (let i = 0; i < 4; i++) v.susp[i] = lerp(v.susp[i], clamp(v.cp[i] - R.x0, -R.x0, .13), 1 - Math.exp(-dt * 30)); { const l = V.length(), m = vol0 * 1.1 + 5; if (l > m) V.multiplyScalar(m / l); } v.x = O.x; v.z = O.z; v.y = O.y; v.gy = gy; v.p.copy(O); v.vx = V.x; v.vy = V.y; v.vz = V.z; v.yaw = Math.atan2(Z.x, Z.z); v.fw = V.dot(Z); v.sp = Math.hypot(V.x, V.z); v.slip = inp.hand ? Math.max(slipMax * .8, Math.abs(V.dot(X))) : Math.abs(V.dot(X)); v.w = v.lw = w.y; v.spin += v.fw * dt / t.wr; v.gp = Math.asin(clamp(-Z.y, -1, 1)); v.gr = Math.asin(clamp(X.y, -1, 1)); v.air = !contact; v.up = Y.y;
  // on its roof or its side and going nowhere: people help you put it back on its wheels
  if (Y.y < .45 && v.sp < 1.2) { v.flip = (v.flip || 0) + dt; if (v.flip > 1.8) { v.flip = 0; v.q.setFromAxisAngle(tl.set(0, 1, 0), v.yaw); v.p.y = v.y = groundAt(v.x, v.z, v.y + 1) + .3; w.set(0, 0, 0); v.vx = v.vy = v.vz = 0; v.righted = 1; } } else v.flip = 0;
  if (hitI > 1.6 && onHit) onHit(v.wallHit ? v.wallHit : hitI * .55, v.wallHit ? 'wall' : 'land'); v.wallHit = 0;
  if (others) for (const o of others) { if (o === v) continue; const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > (t.L + o.T.L + .5) ** 2 || Math.abs(o.y - v.y) > 2) continue; const I = carCar(v, o); if (I > .8 && onHit) onHit(I, 'car', o); } }


// ---------------------------------------------------------------- the same car inside the rigid-body engine
/** registers a car and its pedals with the engine; the world itself moves once a frame, for everybody together */
export function simCar(v, inp, dt, others, onHit) {
  if (!PH.ok) return simCarJS(v, inp, dt, others, onHit); const R = rig(v.T); if (!v.av) { dropCar(v); v.av = new V3(0, v.w || 0, 0); v.lw = v.w || 0; v.vy = 0; v.pitch = v.roll = 0; v.susp = v.susp || [0, 0, 0, 0]; v.cp = [R.x0, R.x0, R.x0, R.x0]; if (!v.p.x && !v.p.z) v.p.set(v.x, v.y, v.z); }
  v.sinp = inp; v.sothers = others; v.sonHit = onHit; const nu = !PH.cars.has(v), c = carBody(v, R); if (!v.simStep) { v.simPre = pre; v.simStep = step; v.simPost = post; }
  if (nu || Math.abs(v.x - c.x) + Math.abs(v.z - c.z) > 2e-3 || Math.abs(v.p.y - c.y) > .02) { v.p.x = v.x; v.p.z = v.z; c.b.setTranslation(v3(v.x, v.p.y, v.z), true); } if (nu || c.q && Math.abs(c.q.dot(v.q)) < .99999) c.b.setRotation(v.q, true); if (nu || v.vx !== c.vx || v.vz !== c.vz || v.vy !== c.vy) c.b.setLinvel(v3(v.vx, v.vy || 0, v.vz), true); if (v.w !== undefined && v.w !== v.lw) { const w = c.b.angvel(); w.y += v.w - v.lw; c.b.setAngvel(w, true); v.lw = v.w; }
  if (PH.seen.has(v)) advance(dt); PH.seen.add(v); }
/** once a frame: what the pedals ask for, and the cars close enough to be hit are woken with their brakes on */
function pre(c, dt) { const v = this, t = v.T, R = c.rig, inp = v.sinp; v.p.set(v.x, v.p.y, v.z); Z.set(0, 0, 1).applyQuaternion(v.q); let fw = v.vx * Z.x + (v.vy || 0) * Z.y + v.vz * Z.z; const sf = Math.abs(fw), wet = G.uWet.value * .22 + G.uSnow.value * .40, off = roadD(v.x, v.z) > 1 ? .28 : 0, mu0 = 1.12 * (1 - wet - off * .4) * (v.gripK || 1);
  v.steer = steerWheel(v.steer || 0, inp, sf, dt);
  const {acc,bra} = pedals(v,inp,fw,off,dt);
  v.brake = lerp(v.brake || 0, bra > 0 && (inp.gas || inp.brake) || inp.hand ? 1 : 0, 1 - Math.exp(-dt * 30)); 
  c.K = { inp, sf, off, mu0, Fd: acc * R.m, Fb: bra * R.m }; c.v0 = Math.hypot(v.vx, v.vy || 0, v.vz); c.sum = 0; c.with = null; c.slip = 0; c.land = 0; c.con = 0;
  if (v.sothers) for (const o of v.sothers) { if (o === v || !o.T) continue; const d = Math.hypot(o.x - v.x, o.z - v.z), near = t.L + o.T.L + 1.2 + (v.sp || 0) * .14; if (d < near && o.parked && !o.ghost) { if (!PH.cars.has(o)) { o.sinp = null; simCar(o, REST, 0, null, null); PH.seen.delete(o); } else PH.cars.get(o).t = PH.t; if (!o.sinp) o.sinp = REST; } } }
const REST = { steer: 0, gas: 0, brake: 0, hand: 1 };
/** 1/120 s of springs and tyres */
function step(c, h) { const v = this, t = v.T, R = c.rig, inv = 1 / h, { inp, sf, off, mu0, Fd, Fb } = c.K, w = v.av, tr = c.b.translation(), ro = c.b.rotation(), lv = c.b.linvel(), av = c.b.angvel(); v.q.set(ro.x, ro.y, ro.z, ro.w); O.set(tr.x, tr.y, tr.z); X.set(1, 0, 0).applyQuaternion(v.q); Y.set(0, 1, 0).applyQuaternion(v.q); Z.set(0, 0, 1).applyQuaternion(v.q); C.copy(O).addScaledVector(Y, R.hc); V.set(lv.x, lv.y, lv.z); w.set(av.x, av.y, av.z); let fw, contact = 0, slipMax = 0, lift = 0, hitI = 0;
    F.set(0, -g0 * R.m, 0); T.set(0, 0, 0); const gh = [0, 0, 0, 0], cx = v.cp; let nc = 0; if (Math.abs(Y.y) > .2) for (let i = 0; i < 4; i++) { const f = i < 2 ? 0 : 1, sd = i & 1 ? 1 : -1; P.copy(O).addScaledVector(X, sd * R.ht).addScaledVector(Z, R.w[f]); gh[i] = groundAt(P.x, P.z, P.y + .75); const pen = (gh[i] - P.y) * Y.y; cx[i] = Y.y > .2 ? R.x0 + pen : 0; if (cx[i] > 0) nc++; } else { for (let i = 0; i < 4; i++) { gh[i] = heightAt(O.x, O.z); cx[i] = 0; } }
    // a kerb or bank too tall for the springs lifts the whole car instead of swallowing it
    { const mx = Math.max(...cx) - R.x0; if (mx > .34) { const up = (mx - .34) * .5; O.y += up; C.y += up; lift += up; } }
    N.set((gh[0] + gh[2] - gh[1] - gh[3]) / 2 / (2 * R.ht), 1, 0); { const gx = (gh[1] + gh[3] - gh[0] - gh[2]) / 2 / (2 * R.ht), gz = (gh[0] + gh[1] - gh[2] - gh[3]) / 2 / R.wb, hl = Math.hypot(X.x, X.z) || 1, zl = Math.hypot(Z.x, Z.z) || 1; N.set(-(gx * X.x / hl + gz * Z.x / zl), 1, -(gx * X.z / hl + gz * Z.z / zl)).normalize(); }
    const Nl = [0, 0, 0, 0]; let sum = 0; for (let i = 0; i < 4; i++) { if (cx[i] <= 0) continue; const f = i < 2 ? 0 : 1, sd = i & 1 ? 1 : -1; P.copy(O).addScaledVector(X, sd * R.ht).addScaledVector(Z, R.w[f]); r.subVectors(P, C); vc.crossVectors(w, r).add(V); const vn = vc.dot(N), bump = Math.max(0, cx[i] - R.x0 - .11); let q = R.k[f] * (cx[i] + bump * 3) - R.c[f] * vn + R.k[f] * .22 * (cx[i] - Math.max(0, cx[i ^ 1])); q = clamp(q, 0, R.m * g0 * 2.2); Nl[i] = q; sum += q; }
    contact += nc > 1 ? 1 : 0; let yawed = 0; for (let i = 0; i < 4; i++) { const Fz = Nl[i]; if (Fz <= 0) continue; const f = i < 2 ? 0 : 1, sd = i & 1 ? 1 : -1; P.copy(O).addScaledVector(X, sd * R.ht).addScaledVector(Z, R.w[f]); r.subVectors(P, C); addF(N.x * Fz, N.y * Fz, N.z * Fz); vc.crossVectors(w, r).add(V);
      const st = f ? 0 : v.steer, cs = Math.cos(st), sn = Math.sin(st); dF.copy(Z).multiplyScalar(cs).addScaledVector(X, sn); dF.addScaledVector(N, -dF.dot(N)).normalize(); dS.crossVectors(N, dF).normalize(); const vl = vc.dot(dF), vs = vc.dot(dS), mq = Fz / g0, sh = Fz / (sum || 1), mu = mu0; let fx = Fd * sh, fy; if (Fb > 0) { const b = Fb * (f ? .40 : .60) * .5; fx -= Math.sign(vl) * Math.min(b, Math.abs(vl) * mq * inv * .9); } fx -= Math.sign(vl) * Math.min(Fz * (.013 + off * .20), Math.abs(vl) * mq * inv * .5);
      if (f && inp.hand) { const sl = Math.hypot(vl, vs), k = Math.min(mu * .60 * Fz, sl * mq * inv * .8) / (sl || 1); fx = -vl * k; fy = -vs * k; slipMax = Math.max(slipMax, sl); }
      else { const al = Math.atan2(vs, Math.max(Math.abs(vl), 1.6)); fy = -mu * Fz * Math.sin(1.42 * Math.atan(9.5 * al)); const cap = Math.abs(vs) * mq * inv * .8; fy = clamp(fy, -cap, cap); fx = clamp(fx, -mu * Fz, mu * Fz); const lim = Math.sqrt(Math.max(.06, 1 - (fx / (mu * Fz + 1)) ** 2)) * mu * Fz; fy = clamp(fy, -lim, lim); slipMax = Math.max(slipMax, Math.abs(vs)); }
      r.addScaledVector(Y, R.hc * (t.kind > 1 ? .42 : .22)); addF(dF.x * fx + dS.x * fy, dF.y * fx + dS.y * fy, dF.z * fx + dS.z * fy); }
    // air drag, and the body itself touching down
    const sp = V.length(), dr = R.m * (.0008 * sp * (t.kind === 3 ? 1.6 : 1) + .010); F.x -= V.x * dr; F.z -= V.z * dr;

    w.multiplyScalar(Math.exp(-h * (nc ? .9 : .35)));
    if (nc > 1) { fw = V.dot(Z); const yr = fw * Math.tan(v.steer) / R.wb, mx = g0 * 1.02 * mu0 / Math.max(Math.abs(fw), 3), want = clamp(yr, -mx, mx) * (inp.hand && sf > 5 ? 1.35 : 1), wy = w.dot(Y), k = 1 - Math.exp(-h * (inp.hand ? 2.6 : 5.5)); w.addScaledVector(Y, (want - wy) * k); if (inp.hand) V.addScaledVector(X, 0); }

    if (w.lengthSq() > 64) w.setLength(8); soft(v, R, c); c.con += contact; c.slip = Math.max(c.slip, slipMax); c.gy = (gh[0] + gh[1] + gh[2] + gh[3]) / 4; if (nc && c.air > .25 && V.y < -2.6) c.land = Math.max(c.land, -V.y); c.air = nc ? 0 : (c.air || 0) + h;
    if (lift > 0) c.b.setTranslation(v3(O.x, O.y, O.z), true); c.b.setLinvel(V, true); c.b.setAngvel(w, true); c.b.resetForces(true); c.b.resetTorques(true); c.b.addForce(F, true); c.b.addTorque(T, true); }
/** posts and signs that give way are pulled out of the ground and become bodies of their own; the railway embankment stays a wall */
function soft(v, R, c) { const t = v.T, zl = Math.hypot(Z.x, Z.z) || 1, sx = Z.x / zl, sz = Z.z / zl, sp = Math.hypot(V.x, V.z); if (sp > .8 && W.props) W.near(W.solids, O.x, O.z, o => { if (o.off || !o.soft) return; const dx = o.x - O.x, dz = o.z - O.z; if (dx * dx + dz * dz > 42) return; const al = dx * sx + dz * sz, la = dx * sz - dz * sx; if (Math.abs(la) > t.W + o.r + .02 || Math.abs(al) > t.L + o.r + .06) return; W.props.knock(o, V.x, V.z, v); c.sum += sp * o.soft / (R.m + o.soft); });
  const rd = railD(O.x, O.z); if (rd < 5.6 + t.W && O.y < railD.y - 1.0 && O.y > railD.y - 4.6) { const S = railD.seg, dx = S[2] - S[0], dz = S[3] - S[1], l = Math.hypot(dx, dz), sg = Math.sign((O.x - S[0]) * -dz + (O.z - S[1]) * dx), nx = -dz / l * sg, nz = dx / l * sg, vn = V.x * nx + V.z * nz; if (vn < 0) { V.x -= vn * nx * 1.15; V.z -= vn * nz * 1.15; c.sum += -vn; } } }
/** once a frame: read the result back, report blows, right a car that has given up */
function post(c, dt) { const v = this, t = v.T, R = c.rig, tr = c.b.translation(), ro = c.b.rotation(), lv = c.b.linvel(), av = c.b.angvel(); v.q.set(ro.x, ro.y, ro.z, ro.w); O.set(tr.x, tr.y, tr.z); V.set(lv.x, lv.y, lv.z); v.av.set(av.x, av.y, av.z); X.set(1, 0, 0).applyQuaternion(v.q); Y.set(0, 1, 0).applyQuaternion(v.q); Z.set(0, 0, 1).applyQuaternion(v.q); let fix = 0; { const a = clamp(O.x, W.x0 + 14, W.x1 - 14), b = clamp(O.z, W.z0 + 14, W.z1 - 14); if (a !== O.x || b !== O.z) { O.x = a; O.z = b; fix = 1; } const g = heightAt(O.x, O.z); if (O.y < g - 2.5) { O.y = groundAt(O.x, O.z, g + 1) + .05; V.y = 0; fix = 1; } }
  for (let i = 0; i < 4; i++) v.susp[i] = lerp(v.susp[i], clamp(v.cp[i] - R.x0, -R.x0, .13), 1 - Math.exp(-dt * 30)); { const l = V.length(), m = c.v0 * 1.1 + 5 + (c.with ? Math.hypot(c.with.vx || 0, c.with.vz || 0) : 0); if (l > m) { V.multiplyScalar(m / l); c.b.setLinvel(V, true); } } v.x = O.x; v.z = O.z; v.y = O.y; v.gy = c.gy ?? O.y; v.p.copy(O); v.vx = V.x; v.vy = V.y; v.vz = V.z; v.yaw = Math.atan2(Z.x, Z.z); v.fw = V.dot(Z); v.sp = Math.hypot(V.x, V.z); v.slip = c.K.inp.hand ? Math.max(c.slip * .8, Math.abs(V.dot(X))) : Math.abs(V.dot(X)); v.w = v.lw = v.av.y; v.spin += v.fw * dt / t.wr; v.gp = Math.asin(clamp(-Z.y, -1, 1)); v.gr = Math.asin(clamp(X.y, -1, 1)); v.air = !c.con; v.up = Y.y;
  if (Y.y < .45 && v.sp < 1.2) { v.flip = (v.flip || 0) + dt; if (v.flip > 1.8) { v.flip = 0; v.q.setFromAxisAngle(tl.set(0, 1, 0), v.yaw); v.p.y = v.y = groundAt(v.x, v.z, v.y + 1) + .3; O.copy(v.p); V.set(0, 0, 0); v.vx = v.vy = v.vz = 0; v.righted = 1; fix = 2; } } else v.flip = 0;
  if (fix) { c.b.setTranslation(O, true); c.b.setLinvel(V, true); if (fix > 1) { c.b.setRotation(v.q, true); c.b.setAngvel(v3(0, 0, 0), true); } }
  const hit = v.sonHit, I = Math.min(c.sum * 1.1, 1.25 * (c.v0 + (c.with ? Math.hypot(c.with.vx || 0, c.with.vz || 0) : 0)) + .4); if (I > 1.2) { const o = c.with; if (o) { o.hit = Math.max(o.hit || 0, o.parked ? 0 : 2.5); if (hit) hit(I, 'car', o); } else if (hit) hit(I, 'wall'); } else if (c.land > 2.6 && hit) hit(c.land * .55, 'land');
  // traffic on rails gives way through the old momentum exchange, and from the next frame on it is a body like any other
  if (v.sothers) for (const o of v.sothers) { if (o === v || PH.cars.has(o) || !o.T) continue; const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > (t.L + o.T.L + .5) ** 2 || Math.abs(o.y - v.y) > 2) continue; const J = carCar(v, o); if (J > .8 && hit) hit(J, 'car', o); if (J > 0) { c.b.setTranslation(v3(v.x, O.y, v.z), true); c.b.setLinvel(v3(v.vx, v.vy, v.vz), true); const w = c.b.angvel(); w.y += v.w - v.lw; v.lw = v.w; c.b.setAngvel(w, true); } }
  c.x = v.x; c.y = v.p.y; c.z = v.z; c.vx = v.vx; c.vy = v.vy; c.vz = v.vz; (c.q ||= new THREE.Quaternion()).copy(v.q); }

/** two-dimensional rigid impulse at a contact, with friction; returns the closing speed */
function walls(v, R, sp, h) { let I = 0; const t = v.T, hb = t.L * .72, rad = t.W, zl = Math.hypot(Z.x, Z.z) || 1, sx = Z.x / zl, sz = Z.z / zl; const hit = (nx, nz, d, px, pz) => { C.x += nx * d; C.z += nz * d; O.x += nx * d; O.z += nz * d; const rx = px - nx * rad - C.x, rz = pz - nz * rad - C.z, wy = v.av.y, ux = V.x + wy * rz, uz = V.z - wy * rx, vn = ux * nx + uz * nz; if (vn >= 0) return; const a = rz * nx - rx * nz, j = -(1 + (vn < -3 ? .16 : 0)) * vn / (1 / R.m + a * a / R.Iy); V.x += j * nx / R.m; V.z += j * nz / R.m; v.av.y += j * a / R.Iy * .8; const tx = -nz, tz = nx, vt = ux * tx + uz * tz, b = rz * tx - rx * tz, jt = clamp(-vt / (1 / R.m + b * b / R.Iy), -.30 * j, .30 * j); V.x += jt * tx / R.m; V.z += jt * tz / R.m; v.av.y += jt * b / R.Iy * .8; I = Math.max(I, -vn); if (vn < -4) { const q = v.av.y; v.av.multiplyScalar(.45); v.av.y = q; if (V.y > 1.5) V.y = 1.5; } if (vn < -7) { const k = Math.min(.30, (-vn - 7) * .02); v.av.x += nz * k; v.av.z -= nx * k; } };
  for (const f of [hb, 0, -hb]) { const px = O.x + sx * f, pz = O.z + sz * f; for (const b of W.cellOf(W.bg, px, pz)) { if (px < b.bb[0] - rad || px > b.bb[2] + rad || pz < b.bb[1] - rad || pz > b.bb[3] + rad) continue; if (b.y + (b.h || 6) < O.y + .1 || b.lo > O.y + 4.5) continue; const q = polyPush(b.p, px, pz, rad); if (q) hit(q[0], q[1], Math.min(q[2], .5), px, pz); } }
  W.near(W.solids, O.x, O.z, o => { if (o.off || (o.y0 !== undefined && (O.y < o.y0 || O.y > o.y1 + .4))) return; const dx = o.x - O.x, dz = o.z - O.z; if (dx * dx + dz * dz > 42) return; const al = dx * sx + dz * sz, la = dx * sz - dz * sx, ex = t.W + o.r - Math.abs(la), ez = t.L + o.r - Math.abs(al); if (ex <= 0 || ez <= 0) return; if (o.soft && W.props) { if (Math.hypot(V.x, V.z) > .8) { const m = o.soft; W.props.knock(o, V.x, V.z, v); const k = m / (R.m + m); V.x *= 1 - k; V.z *= 1 - k; } return; } if (o.y !== undefined && O.y > o.y + o.h) return; let nx, nz, d; if (ex < ez) { d = ex; const g = Math.sign(la) || 1; nx = -sz * g; nz = sx * g; } else { d = ez; const g = Math.sign(al) || 1; nx = -sx * g; nz = -sz * g; } hit(nx, nz, Math.min(d, .5), o.x - nx * o.r + nx * rad, o.z - nz * o.r + nz * rad); });
  const rd = railD(O.x, O.z); if (rd < 5.6 + t.W && O.y < railD.y - 1.0 && O.y > railD.y - 4.6) { const S = railD.seg, dx = S[2] - S[0], dz = S[3] - S[1], l = Math.hypot(dx, dz), sg = Math.sign((O.x - S[0]) * -dz + (O.z - S[1]) * dx); hit(-dz / l * sg, dx / l * sg, Math.min(.5, 5.6 + t.W - rd), O.x, O.z); } return I; }
export function polyPush(Pl, x, z, rad) {
  let bd = Infinity, bx, bz, edge, inn = false;
  for (let i = 0, j = Pl.length - 1; i < Pl.length; j = i++) {
    const a = Pl[i], b = Pl[j], ex = b[0] - a[0], ez = b[1] - a[1];
    if (!ex && !ez) continue;
    const t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez));
    const qx = a[0] + ex * t, qz = a[1] + ez * t, d = Math.hypot(x - qx, z - qz);
    if (d < bd) { bd = d; bx = qx; bz = qz; edge = i; }
    if ((a[1] > z) !== (b[1] > z) && x < ex * (z - a[1]) / ez + a[0]) inn = !inn;
  }
  if (!inn && bd >= rad) return null;
  if (bd < 1e-8) {
    // An exact hit has no separation vector. At a vertex a single wall's
    // normal could point down the neighbouring wall, so use the bisector.
    let area = 0, nx = 0, nz = 0, count = 0;
    const n = Pl.length;
    for (let i = 0; i < n; i++) {
      const a = Pl[(i + n - 1) % n], b = Pl[i];
      area += a[0] * b[1] - b[0] * a[1];
      if (i !== edge && Math.hypot(x - a[0], z - a[1]) > 1e-8 &&
          Math.hypot(x - b[0], z - b[1]) > 1e-8) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (!len) continue;
      nx += dz / len; nz -= dx / len; count++;
    }
    const len = Math.hypot(nx, nz);
    if (len < 1e-8) return null;
    const scale = (area < 0 ? -1 : 1) / len;
    // A re-entrant corner needs enough clearance on both walls.
    const a = Pl[(edge + n - 1) % n], b = Pl[edge];
    const turn = (b[0] - a[0]) * nx + (b[1] - a[1]) * nz;
    const atEnd = Math.hypot(x - b[0], z - b[1]) < 1e-8;
    const concave = count > 1 && (atEnd ? turn : -turn) * scale < 0;
    return [nx * scale, nz * scale, concave ? rad * 2 / len : rad];
  }
  const nx = (x - bx) / bd, nz = (z - bz) / bd;
  return inn ? [-nx, -nz, bd + rad] : [nx, nz, rad - bd];
}

/** car against car: capsules in plan, one impulse with spin on both sides */
export function carCar(a, b) { const pts = v => { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), k = v.T.L - v.T.W; return [-1, -.33, .33, 1].map(u => [v.x + s * k * u, v.z + c * k * u]); }, A = pts(a), B = pts(b), Rr = a.T.W + b.T.W - .06; let best = null; for (const p of A) for (const q of B) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < Rr && (!best || d < best[0])) best = [d, p, q]; } if (!best) return 0;
  const [d, p, q] = best, nx = (p[0] - q[0]) / (d || 1), nz = (p[1] - q[1]) / (d || 1), Ra = rig(a.T), Rb = rig(b.T), mb = b.fixed ? 1e7 : Rb.m, t = Ra.m + mb, e = Rr - d; a.x += nx * e * mb / t; a.z += nz * e * mb / t; b.x -= nx * e * Ra.m / t; b.z -= nz * e * Ra.m / t; a.p.x = a.x; a.p.z = a.z; if (b.p) { b.p.x = b.x; b.p.z = b.z; }
  const cx = q[0] + nx * b.T.W, cz = q[1] + nz * b.T.W, ax = cx - a.x, az = cz - a.z, bx = cx - b.x, bz = cz - b.z, wa = a.w || 0, wb = b.w || 0, ux = a.vx + wa * az - (b.vx || 0) - wb * bz, uz = a.vz - wa * ax - (b.vz || 0) + wb * bx, vn = ux * nx + uz * nz; if (vn >= 0) return 0; const ga = az * nx - ax * nz, gb = bz * nx - bx * nz, j = -1.22 * vn / (1 / Ra.m + 1 / mb + ga * ga / Ra.Iy + gb * gb / Rb.Iy), tx = -nz, tz = nx, vt = ux * tx + uz * tz, ta = az * tx - ax * tz, tb = bz * tx - bx * tz, jt = clamp(-vt / (1 / Ra.m + 1 / mb + ta * ta / Ra.Iy + tb * tb / Rb.Iy), -.35 * j, .35 * j);
  const imp = (v, s, m, Iy, g, gt) => { v.vx = (v.vx || 0) + s * (j * nx + jt * tx) / m; v.vz = (v.vz || 0) + s * (j * nz + jt * tz) / m; const dw = s * (j * g + jt * gt) / Iy; v.w = (v.w || 0) + dw; if (v.av) { const k = Math.min(1.2, j / m * .05); v.av.x += -s * nz * k * -.6; v.av.z += -s * nx * k * .6; } }; imp(a, 1, Ra.m, Ra.Iy, ga, ta); if (!b.fixed) { imp(b, -1, mb, Rb.Iy, gb, tb); b.hit = 2.5; } return -vn; }

// ---------------------------------------------------------------- loose things
/** street furniture that can be knocked over: the instance is taken out of its batch and becomes a rigid box */
export class Props {
  constructor(scene) { this.scene = scene; this.b = []; this.geo = new Map(); W.props = this; }
  shape(S) { let g = this.geo.get(S); if (!g) { const bb = new THREE.Box3(); for (const [q] of S.parts) { q.computeBoundingBox(); bb.union(q.boundingBox); } const c = bb.getCenter(new V3()), e = bb.getSize(new V3()).multiplyScalar(.5); this.geo.set(S, g = { c, e, parts: S.parts.map(([q, m]) => [q, m]) }); } return g; }
  knock(o, vx, vz, car) { if (o.off || !o.ref) return; o.off = 1; const S = o.ref.S, m = S.take(o.ref); if (!m) return; const g = this.shape(S), grp = new THREE.Group(); for (const [q, mt] of g.parts) { const k = new THREE.Mesh(q, mt); k.castShadow = true; k.receiveShadow = true; k.position.set(-g.c.x, -g.c.y, -g.c.z); grp.add(k); } const q = new THREE.Quaternion(), s = new V3(), p = new V3(); m.decompose(p, q, s); if (m.color) grp.children.forEach((k, i) => { k.material = k.material.clone(); k.material.color.multiply(m.color); }); grp.scale.copy(s); const c = g.c.clone().multiply(s).applyQuaternion(q).add(p); const sp = Math.hypot(vx, vz), e = g.e.clone().multiply(s), M = Math.max(2, o.soft || 10);
    const B = { o: grp, p: c, q, v: new V3(vx * (.75 + Math.random() * .35) + (Math.random() - .5) * sp * .3, Math.min(5.5, sp * .22 + Math.random() * 1.5), vz * (.75 + Math.random() * .35) + (Math.random() - .5) * sp * .3), w: new V3(vz * .9 + (Math.random() - .5) * 3, (Math.random() - .5) * 5, -vx * .9 + (Math.random() - .5) * 3).multiplyScalar(1 / Math.max(.45, e.y)).clampLength(0, 14), e, m: M, I: new V3((e.y * e.y + e.z * e.z) / 3, (e.x * e.x + e.z * e.z) / 3, (e.x * e.x + e.y * e.y) / 3).multiplyScalar(M).addScalar(M * .004), t: 0, still: 0 }; this.scene.add(grp); this.b.push(B); if (this.b.length > 48) this.drop(0); if (PH.ok) { const R = PH.R, rd = Math.max(e.x, e.z) / Math.max(.01, Math.min(e.x, e.z)) < 1.25 && e.y > e.x * 1.2, col = rd ? R.ColliderDesc.cylinder(Math.max(.02, e.y), Math.max(.02, (e.x + e.z) / 2)) : R.ColliderDesc.cuboid(Math.max(.015, e.x), Math.max(.015, e.y), Math.max(.015, e.z)); col.setMass(M).setFriction(.62).setRestitution(.22); B.rb = addBody(R.RigidBodyDesc.dynamic().setTranslation(c.x, c.y + .03, c.z).setRotation(q).setLinvel(B.v.x * .55, B.v.y * .7, B.v.z * .55).setAngvel(v3(B.w.x * .5, B.w.y * .5, B.w.z * .5)).setCcdEnabled(true).setAngularDamping(.25).setLinearDamping(.05), [col], GR.prop); } if (W.onKnock) W.onKnock(o, sp); }
  drop(i) { const B = this.b[i]; if (B.rb) freeBody(B.rb); this.scene.remove(B.o); this.b.splice(i, 1); }
  step(dt, movers, px, pz) { if (PH.ok) { PH.focus.x = px; PH.focus.z = pz; if (!PH.did) advance(dt, movers); else PH.movers = movers; PH.did = false; for (let i = this.b.length - 1; i >= 0; i--) { const B = this.b[i]; B.t += dt; if (!B.rb) { this.drop(i); continue; } const t = B.rb.translation(), q = B.rb.rotation(), l = B.rb.linvel(); B.p.set(t.x, t.y, t.z); B.q.set(q.x, q.y, q.z, q.w); B.v.set(l.x, l.y, l.z); B.still = B.rb.isSleeping() || B.v.lengthSq() < .01 ? B.still + dt : 0; B.o.position.copy(B.p); B.o.quaternion.copy(B.q); if (Math.hypot(t.x - px, t.z - pz) > 170 || t.y < -200) this.drop(i); } return; } const n = 2, h = Math.min(dt, .05) / n; for (let i = this.b.length - 1; i >= 0; i--) { const B = this.b[i]; B.t += dt; if (Math.hypot(B.p.x - px, B.p.z - pz) > 170) { this.drop(i); continue; }
      for (const c of movers) { const dx = B.p.x - c.x, dz = B.p.z - c.z; if (dx * dx + dz * dz > 40 || Math.abs(B.p.y - c.y) > 2.4) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = dx * s + dz * k, l = dx * k - dz * s, rad = Math.min(B.e.x, B.e.z) * .8, ex = c.hw + rad - Math.abs(l), ez = c.hl + rad - Math.abs(f); if (ex > 0 && ez > 0) { let nx, nz, d; if (ex < ez) { const g = Math.sign(l) || 1; nx = k * g; nz = -s * g; d = ex; } else { const g = Math.sign(f) || 1; nx = s * g; nz = k * g; d = ez; } B.p.x += nx * d; B.p.z += nz * d; const vn = (B.v.x - c.vx) * nx + (B.v.z - c.vz) * nz; if (vn < 0) { B.v.x -= vn * nx * 1.3; B.v.z -= vn * nz * 1.3; B.v.y += Math.min(2.2, -vn * .16); B.w.x += nz * -vn * 1.2; B.w.z -= nx * -vn * 1.2; } B.still = 0; } }
      if (B.still > 1.1) continue; for (let s = 0; s < n; s++) { B.v.y -= g0 * h; let touch = 0; const J = new V3(), U = new V3(); for (let k = 0; k < 8; k++) { r.set((k & 1 ? 1 : -1) * B.e.x, (k & 2 ? 1 : -1) * B.e.y, (k & 4 ? 1 : -1) * B.e.z).applyQuaternion(B.q); P.copy(B.p).add(r); const g = groundAt(P.x, P.z, B.p.y + .6), d = g - P.y; if (d <= 0) continue; touch++; vc.crossVectors(B.w, r).add(B.v); const mE = B.m / 3.2; let jn = Math.max(0, -vc.y * mE * (vc.y < -1.6 ? 1.28 : 1) + d * mE * 9); const vt = Math.hypot(vc.x, vc.z), jt = Math.min(.55 * jn + .02, vt * mE * .7) / (vt || 1); J.set(-vc.x * jt, jn, -vc.z * jt); B.v.addScaledVector(J, 1 / B.m); U.crossVectors(r, J).applyQuaternion(iq.copy(B.q).invert()); U.set(U.x / B.I.x, U.y / B.I.y, U.z / B.I.z).applyQuaternion(B.q); B.w.add(U.multiplyScalar(.55)); }
        if (touch) { B.w.multiplyScalar(Math.exp(-h * 2.2)); B.v.x *= Math.exp(-h * .8); B.v.z *= Math.exp(-h * .8); } B.w.clampLength(0, 16); for (const b of W.cellOf(W.bg, B.p.x, B.p.z)) if (B.p.y < (b.top || b.y + (b.h || 5))) { const q = polyPush(b.p, B.p.x, B.p.z, Math.min(.35, B.e.x)); if (q) { B.p.x += q[0] * q[2]; B.p.z += q[1] * q[2]; const vn = B.v.x * q[0] + B.v.z * q[1]; if (vn < 0) { B.v.x -= vn * q[0] * 1.4; B.v.z -= vn * q[1] * 1.4; } } } B.p.addScaledVector(B.v, h); const wl = B.w.length(); if (wl > 1e-5) B.q.premultiply(dq.setFromAxisAngle(tl.copy(B.w).multiplyScalar(1 / wl), wl * h)).normalize(); } B.still = B.v.lengthSq() < .05 && B.w.lengthSq() < .10 ? B.still + dt : 0; B.o.position.copy(B.p); B.o.quaternion.copy(B.q); } }
}

// ---------------------------------------------------------------- people, limp
const LINK = [[0, 1], [0, 9], [0, 12], [9, 12], [9, 1], [12, 1], [1, 3], [1, 6], [3, 6], [0, 3], [0, 6], [9, 3], [12, 6], [9, 6], [12, 3], [1, 2], [2, 3], [2, 6], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14]], FAR = [[3, 5, .26], [6, 8, .26], [9, 11, .42], [12, 14, .42], [10, 13, .13], [4, 0, .16], [7, 0, .16], [2, 0, .52], [11, 1, .62], [14, 1, .62]], RAD = [.13, .12, .11, .07, .06, .05, .07, .06, .05, .10, .07, .06, .10, .07, .06], FROM = ['hips', 'neck', 'head', 'lua', 'lfa', 'lha', 'rua', 'rfa', 'rha', 'lth', 'lsh', 'lft', 'rth', 'rsh', 'rft'];
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), a1 = new V3(), a2 = new V3(), a3 = new V3(), b1 = new V3();
const basis = (m, x, y) => { a2.copy(y).normalize(); a1.copy(x).addScaledVector(a2, -x.dot(a2)).normalize(); a3.crossVectors(a1, a2); return m.makeBasis(a1, a2, a3); };
export class Ragdoll {
  constructor(body, bones, vel, spin = 0) { this.b = body; const B = body.b; body.o.updateMatrixWorld(true); this.k = body.o.scale.x; this.bind = {}; for (const [k, x, y, z] of bones) this.bind[k] = new V3(x, y, z); this.p = FROM.map(k => new V3().setFromMatrixPosition(B[k].matrixWorld)); { const up = new V3(0, .13 * this.k, 0).applyQuaternion(B.head.getWorldQuaternion(new THREE.Quaternion())); this.p[2].add(up); } const by = this.p[14].y; this.o = this.p.map(p => { const hh = clamp((p.y - by) / 1.6), f = lerp(1.05, .62, hh), h = 1 / 90; return new V3(p.x - (vel.x * f + (Math.random() - .5) * .7) * h, p.y - (vel.y + hh * 1.0 + (Math.random() - .5) * .5) * h, p.z - (vel.z * f + (Math.random() - .5) * .7) * h); });
    const bp = i => i === 2 ? b1.copy(this.bind.head).add(tl.set(0, .13, 0)).clone() : this.bind[FROM[i]].clone(); this.L = LINK.map(([a, b]) => bp(a).distanceTo(bp(b)) * this.k); this.t = 0; this.acc = 0; this.rest = 0; }
  step(dt) { this.t += dt; this.acc = Math.min(this.acc + dt, .1); const h = 1 / 90, p = this.p, o = this.o; let mv = 0; while (this.acc >= h) { this.acc -= h; for (let i = 0; i < 15; i++) { const q = p[i], u = o[i], vx = (q.x - u.x) * .996, vy = (q.y - u.y) * .996, vz = (q.z - u.z) * .996; u.copy(q); q.x += clamp(vx, -.35, .35); q.y += clamp(vy, -.35, .35) - 9.81 * h * h; q.z += clamp(vz, -.35, .35); }
      for (let it = 0; it < 7; it++) { LINK.forEach(([a, b], i) => { const A = p[a], B = p[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.hypot(dx, dy, dz) || 1e-6, s = (d - this.L[i]) / d * .5; A.x += dx * s; A.y += dy * s; A.z += dz * s; B.x -= dx * s; B.y -= dy * s; B.z -= dz * s; }); for (const [a, b, m] of FAR) { const A = p[a], B = p[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.hypot(dx, dy, dz) || 1e-6, mm = m * this.k; if (d < mm) { const s = (d - mm) / d * .5; A.x += dx * s; A.y += dy * s; A.z += dz * s; B.x -= dx * s; B.y -= dy * s; B.z -= dz * s; } } for (let i = 0; i < 15; i++) { const q = p[i]; if (it === 0 || it === 6) q.g = groundAt(q.x, q.z, p[0].y + .7) + RAD[i]; if (q.y < q.g) { q.y = q.g; const u = o[i], k = it === 6 ? .30 : .08; u.x += (q.x - u.x) * k; u.z += (q.z - u.z) * k; } } } for (const i of [0, 1, 2]) for (const b of W.cellOf(W.bg, p[i].x, p[i].z)) if (p[i].y < (b.top || b.y + 5)) { const e = polyPush(b.p, p[i].x, p[i].z, .16); if (e) { p[i].x += e[0] * e[2]; p[i].z += e[1] * e[2]; o[i].x += e[0] * e[2] * 1.02; o[i].z += e[1] * e[2] * 1.02; } } } for (let i = 0; i < 15; i++) mv = Math.max(mv, p[i].distanceTo(o[i])); this.rest = mv < .0035 ? this.rest + dt : 0; this.apply(); }
  apply() { const p = this.p, B = this.b.b, bd = this.bind, W_ = {}, q0 = new THREE.Quaternion(); this.b.o.position.copy(p[0]).addScaledVector(tl.copy(bd.hips), -this.k); this.b.o.rotation.set(0, 0, 0); B.hips.position.copy(bd.hips); const set = (k, wq, par) => { W_[k] = wq; B[k].quaternion.copy(par ? q0.copy(W_[par]).invert().multiply(wq) : wq); };
    const fr = (xA, xB, yA, yB, bx, by) => { basis(m1, b1.subVectors(p[xA], p[xB]), tl.subVectors(p[yA], p[yB])); const M = m1.clone(); basis(m2, bx, by); return new THREE.Quaternion().setFromRotationMatrix(M.multiply(m2.transpose())); }; const hx = new V3().subVectors(bd.lth, bd.rth), ux = new V3().subVectors(bd.lua, bd.rua), up = new V3().subVectors(bd.neck, bd.hips); const H = fr(9, 12, 1, 0, hx, up), K = fr(3, 6, 1, 0, ux, up); set('hips', H); set('spine', H.clone().slerp(K, .5), 'hips'); set('chest', K, 'spine');
    const aim = (k, par, from, to, b0) => { const wq = W_[par].clone(), cur = b0.clone().normalize().applyQuaternion(wq), d = new V3().subVectors(p[to], p[from]).normalize(); set(k, new THREE.Quaternion().setFromUnitVectors(cur, d).multiply(wq), par); }; aim('neck', 'chest', 1, 2, new V3(0, 1, 0)); W_.head = W_.neck; B.head.quaternion.identity(); for (const s of ['l', 'r']) { const i = s === 'l' ? 3 : 6, j = s === 'l' ? 9 : 12; aim(s + 'ua', 'chest', i, i + 1, new V3().subVectors(bd[s + 'fa'], bd[s + 'ua'])); aim(s + 'fa', s + 'ua', i + 1, i + 2, new V3().subVectors(bd[s + 'ha'], bd[s + 'fa'])); B[s + 'ha'].quaternion.identity(); aim(s + 'th', 'hips', j, j + 1, new V3().subVectors(bd[s + 'sh'], bd[s + 'th'])); aim(s + 'sh', s + 'th', j + 1, j + 2, new V3().subVectors(bd[s + 'ft'], bd[s + 'sh'])); B[s + 'ft'].quaternion.setFromAxisAngle(tl.set(1, 0, 0), .5); } }
  get pos() { return this.p[0]; } get yaw() { return Math.atan2(-(this.p[2].x - this.p[0].x), -(this.p[2].z - this.p[0].z)); }
}
