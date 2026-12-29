// phys.js — the rigid-body world: Rapier (Rust compiled to WebAssembly) holds the ground, walls, posts, cars, loose furniture and limp people in one simulation.
// Tyres and springs stay ours (physics.js); every force they make is handed to the engine, and the engine decides who gives way.
import { THREE, V3, clamp } from './core.js';
import { W, platformsIn, groundAt, heightAt, polyD } from './world.js';

let R = null; const CELL = 20, H = 1 / 120, v3 = (x, y, z) => ({ x, y, z });
// collision groups: membership << 16 | filter
const GR = { ground: 0x0001, wall: 0x0002, car: 0x0004, prop: 0x0008, limp: 0x0010, foot: 0x0020 }, grp = (m, f) => (m << 16 | f) >>> 0;
export const PH = { ok: false, cars: new Map(), kin: new Map(), cells: new Map(), shared: new Map(), seen: new Set(), did: false, focus: { x: 0, z: 0 }, acc: 0, bodies: 0 };
export async function initPhys() { if (R) return; const m = await import('../vendor/rapier.js'); R = m.default || m; await R.init(); const w = PH.w = new R.World(v3(0, -9.81, 0)); w.timestep = H; w.numSolverIterations = 6; PH.R = R; PH.fix = w.createRigidBody(R.RigidBodyDesc.fixed()); PH.q = new R.EventQueue(true); PH.of = new Map(); PH.ok = true; }

/** the piece of town under a 20 m square: a mesh of the walked surface, its buildings, and everything that is planted in the ground */
// Sample the same one-metre grid over several frames for distant cells.
// Only complete, fully collidable cells enter PH.cells. A native heightfield
// stores the regular grid without building an 800-triangle BVH per cell.
// Rapier stores height columns along Z, with X as the column index.
const N = 20;
function terrain(ci,cj) {
  return {ci,cj,row:0,heights:new Float32Array((N+1)*(N+1))};
}
function sampleRows(job,rows) {
  const end=Math.min(N+1,job.row+rows), s=CELL/N, heights=job.heights;
  let k=job.row*(N+1);
  for (;job.row<end;job.row++) for(let i=0;i<=N;i++) {
    const x=job.ci*CELL+job.row*s, z=job.cj*CELL+i*s;
    heights[k++]=groundAt(x,z,heightAt(x,z)+.9);
  }
  return end>N;
}
let pending=null;
function build(ci, cj, job=terrain(ci,cj)) {
  const x0=ci*CELL,z0=cj*CELL,L=[];
  sampleRows(job,N+1);
  const add = (d, m, fr = .75, re = .12) => { d.setCollisionGroups(grp(m, m === GR.ground ? GR.prop | GR.limp | GR.car : GR.car | GR.prop | GR.limp)).setFriction(fr).setRestitution(re); const c = PH.w.createCollider(d, PH.fix); L.push(c); return c; };
  add(R.ColliderDesc.heightfield(N,N,job.heights,v3(CELL,1,CELL),R.HeightFieldFlags.FIX_INTERNAL_EDGES)
    .setTranslation(x0+CELL/2,0,z0+CELL/2), GR.ground, .85, .15);
  // Each active cell retains the walls and decks it intersects. A long wall may
  // be hit even when its centre is far outside the streamed neighbourhood.
  const retain = (owner, bounds) => {
    if (bounds[2] < x0 || bounds[0] > x0 + CELL || bounds[3] < z0 || bounds[1] > z0 + CELL) return false;
    const existing = PH.shared.get(owner);
    if (!existing) return true;
    existing.refs++;
    L.push(existing);
    return false;
  };
  const share = (owner, collider) => {
    collider.owner = owner;
    collider.refs = 1;
    PH.shared.set(owner, collider);
  };
  for (const p of platformsIn(x0,z0,x0+CELL,z0+CELL)) {
    const bounds = p.physicsBounds ??= p.p.reduce(([x,z,X,Z], [u,v]) =>
      [Math.min(x,u), Math.min(z,v), Math.max(X,u), Math.max(Z,v)], [Infinity,Infinity,-Infinity,-Infinity]);
    if (!retain(p, bounds)) continue;
    const m = p.p.length, v = new Float32Array(m * 3), t = []; p.p.forEach((q, i) => { v[i * 3] = q[0]; v[i * 3 + 1] = p.f ? p.f(q[0], q[1]) : p.y; v[i * 3 + 2] = q[1]; }); const T = THREE.ShapeUtils.triangulateShape(p.p.map(q => new THREE.Vector2(q[0], q[1])), []); for (const f of T) t.push(f[0], f[1], f[2]); if (t.length) share(p, add(R.ColliderDesc.trimesh(v, new Uint32Array(t)), GR.ground, .85, .15));
  }
  // Use the same 24 m spatial index as walkers. It includes landmark walls
  // and excludes the old footprints replaced by detailed models.
  const nearby = new Set();
  W.near(W.bg, x0 + CELL / 2, z0 + CELL / 2, b => nearby.add(b));
  for (const b of nearby) {
    if (!retain(b, b.bb)) continue;
    const P = b.p, m = P.length, lo = (b.lo ?? b.y) - 1.5, hi = b.top || b.y + (b.h || 6), v = new Float32Array(m * 6), t = []; P.forEach((q, i) => { v[i * 6] = v[i * 6 + 3] = q[0]; v[i * 6 + 2] = v[i * 6 + 5] = q[1]; v[i * 6 + 1] = lo; v[i * 6 + 4] = hi; const j = (i + 1) % m; t.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1); }); for (const f of THREE.ShapeUtils.triangulateShape(P.map(q => new THREE.Vector2(q[0], q[1])), [])) t.push(f[0] * 2 + 1, f[1] * 2 + 1, f[2] * 2 + 1); share(b, add(R.ColliderDesc.trimesh(v, new Uint32Array(t)), GR.wall, .45, .1));
  }
  W.near(W.solids, x0 + CELL / 2, z0 + CELL / 2, o => { if (o.off || o.soft || o.kind === 'stair' || o.x < x0 || o.x >= x0 + CELL || o.z < z0 || o.z >= z0 + CELL || o.px) return; const y0 = o.y0 !== undefined ? o.y0 : heightAt(o.x, o.z) - .3, y1 = o.y1 !== undefined ? o.y1 : y0 + .3 + (o.h || 1.5), c = add(R.ColliderDesc.cylinder(Math.max(.05, (y1 - y0) / 2), Math.max(.04, o.r || .1)).setTranslation(o.x, (y0 + y1) / 2, o.z), GR.wall, .4, .1); c.src = o; }, CELL);
  return L; }
function releaseCollider(q) {
  if (q.owner) {
    if (--q.refs > 0) return;
    PH.shared.delete(q.owner);
  }
  PH.w.removeCollider(q, false);
}
// Rebuild only resident cells touched by a seasonal installation.
export function refreshSolids(solids) {
  pending=null;
  if (!PH.ok || !PH.cells.size) return;
  const keys=new Set(solids.map(o=>Math.floor(o.x/CELL)+','+Math.floor(o.z/CELL)));
  for (const key of keys) {
    const cell=PH.cells.get(key);
    if (!cell) continue;
    for (const q of cell.L) releaseCollider(q);
    cell.L=build(...key.split(',').map(Number));
  }
}
// Prioritise the tyres and moving objects over the outer ring.
function stream(now) { const want = new Map(), ask = (x, z, r, u) => { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const k = i + ',' + j; want.set(k, Math.max(want.get(k) || 0, u)); } }; for (const v of PH.cars.keys()) {
    ask(v.x, v.z, 7, 2);
    ask(v.x + v.vx * .25, v.z + v.vz * .25, 7, 2);
    ask(v.x + v.vx * .7, v.z + v.vz * .7, 8, 1.5);
  } for (const p of PH.loose || []) { const t = p.translation(); ask(t.x, t.z, 3, 2); } ask(PH.focus.x, PH.focus.z, 30, 1);
  if (pending && !want.has(pending.key)) pending=null;
  let next=null, priority=0;
  for (const [key,u] of want) {
    const cell=PH.cells.get(key);
    if (cell) { cell.t=PH.t; continue; }
    if (now || u>=2) {
      const job=pending?.key===key ? pending : terrain(...key.split(',').map(Number));
      if (job===pending) pending=null;
      PH.cells.set(key,{ L:build(job.ci,job.cj,job),t:PH.t });
    } else if (u>priority || (u===priority && key===pending?.key)) {
      next=key; priority=u;
    }
  }
  if (next) {
    if (next!==pending?.key) {
      pending=terrain(...next.split(',').map(Number));
      pending.key=next;
    }
    if (sampleRows(pending,7)) {
      PH.cells.set(next,{ L:build(pending.ci,pending.cj,pending),t:PH.t });
      pending=null;
    }
  }
  if (PH.cells.size > 60) for (const [k, c] of PH.cells) if (PH.t - c.t > 6) {
    for (const q of c.L) releaseCollider(q);
    PH.cells.delete(k);
  }
}

// ---------------------------------------------------------------- cars
/** a car joins the simulation: its shell collides, its springs and tyres push from physics.js */
export function carBody(v, rig) { let c = PH.cars.get(v); if (c) { c.t = PH.t; return c; } const k = PH.kin.get(v); if (k) { PH.w.removeRigidBody(k.b); PH.kin.delete(v); }
  const T = v.T, b = PH.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(v.p.x, v.p.y, v.p.z).setRotation(v.q).setGravityScale(0).setCanSleep(false).setCcdEnabled(true).setAdditionalMassProperties(rig.m, v3(0, rig.hc, 0), v3(rig.Ix, rig.Iy, rig.Iz), v3w())); const shell = (hx, hy, hz, y, z, rr) => { const q = PH.w.createCollider(R.ColliderDesc.roundCuboid(hx - rr, hy - rr, hz - rr, rr).setDensity(0).setTranslation(0, y, z).setFriction(.28).setRestitution(.10).setCollisionGroups(grp(GR.car, 0xffff & ~GR.foot)).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(rig.m * 14), b); PH.of.set(q.handle, v); return q; };
  const lo = T.kind > 2 ? .55 : .40, mid = [.92, 1.02, 1.05, 2.9][T.kind]; const L = [shell(T.W - .03, (mid - lo) / 2, T.L - .03, (mid + lo) / 2, 0, .12)]; if (T.kind < 2) L.push(shell(T.W * .80, (rig.H - mid) / 2 + .06, T.L * .50, (rig.H + mid) / 2 - .06, -T.L * .10, .14)); else if (T.kind === 2) L.push(shell(T.W * .92, .52, .72, 1.42, T.L - .85, .12)); c = { b, L, rig, t: PH.t, hit: 0 }; PH.cars.set(v, c); b.setLinvel(v3(v.vx, v.vy || 0, v.vz), true); return c; }
const v3w = () => ({ x: 0, y: 0, z: 0, w: 1 });
export function dropCar(v) { const c = PH.cars.get(v); if (!c) return; for (const q of c.L) PH.of.delete(q.handle); PH.w.removeRigidBody(c.b); PH.cars.delete(v); }
/** traffic that keeps to its lane is moved by hand but still pushes whatever is loose */
function kinematic(list) { const live = new Set(); for (const v of list) { if (!v.T || PH.cars.has(v)) continue; live.add(v); let k = PH.kin.get(v); if (!k) { const b = PH.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(v.x, v.y + .2, v.z)), T = v.T, h = [.65, .72, .9, 1.3][T.kind], q = PH.w.createCollider(R.ColliderDesc.cuboid(T.W, h, T.L).setTranslation(0, h + .2, 0).setFriction(.3).setCollisionGroups(grp(GR.car, GR.prop | GR.limp)), b); k = { b }; PH.kin.set(v, k); } k.b.setNextKinematicTranslation(v3(v.x, v.y, v.z)); const s = Math.sin(v.yaw / 2), c = Math.cos(v.yaw / 2); k.b.setNextKinematicRotation({ x: 0, y: s, z: 0, w: c }); } for (const [v, k] of PH.kin) if (!live.has(v)) { PH.w.removeRigidBody(k.b); PH.kin.delete(v); } }
/** the player's own body, so that walking into a loose crate shoves it */
function walker(p) { if (!PH.foot) { PH.foot = PH.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0)); PH.w.createCollider(R.ColliderDesc.capsule(.55, .28).setCollisionGroups(grp(GR.foot, GR.prop)).setFriction(.2), PH.foot); } PH.foot.setNextKinematicTranslation(p ? v3(p.x, p.y + .9, p.z) : v3(0, -500, 0)); }

/** one frame of the world. Each registered car gets its tyre forces recomputed every 1/120 s */
/** if the engine ever stops, the cars go on with the plain model instead of the whole game standing still */
export function advance(dt, movers) { if (!PH.ok) return; try { advance_(dt, movers); } catch (e) { console.warn('physics engine stopped', e); PH.ok = false; for (const v of PH.cars.keys()) { v.av = null; v.simStep = null; } PH.cars.clear(); PH.kin.clear(); } }
function advance_(dt, movers) { PH.t = (PH.t || 0) + dt; PH.did = true; PH.seen.clear(); stream(PH.t < 1); if (movers) { kinematic(movers.filter(m => m.T)); walker(movers.find(m => !m.T)); } PH.acc = Math.min(PH.acc + dt, .1); let n = Math.floor(PH.acc / H + 1e-6); PH.acc -= n * H; const cars = [...PH.cars.entries()]; for (const [v, c] of cars) { if (PH.t - c.t > .6 || !v.av) { dropCar(v); continue; } v.simPre && v.simPre(c, dt); }
  for (let i = 0; i < n; i++) { for (const [v, c] of cars) if (PH.cars.get(v) === c) v.simStep(c, H); /* a body that was dropped and woken again this frame is a new one */ PH.w.step(PH.q); PH.q.drainContactForceEvents(e => { const f = e.totalForceMagnitude(), a = PH.of.get(e.collider1()), b = PH.of.get(e.collider2()); for (const [v, o] of [[a, b], [b, a]]) { const c = v && PH.cars.get(v); if (!c) continue; const I = f * H / c.rig.m; c.sum = (c.sum || 0) + I; c.with = o || c.with; if (!o && I > .5) { const h = e.collider1() === undefined ? 0 : (a ? e.collider2() : e.collider1()), q = PH.w.getCollider(h), t = q.translation(); PH.dbg = I.toFixed(2) + ' g' + (q.collisionGroups() >>> 16) + ' ' + t.x.toFixed(1) + ',' + t.y.toFixed(1) + ',' + t.z.toFixed(1); } } }); PH.q.drainCollisionEvents(() => { }); }
  for (const [v, c] of cars) if (PH.cars.get(v) === c) v.simPost && v.simPost(c, dt); }

// ---------------------------------------------------------------- loose things and people
export const addBody = (desc, col, mask) => { const b = PH.w.createRigidBody(desc); for (const c of col) PH.w.createCollider(c.setCollisionGroups(grp(mask, mask === GR.limp ? GR.ground | GR.wall | GR.car | GR.prop | GR.limp : 0xffff)), b); (PH.loose = PH.loose || new Set()).add(b); return b; };
export const freeBody = b => { PH.loose && PH.loose.delete(b); if (!PH.ok) return; PH.w.removeRigidBody(b); };
export { GR, v3 };

const T1 = new THREE.Quaternion(), T2 = new THREE.Quaternion(), P1 = new V3(), P2 = new V3(), UP = new V3(0, 1, 0);
// bone, where it ends, radius, share of body mass, what it hangs from
const LIMB = [['hips', 'spine', .125, .16, null], ['chest', 'neck', .135, .30, 'hips'], ['head', null, .095, .08, 'chest'], ['lua', 'lfa', .050, .028, 'chest'], ['lfa', 'lha', .042, .022, 'lua'], ['rua', 'rfa', .050, .028, 'chest'], ['rfa', 'rha', .042, .022, 'rua'], ['lth', 'lsh', .080, .105, 'hips'], ['lsh', 'lft', .055, .062, 'lth'], ['rth', 'rsh', .080, .105, 'hips'], ['rsh', 'rft', .055, .062, 'rth']];
/** a person as eleven bodies on real joints: elbows and knees only bend one way, shoulders, hips and neck resist going too far */
export class Limp {
  constructor(body, bones, vel) { const B = body.b; this.b = body; body.o.updateMatrixWorld(true); this.k = body.o.scale.x; this.t = 0; this.rest = 0; this.bind = {}; for (const [n, x, y, z] of bones) this.bind[n] = new V3(x, y, z); const M = 68 * this.k ** 3, at = n => new V3().setFromMatrixPosition(B[n].matrixWorld), S = this.S = {}; const spin = (Math.random() - .5) * 2.2;
    for (const [n, e, r, m, par] of LIMB) { const a = at(n), z = e ? at(e) : a.clone().add(P1.set(0, .17 * this.k, 0).applyQuaternion(B[n].getWorldQuaternion(T1))), L = a.distanceTo(z), c = a.clone().lerp(z, .5), q = T2.setFromUnitVectors(UP, P1.subVectors(z, a).normalize()).clone(), rr = r * this.k; const col = [n === 'hips' || n === 'chest' ? R.ColliderDesc.capsule(.075 * this.k, rr).setRotation(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), Math.PI / 2)) : n === 'head' ? R.ColliderDesc.ball(.105 * this.k) : R.ColliderDesc.capsule(Math.max(.02, L / 2 - rr * .6), rr)]; if (n === 'chest') col[0].setTranslation(0, 0, 0); col[0].setMass(M * m).setFriction(.75).setRestitution(.02); const b = addBody(R.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setRotation(q).setLinvel(vel.x * (.85 + Math.random() * .3), vel.y, vel.z * (.85 + Math.random() * .3)).setAngvel(v3(vel.z * .35, spin, -vel.x * .35)).setLinearDamping(.08).setAngularDamping(1.6).setCcdEnabled(true), col, GR.limp); S[n] = { b, off: q.clone().invert().multiply(B[n].getWorldQuaternion(new THREE.Quaternion())), root: a.clone().sub(c).applyQuaternion(q.clone().invert()), q0: q.clone() }; }
    for (const [n, , , , par] of LIMB) if (par) { const a = at(n), s = S[n], p = S[par], tp = p.b.translation(), la = a.clone().sub(P1.set(tp.x, tp.y, tp.z)).applyQuaternion(p.q0.clone().invert()), lb = s.root; const hinge = /fa$|sh$/.test(n); let j; if (hinge) { const w = B[n].getWorldQuaternion(new THREE.Quaternion()), ax = new V3(1, 0, 0).applyQuaternion(w), ap = ax.clone().applyQuaternion(p.q0.clone().invert()); j = R.JointData.revolute(la, lb, ap); const x = PH.w.createImpulseJoint(j, p.b, s.b, true), cur = 2 * Math.atan2(B[n].quaternion.x, B[n].quaternion.w); /sh$/.test(n) ? x.setLimits(-.05 - cur, 2.3 - cur) : x.setLimits(-2.4 - cur, .05 - cur); x.setContactsEnabled(false); } else { const x = PH.w.createImpulseJoint(R.JointData.spherical(la, lb), p.b, s.b, true); x.setContactsEnabled(false); } s.rel = p.q0.clone().invert().multiply(s.q0); s.par = p; s.lim = { chest: .55, head: .7, lua: 1.7, rua: 1.7, lth: 1.35, rth: 1.35 }[n]; } }
  /** joints that would be past what a body allows are pushed back, everything else just falls */
  step(dt) { this.t += dt; if (!PH.ok) { this.rest = 9; this.t = 9; return; } let v = 0; const S = this.S; for (const n in S) { const s = S[n], l = s.b.linvel(); v = Math.max(v, Math.hypot(l.x, l.y, l.z)); if (!s.lim || !s.b.isMoving()) continue; const a = s.par.b.rotation(), q = s.b.rotation(); T1.set(a.x, a.y, a.z, a.w).multiply(s.rel); T2.set(q.x, q.y, q.z, q.w).invert().premultiply(T1); if (T2.w < 0) T2.set(-T2.x, -T2.y, -T2.z, -T2.w); const an = 2 * Math.acos(clamp(T2.w, -1, 1)); if (an > s.lim) { const k = Math.min(4, (an - s.lim) * 9) * dt * 60 * .016 * s.b.mass(), l2 = Math.hypot(T2.x, T2.y, T2.z) || 1; P1.set(T2.x / l2, T2.y / l2, T2.z / l2).multiplyScalar(k); s.b.applyTorqueImpulse(P1, true); s.par.b.applyTorqueImpulse(P1.negate(), true); } } this.rest = v < .28 ? this.rest + dt : 0; this.apply(); }
  apply() { const S = this.S, B = this.b.b, W_ = {}, o = this.b.o; const wq = n => { const r = S[n].b.rotation(); return new THREE.Quaternion(r.x, r.y, r.z, r.w).multiply(S[n].off); }, h = S.hips, t = h.b.translation(), r = h.b.rotation(); P1.copy(h.root).applyQuaternion(T1.set(r.x, r.y, r.z, r.w)).add(P2.set(t.x, t.y, t.z)); this.hp = P1.clone(); o.position.copy(P1).addScaledVector(this.bind.hips, -this.k); o.rotation.set(0, 0, 0); B.hips.position.copy(this.bind.hips); W_.hips = wq('hips'); B.hips.quaternion.copy(W_.hips); W_.chest = wq('chest'); T1.copy(W_.hips).slerp(W_.chest, .5); W_.spine = T1.clone(); B.spine.quaternion.copy(T2.copy(W_.hips).invert().multiply(W_.spine)); B.chest.quaternion.copy(T2.copy(W_.spine).invert().multiply(W_.chest)); W_.head = wq('head'); W_.neck = W_.chest.clone().slerp(W_.head, .5); B.neck.quaternion.copy(T2.copy(W_.chest).invert().multiply(W_.neck)); B.head.quaternion.copy(T2.copy(W_.neck).invert().multiply(W_.head)); for (const [n, , , , p] of LIMB) if (/ua$|fa$|th$|sh$/.test(n)) { W_[n] = wq(n); B[n].quaternion.copy(T2.copy(W_[p]).invert().multiply(W_[n])); } }
  get pos() { return this.hp || (this.apply(), this.hp); }
  get yaw() { if (!PH.ok) return 0; const a = this.S.head.b.translation(), b = this.S.hips.b.translation(); return Math.atan2(-(a.x - b.x), -(a.z - b.z)); }
  free() { for (const n in this.S) freeBody(this.S[n].b); this.S = {}; }
}
