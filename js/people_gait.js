// people_gait.js — how people move: feet that stay where they are put, a pelvis that rides on them, arms, hands, gaze and small idle habits
import { THREE, G, V3, clamp, lerp, sstep, TAU, angDiff } from './core.js';
import { groundAt } from './world.js';
export const PAR = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', lcl: 'chest', rcl: 'chest', lua: 'lcl', lfa: 'lua', lha: 'lfa', lfi: 'lha', rua: 'rcl', rfa: 'rua', rha: 'rfa', rfi: 'rha', lth: 'hips', lsh: 'lth', lft: 'lsh', ltoe: 'lft', rth: 'hips', rsh: 'rth', rft: 'rsh', rtoe: 'rft' };
const S = Math.sin, C = Math.cos, Q = THREE.Quaternion, M1 = new THREE.Matrix4(), a1 = new V3(), a2 = new V3(), a3 = new V3(), d = new V3(), h = new V3(), kn = new V3(), H = new V3(), A = new V3(), t1 = new V3(), q1 = new Q(), q2 = new Q(), q3 = new Q(), q4 = new Q(), E1 = new THREE.Euler(), UX = new V3(1, 0, 0), UY = new V3(0, 1, 0), UZ = new V3(0, 0, 1);
/** rotation whose y axis runs along dir and whose x axis is the hinge */
const frame = (q, dir, hinge) => { a2.copy(dir).normalize(); a1.copy(hinge).addScaledVector(a2, -hinge.dot(a2)).normalize(); a3.crossVectors(a1, a2); return q.setFromRotationMatrix(M1.makeBasis(a1, a2, a3)); };
const eul = (q, x, y, z) => q.setFromEuler(E1.set(x, y, z));
export class Gait {
  constructor(b) { const O = b.pos, L = (p, q) => new V3(O[q][0] - O[p][0], O[q][1] - O[p][1], O[q][2] - O[p][2]); this.b = b; this.r = {}; this.len = {}; for (const [k, e] of [['lth', 'lsh'], ['lsh', 'lft'], ['rth', 'rsh'], ['rsh', 'rft'], ['lua', 'lfa'], ['lfa', 'lha'], ['rua', 'rfa'], ['rfa', 'rha']]) { const v = L(k, e); this.len[k] = v.length(); this.r[k] = frame(new Q(), v, UX).invert(); }
    this.ha = O.lft[1]; this.ball = O.ltoe[2] - O.lft[2]; this.leg = this.len.lth + this.len.lsh; this.c = b.st.x; this.arms = { l: { k: 'swing', w: 0, t: new V3() }, r: { k: 'swing', w: 0, t: new V3() } }; this.ft = { l: null, r: null }; this.py = 0; this.shift = 0; this.st = 0; this.bl = 2 + b.st.x * 4; this.bv = 0; this.gz = [0, 0]; this.hd = [0, 0]; this.sl = 0; this.was = null; }
  /** where a foot of this side stands when the body is at rest */
  home(s, out) { const o = this.b.o, k = this.b.k, g = s === 'l' ? 1 : -1, w = this.b.wide, x = g * w * k, z = (this.b.pos.lft[2] + (s === 'l') * .03 - .015) * k, yw = o.rotation.y, sn = S(yw), c = C(yw); out.x = o.position.x + x * c + z * sn; out.z = o.position.z - x * sn + z * c; out.yaw = yw + g * this.b.toe; return out; }
  gy(x, z, near) { return near ? groundAt(x, z, this.b.o.position.y + .55) : this.b.o.position.y; }
  plant(s, x, z, yaw, near) {
    const y = this.gy(x,z,near), f = this.ft[s] = this.ft[s] || {};
    let p = 0;
    f.bank = 0;
    if (near && Number.isFinite(y) && Math.abs(y-this.b.o.position.y)<.5) {
      const k=this.b.k, sn=S(yaw), cs=C(yaw);
      // Fit the sole to the pavement. Do not treat a kerb as a continuous slope.
      const toe=this.gy(x+sn*.16*k,z+cs*.16*k,1);
      const heel=this.gy(x-sn*.07*k,z-cs*.07*k,1);
      const left=this.gy(x+cs*.05*k,z-sn*.05*k,1);
      const right=this.gy(x-cs*.05*k,z+sn*.05*k,1);
      if (Math.abs(toe-heel)<.12*k && Math.abs((toe*7+heel*16)/23-y)<.024*k)
        p=Math.atan2(toe-heel,.23*k);
      if (Math.abs(left-right)<.038*k && Math.abs((left+right)/2-y)<.014*k)
        f.bank=clamp(Math.atan2(left-right,.10*k),-.22,.22);
    }
    f.x = x; f.z = z; f.yaw = yaw; f.y = isFinite(y) && Math.abs(y - this.b.o.position.y) < .5 ? y : this.b.o.position.y; f.sl = p; f.t = -1; f.th = 0; f.toe = 0; f.up = 0; f.over = 0; f.q = 0; f.p0 = undefined; f.rest = false; f.ty = f.y; f.th1 = 0; return f; }
  lift(f) { f.t = 0; f.sx = f.x; f.sz = f.z; f.sy = f.y; f.syaw = f.yaw; f.th0 = f.th; f.up0 = f.up; f.toe0 = f.toe; return f; }
  // Keep the last push-off leg through flight. The feet follow the body while
  // airborne and prepare a staggered stance for the return to ground IK.
  flight(dt, sp, motion, near) {
    const b = this.b, yaw = b.o.rotation.y, k = b.k, sn = S(yaw), cs = C(yaw);
    if (!this.flying) {
      const { l, r } = this.ft;
      const left = l && r && ((l.z-r.z)*cs + (l.x-r.x)*sn > 0);
      this.front = left ? 1 : -1;
      this.flying = true;
      this.flightTime = 0;
      this.on = 0;
      this.py = 0;
    }
    this.flightTime += dt;
    const moving = sstep(.15, 2.6, sp);
    this.tuck = sstep(0,.21,this.flightTime) * (1-sstep(.15,3.9,-motion.vy));
    this.reach = sstep(.2,3.6,-motion.vy);
    for (const side of ['l','r']) {
      const sign = side === 'l' ? 1 : -1, forward = sign === this.front;
      const home = this.home(side, this.tmp);
      const offset = moving * (forward ? .21 : -.17) * k;
      const f = this.ft[side];
      if (motion.landed || !f || this.flightTime > .10) {
        this.plant(side,home.x+sn*offset,home.z+cs*offset,home.yaw,near && motion.landed);
      } else {
        f.x += motion.vx*dt;
        f.z += motion.vz*dt;
        f.y = b.o.position.y;
      }
      if (!motion.landed) {
        const foot = this.ft[side];
        foot.t = 0;
        if (this.flightTime>.10 && near) foot.y = b.o.position.y - Math.min(.015, motion.clearance*.25);
      }
      else if (!forward && sp>2.4) {
        // Release the trailing foot from its actual pose, midway in the cycle.
        const rear = this.lift(this.ft[side]);
        rear.p0 = .5;
      }
    }
    if (motion.landed) {
      this.flying = false;
      this.c = Math.floor(this.c) + (this.front > 0 ? 0 : .5);
      this.on = sp > .21;
      this.plantAge = 0;
      this.support = this.front;
      this.step = Math.min(1,sp*.37);
      b.ph = this.c*TAU;
    }
    this.lastX = b.o.position.x;
    this.lastZ = b.o.position.z;
  }
  strike(side, motion) {
    if (!motion || this.plantAge < .12) return;
    this.plantAge = 0;
    this.contact = true;
    this.support = side === 'l' ? 1 : -1;
  }
  legs(dt, sp, w, age, near, motion) {
    const b = this.b, o = b.o, k = b.k, ft = this.ft, yaw = o.rotation.y, run = b.a.run, T_ = this.tmp = this.tmp || {};
    this.contact = false;
    if (motion) {
      this.plantAge = (this.plantAge ?? 1) + dt;
      if (motion.landed || motion.airborne) {
        this.flight(dt, sp, motion, near);
        return;
      }
    }
    const dx = o.position.x - this.lastX, dz = o.position.z - this.lastZ, travel = Math.hypot(dx, dz);
    this.lastX = o.position.x; this.lastZ = o.position.z;
    if (!ft.l || Math.hypot(ft.l.x - o.position.x, ft.l.z - o.position.z) > 1.25 || Math.hypot(ft.r.x - o.position.x, ft.r.z - o.position.z) > 1.25 || Math.abs(ft.l.y - o.position.y) > .8) for (const s of ['l', 'r']) { this.home(s, T_); this.plant(s, T_.x, T_.z, T_.yaw, near); }
    // Cadence follows travelled distance. Shorten the steps on tight bends,
    // and keep the existing individual gait for townspeople.
    const fast = sstep(2.7,6.4,sp);
    const bend = motion ? clamp(Math.abs(motion.rate)/8) : 0;
    // Filter grade separately from torso pitch; a single curb should not
    // instantly reset cadence. Shorter steps downhill help absorb contact.
    const grade=this.grade=lerp(this.grade||0,motion?.grade||0,1-Math.exp(-dt*9));
    const step = motion
      ? lerp(.57*Math.pow(Math.max(sp,.05),.56), .515+.215*sp, run) * k * (1-.16*bend) * (1-.36*Math.abs(grade))
      : lerp(.575*Math.pow(Math.max(sp,.05),.55)*lerp(1,.82,age),.62+.23*sp,run)*k*b.strd;
    const dut = motion ? lerp(.605,lerp(.356,.212,fast),run) : lerp(lerp(.61,.66,age),lerp(.34,.205,clamp((sp-2.6)/3.6)),run);
    const cyc = sp/(2*step), walking = sp > (this.on ? .13 : .21) && b.a.air < .5;
    this.step = step;
    if (walking) {
      if (!this.on) {
        this.on = 1;
        const sn = S(yaw), c = C(yaw);
        const fl = (ft.l.x-o.position.x)*sn + (ft.l.z-o.position.z)*c;
        const fr = (ft.r.x-o.position.x)*sn + (ft.r.z-o.position.z)*c;
        // If the player resumes mid-settle, continue with the lifted foot.
        const left = Math.max(ft.l.up,ft.r.up) > .005 ? ft.l.up > ft.r.up : fl <= fr;
        for (const f of [ft.l,ft.r]) { f.t = -1; f.rest = false; f.p0 = undefined; f.q = 0; }
        this.c = Math.floor(this.c) + (dut + (left ? 0 : .5)) % 1;
      }
      const before = Math.floor(this.c * 2);
      this.c += motion && travel > 0 && travel <= sp*dt*1.05 ? travel/(2*step) : dt*cyc;
      if (!motion) this.contact = Math.floor(this.c * 2) !== before; } else this.on = 0; b.ph = this.c * TAU;
    // Aim along the measured path when the torso is still turning. Limit reach on a reversal.
    const moving = travel > .0001 && travel < 1;
    const turn = moving ? clamp(angDiff(yaw, Math.atan2(dx,dz)), -.75, .75) : 0;
    this.pathError = walking && moving ? turn : 0;
    const path = yaw + turn;
    const vx = S(path), vz = C(path);
    const lead = Math.min(.40 * k, dut * step * lerp(.91, .72, run)) * (1 - .32 * Math.abs(turn));
    const latw = (lerp(b.wide * .68, .05, run)+.035*bend) * k;
    let lo = 1e9;
    for (const s of ['l', 'r']) { const f = ft[s], g = s === 'l' ? 1 : -1, ot = ft[s === 'l' ? 'r' : 'l']; const zf = b.pos.lft[2] * k;
      if (walking) {
        let p = (this.c+(s==='l' ? 0 : .5))%1;
        if (p<0) p+=1;
        if (f.over && f.t<0) {
          f.over=0;
          if (p < dut*.55) f.q=1e-3;
          else f.p0=p;
          this.lift(f);
        }
        if (p>=dut || f.q>0 || (f.p0!==undefined && p>=f.p0)) {
          if (f.t<0) {
            this.lift(f);
            if (motion) f.p0=dut;
          }
          if (f.q>0) f.q=Math.min(1,f.q+dt/.17);
          const p0=f.p0 ?? dut;
          const u=f.q>0 ? f.q : Math.max(f.t,clamp((p-p0)/(1-p0)));
          const left=f.q>0 ? (1-f.q)*.17 : (1-p)/cyc;
          const ahead=f.q>0 ? lead-(p+left*cyc)*2*step : lead;
          const e=lerp(u,u*u*(3-2*u),motion ? .84 : .62);
          // Estimate where this foot will land, not where the hips point now.
          const yawLead = motion ? clamp(motion.rate * Math.min(left,.16)*.42,-.31,.31) : 0;
          const fx = motion ? S(path+yawLead) : vx, fz = motion ? C(path+yawLead) : vz;
          // Integrate the controller's exponential drag until the next strike.
          // Snow changes stopping distance even at the same approach speed.
          const drag=motion?.brakeRate || 13;
          const remaining=Math.max(0,left);
          const reach=motion?.braking
            ? -Math.expm1(-drag*remaining)*sp/drag + ahead*lerp(.34,.72,clamp(sp/4))
            : sp*left + ahead;
          const tx = o.position.x + fx*(reach+zf) + fz*latw*g;
          const tz = o.position.z + fz*(reach+zf) - fx*latw*g;
          f.t = u; // An abrupt change in direction or speed must not teleport the airborne foot.
          const mx = lerp(f.sx, tx, e) - f.x, mz = lerp(f.sz, tz, e) - f.z;
          const speed = Math.min(1, dt * (motion ? Math.min(12,3.2+sp*2) : 2.4+sp*2.4) / (Math.hypot(mx, mz) || 1e-6));
          f.x += mx * speed;
          f.z += mz * speed;
          // A swing target can fall far behind during an emergency stop.
          // Bound only the free ankle. A supporting foot stays locked.
          if (motion) {
            const dx=f.x-o.position.x, dz=f.z-o.position.z;
            const r=Math.hypot(dx,dz), max=k*(.55+.12*run);
            if (r>max) { f.x=o.position.x+dx*max/r; f.z=o.position.z+dz*max/r; }
          }
          const targetYaw=f.syaw + angDiff(f.syaw,yaw+yawLead+g*b.toe*.8)*e;
          f.yaw=motion ? f.yaw+clamp(angDiff(f.yaw,targetYaw),-dt*12,dt*12) : targetYaw;
          const ty = near && u > (motion ? .22 : .5) ? this.gy(tx, tz, 1) : o.position.y; f.ty = lerp(f.ty ?? f.sy, isFinite(ty) && Math.abs(ty - o.position.y) < .5 ? ty : o.position.y, 1 - Math.exp(-dt * (u < .5 ? 13 : 30))); f.y = lerp(f.sy, f.ty, e); f.up = Math.max(f.up0 * (1 - e), (S(Math.PI * Math.min(1, u * 1.08)) * lerp(lerp(.058, .038, age), .10, run) + run * .16 * S(Math.PI * u) ** 2) * clamp(sp / 1.1, .5, 1.2)); f.th = lerp(f.th0, lerp(lerp(.30, .10, age), .02, run) * clamp(sp / 1.2, .3, 1.1), sstep(.05, .85, u)); f.toe = f.th0 < 0 ? -f.th0 * (1 - sstep(0, .3, u)) : 0; if (motion) {
            // Clear the lip of a kerb before the shin passes over it.
            if (near && u > .12 && u < .82) {
              const lip = this.gy(f.x+fx*.09,f.z+fz*.09,1) - f.y;
              if (lip > 0 && lip < .42) f.up = Math.max(f.up,lip+.02);
            }
            // Flex early uphill; ease the heel toward the lower tread downhill.
            const rise=clamp((f.ty-f.sy)/k,-.20,.20);
            const arc=S(Math.PI*u)**2;
            f.up += arc*((.035*run+.51*Math.max(0,rise))*(1-u)+.24*Math.max(0,-rise)*u);
            f.th -= arc*rise*.56;
            f.th += .07*(1-run)*S(Math.PI*u);
          }
          if (f.q >= 1) { this.strike(s,motion); const th = f.th; this.plant(s, f.x, f.z, f.yaw, near); f.th1 = th; } }
        else { if (f.t >= 0) { this.strike(s,motion); const th = f.th; this.plant(s, f.x, f.z, f.yaw, near); f.th1 = th; f.fresh = 1; } const u = p / dut; f.up = 0; const hs = (f.th1 || 0) * (1 - sstep(0, .17, u)), ho = -lerp(lerp(.62, .34, age), .80, run) * clamp(sp / 1.25, .35, 1.15) * Math.pow(sstep(lerp(.52, .30, run), 1.06, u), 1.25); f.th = ho < -.001 ? ho : hs; f.toe = Math.max(0, -ho) * .92; } }
      else {
        this.home(s, T_);
        if (f.t >= 0) {
          // A stop can interrupt any part of a stride. Land from the current pose.
          if (!f.rest) { this.lift(f); f.rest = true; f.q = 0; f.p0 = undefined; }
          f.t = Math.min(1, f.t + dt / (motion ? .18 + .075*clamp(Math.hypot(f.sx-T_.x,f.sz-T_.z)/.45) : .28));
          const e = sstep(0, 1, f.t), arc = S(Math.PI * f.t);
          f.x = lerp(f.sx, T_.x, e); f.z = lerp(f.sz, T_.z, e);
          const restYaw = f.syaw + angDiff(f.syaw,T_.yaw)*e;
          f.yaw=motion ? f.yaw+clamp(angDiff(f.yaw,restYaw),-dt*12,dt*12) : restYaw;
          const y = this.gy(T_.x, T_.z, near);
          f.y = lerp(f.sy, Math.abs(y - o.position.y) < .5 ? y : o.position.y, e);
          f.up = f.up0 * (1 - e) + arc * .028;
          f.th = f.th0 * (1 - e) - arc * .10; f.toe = f.toe0 * (1 - e);
          if (f.t >= 1) {
            if (Math.hypot(f.sx-f.x,f.sz-f.z)>.13) this.strike(s,motion);
            this.plant(s, f.x, f.z, f.yaw, near);
          }
        } else {
          f.th *= Math.exp(-dt * 14); f.toe *= Math.exp(-dt * 14);
          const er = Math.hypot(f.x - T_.x, f.z - T_.z), ey = Math.abs(angDiff(f.yaw, T_.yaw));
          if ((er > .085 * k || ey > (motion ? .32 : .45)) && ot.t < 0) this.lift(f);
        }
      }
      lo = Math.min(lo, f.y - o.position.y); }
    this.py = lerp(this.py, clamp(lo / k, -.30, .12), 1 - Math.exp(-dt * 10)); this.was = this.was || {}; }
  /** hip, knee and ankle of one leg from the place of its foot */
  legIK(s, wt) { const b = this.b, B = b.b, O = b.pos, o = b.o, k = b.k, f = this.ft[s], yw = o.rotation.y, sn = S(yw), c = C(yw), dx = f.x - o.position.x, dz = f.z - o.position.z; A.set((dx * c - dz * sn) / k, (f.y - o.position.y + f.up) / k, (dx * sn + dz * c) / k); const fy = angDiff(yw, f.yaw), sf = S(fy), cf = C(fy), ax = A.x, ay = A.y, az = A.z, T = s + 'th', K = s + 'sh', F = s + 'ft', l1 = this.len[T], l2 = this.len[K], hq = B.hips.quaternion, mx = (l1 + l2) * .999; let th = f.th, L = 0; H.set(O[T][0] - O.hips[0], O[T][1] - O.hips[1], O[T][2] - O.hips[2]).applyQuaternion(hq).add(B.hips.position);
    for (let i = 0; i < 9; i++) { const pv = th > 0 ? -.055 : this.ball, sa = S(th), oz = pv - pv * C(th) - this.ha * sa; A.set(ax + sf * oz, ay + this.ha * C(th) - pv * sa, az + cf * oz); d.subVectors(A, H); L = d.length(); if (L < mx || f.t >= 0 || f.th > .02 || th < -1.05) break; th -= Math.min(.12, (L - mx) * 5 + .012); } // the foot rolls over its heel, then over its ball; a leg that cannot reach lifts the heel, never drags the foot
    if (f.t < 0) { f.th = th; if (th < -.98 && L > mx * 1.015) f.over = 1; } const da = .009; if (L > mx - da) { const q = mx - da * Math.exp(-(L - mx + da) / da); A.addScaledVector(d, (q - L) / L); L = q; } d.normalize(); const ca1 = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa1 = Math.sqrt(1 - ca1 * ca1); const kneeYaw = clamp(fy * .65, -.62, .62); t1.set(S(kneeYaw), 0, C(kneeYaw)); h.crossVectors(t1, d).normalize(); a1.crossVectors(d, h).normalize(); /* pole */ kn.copy(H).addScaledVector(d, l1 * ca1).addScaledVector(a1, l1 * sa1); t1.subVectors(kn, H); frame(q1, t1, h).multiply(this.r[T]); q2.copy(hq).invert().multiply(q1); B[T].quaternion.slerp(q2, wt); t1.subVectors(A, kn); frame(q3, t1, h).multiply(this.r[K]); q2.copy(q1).invert().multiply(q3); B[K].quaternion.slerp(q2, wt); eul(q4, -th - (f.sl || 0) * (f.t < 0 ? 1 : 0), 0, f.t < 0 ? f.bank : 0); q2.setFromAxisAngle(UY, fy).multiply(q4); q4.copy(q3).invert().multiply(q2); B[F].quaternion.slerp(q4, wt); B[s + 'toe'].rotation.set(-Math.max(f.toe || 0, f.t < 0 ? -th : 0) * wt, 0, 0); }
  /** shoulder and elbow for a hand at t (model space), elbow pushed toward pole */
  armIK(s, t, pole, wt, tw = 0, bend = 0) { const b = this.b, B = b.b, O = b.pos, U = s + 'ua', F = s + 'fa', g = s === 'l' ? 1 : -1; q1.copy(B.hips.quaternion).multiply(B.spine.quaternion).multiply(B.chest.quaternion); H.set(0, 0, 0); // walk down to the shoulder
    const at = (p, n, q) => t1.set(O[n][0] - O[p][0], O[n][1] - O[p][1], O[n][2] - O[p][2]).applyQuaternion(q); H.copy(B.hips.position).add(at('hips', 'spine', B.hips.quaternion)); q2.copy(B.hips.quaternion).multiply(B.spine.quaternion); H.add(at('spine', 'chest', q2)); H.add(at('chest', s + 'cl', q1)); q1.multiply(B[s + 'cl'].quaternion); H.add(at(s + 'cl', U, q1)); const l1 = this.len[U], l2 = this.len[F]; d.subVectors(t, H); let L = d.length(); if (L > (l1 + l2) * .995) L = (l1 + l2) * .995; d.normalize(); const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sn = Math.sqrt(1 - c * c); a1.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); kn.copy(H).addScaledVector(d, l1 * c).addScaledVector(a1, l1 * sn); h.crossVectors(d, a1).normalize(); t1.subVectors(kn, H); frame(q3, t1, h).multiply(this.r[U]); q4.copy(q1).invert().multiply(q3); B[U].quaternion.slerp(q4, wt); t1.copy(H).addScaledVector(d, L).sub(kn); frame(q2, t1, h).multiply(this.r[F]); if (tw) { a1.copy(t1).normalize(); q4.setFromAxisAngle(a1, tw * g); q2.premultiply(q4); } q4.copy(q3).invert().multiply(q2); B[F].quaternion.slerp(q4, wt); eul(q4, bend, 0, 0); B[s + 'ha'].quaternion.slerp(q4, wt); }
}
const tg = new V3(), po = new V3();
/* where a hand goes for each habit, in metres of a 1.73 m body, left side positive: [x,y,z, pole x,y,z, twist, wrist, finger curl]; relative to the hips unless c */
const HOLD = {
  pocket: [.178, .905, .095, .55, .1, -1, -.25, -.05, .1], back: [-.03, .985, -.150, .9, .15, -.35, 1.1, -.25, .7], phone: [.060, 1.165, .325, .75, -1, -.15, -1.80, .05, .55], call: [.105, 1.565, .115, .8, -1, .1, .5, -.2, .9], umb: [.165, 1.205, .215, .7, -1, -.2, .25, .1, 1.35], strap: [.105, 1.295, .125, .7, -1, -.2, .3, -.4, 1.2], cane: [.215, .86, .20, .5, -.1, -1, .1, .25, 1.2], front: [.03, .965, .215, .9, 0, -.4, .5, -.1, .5], cross: [-.10, 1.175, .185, .9, -1, .25, .6, 0, .3], lap: [.115, .955, .30, .8, .1, -.8, 1.0, -.1, .3], drive: [.165, 1.12, .44, .6, -1, -.2, .35, .1, 1.3], sip: [.05, 1.45, .20, .8, -1, 0, .4, -.1, 1.1] };
/** one frame of a body; s: sp, air, sit, drive, look, talk, wave, fall, umb, roll, lean, act [left, right] */
export function pose(b, dt, s) {
  const motion = s.motion, B = b.b, a = b.a, g = b.g, k = 1 - Math.exp(-dt * 9), sp = s.sp || 0, O = b.pos, age = b.age, near = !!motion || b.dist < 26; dt = Math.min(dt, .1);
  a.walk = lerp(a.walk, clamp(sp / 1.4), k); a.run = lerp(a.run, motion ? sstep(1.7,3.1,sp) : sstep(2.0,2.7,sp), k);
  a.air = lerp(a.air, s.air ? 1 : 0, 1 - Math.exp(-dt * (motion ? (s.air ? 25 : 35) : 12)));
  if (motion) {
    // Unfold the legs before contact, independent of the display frame rate.
    if (motion.airborne && motion.vy<0) {
      const eta = (Math.sqrt(motion.vy**2+19.62*motion.clearance)+motion.vy)/9.81;
      a.air = Math.min(a.air,sstep(0,.145,eta));
    } else if (motion.landed || !s.air && a.air<.008) a.air=0;
  }
  a.sit = lerp(a.sit, s.sit ? 1 : 0, k); a.talk = lerp(a.talk, s.talk ? 1 : 0, k * .7); a.wave = lerp(a.wave, s.wave ? 1 : 0, k); a.fall = lerp(a.fall, s.fall ? 1 : 0, 1 - Math.exp(-dt * 7)); b.t = (b.t ?? b.st.x * 50) + dt;
  const t = b.t, R = a.run, up = clamp(1 - a.air) * (1 - a.sit) * (1 - a.fall), W = a.walk * up, I = clamp(1 - sp * 3) * up; g.legs(dt, sp, W, age, near, motion);
  const p = b.ph + TAU*.02;
  // Integrate breathing so changing speed does not jump through the cycle.
  g.breath = (g.breath ?? (t*1.5+b.st.z*6)) + dt*lerp(1.5,2.6,R);
  const br = S(g.breath);
  const load = motion?.compression || 0;
  const power = motion ? sstep(2.5,6.4,sp) : 0;
  const pivot = motion ? clamp(motion.rate*.115,-1,1) : 0;
  const tilt = motion ? clamp((s.turn || 0)*.6 + pivot*.46,-1,1) : 0;
  // A change of leading leg must not snap the shoulders to another phase.
  const drive = C(p-.40);
  const swing = motion ? (g.phaseDrive = lerp(g.phaseDrive || 0,drive,1-Math.exp(-dt*27))) : drive;
  g.leadTurn = lerp(g.leadTurn || 0,tilt*up,1-Math.exp(-dt*11));
  g.sideLoad = lerp(g.sideLoad || 0,pivot*W,1-Math.exp(-dt*8));
  // Transfer the hips toward the loaded sole, then release at toe-off.
  const support = motion ? (g.support || 0)*(1-sstep(.04,.32,g.plantAge)) : 0;
  g.weight=lerp(g.weight || 0,support,1-Math.exp(-dt*16));
  // weight goes from one leg to the other every few seconds
  if (I > .5) { g.st -= dt; if (g.st <= 0) { g.st = 3 + 7 * (S(t * 13.7 + b.st.x * 40) * .5 + .5); g.want = g.want > 0 ? -.4 - .6 * b.st.z : .4 + .6 * b.st.x; } } else g.want = 0; g.shift = lerp(g.shift, (g.want || 0) * I, 1 - Math.exp(-dt * 1.7)); const w = g.shift;
  const reach = g.leg, half = Math.min((g.step || 0) / b.k * lerp(.50, .34, R), reach * .5), dip = (reach - Math.sqrt(reach * reach - half * half)) * .40 * W; const bob = motion ? lerp(-C(2*p)*.017,-C(2*p-1.62)*(.030+.008*power),R)*W : -C(2*p)*lerp(.016,-.034,R)*W, stoop = b.stoop;
  B.hips.position.set(O.hips[0] + S(p) * .020 * W * (1 - R * .6) + w * .040 + g.sideLoad*.033 + g.weight*.014*up, O.hips[1] + (up > .5 ? g.py : 0) * up - .008 - dip + bob - Math.abs(w) * .010 - stoop * .05 - R * .035 * W + br * .0015 * I - a.sit * .02 - load*.155, O.hips[2] - stoop*.10 - load*.064); B.hips.rotation.set(stoop * .22 + R * .10 * W, -swing * lerp(.085, .15, R) * W - g.leadTurn*.105, -S(p) * .035 * W * (1 - R * .5) - w * .070);
  // Critically damped alignment to the actual travel vector. Resolve most of
  // the twist below the rib cage so the gaze can lead the direction change.
  const goal=motion && !motion.airborne ? (g.pathError||0)*.49*W : 0;
  const offset=(g.align||0)-goal, damping=18;
  const impulse=(g.twistSpeed||0)+damping*offset, decay=Math.exp(-damping*dt);
  g.align=goal+(offset+impulse*dt)*decay;
  g.twistSpeed=(impulse-damping*(offset+impulse*dt))*decay;
  B.hips.rotation.y+=g.align;
  const turn = (motion ? tilt : clamp(s.turn || 0,-1,1)) * up;
  const accel = motion?.acceleration ?? (sp - (g.prevSpeed ?? sp)) / Math.max(dt,.001);
  g.prevSpeed = sp;
  g.pitch = lerp(g.pitch || 0,(motion ? clamp(accel*.011,-.10,.115) : clamp(accel*.006,-.05,.07))*up,k);
  g.bank = lerp(g.bank || 0,motion ? -pivot*up*lerp(.07,.21,power)*clamp(sp/2) : -turn*.12*clamp(sp/3),k);
  const ln = lerp(.030, motion ? .072+.062*power : .13, R)*W + (s.lean || 0) + g.pitch + load*.18 + (motion ? a.air*.089 : 0), tw = swing * lerp(.075, .15, R) * W; B.spine.rotation.set(ln + stoop * .40 - a.sit * .10 + br * .006, tw, S(p) * .025 * W + w * .060 + (s.roll || 0) + g.bank); B.chest.rotation.set(ln * .5 + stoop * .42 + br * .010 + a.sit * .06, tw * 1.25 + g.leadTurn*.25, w * .025 - g.bank*.18); { const u = br * .010 + a.talk * .012; B.lcl.rotation.set(0, 0, u); B.rcl.rotation.set(0, 0, -u); }
  if(motion) {
    B.spine.rotation.y-=g.align*.58;
    B.chest.rotation.y-=g.align*.42;
    // Shoulder blades travel with the upper arms, wrists trail the elbow.
    const protraction=swing*W*(.044+.052*R);
    B.lcl.rotation.y=protraction;
    B.rcl.rotation.y=protraction;
    g.follow=lerp(g.follow||0,S(p-.82)*W,1-Math.exp(-dt*16));
  }
  // legs: the air, a seat and a tumble bend them freely, otherwise the feet decide
  for (const [n,e] of [['l',1],['r',-1]]) {
    const lead = e === g.front, tuck = g.tuck || 0, reachDown = g.reach || 0;
    const thigh = motion ? (lead ? -.42-.46*tuck+.14*reachDown : .26-.23*tuck-.18*reachDown) : n==='l' ? .25 : -.35;
    const shin = motion ? (lead ? .63+.51*tuck-.33*reachDown : .82+.64*tuck-.35*reachDown) : n==='l' ? .55 : .95;
    const T = lerp(lerp(thigh,(b.sitA || .1)-1.571,a.sit), n==='l' ? .15 : -.5,a.fall);
    const K = lerp(lerp(shin,1.571-(b.sitA || .1),a.sit), .9,a.fall);
    const F = lerp(motion ? .18+.16*tuck-.22*reachDown : .35, .02,a.sit);
    eul(B[n+'th'].quaternion,T,0,e*(.025+a.sit*.08*(b.fem ? .3 : 1.6)));
    eul(B[n+'sh'].quaternion,K,0,0);
    eul(B[n+'ft'].quaternion,F,0,0);
    if (up>.02) g.legIK(n,up);
    else B[n+'toe'].quaternion.identity();
  }
  // where the head and the eyes go
  const lk = s.look; let ly, lp = 0; if (lk) { ly = lk[0]; lp = lk[1] || 0; } else { const q = Math.floor(t / 3.7 + b.st.x * 9), e = S(q * 91.7 + b.st.z * 60); ly = turn*(motion ? .94 : .72) + e*(.55*I + (motion ? .08 : .22)*W*(1-R)); lp = S(q * 37.1) * .06; if (s.phone) { ly = .10; lp = .42; } } const hy = clamp(ly * .72, -1.05, 1.05); g.hd[0] = lerp(g.hd[0], hy, 1 - Math.exp(-dt * (motion && Math.abs(turn)>.08 ? 13 : 4.2))); g.hd[1] = lerp(g.hd[1], lp * .8, 1 - Math.exp(-dt * 4)); const sac = S(Math.floor(t * 1.9 + b.st.x * 7) * 17.3) * .05; g.gz[0] = lerp(g.gz[0], clamp(ly - g.hd[0] + sac, -.42, .42), 1 - Math.exp(-dt * 22)); g.gz[1] = lerp(g.gz[1], clamp(-(lp - g.hd[1]), -.25, .25) * -1, 1 - Math.exp(-dt * 18));
  const nod = a.talk * (S(t * 3.3) * .035 + S(t * 5.9) * .02), tlt = a.talk * S(t * 1.7) * .05 + S(t * .31 + b.st.x * 9) * .03 * I; B.neck.rotation.set(-ln * .7 - stoop * .50 + g.hd[1] * .35 + nod, g.hd[0] * .42 - tw * 1.1, tlt * .4 - w * .02); B.head.rotation.set(-ln * .6 - stoop * .42 + g.hd[1] * .65 + nod, g.hd[0] * .58 - tw * 1.0, tlt);
  // arms: swing against the legs, or whatever the hands are busy with
  const out = b.out, am = b.arm * lerp(1, .55, age);
  for (const [n, e] of [['l', 1], ['r', -1]]) {
    let X,E,Z;
    if (motion) {
      // Opposite arm drives the knee, then both hands open out for balance.
      const forward = e !== g.front, reach = g.reach || 0;
      const lag = g.follow*e;
      X = e*swing*(.40+.38*R+.14*power)*am*W + .10 - .11*R*W + load*.35;
      E = -.17 - (.19+.66*R+.25*power)*W + .12*lag*W - .25*Math.max(0,-X);
      Z = -e*(lerp(out,.22,R)+.18*load+.08*Math.abs(g.bank)+Math.max(0,-e*g.align)*.44);
      X = lerp(X,lerp(forward ? -.81 : .58,.10,reach),a.air);
      Z = lerp(Z,-e*(.28+reach*.40),a.air);
      E = lerp(E,lerp(forward ? -1.19 : -.63,-.44,reach),a.air);
    } else {
      const sw = -e*swing;
      X = -sw*lerp(.36*clamp(sp/1.35,0,1.25),.74,R)*am*W+.12-stoop*.75-R*.10*W;
      E = -(.13+lerp(.16,1.25,R)*W+Math.max(0,-X)*lerp(.55,.45,R)*W)-age*.12;
      Z = -e*lerp(out,.20,R);
      X = lerp(X,e>0 ? -.55 : -.05,a.air); Z = lerp(Z,e*.45,a.air); E = lerp(E,-.6,a.air);
    }
    X = lerp(X, -2.2, a.fall); eul(B[n + 'ua'].quaternion, X, 0, Z); eul(B[n + 'fa'].quaternion, E, 0, e * -.06); eul(B[n + 'ha'].quaternion, .04 + (motion ? .11*e*g.follow : 0), e * -.18, 0); let cu = .10 + R * .55 * W;
    const ar = g.arms[n], free = a.air > .3 || a.fall > .1; let m = free ? null : s.act ? s.act[e > 0 ? 0 : 1] : null; if (!m && !free) { if (e < 0 && s.wave) m = 'wave'; else if (e < 0 && s.umb) m = 'umb'; else if (s.sit) m = s.drive ? 'drive' : 'lap'; else if (s.talk && (e < 0 || S(t * .43) > .2)) m = 'talk'; else if (s.phone && e < 0) m = 'phone'; else if (sp < 2.2) m = b.habit && b.habit[e > 0 ? 0 : 1]; } if (m === 'swing' || m === 'bagr') m = null;
    if (m !== ar.k) { if (ar.w < .03 || !ar.k) ar.k = m; ar.w = Math.max(0, ar.w - dt * 4.5); } else ar.w = Math.min(m ? 1 : 0, ar.w + dt * 3.2); const wt = sstep(0, 1, ar.w); if (!ar.k || wt <= 0) { B[n + 'fi'].quaternion.setFromAxisAngle(t1.fromArray(b.ax[n]), cu); continue; }
    let tws = 0, bn = 0; if (ar.k === 'talk') { const v = t * 1.9 + e * 1.3 + b.st.x * 9; tg.set(.19 + S(v * 1.1) * .055, 1.13 + S(v * 1.7) * .070, .27 + S(v * .9 + 1) * .05); po.set(.7, -1, -.4); tws = -.75 + S(v * 1.3) * .3; bn = -.15 + S(v * 2.3) * .12; cu = .25 + S(v * 1.9) * .15; } else if (ar.k === 'wave') { tg.set(.24 + S(t * 8.5) * .075, 1.70, .17); po.set(1, -.6, 0); tws = 1.2; cu = .0; } else { const q = HOLD[ar.k] || HOLD.front; tg.set(q[0], q[1], q[2]); po.set(q[3], q[4], q[5]); tws = q[6]; bn = q[7]; cu = q[8]; if (ar.k === 'pocket') tg.z += S(p) * e * .03 * W; if (ar.k === 'back' && e < 0) { tg.y -= .03; tg.z -= .025; } if (ar.k === 'cross' && e < 0) { tg.y -= .045; tg.z += .03; } if (ar.k === 'cane') { const f = g.ft.l; tg.z += S(p) * .10 * W; tg.y += .02 * S(p + 1) * W; } if (ar.k === 'drive') tg.x *= 1; tg.x *= 1 + (b.girth || 0) * 2; }
    tg.x *= e; po.x *= e; const base = ar.k === 'back' || ar.k === 'pocket' || ar.k === 'front' || ar.k === 'lap'; if (base) { tg.sub(t1.set(0, O.hips[1], 0)).applyQuaternion(B.hips.quaternion).add(B.hips.position); } else if (ar.k !== 'cane') { tg.y += B.hips.position.y - O.hips[1]; tg.z += stoop * .10; } g.armIK(n, tg, po, wt, tws, bn); B[n + 'fi'].quaternion.setFromAxisAngle(t1.fromArray(b.ax[n]), lerp(.10, cu, wt)); }
  // the face
  g.bl -= dt; if (g.bl < 0) { g.bv += dt; if (g.bv > .19) { g.bv = 0; g.bl = 1.4 + 5 * (S(t * 71.3) * .5 + .5) * (S(t * 3) > .8 ? .1 : 1); } } const bl = g.bl < 0 ? S(Math.PI * clamp(g.bv / .19)) : 0, F = b.face; if (F) { F.x = Math.max(bl, clamp(-g.gz[1] * 1.6 + lp * .55, 0, .45)); const v = a.talk > .05 ? a.talk * clamp(.30 + .45 * S(t * 11.3) * S(t * 4.1 + 1) + .30 * S(t * 17.9)) : 0; F.y = lerp(F.y, v, 1 - Math.exp(-dt * 26)); F.z = lerp(F.z, clamp((s.smile || 0) + a.wave * .7 + a.talk * .28 + b.st.z * .10), k * .4); b.gaze.set(g.gz[0], g.gz[1]); }
  if (b.up) { const u = b.up; u.t -= dt * 1.15; if (u.t <= 0) b.up = null; else { const q = u.t * u.t * (3 - 2 * u.t); for (const n in u.s) if (B[n]) B[n].quaternion.slerp(u.s[n], q); } } }
