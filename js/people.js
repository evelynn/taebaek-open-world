import { planAction, carAt } from './obstacles.js';
import { takeoff, sampleAction } from './traversal.js';
import { Locomotion } from './locomotion.js';
import { openAt } from './hours.js';
import { traveller } from './traveller.js';
// people.js — citizens of a small mountain town: who wears what, the sidewalk crowd and the player on foot (bodies and cloth: people_wear.js, movement: people_gait.js)
import { Ragdoll } from './physics.js';
import { PH, Limp } from './phys.js';
import { THREE, G, V3, clamp, lerp, sstep, angDiff, rng, col, TAU } from './core.js';
import { W, heightAt, groundAt, roadD, polyD, polyAt, riverD, pondD, inside } from './world.js';
import { polyPush } from './vehicles.js';
import { loadPeople, wear as P_, atlas, strand, bodyGeo, headGeo, hairGeo, farGeo, skinMat, hairMat, hairDepth, kit, kitMat, HEADGEAR, worn, close, meta, smallTex, loadSmall, dropSmall, flatMat } from './people_wear.js';
import { PAR, Gait, pose } from './people_gait.js';
export { loadPeople };
import { resident, behaviour, turnBody, converse, chat } from './streetLife.js';
import { walk, place, playerAt, attach, steerWalk, separateCar } from './walk.js';
import { eye, EYE, seen, plan, more, spare, errand, passengers } from './town.js';

/* measured Korean faces sit near L* 62-68, a* 8-11, b* 14-18; weathered ones darker by ten */
const SKIN = ['#c4a28f', '#bb9782', '#b08c78', '#c9a997', '#b6927e'], TAN = ['#a78673', '#9b7966', '#ae8f7d', '#94725f'], HAIR = ['#0f0d0c', '#14100e', '#1b1411', '#2a1c14', '#38251a'], GREYH = ['#8f8c88', '#b4b1ac', '#6b6866', '#1c1816', '#4c4845', '#c8c5c0'];
const DARK = ['#15171a', '#1c1f25', '#24282f'], COOL = ['#28324a', '#33414f', '#4d5a66', '#3a4a42', '#6d7278'], WARM = ['#7d7362', '#9b917d', '#5b4636', '#6a3530', '#75543a', '#b9b1a1'], PALE = ['#c9c5bb', '#d5d2ca', '#aeb4b8', '#b7a996', '#a9b7b4'], BRIGHT = ['#8e2f2c', '#2d5c78', '#a4562b', '#3c6243', '#643a5e', '#946f28', '#27577c'];
const one = (r, ...L) => { const a = L[r() * L.length | 0]; return a[r() * a.length | 0]; };
/** what is dyed on each outfit: top, bottom, accent, worn beneath; and how it sits on the body: how far the arms stand off, how thick the back is */
const FIT = {
  m1: [r => one(r, DARK, DARK, COOL, WARM), r => one(r, ['#24303f', '#1c2430', '#39485a', '#16181c']), 0, 0, .27, .040], m2: [r => one(r, ['#1d2126', '#252b38', '#33312f', '#2b2f36']), r => one(r, ['#1d2126', '#252b38', '#2b2f36']), 0, 0, .20, .012], m3: [r => one(r, COOL, WARM), r => one(r, ['#24303f', '#1c2430', '#39485a']), 0, r => one(r, PALE, DARK), .22, .020], m4: [r => one(r, PALE, DARK, COOL), r => one(r, ['#2c3a4c', '#46586c', '#1b2028', '#7f8a94']), 0, 0, .19, .008],
  m5: [r => one(r, COOL, WARM, ['#4a4f3c', '#5a5348', '#39424e']), r => one(r, ['#33363a', '#4a453b', '#2a2d31', '#5b564b']), 0, 0, .23, .018], m6: [r => one(r, ['#b9c92a', '#c4611d']), r => one(r, ['#2b3441', '#3e4038', '#33373b']), 0, r => one(r, ['#2f3c4d', '#4a4e52', '#34433a']), .22, .022], m8: [r => one(r, BRIGHT, COOL), r => one(r, ['#22252a', '#383c40', '#4b4a40']), r => one(r, DARK), 0, .22, .018], m9: [r => one(r, DARK, PALE, ['#5b6066', '#39423c', '#5a4a44']), r => one(r, ['#1a1c20', '#2b2e33', '#5d5f60', '#8a8170']), 0, 0, .24, .022],
  m10: [r => one(r, ['#7f99a8', '#b5a98f', '#8a9a8a', '#a3b4c0']), r => one(r, ['#6d675a', '#4b4c4a', '#85806f', '#39424e']), r => one(r, ['#3d4f66', '#6e4a41', '#dcd9d0']), 0, .19, .010], m11: [r => one(r, DARK, DARK, ['#2b3340', '#c7c3ba', '#5b5f63']), r => one(r, ['#1a1c20', '#2a2f38', '#35383d']), 0, 0, .29, .050],
  f1: [r => one(r, DARK, PALE, WARM, ['#6d7a84', '#8d7f86', '#4a5346']), r => one(r, ['#1d2430', '#2c3a4c', '#17191d']), 0, 0, .27, .038], f2: [r => one(r, WARM, COOL, ['#6f4a55', '#7b7f63', '#8c6a5c']), r => one(r, ['#26282c', '#4a443b', '#33383f']), 0, r => one(r, PALE), .20, .012], f3: [r => one(r, ['#5a2f3f', '#6b2f33', '#3d3a58', '#2f4a46', '#4d3a2f', '#59345c']), () => '#2b2036', 0, r => one(r, PALE), .25, .028], f4: [r => one(r, PALE, PALE, COOL), r => one(r, ['#4a6078', '#7488a0', '#26303c']), r => one(r, ['#23303f', '#6a3a3a', '#2f3b34']), 0, .18, .006],
  f5: [r => one(r, PALE, ['#93a3b5', '#b89a92']), r => one(r, ['#2a2c33', '#5a4b40', '#3b4a45', '#6a5a5f']), 0, 0, .18, .008], f6: [() => '#232b40', () => '#4e525c', () => '#7a3b3f', () => '#d6d6d2', .20, .012], f7: [r => one(r, ['#a8436a', '#8e2f2c', '#2d5c78', '#5f7d3c', '#6d4a8a', '#b0622f']), r => one(r, ['#1f2226', '#3a3d41', '#2a3038']), r => one(r, DARK, ['#3a3f46']), 0, .20, .014], f8: [r => one(r, DARK, DARK, ['#bdb4a4', '#6f6a60', '#3c4654']), r => one(r, ['#1d2430', '#17191d']), 0, 0, .28, .045],
  f9: [r => one(r, ['#8a7257', '#3a3d42', '#6b6f74', '#5c3b36', '#232833', '#a89a86']), r => one(r, ['#1d1f23', '#2b2e34']), 0, r => one(r, PALE, DARK), .24, .022], f10: [() => '#b48a92', () => '#26303a', 0, 0, .19, .008] };
const SHOE = { m1: ['#d8d5cd', '#24262a', '#6b6e72'], m6: ['#4a3626', '#2a2320'], m5: ['#241d1a'], m2: ['#17130f'], f3: ['#6a3f55', '#3c3f4a', '#7d7a74'], f10: ['#7a4a5c', '#555a66'] };
/** what a person has on: season, age and errand decide it */
const POOL = { // [outfit, share] for young, middle-aged and old
  winter: { m: [[['m11', .42], ['m1', .34], ['m9', .10], ['m2', .06], ['m8', .08]], [['m1', .52], ['m11', .16], ['m2', .10], ['m6', .10], ['m8', .12]], [['m1', .62], ['m5', .22], ['m11', .16]]], f: [[['f8', .52], ['f1', .30], ['f9', .18]], [['f1', .38], ['f8', .24], ['f9', .28], ['f7', .10]], [['f3', .66], ['f1', .20], ['f8', .14]]] },
  autumn: { m: [[['m3', .28], ['m9', .30], ['m1', .16], ['m2', .16], ['m8', .10]], [['m8', .24], ['m3', .22], ['m2', .14], ['m6', .16], ['m1', .12], ['m5', .12]], [['m5', .66], ['m8', .16], ['m1', .18]]], f: [[['f2', .26], ['f9', .16], ['f1', .16], ['f6', .22], ['f5', .20]], [['f2', .36], ['f7', .28], ['f9', .22], ['f1', .14]], [['f3', .78], ['f2', .12], ['f7', .10]]] },
  spring: { m: [[['m9', .34], ['m3', .34], ['m4', .16], ['m2', .16]], [['m8', .28], ['m3', .26], ['m2', .18], ['m6', .18], ['m5', .10]], [['m5', .82], ['m8', .18]]], f: [[['f2', .28], ['f5', .26], ['f6', .22], ['f4', .24]], [['f2', .48], ['f7', .34], ['f5', .18]], [['f3', .70], ['f2', .20], ['f7', .10]]] },
  summer: { m: [[['m4', .86], ['m8', .06], ['m6', .08]], [['m4', .46], ['m10', .32], ['m6', .16], ['m8', .06]], [['m10', 1]]], f: [[['f4', .66], ['f5', .34]], [['f4', .40], ['f5', .30], ['f7', .30]], [['f10', 1]]] } };
/** schoolchildren: hoods, padded jackets, loose trousers */
const KIDS = { winter: { m: [['m11', .5], ['m1', .5]], f: [['f8', .5], ['f1', .5]] }, autumn: { m: [['m9', .7], ['m1', .3]], f: [['f1', .5], ['m9', .5]] }, spring: { m: [['m9', .8], ['m4', .2]], f: [['m9', .5], ['f4', .5]] }, summer: { m: [['m4', 1]], f: [['f4', 1]] } };
/** cloth is never as pure as a colour picker: the strongest dyes are held back a little */
const clothOf = h => { const c = col(h), l = c.r * .3 + c.g * .59 + c.b * .11, mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b), k = clamp(1.25 - (mx - mn) / Math.max(mx, .01) * .55, .62, 1); return c.setRGB(l + (c.r - l) * k, l + (c.g - l) * k, l + (c.b - l) * k); };
/** a colour somebody chose for a face, brought to how much colour skin has */
const skinOf = h => { const c = col(h), l = c.r * .3 + c.g * .59 + c.b * .11, k = clamp(.62 / Math.max((c.r - c.b) / Math.max(l, .01), .01), .55, 1); return c.setRGB(l + (c.r - l) * k, l + (c.g - l) * k, l + (c.b - l) * k); };
const pick = (L, q) => { for (const [k, w] of L) if ((q -= w) < 0 && P_().o[k]) return k; const a = L.filter(x => P_().o[x[0]]); return a.length ? a[a.length - 1][0] : Object.keys(P_().o)[0]; };
const HEADS = { m: [['ym1', 'ym2', 'ym3'], ['mm1', 'mm2'], ['om1', 'om2']], f: [['yf1', 'yf2'], ['mf1'], ['of1', 'of2']] }, LOCKS = { m: [['block', 'block', 'short'], ['side', 'short', 'side'], ['old', 'side', 'old']], f: [['long', 'bob', 'pony', 'long'], ['wave', 'fshort', 'bob', 'pony'], ['perm', 'perm', 'fshort']] };
/** textures of everything this season wears, fetched before the first person is drawn */
export const dressAll = () => {
  // On phones the crowd requests its own atlases as walkers appear.
  if(W.lowq) return Promise.resolve(strand().job);
  const s = W.season || 'autumn', L = new Set(); for (const g of ['m', 'f']) for (const a of POOL[s][g]) for (const [k] of a) if (P_().o[k]) L.add(k); return Promise.all([...[...L].map(k => atlas(k).job), ...Object.keys(P_().h).map(k => atlas('h_' + k).job), strand().job]); };
/** where the picture is taken from; every body picks its own level of detail from it */
export const VIEW = { x: 0, y: 0, z: 0, k: 1, set(c) { const p = c.isCamera ? c.position : c; this.x = p.x; this.y = p.y; this.z = p.z; this.k = c.isCamera ? c.fov / 58 : 1; } };
const STEP = [5.2, 12.5, 38], BODIES = new Set(), UV = new V3(), UQ = new THREE.Quaternion(), UR = new THREE.Quaternion(), UW = new THREE.Quaternion(), UE = new THREE.Euler(), BAGZ = -.129, PQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, 1), new V3(0, -1, 0), new V3(1, 0, 0))); // a phone lies along the fingers, its face away from the palm
/** the dark touch of a shoe on the ground, and the faint dimming under a body: shadow maps start too far out to show it */
class Feet {
  constructor(scene) { const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, vertexShader: 'varying vec2 u; varying float a; void main(){ u=position.xz; a=length(instanceMatrix[1].xyz); vec4 w=instanceMatrix*vec4(position,1.); a*=smoothstep(40.,26.,distance(w.xyz,cameraPosition)); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec2 u; varying float a; void main(){ float d=dot(u,u); gl_FragColor=vec4(.010,.011,.014,a*pow(max(0.,1.-d),1.1)); }' }); this.I = new THREE.InstancedMesh(g, m, 180); this.I.userData.groundPatch=13; this.I.frustumCulled = false; this.I.renderOrder = 14; this.I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.I); this.M = new THREE.Matrix4(); }
  update(px, pz) { let n = 0; const M = this.M, I = this.I, put = (x, y, z, yaw, w, l, a) => { if (n > 179 || a < .03) return; const S = Math.sin(yaw), C = Math.cos(yaw), sx = clamp((heightAt(x + .3, z) - heightAt(x - .3, z)) / .6, -.6, .6), sz = clamp((heightAt(x, z + .3) - heightAt(x, z - .3)) / .6, -.6, .6); M.set(C * w, 0, S * l, x, (C * sx - S * sz) * w, a, (S * sx + C * sz) * l, y + .034, -S * w, 0, C * l, z, 0, 0, 0, 1); I.setMatrixAt(n++, M); };
    for (const b of BODIES) { const o = b.o; if (!o.visible || b.rag || b.a.sit > .4 || b.a.fall > .1 || Math.abs(o.position.x - px) > 40 || Math.abs(o.position.z - pz) > 40 || !(o.position.y > -99)) continue; const y = o.position.y, yaw = o.rotation.y; const floor = b.shadowGround ?? y;
      const fade = b.shadowGround == null ? 1-b.a.air : 1-sstep(.02,1.3,y-floor);
      put(o.position.x,floor,o.position.z,yaw,.42,.46,.42*fade); for (const f of ['lft', 'rft']) { b.b[f].updateWorldMatrix(true, false); const e = b.b[f].matrixWorld.elements, ft = b.g.ft[f[0]], gy = b.shadowGround ?? (ft ? ft.y : y), h = e[13] - gy - b.pos[f][1] * b.k; if (Math.hypot(e[12] - o.position.x, e[14] - o.position.z) > 1.2) continue; put(e[12] + Math.sin(ft?.yaw ?? yaw) * .055, gy, e[14] + Math.cos(ft?.yaw ?? yaw) * .055, ft?.yaw ?? yaw, .125 + h * .25, .235 + h * .3, .95 * (1 - sstep(.0, .20, h))); } }
    I.count = n; I.visible = n > 0; I.instanceMatrix.needsUpdate = true; }
}
export class Body {
  constructor(scene, o = {}) {
    const r = o.r || Math.random, f = this.fem = o.f ?? r() < .5, old = o.old ?? r() < .40, ag = this.ag = old ? 2 : o.k ? 0 : r() < .46 ? 0 : 1, sx = f ? 'f' : 'm', D = P_(); let v = o.v && D.o[o.v] ? o.v : pick(o.kid ? KIDS[W.season || 'autumn'][sx] : POOL[W.season || 'autumn'][sx][ag], r()); if (v === 'm3' && old && D.o.m5) v = 'm5'; this.v = v; const kd = o.kid ? '~' : '', gv = this.gv = v + kd, M = meta('o', gv), school = v === 'f6' || (v === 'm2' && ag === 0 && !o.k), F = FIT[v] || FIT.m3;
    const hn = this.hn = o.head || (school ? sx === 'f' ? 'yf' + (1 + (r() * 2 | 0)) : 'ym' + (1 + (r() * 3 | 0)) : one(r, HEADS[sx][ag])), gh = this.gh = hn + kd, HM = meta('h', gh), ls = LOCKS[sx][school ? 0 : ag]; this.hs = o.lock || ls[r() * ls.length | 0]; if ((this.hs === 'long' || this.hs === 'wave') && /^(f1|f6|f7|f8|m11)$/.test(v)) this.hs = r() < .5 ? 'pony' : 'bob'; if (!D.s[this.hs]) this.hs = Object.keys(D.s)[0]; const c = (x, i) => x && x.isColor ? x : col(x || (F[i] ? F[i](r) : '#8a8a86'));
    this.pal = [c((o.top && clothOf(o.top)) || (o.kid ? one(r, BRIGHT, COOL, PALE) : 0), 0), c(o.bot, 1), col(o.shoe || one(r, SHOE[v] || SHOE.m1)), skinOf(o.skin || one(r, ag === 2 || v === 'm6' || v === 'm8' ? TAN : SKIN)), col(o.hair || (old ? one(r, GREYH) : ag === 1 && r() < .16 ? '#4c4845' : one(r, HAIR))), c(0, 2), c(o.inner, 3)]; if (v === 'm2' && school) { this.pal[0] = col('#232b40'); this.pal[1] = col('#565a63'); } else if (v === 'm2' && !o.bot && r() < .6) this.pal[1] = this.pal[0].clone();
    this.st = new THREE.Vector4(r(), r(), r(), 0); const B = this.b = {}, L = [], pos = this.pos = {}; this.bones = M.bones; this.ax = M.ax; this.o = new THREE.Group(); for (const [k, ...p] of M.bones) { B[k] = new THREE.Bone(); pos[k] = p; } for (const [k, x, y, z] of M.bones) { const b = B[k], p = PAR[k]; if (p) { b.position.set(x - pos[p][0], y - pos[p][1], z - pos[p][2]); B[p].add(b); } else { b.position.set(x, y, z); this.o.add(b); } L.push(b); }
    let girth = 0;
    if (o.lead) {
      this.hc = [0,pos.head[1]+.03,pos.head[2],.092,.12,.11];
      this.u = {cap:{value:9}};
      this.face = new V3();
      this.gaze = new THREE.Vector2();
      this.girth = 0;
      this.mats = [];
      this.o.updateMatrixWorld(true);
      this.sk = new THREE.Skeleton(L);
      this.hero = traveller(this);
    } else {
    const h4 = HM.bones[4], of = this.of = [pos.head[0] - h4[1], pos.head[1] - h4[2], pos.head[2] - h4[3]]; this.hc = [HM.hc[0] + of[0], HM.hc[1] + of[1], HM.hc[2] + of[2], HM.hc[3], HM.hc[4], HM.hc[5]]; this.hk = M.body; const eye = e => new V3(HM.eye[e][0] + of[0], HM.eye[e][1] + of[1], HM.eye[e][2] + of[2]), n1 = () => (r() - .5) * 2;
    const tx = atlas(v), hx = atlas('h_' + hn), sd = strand(); girth = this.girth = clamp((ag === 0 ? -.002 : .004) + n1() * .008, -.006, .013); const U = this.u = { uP: { value: this.pal }, uBd: { value: new THREE.Vector4(girth, ag ? Math.max(0, n1()) * .035 : 0, 0, 0) }, uFa: { value: new THREE.Vector4(...M.fab, M.mu || 2.3) }, uBald: { value: hn[0] === 'o' && !f ? r() * .55 : 0 }, near: { value: 1 }, far: { value: 1 }, cap: { value: 9 } }; this.face = new V3(); this.gaze = new THREE.Vector2();
    this.mats = [skinMat({ tC: tx.c, tN: tx.n, uP: U.uP, uBd: U.uBd, uFa: U.uFa, uBald: U.uBald, uFd: U.near }, 'near'), skinMat({ tC: hx.c, tN: hx.n, uP: U.uP, uBd: U.uBd, uFa: U.uFa, uBald: U.uBald, uFd: U.near, uLead: { value: o.lead ? 1 : 0 }, uMo: { value: this.face }, uMs: { value: new V3(...HM.mo) }, uE0: { value: eye('l') }, uE1: { value: eye('r') }, uGz: { value: this.gaze }, uFw: { value: o.shape ? new THREE.Vector4(...o.shape) : o.kid ? new THREE.Vector4(-.04 + n1() * .03, .06 + n1() * .02, -.10, -.045) : new THREE.Vector4(n1() * .055, n1() * .045, n1() * .05, n1() * .035) }, uHc: { value: new V3(...this.hc.slice(0, 3)) }, uHs: { value: new V3(...this.hc.slice(3)) } }, 'face'), hairMat({ tC: sd.c, uP: U.uP, uCapF: U.cap, uFd: U.near }), skinMat({ tC: tx.s, tN: tx.sn, tH: sd.c, uP: U.uP, uBd: U.uBd, uFa: U.uFa, uBald: U.uBald, uFd: U.far }, 'far')];
    this.o.updateMatrixWorld(true); const sk = this.sk = new THREE.Skeleton(L), I4 = new THREE.Matrix4(), mk = (g, m) => { const s = new THREE.SkinnedMesh(g, m); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; this.o.add(s); s.bind(sk, I4); return s; }; this.m = mk(bodyGeo('o', gv, 1), this.mats[0]); this.hd = mk(headGeo(gh, 1, of, M.body), this.mats[1]); this.fm = mk(farGeo(gv, gh, this.hs, 0, 3), this.mats[3]); this.fm.visible = false; const h = this.hc, P = pos.head; this.hr = new THREE.Mesh(hairGeo(this.hs, 1), this.mats[2]); this.hr.customDepthMaterial = hairDepth(); this.hr.castShadow = this.hr.receiveShadow = true; this.hr.frustumCulled = false; this.hr.scale.set(h[3], h[4], h[5]); this.hr.position.set(h[0] - P[0], h[1] - P[1], h[2] - P[2]); B.head.add(this.hr);
    }
    this.k = o.k || (f ? .925 : .985) * (ag === 2 ? .965 : 1) * (.955 + r() * .09); this.o.scale.setScalar(this.k); scene.add(this.o); this.fix = o.fix; if (!o.fix) { BODIES.add(this); if (!o.lead) { worn(v, 1); worn('h_' + hn, 1); } } this.ph = r() * 9; this.a = { walk: 0, run: 0, air: 0, sit: 0, talk: 0, wave: 0, fall: 0 }; this.hy = pos.hips[1]; this.l = 1; this.lf = 1; this.dist = o.fix ? 99 : 9;
    // the way this one carries himself
    const coat = F[4] > .26; this.age = ag === 2 ? .55 + r() * .45 : ag === 1 ? .12 : 0; this.stoop = ag === 2 ? .10 + r() * r() * .55 : r() * .06; this.wide = (f ? .078 : .094) * (1 + this.age * .18); this.toe = .10 + r() * .14 + this.age * .06; this.strd = .94 + r() * .12; this.arm = .75 + r() * .5; this.out = .375 - F[5] * 2.3 - girth * 2; this.habit = null;
    this.g = new Gait(this); this.kit = []; if (o.kid) { this.wide *= .86; this.arm *= 1.3; } if (!o.k) this.gear(r, ag, school, v); if (coat) this.arm *= .8;
  }
  /** hats, bags, glasses and what the hands do, by age, season and dress */
  gear(r, ag, school, v) { const f = this.fem, s = W.season, q = r(), cold = s === 'winter', hike = v === 'm8' || v === 'f7', H = [null, null]; const cl = () => one(r, DARK, COOL, WARM), br = () => one(r, BRIGHT, PALE);
    if (v === 'm6') this.wear(q < .6 ? 'helmet' : 'cap', 'head', q < .6 ? r() < .5 ? '#d6d3c8' : '#c9a227' : cl()); else if (hike) { if (q < .75) this.wear(f && q < .3 ? 'visor' : r() < .5 ? 'bucket' : 'cap', 'head', f ? br() : cl()); } else if (ag === 2) { if (f) { if (!cold && q < .42) this.wear(q < .24 ? 'visor' : 'bucket', 'head', one(r, ['#5b3f58', '#8c5f74', '#3a4660', '#b9a9a0'])); else if (cold && q < .5) this.wear('hat', 'head', one(r, WARM, ['#6a3a4a', '#4a4660'])); } else if (q < .58) this.wear(cold && q < .2 ? 'hat' : q < .38 ? 'flat' : 'cap', 'head', cl()); } else if (!school) { if (cold ? q < .34 : q > .9) this.wear(cold ? 'hat' : 'cap', 'head', cl()); }
    if (cold && v !== 'm11' && v !== 'f8' && r() < .38) this.wear('scarf', 'chest', one(r, WARM, COOL, ['#6a2f33'])); if (r() < (ag === 2 ? .30 : ag === 1 ? .28 : .24)) this.wear('glass', 'head', r() < .6 ? '#17181a' : '#4a3a2c'); if (r() < (cold ? .20 : .10)) this.wear('mask', 'head', r() < .75 ? '#dcdcd8' : '#1c1d20');
    const b = r(); if (school ? b < .85 : hike ? b < .8 : ag === 0 ? b < .34 : b < .08) this.wear('bag', 'chest', hike ? br() : cl()); else if (b > .72 && ag < 2 && f) { this.wear('tote', 'rha', one(r, WARM, PALE, DARK)); H[1] = 'bagr'; } else if (b > .62) { this.wear('poly', r() < .5 ? 'rha' : 'lha', one(r, ['#121315', '#121315', '#cfd3d2', '#5f8a7a'])); H[1] = 'bagr'; }
    if (ag === 2 && this.stoop > .28 && r() < .55 && !H[1]) { this.wear('cane', 'rha', '#5b3b22'); H[1] = 'cane'; } const h = r(); if (ag === 2 && !H[1] && h < .42) H[0] = H[1] = 'back'; else if (h < (cold ? .55 : .24)) { H[0] = 'pocket'; if (!H[1]) H[1] = 'pocket'; } else if (h > .90 && f && !H[1]) H[0] = H[1] = 'front'; this.habit = H; }
  wear(k, bone, c) { const K = kit(); if (!K[k]) return null; const m = new THREE.Mesh(K[k], kitMat(k, c)); m.castShadow = m.receiveShadow = true; m.userData.k = k; const P = this.pos, h = this.hc, hp = P.head;
    if (HEADGEAR.has(k)) { const e = this.kit.find(q => HEADGEAR.has(q.userData.k)); if (e) { e.removeFromParent(); this.kit.splice(this.kit.indexOf(e), 1); } this.u.cap.value = k === 'visor' ? 9 : k === 'bucket' || k === 'helmet' ? .20 : k === 'flat' ? .30 : .16; this.capped = k !== 'visor'; }
    if (k === 'cap' || k === 'hat') { const s = [(h[3] + .013) / .0985, (h[4] + .018) / .108, (h[5] + .013) / .1155]; m.scale.set(...s); m.position.set(h[0] - hp[0], h[1] - hp[1] - .140 * s[1] + .004, h[2] - hp[2] + .014 * s[2]); } else if (bone === 'head') { const e = k === 'glass' || k === 'mask' ? 1 : 1.02; m.scale.set(h[3] * e, h[4] * e, h[5] * e); m.position.set(h[0] - hp[0], h[1] - hp[1], h[2] - hp[2]); } else if (k === 'bag') { /* the panel lies on this wearer's back and the straps go over what he has on, measured on the clothes themselves */ const A = bodyGeo('o', this.gv, 1).attributes.position; let f = -9, b = 9; for (let i = 0; i < A.count; i++) { const x = Math.abs(A.getX(i)), y = A.getY(i) / (this.pos.neck[1] / 1.475); if (x > .06 && x < .14 && y > 1.16 && y < 1.38) { const z = A.getZ(i); if (z > f) f = z; if (z < b) b = z; } } const q = (f + .016 - b) / (.113 - BAGZ); m.scale.set(1.04, 1, q); m.position.set(0, this.pos.neck[1] - .215 - P.chest[1], b - .004 - BAGZ * q - P.chest[2]); } else if (k === 'scarf') { m.position.set(P.neck[0], P.neck[1] - P.chest[1] + .012, P.neck[2] - P.chest[2] + .012); m.rotation.x = .30; m.scale.setScalar(1.06); } else if (k === 'poly' || k === 'tote' || k === 'cane') { if (k !== 'tote') m.position.set((bone[0] === 'l' ? 1 : -1) * .012, -.085, .012); } else if (k === 'umb') { this.o.add(m); this.kit.push(m); return m; }
    this.b[bone].add(m); this.kit.push(m); if (k === 'poly' || k === 'tote' || k === 'cane') (this.hang = this.hang || []).push(m); return m; }
  /** four levels of detail, dissolved into one another by a quarter of a second of dither */
  releaseDetail() {
    if(!this.cl) return;
    this.cl=false;
    close(this.v,-1); if(!this.hero) close('h_'+this.hn,-1);
  }
  level(dt) { if (this.fix) { this.fm.visible = false; return; } const o = this.o.position, D = this.dist = Math.hypot(o.x - VIEW.x, (o.y + 1.2 - VIEW.y) * .8, o.z - VIEW.z) * VIEW.k; if (this.hero) return; let l = this.l; while (l < 3 && D > STEP[l] * 1.06) l++; while (l > 0 && D < STEP[l - 1] * .94) l--; const near = l < 2, cl = D < (this.cl ? 7.5 : 6); if (cl !== !!this.cl) { this.cl = cl; close(this.v, cl ? 1 : -1); if(!this.hero) close('h_' + this.hn, cl ? 1 : -1); } if (l !== this.l || !this.set) { this.l = l; this.set = 1; if (near) { this.m.geometry = bodyGeo('o', this.gv, l); this.hd.geometry = headGeo(this.gh, l, this.of, this.hk); this.hr.geometry = hairGeo(this.hs, l); } else this.fm.geometry = farGeo(this.gv, this.gh, this.hs, this.capped, l); this.hr.castShadow = l === 0; }
    this.lf = dt > .2 || this.fresh === undefined ? +near : clamp(this.lf + (near ? 1 : -1) * dt * 4); this.fresh = 0; const f = this.lf, u = this.u; this.m.visible = this.hd.visible = this.hr.visible = f > 0; this.fm.visible = f < 1; u.near.value = f >= 1 ? 1 : f; u.far.value = f <= 0 ? 1 : -f || -1e-4; const sh = D < 60; this.m.castShadow = this.hd.castShadow = sh && f > .5; this.fm.castShadow = sh && f <= .5; for (const q of this.kit) { q.castShadow = D < 26; if (!q.userData.hide) q.visible = D < (q.userData.k === 'glass' || q.userData.k === 'mask' ? 22 : 64); } }
  pose(dt, s) { this.level(dt); if (s.umb && !s.umb.isObject3D) s.umb = null; if (s.phone && this.habit && (this.habit[1] === 'bagr' || this.habit[1] === 'cane')) s.phone = 0; this.phone(s.phone && !s.umb);
    if (s.sit || s.umb || s.phone || s.act || s.fall || this.up || this.a.fall>.01 || this.a.sit>.01 || this.fix || (!this.hero && this.dist>36)) {
      pose(this,dt,s);
    } else {
      this.motion ??= new Locomotion(this);
      this.motion.play(dt,s,groundAt);
    }
    this.hero?.update();
    if (this.hang && this.dist < 45) { UQ.setFromEuler(UE.set(Math.sin(this.ph) * .10 * this.a.walk, 0, 0)); for (const m of this.hang) { const q = m.parent.getWorldQuaternion(UR).invert(); m.quaternion.copy(q).multiply(this.o.getWorldQuaternion(UW)).multiply(UQ); } } if (s.umb) { this.o.updateMatrixWorld(true); const h = UV.set(0, -.078, .012).applyMatrix4(this.b.rha.matrixWorld), k = this.o.worldToLocal(h); s.umb.position.set(k.x + .20, k.y + .02, k.z - .16); s.umb.rotation.set(-.05, 0, -.04); } }
  /** how far below the ground (or floor) the body's own zero goes when it sits on something h high, and how the knees fall so that the soles still touch */
  /** height to put the body at on seat s: hips on the slats, soles on the pavement in front, which can lie above the foot of the bench */
  sitOn(s) { if (this.sitS !== s) { this.sitS = s; const S = Math.sin(s.yaw || 0), C = Math.cos(s.yaw || 0), at = u => groundAt(s.x + S * .32 + C * u, s.z + C * .32 - S * u, s.y + .3) - s.y, d = Math.max(at(-.12), at(.12)); this.sitD = d > -.12 && d < .22 ? d : 0; } return s.y + this.sitD + this.seat(.462 - this.sitD); }
  seat(h = .462) { const k = this.k, O = this.pos, hip = h + .095 * k, sh = O.lsh[1] * k, th = (O.lth[1] - O.lsh[1]) * k; this.sitA = Math.asin(clamp((hip - sh) / th, -.35, .75)); return hip - (O.lth[1] - .028) * k; }
  phone(on) { if (on && !this.ph1) { const a = this.ph1 = this.wear('phone', 'rha', '#1a1b1e'), b = this.wear('screen', 'rha', 0); for (const m of [a, b]) { m.position.set(.034, -.098, .014); m.quaternion.copy(PQ); } this.ph2 = b; } if (this.ph1) { for (const m of [this.ph1, this.ph2]) { m.userData.hide = !on; m.visible = !!on; } } }
  /** go limp with this velocity; the ragdoll owns the bones until it is let go */
  limp(vel) { if (this.rag) return; for (const k of ['lcl', 'rcl', 'ltoe', 'rtoe', 'lfi', 'rfi', 'lha', 'rha', 'lft', 'rft']) this.b[k].quaternion.identity(); this.rag = PH.ok ? new Limp(this, this.bones, vel) : new Ragdoll(this, this.bones, vel); }
  getUp() { if (!this.rag) return; const s = {}; for (const k in this.b) s[k] = this.b[k].quaternion.clone(); const y = this.rag.yaw, o = this.b.hips.quaternion.clone(); this.rag.free && this.rag.free(); this.rag = null; this.a.fall = 1; this.g.ft.l = this.g.ft.r = null; const R = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.45, y, 0, 'YXZ')).invert(); s.hips = R.multiply(o); this.up = { s, t: 1 }; }
  dispose(sc) { this.motion?.dispose(); this.hero?.dispose(); if (BODIES.delete(this) && !this.hero) { worn(this.v, -1); worn('h_' + this.hn, -1); this.releaseDetail(); } if (this.rag && this.rag.free) this.rag.free(); this.rag = null; for (const m of this.kit) m.material.dispose(); sc.remove(this.o); this.sk.dispose(); for (const m of this.mats) m.dispose(); }
}

/** somebody lent to a baked picture: the same clothes, head and hair, drawn as colour and depth, as normals, or lit and cut out. u: uQ pass, uSc depth scale, uDoll 1 for a shop dummy, uOut 1 for the cut-out */
export class Figure {
  constructor(scene, o, u) { const b = this.b = new Body(scene, { ...o, fix: 1 }); this.o = b.o; this.uniforms = { uQ: u.uQ, uSc: u.uSc, uP: b.u.uP, uBald: b.u.uBald, uDoll: { value: 0 }, uOut: { value: 0 }, uFlat: { value: 0 } }; const L = this.L = [[b.m, smallTex(b.v)], [b.hd, smallTex('h_' + b.hn)], [b.hr, strand().c, 1]].map(([m, t, h]) => { const q = [m, m.material]; m.material = flatMat(t, this.uniforms, h); return q; }); for (const k of b.kit) k.visible = false; b.fm.visible = false; }
  stand(yaw, sit) { const b = this.b; for (let i = 0; i < 14; i++) b.pose(.1, { sp: 0, sit, look: [0, 0] }); b.o.rotation.y = yaw; b.o.visible = true; b.o.updateMatrixWorld(true); }
  dispose(scene) { for (const [m, old] of this.L) { m.material.dispose(); m.material = old; } this.b.dispose(scene); }
  static ready(L) { return Promise.all([strand().job, loadSmall([...new Set(L)].filter(k => P_().o[k]).concat(Object.keys(P_().h).map(k => 'h_' + k)))]); }
  static done() { dropSmall(); } }

// ---------------------------------------------------------------- the crowd
const NAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임'];
export const LINES = ['태백은 여름에도 모기가 없어요. 해발 칠백 미터라 그래요.', '황지연못 물은 사철 온도가 거의 같대요. 거기서 낙동강이 시작되고요.', '물닭갈비 드셔 보셨어요? 광부들이 먹던 음식이라 국물이 자작해요.', '예전엔 이 동네가 다 탄광 식구들이었어요. 월급날이면 시장이 북적북적했지요.', '오늘은 공기가 참 맑네요. 연화산이 바로 앞에 있는 것 같아.', '기차 소리 들리죠? 태백선이에요. 건널목 조심하세요.', '산업전사위령탑 가 보셨어요? 거기서 내려다보면 시내가 다 보여요.', '겨울에 눈축제 할 때 꼭 오세요. 눈 조각이 집채만 해요.', '태백역 앞 분식집 떡볶이가 맛있어요. 진짜로.', '연탄 때는 집이 아직 있어요. 골목에 가면 냄새가 나죠.', '저 산 위 하얀 바람개비가 매봉산 풍력발전기예요. 그 밑이 다 배추밭이고요.', '차 조심하세요. 요새 운전 험하게 하는 사람이 있대요.', '황부자 전설 아세요? 며느리가 뒤를 돌아봐서 돌이 됐다잖아요.', '학생 때 이 길로 학교 다녔는데, 하나도 안 변했네.', '여긴 해가 일찍 져요. 산이 높아서 네 시만 넘으면 그늘이 져요.'];
const YELL = ['어이쿠!', '앞을 보고 다녀요!', '깜짝이야!', '아이고, 조심 좀 하세요!', '경찰 부를 거예요!'];

export class Crowd {
  constructor(scene, n) { this.scene = scene; this.n = n; this.p = []; this.riders=[]; this.r = rng(1234); this.roads = W.roads.filter(R => R.len > 14).concat(W.lanes || []); this.feet = new Feet(scene); W.folk = this.p; }
  side(R, s, d, of = 0) { const [x, z, tx, tz] = polyAt(R, clamp(d, 0, R.len)), o = (R.maj ? R.w + 1.55 : R.arcade ? R.arcade : Math.max(.5, R.w - .8)) + of * (R.maj ? 1 : R.arcade ? .25 : .5); return [x - tz * s * o, z + tx * s * o]; }
  /** pavements and lanes near the player, busier by the station, pond, market and shops */
  around(px, pz) { const c = this.ar, h = this.hour ?? 14, hk = Math.floor(h * 2); if (c && c.h === hk && Math.hypot(c.x - px, c.z - pz) < 12) return c; const day = h > 8 && h < 18.5, meal = h > 11.5 && h < 13.5 || h > 17.5 && h < 21.5, rush = h > 7 && h < 9 || h > 15 && h < 19; const L = [], S = []; for (const R of this.roads) { const a = R.p[0]; if (Math.hypot(a[0] - px, a[1] - pz) > 100 + R.len) continue; for (let d = 3; d < R.len - 1; d += 7) { const [x, z] = polyAt(R, d), q = Math.hypot(x - px, z - pz); if (q < 95) for (let k = 0; k < (R.maj ? 4 : 1); k++) L.push([R, d]); } } for (const s of W.spots || []) if (['station', 'pond', 'market', 'bus', 'shop', 'terminal', 'platform', 'cityhall', 'bench'].includes(s.type) && Math.hypot(s.x - px, s.z - pz) < 85) for (let k = 0; k < ({ station: rush ? 9 : 6, pond: day ? 7 : 3, market: day ? 9 : 1, bus: rush ? 6 : 2, terminal: 5, platform: 5, bench: h > 8 && h < 21 ? 2 : 0 }[s.type] ?? (s.kind === 'food' ? (meal ? 4 : 1) : s.kind === 'market' ? (day ? 4 : 1) : s.kind === 'bank' || s.kind === 'heal' ? (day ? 1 : 0) : 1)); k++) S.push(s); let sch = 0; if (h > 7.8 && h < 9 || h > 13 && h < 16.8) for (const q of W.poi) if (q[0] === 'school' && Math.hypot(q[2] - px, q[3] - pz) < 210) sch = 1; return this.ar = { x: px, z: pz, h: hk, L, S, sch }; }
  add(x, z, o) { const b = new Body(this.scene, o.kid ? { r: this.r, old: false, kid: 1, k: .76 + this.r() * .12 } : { r: this.r }); if (o.kid && !o.fest) b.wear('bag', 'chest', ['#2b4f8a', '#a8323a', '#2f6b52', '#c99a2e', '#6a4a8a'][this.r() * 5 | 0]); const  v = { b, s: 1, d: 0, dir: 1, x, z, y: groundAt(x, z, o.y), yaw: this.r() * 6, sp: 0, want: (1.08 + this.r() * .42) * (b.ag === 2 ? .68 : 1), name: '주민', line: this.r() * LINES.length | 0, hp: 1, ...o }; if (!isFinite(v.y)) v.y = groundAt(x, z); v.life=resident(v); this.p.push(v); return v; }
  clear(x, z) { if (riverD(x, z) < .5 || pondD(x, z) < .6) return false; for (const c of W.carsNear ? W.carsNear(x, z, 6) : []) { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); if (Math.abs(dx * s + dz * k) < c.T.L + .5 && Math.abs(dx * k - dz * s) < c.T.W + .45) return false; } for (const q of W.cellOf(W.bg, x, z)) if (polyD(q.p, x, z) < .5) return false; let ok = true; W.near(W.solids, x, z, o => { if (!o.off && Math.hypot(o.x - x, o.z - z) < o.r + .4 && !(o.y0 !== undefined && o.y0 > heightAt(x, z) + 2.2)) ok = false; }); return ok && !this.p.some(p => Math.hypot(p.x - x, p.z - z) < .8); }
  spawn(px, pz, any) { if (!this.pl || Math.hypot(this.pl.x - px, this.pl.z - pz) > 12) plan(this, px, pz, G.uRain.value); return more(this, any); }
  /** somebody who waits, sits or talks: at a stop, a bench, the pond, a shop front */
  stander(px, pz, any, hid) { const A = this.around(px, pz), far = (x, z) => { const q = Math.hypot(x - px, z - pz); return q < 95 && q > 3.5 && (any ? !hid || !seen(x, z) : q > 9 && (!seen(x, z) || Math.hypot(x - EYE.x, z - EYE.z) > 84)); };
    if (A.S.length && this.r() < (any ? .34 : 1)) for (let k = 0; k < 8; k++) { const s = A.S[this.r() * A.S.length | 0]; if (!openAt(s,this.hour ?? 14)) continue; if (s.type === 'bench') { if (!far(s.x, s.z) || this.p.some(p => Math.hypot(p.x - s.x, p.z - s.z) < 1.2)) continue; const v = this.add(s.x, s.z, { stand: 1, sit: s, face: s.yaw, y: s.y }); v.yaw = s.yaw; return v; } let near = 0; for (const p of this.p) if (p.stand && Math.hypot(p.x - s.x, p.z - s.z) < 7) near++; if (near > (s.type === 'station' || s.type === 'market' || s.type === 'pond' ? 6 : 2)) continue; const a = this.r() * TAU, q = 1.6 + this.r() * 3.6, x = s.x + Math.cos(a) * q, z = s.z + Math.sin(a) * q; if (!far(x, z) || !this.clear(x, z) || (s.type !== 'pond' && s.type !== 'station' && roadD(x, z) < .2)) continue; const v = this.add(x, z, { stand: 1, y: s.y && s.y + 1, face: Math.atan2(s.x - x, s.z - z) }), x2 = x + Math.sin(a) * .95, z2 = z - Math.cos(a) * .95; v.yaw = v.face; if (s.type==='bus') { v.stop=1; v.until=25+v.life.r()*55; v.waitStop=s; }
      else if (this.r() < .55 && this.clear(x2, z2) && (any || !seen(x2, z2) || Math.hypot(x2 - EYE.x, z2 - EYE.z) > 84)) { const w = this.add(x2, z2, { stand: 1, y: s.y && s.y + 1, face: Math.atan2(x - x2, z - z2) }); w.yaw = w.face; v.yaw = v.face = Math.atan2(x2 - x, z2 - z); v.chat = w.chat = 1; chat(v,w); } return v; } }
  /** somebody on their way somewhere, now and then with company */
  walker(x, z, o) { const { R, s, d, of } = o, sch = this.ar && this.ar.sch, v = this.add(x, z, { ...o, ...(sch && this.r() < .45 ? { kid: 1, name: '학생', want: 1.2 + this.r() * .5 } : {}) }); if (this.r() < .30 && this.p.length < this.n) { const [, , tx, tz] = polyAt(R, clamp(d, 0, R.len)), x2 = x - tx * .1 - tz * .62, z2 = z - tz * .1 + tx * .62; if (this.clear2(x2, z2) && (this.any || !seen(x2, z2) || Math.hypot(x2 - EYE.x, z2 - EYE.z) > 84)) { const w = this.add(x2, z2, { R, s, d, of, dir: v.dir, mate: v, ...(v.kid ? { kid: 1, name: '학생' } : {}) }); v.want = w.want = Math.min(v.want, w.want); v.pal = w; } } return v; }
  clear2(x, z) { for (const q of W.cellOf(W.bg, x, z)) if (polyD(q.p, x, z) < .4) return false; let ok = true; W.near(W.solids, x, z, o => { if (Math.hypot(o.x - x, o.z - z) < o.r + .35) ok = false; }); return ok; }
  update(dt, pl, cars, cam) {
    if (cam && cam.isCamera) VIEW.set(cam);
    if (this.ss !== W.season) { if (this.ss) { for (const v of this.p) v.b.dispose(this.scene); this.p.length = 0; } this.ss = W.season; }
    passengers(this,dt,cars,pl);
    if(pl.greeting && !this.greeting && !pl.inCar){
      let nearest, best=7;
      for(const v of this.p){
        const dx=v.x-pl.x,dz=v.z-pl.z,d=Math.hypot(dx,dz);
        if(d>best || d<.6 || Math.abs(pl.y-v.y)>1.6 || v.go || v.kerb || v.down>0 || v.flee>0 ||
            v.chat || v.fest || v.err || v.talk>0 || v.age<v.greetAt ||
            (dx*Math.sin(pl.yaw)+dz*Math.cos(pl.yaw))<.55*d ||
            (dx*Math.sin(v.yaw)+dz*Math.cos(v.yaw))>-.2*d) continue;
        nearest=v; best=d;
      }
      if(nearest){
        nearest.activity={type:'reply',time:-.26,duration:1.32,subject:pl};
        nearest.greetAt=(nearest.age||0)+12;
      }
    }
    this.greeting=pl.greeting;
    W.folk = this.p; if (!pl.inCar) playerAt(pl.x, pl.z); if (cam && cam.isCamera) eye(cam); const cx = EYE.on && Math.hypot(EYE.x - pl.x, EYE.z - pl.z) > 28 ? EYE : pl; if ((this.pt = (this.pt || 0) - dt) < 0 || !this.pl) { this.pt = .5; plan(this, cx.x, cx.z, G.uRain.value); spare(this); } const most = this.pl.most; if (this.p.length < most && this.r() < dt * (this.pl.seen < this.pl.goal ? 7 : 2.5)) this.spawn(cx.x, cx.z); for (let i = this.p.length - 1; i >= 0; i--) { const v = this.p[i], D = Math.hypot(v.x - pl.x, v.z - pl.z); if (Math.hypot(v.x - cx.x, v.z - cx.z) > 140 || !v.fest && !v.lead && this.p.length > most + 4 && !v.vs && v.age > 20 && (D > 45 || most < 3) && !seen(v.x, v.z) || errand(this, v, dt, cars)) {
        if(v.aboard && this.riders.length<8) {
          v.b.o.visible=false;
          v.b.fm.visible=false;
          v.b.releaseDetail();
          v.season=W.season;
          v.exitIn=.45+v.life.r()*1.3;
          this.riders.push(v);
        } else v.b.dispose(this.scene);
        this.p.splice(i,1);
        continue;
      }
      const oldX = v.x, oldZ = v.z;
      if (v.waitMate) { v.kerb = 0; v.waitMate = false; }
      let want = v.want, tx, tz, st = {}; if (v.down > 0) { v.down -= dt; want = 0; v.sp = 0; const g = v.b.rag; if (g) { g.step(dt); v.x = g.pos.x; v.z = g.pos.z; v.y = groundAt(v.x, v.z, g.pos.y + .5); v.b.o.visible = D < 105; if (v.down <= 0 && g.rest < .3 && g.t < 9) v.down = .1; if (v.down <= 0) { v.yaw = g.yaw; v.b.getUp(); v.wake = 1.1; } else { v.sayT = Math.max(0, (v.sayT || 0) - dt); continue; } } if (v.down <= 0) { v.flee = 3; v.stand = 0; v.chat = 0; attach(v); if (!v.R) v.stand = 1; } } else if (v.wake > 0) { v.wake -= dt; want = 0; v.sp = 0; }
      else if (v.talk > 0) { v.talk -= dt; want = 0; st.talk = 1; if (v.sit) st.sit = 1; tx = pl.x; tz = pl.z; } else if (v.flee > 0) { v.flee -= dt; want = 4.6; const q = Math.hypot(v.x - v.fx, v.z - v.fz) || 1; tx = v.x + (v.x - v.fx) / q * 6; tz = v.z + (v.z - v.fz) / q * 6; }
      else if (v.stand) { want = 0; if (v.face === undefined) v.face = v.yaw; tx = v.x + Math.sin(v.face); tz = v.z + Math.cos(v.face); if (v.sit) st.sit = 1; if (v.chat) converse(v,st,dt);
        if (v.festRole) {
          const t=G.uTime.value, phase=v.ph||0, lead=v.festRole==="sing", call=v.festRole==="vendor";
          const greet=Math.sin(t*.86+phase)>.67;
          st.talk=lead||call&&greet ? 1 : st.talk;
          st.smile=(lead||call) ? .68 : .42;
          st.look=lead?[.38*Math.sin(t*.8),-.08]:call?[.46*Math.sin(t*.6+phase),.09]:[.2*Math.sin(t*.42+phase),-.1];
          if (lead||call||v.festRole==="play") st.wave=lead ? Math.sin(t*1.65)>.36 : greet;
        } }
      else if (v.mate && !v.lead && this.p.includes(v.mate) && !v.mate.stand && !(v.mate.down > 0) && !(v.mate.flee > 0) && Math.hypot(v.mate.x - v.x, v.mate.z - v.z) < 6) { const m = v.mate, a = m.yaw, s = Math.sin(a), c = Math.cos(a);
        // Approach a moving target by walking. Fall behind on a narrow path.
        if ((v.spaceCheck=(v.spaceCheck||0)-dt)<=0) {
          v.spaceCheck=.25;
          const side=(m.dir||1)*(m.s||1);
          const x=m.x-c*side*.83+s*.48, z=m.z+s*side*.83+c*.48;
          v.beside=!m.q && !m.go && !m.kerb && this.clear(x,z) && (!m.R?.maj || roadD(x,z)>.23) ? side : 0;
        }
        v.width=lerp(v.width??0,.83*v.beside,1-Math.exp(-dt*3));
        const tail=1.06-.97*Math.min(1,Math.abs(v.width)/.83);
        const dx=m.x-c*v.width-s*tail-v.x, dz=m.z+s*v.width-c*tail-v.z;
        const f=dx*s+dz*c, dist=Math.hypot(dx,dz);
        want=clamp(m.sp+clamp(f*1.25,-.95,.82),0,2.15);
        if (m.sp<.15 && dist>.65) want=Math.min(1.3,dist);
        tx=v.x+dx+s*Math.min(.95,m.sp*.72);
        tz=v.z+dz+c*Math.min(.95,m.sp*.72);
        if (m.sp < .15 && (m.kerb > 0 ? f < .5 : dist < .65)) {
          // A companion waits on the same kerb, facing the crossing.
          v.waitMate = m.kerb > 0;
          tx = v.waitMate ? v.x+s : m.x;
          tz = v.waitMate ? v.z+c : m.z;
          want = 0;
        } if (D < 40) { const q = Math.sin(G.uTime.value * .5 + v.b.st.x * 30); st.talk = q > .35 && m.sp < 2 ? 1 : 0; st.smile = .4; st.look = q > -.1 ? [angDiff(v.yaw, Math.atan2(m.x - v.x, m.z - v.z)) * .8, 0] : undefined; } Object.assign(v, { R: m.R, s: m.s, d: m.d, dir: m.dir, node: m.node, q: null, nx: null, go: 0, kerb: v.waitMate ? m.kerb : 0, co: undefined }); }
      else { const q = walk(this, v, dt, cars, pl); tx = q[0]; tz = q[1]; want = v.b.ag === 2 ? Math.min(q[2], v.go ? v.crossPace || 1.12 : 1.12) : q[2]; if (want === 0 && !v.lead) st.phone = v.b.st.z > .72; }
      // Scan the full traffic list once, then reuse the close vehicles
      // for steering and body contact. Crossings still see distant arrivals.
      const closeCars=this.closeCars??=[];
      closeCars.length=0;
      if (!v.b.rag) for(const c of cars) {
        if(Math.abs(v.x-c.x)<16 && Math.abs(v.z-c.z)<16) closeCars.push(c);
      }
      v.onRoad = (!v.R || v.R.maj) && roadD(v.x, v.z) < .2; for (const c of closeCars) { const dx = v.x - c.x, dz = v.z - c.z, q = dx * dx + dz * dz; if (q > 160 || v.down > 0 || Math.abs(v.y - c.y) > 2) continue; const s = Math.sin(c.yaw), cc = Math.cos(c.yaw), f = dx * s + dz * cc, l = dx * cc - dz * s, sp = Math.abs(c.fw ?? c.sp); if (Math.abs(l) < c.T.W + .32 && Math.abs(f) < c.T.L + .32) { if (sp > (c.player ? 3.2 : 4.2) && (c.player || Math.abs(l) < c.T.W + .08)) { v.down = 3.0 + this.r() * 2.2; v.sit = null; v.b.limp({ x: c.vx * .95 + (l > 0 ? cc : -cc) * 1.6, y: Math.min(4.6, .7 + sp * .17), z: c.vz * .95 + (l > 0 ? -s : s) * 1.6 }); v.b.rag && v.b.rag.step(dt); v.fx = c.x; v.fz = c.z; v.hitBy = c; v.hitSp = sp; } } else if (c.player && sp > 6 && f > 0 && f < 13 && Math.abs(l) < 2.4) { if (!(v.flee > 0)) { v.fx = c.x - cc * Math.sign(l || 1); v.fz = c.z + s * Math.sign(l || 1); v.flee = 2.6; v.say = YELL[this.r() * YELL.length | 0]; v.sayT = 2.4; } } }
      want=behaviour(this,v,st,dt,want,cars);
      if (want > 0 && tx !== undefined && !v.thru && !(v.flee > 0) && !v.sit) {
        const aim = steerWalk(v, tx, tz, dt, closeCars, this.p, pl);
        tx = aim[0]; tz = aim[1]; want *= aim[2];
      }
      if (tx !== undefined) {
        const turn = angDiff(v.yaw, Math.atan2(tx - v.x, tz - v.z));
        st.turn = turn;
        v.yaw += turnBody(v,turn,dt);
        // Plant the supporting foot before doubling back at the end of a street.
        want *= .08 + .92 * sstep(-.25, .88, Math.cos(turn));
      }
      v.sp = lerp(v.sp, want, 1 - Math.exp(-dt * (want < v.sp ? 8.5 : v.life.response)));
      if (tx !== undefined && v.sp > .025) {
        v.x += Math.sin(v.yaw) * v.sp * dt; v.z += Math.cos(v.yaw) * v.sp * dt;
      }
      if (!v.stand && D < 60) { const shy = (x, z, pad) => {
          const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz);
          if (d >= pad) return;
          const e = Math.min((pad - d) * .65, 1.6 * dt);
          v.x -= (d ? dx / d : Math.cos(v.yaw)) * e;
          v.z -= (d ? dz / d : -Math.sin(v.yaw)) * e;
        };
        for (const q of this.p) if (q !== v && !(q.down > 0) && Math.abs(q.y-v.y)<1.25 && Math.abs(q.x - v.x) < 3 && Math.abs(q.z - v.z) < 3) shy(q.x, q.z, .55); if (!pl.inCar && Math.abs(pl.y-v.y)<1.25) shy(pl.x, pl.z, .55); } if ((!v.sit || v.flee > 0) && !v.thru) for (const q of W.cellOf(W.bg, v.x, v.z)) { const e = polyPush(q.p, v.x, v.z, .3); if (e) { v.x += e[0] * e[2]; v.z += e[1] * e[2]; } } if (!v.sit || v.flee > 0) W.near(W.solids, v.x, v.z, o => { const dx = v.x - o.x, dz = v.z - o.z, e = Math.hypot(dx, dz), m = o.r + .28; if (e < m && e > 0 && !o.off && (o.y0 === undefined || v.y > o.y0 - .3 && v.y < o.y1)) { v.x += dx / e * (m - e); v.z += dz / e * (m - e); } });
      if (!v.sit && !v.b.rag) for (const car of closeCars) separateCar(v, car, .32);
      const elapsed = Math.max(dt, 1e-5);
      v.vx = (v.x - oldX) / elapsed; v.vz = (v.z - oldZ) / elapsed;
      v.moved = Math.min(Math.hypot(v.vx, v.vz), v.sp + .35);
      if (v.b.rag) continue; v.y = lerp(v.y, groundAt(v.x, v.z, v.y + .8), 1 - Math.exp(-dt * 14)); v.b.o.visible = D < 105; if (!v.b.o.visible) { v.b.releaseDetail(); v.poseDt = v.poseDist = 0; continue; } v.b.o.position.set(v.x, v.y, v.z); if (v.sit && v.stand && !v.down && !(v.flee > 0)) { v.b.o.position.y = v.b.sitOn(v.sit); v.b.o.position.x -= Math.sin(v.yaw) * .10; v.b.o.position.z -= Math.cos(v.yaw) * .10; } v.b.o.rotation.set(0, v.yaw, 0); if (v.b.a.fall > .02) { v.b.o.rotation.x = -1.45 * v.b.a.fall; v.b.o.position.y += .13 * v.b.a.fall; } { const rn = G.uRain.value > .35 && !v.sit && !v.b.rag; if (rn && !v.um) st.lean = .06; if (rn && !v.um && v.b.st.x < .8 && !(v.b.habit && v.b.habit[1] === 'cane')) { v.um = v.b.wear('umb', 'chest', ['#1d2430', '#7a1f26', '#23446b', '#d9d4c6', '#2f5a46', '#c9a23a'][v.b.st.z * 6 | 0]); } if (v.um) { v.um.userData.hide = !(rn && !(v.flee > 0)); v.um.visible = !v.um.userData.hide; } st.umb = rn && v.um && !(v.flee > 0) && !st.sit ? v.um : null; } v.poseDist = (v.poseDist || 0) + v.moved * dt; { // a stranger who comes close is looked at for a moment, then left alone
        const q = angDiff(v.yaw, Math.atan2(pl.x - v.x, pl.z - v.z)); if (D < 5 && !v.down && Math.abs(q) < 1.5 && !(v.sawT > 0)) v.eye = Math.min((v.eye || 0) + dt, 9); else if (v.eye > 0) { v.sawT = 6; v.eye = 0; } if (v.sawT > 0) v.sawT -= dt; if (v.eye > 2.6 + v.b.st.x * 2 && !(v.talk > 0)) { v.eye = 0; v.sawT = 7; } if (v.eye > .15 || v.talk > 0) { st.look = [clamp(q, -1.35, 1.35), clamp((1.62 * v.b.k - 1.58) * .4 / Math.max(D, 1), -.2, .2)]; st.phone = 0; st.smile = v.talk > 0 ? .5 : .15; }  } v.poseDt = (v.poseDt || 0) + dt;
        if (D < 27 || v.poseDt >= (D<52?.041:D<76?.065:.09)) { st.sp = v.poseDist / Math.max(v.poseDt, 1e-5); if(v.stepIn>0 && v.boarding) {
          const b=v.boarding, t=sstep(0,.5,v.stepIn), s=Math.sin(b.yaw), c=Math.cos(b.yaw);
          const x=b.x+s*4.335-c*(b.T.W-.18), z=b.z+c*4.335+s*(b.T.W-.18);
          v.b.o.position.set(lerp(v.x,x,t),v.y+.39*t,lerp(v.z,z,t));
          v.b.o.rotation.y=v.yaw+angDiff(v.yaw,b.yaw+Math.PI*.5)*t;
          st.sp=1.2; st.lean=.12;
        }
        v.b.pose(v.poseDt, st); v.poseDt = v.poseDist = 0; } v.sayT = Math.max(0, (v.sayT || 0) - dt); } }
}

// ---------------------------------------------------------------- the player on foot
const onDeck = (x, z, y) => { for (const d of W.decks || []) if (Math.abs(d.y - y) < 1.7 && polyD(d.p, x, z) < -.0) { return true; } return false; };
// Named assets in people.json. Keep the player's look independent of
// the random choices used by pedestrians and of the current season.
const AVATARS = {
  m: { f:false, v:'m9', head:'ym2', lock:'side', k:1.015,
    top:'#595c4c', inner:'#994f33', bot:'#313137', shoe:'#644d40',
    skin:'#f6c3a6', hair:'#312524', shape:[-.052,.012,.014,.014] },
  f: { f:true, v:'f2', head:'yf2', lock:'bob', k:.96,
    top:'#b66642', inner:'#484836', bot:'#313137', shoe:'#644d40',
    skin:'#ffcab7', hair:'#312524', shape:[-.060,.012,.019,.008] }
};

export class Player {
  setAvatar(key) {
    const id=key==='f'?'f':'m';
    if(this.avatar===id) return false;
    const spec=AVATARS[id], previous=this.b;
    const next=new Body(this.scene,{...spec,lead:true,old:false,r:rng(42)});
    next.stoop=.008;
    next.toe=.095;
    next.arm=.94;
    next.strd=1;
    if(previous) {
      next.o.position.copy(previous.o.position);
      next.o.quaternion.copy(previous.o.quaternion);
      next.o.visible=previous.o.visible;
      previous.dispose(this.scene);
    }
    this.avatar=id;
    this.outfit=spec;
    this.b=next;
    return true;
  }
  constructor(scene,avatar='m') { this.scene=scene; this.setAvatar(avatar); this.x = 0; this.z = 0; this.y = 0; this.vx = 0; this.vz = 0; this.vy = 0; this.yaw = 0; this.sp = 0; this.stam = 1; this.ground = true; this.step = 0; this.cars = []; }
  tp(x, z, yaw) { if (this.b.rag) { this.b.getUp(); this.b.up = null; this.b.a.fall = 0; } this.down = 0; this.wake = 0; this.x = x; this.z = z; this.y = groundAt(x, z); this.sp = this.vx = this.vz = this.vy = 0; this.resetMotion(); if (yaw !== undefined) this.yaw = yaw; }
  resetMotion() {
    this.ground = true;
    this.jumpHeld = false;
    this.jumpBuffer = this.grace = this.lean = this.turnRate = this.landing = 0;
    this.flight = this.action = this.actionHint = null;
    this.probeTime=0;
    this.hill = 1;
    const b = this.b;
    b.a.walk = b.a.run = b.a.air = 0;
    if(b.motion) { b.motion.lift=0; b.motion.phase=0; }
    b.shadowGround = null;
    Object.assign(b.g, { ft: {l:null,r:null}, on:0, bank:0, pitch:0, py:0,
      prevSpeed:0, leadTurn:0, sideLoad:0, flying:false, plantAge:1, phaseDrive:0,
      contact:false, support:0, weight:0, reach:0, tuck:0, lastX:this.x, lastZ:this.z });
  }
  /** thrown by a car or a long drop */
  tumble(vx, vy, vz, t = 2.6) { if (this.b.rag) return; this.action=this.actionHint=null; this.b.o.position.set(this.x, this.y, this.z); this.b.o.rotation.set(0, this.yaw, 0); this.b.limp({ x: vx, y: vy, z: vz }); this.down = t; }
  followAction(dt,inp,cars,ev) {
    const a=this.action;
    this.jumpHeld=!!inp.jump;
    const tx=a.x+a.dx*a.end, tz=a.z+a.dz*a.end;
    // Traffic can enter the landing zone after take-off. Retreat along the
    // clear part of the same curve, never snap through the obstacle.
    if(carAt(tx,a.y+a.dy,tz,cars)) a.reverse=true;
    a.elapsed+=dt*(a.reverse?-1.6:1);
    const t=clamp(a.elapsed/a.duration), pose=sampleAction(a,t);
    const prevY=this.y, prevX=this.x, prevZ=this.z;
    this.x=a.x+a.dx*pose.d; this.z=a.z+a.dz*pose.d;
    this.y=a.y+pose.y;
    this.yaw=a.yaw;
    const inv=1/Math.max(.001,dt);
    this.vx=(this.x-prevX)*inv; this.vz=(this.z-prevZ)*inv; this.vy=(this.y-prevY)*inv;
    this.ground=t>=1 || (!!a.reverse && t<=0);
    if(this.ground) {
      this.action=null;
      this.b.a.air=0;
      this.y=a.y+(a.reverse?0:a.dy);
      const speed=!a.reverse && Math.hypot(inp.x,inp.z)>.1 ? a.exit : 0;
      this.vx=a.dx*speed; this.vz=a.dz*speed; this.vy=0;
      this.landing=.32; this.impact=a.kind==='vault'?.72:.37;
      ev('land');
    }
    this.sp=Math.hypot(this.vx,this.vz);
    this.g=groundAt(this.x,this.z,this.y+.4);
    this.b.shadowGround=this.ground?null:Math.min(this.y,this.g);
    this.b.o.position.set(this.x,this.y,this.z);
    this.b.o.rotation.set(0,this.yaw,0);
    this.b.pose(dt,{sp:this.sp,air:!this.ground,motion:{action:pose,vy:this.vy,landed:this.ground}});
  }
  update(dt, inp, camYaw, cars, ev) {
    if (this.b.rag) { const g = this.b.rag; g.step(dt); this.down -= dt; this.x = g.pos.x; this.z = g.pos.z; this.y = groundAt(this.x, this.z, g.pos.y + .5); this.vx = this.vz = this.vy = 0; this.sp = 0; if (this.down <= 0 && (g.rest > .15 || g.t > 7)) { this.yaw = g.yaw; this.b.getUp(); this.resetMotion(); this.down = 0; this.wake = .95; } return; } if (this.wake > 0) { this.wake -= dt; inp = { x: 0, z: 0 }; }
    if(this.action) return this.followAction(dt,inp,cars,ev);
    if (this.stam <= .02) this.wind = true;
    if (this.stam >= .18) this.wind = false;
    const mx = inp.x, mz = inp.z, L = Math.hypot(mx, mz), moving = L > .1;
    const effort = !moving || this.wind ? 0 : inp.run ? 1 : (inp.sprint || 0);
    this.stam = clamp(this.stam + dt * (effort > 0 ? -.065 * effort : .11));
    const ty = moving ? camYaw + Math.atan2(-mx, mz) : this.yaw;
    // One press per jump. Accept a tap just before landing or leaving a ledge.
    this.jumpBuffer = (inp.jumpTap || (inp.jump && !this.jumpHeld)) ? .12 : Math.max(0,(this.jumpBuffer || 0)-dt);
    this.jumpHeld = !!inp.jump;
    this.grace = this.ground ? .085 : Math.max(0,(this.grace || 0)-dt);
    this.landing = Math.max(0,(this.landing || 0)-dt);
    this.probeTime=(this.probeTime||0)-dt;
    if(!this.ground || this.wind || this.stam<.12 || this.wade || this.wake>0 ||
       Math.cos(ty-this.yaw)<.8) this.actionHint=null;
    else if(this.jumpBuffer>0 || this.probeTime<=0) {
      this.probeTime=.09;
      const plan=planAction(this,ty,cars);
      this.actionHint=plan?.kind;
      if(plan && this.jumpBuffer>0) {
        this.action=plan;
        this.flight=this.actionHint=null;
        this.grace=this.jumpBuffer=this.landing=0;
        this.stam-=plan.kind==='vault'?.08:.12;
        this.greeting=false;
        ev('jump');
        return this.followAction(dt,inp,cars,ev);
      }
    }
    let grade = 0, hill = 1;
    if (moving && this.ground) {
      const e = 1.1, h = groundAt(this.x + Math.sin(ty)*e, this.z + Math.cos(ty)*e, this.y + .75);
      const slope = clamp((h-this.y)/e, -1.2, 1.5);
      grade = clamp(slope, -.25, .25);
      hill = clamp(Math.exp(-lerp(3,2.2,effort)*Math.abs(slope+.05))*lerp(1.16,1.116,effort), slope>1 ? .22 : .42, 1.08);
    }
    this.hill = lerp(this.hill ?? 1, hill, 1-Math.exp(-dt*5));
    const top = moving ? lerp(inp.walk ? 1.4 : 3, 6.4, effort) * Math.min(1,L)*this.hill : 0;
    // Face the exit of the turn before driving off the outside leg.
    const turn = angDiff(this.yaw,ty);
    const limit = (this.ground ? lerp(12,8,clamp(this.sp/6)) : 5) * dt;
    const arc = clamp(turn*(1-Math.exp(-dt*15)), -limit, limit);
    this.yaw += arc;
    this.turnRate = lerp(this.turnRate || 0, arc/Math.max(.001,dt), 1-Math.exp(-dt*13));
    const facing = Math.cos(ty-this.yaw);
    const grip = 1-.58*clamp(G.uSnow.value*1.2);
    const pace = this.ground ? top*sstep(-.24,.88,facing) : top;
    const rate = !moving ? 13 : facing < 0 ? 17 : pace < this.sp ? 11 : 8;
    const k = 1-Math.exp(-dt*(this.ground ? rate*grip : moving ? 1.4 : .16));
    const heading = this.ground ? this.yaw + angDiff(this.yaw,ty)*.62 : ty;
    this.vx = lerp(this.vx,Math.sin(heading)*pace,k);
    this.vz = lerp(this.vz,Math.cos(heading)*pace,k);
    if (!moving && this.ground && Math.hypot(this.vx,this.vz)<.08) this.vx = this.vz = 0;
    const oldX = this.x, oldZ = this.z;
    const n = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vz) * dt / .2)); for (let i = 0; i < n; i++) { const ox = this.x, oz = this.z; this.x += this.vx * dt / n; this.z += this.vz * dt / n; this.collide(cars); if (this.y > heightAt(ox, oz) + 1.6 && onDeck(ox, oz, this.y) && !onDeck(this.x, this.z, this.y) && heightAt(this.x, this.z) < this.y - .9) { this.x = ox; this.z = oz; break; } const g = groundAt(this.x, this.z, this.y + .75); const up = this.ground ? .52 : .08; if (g > this.y + up) { this.x = ox; this.z = oz; const gx = groundAt(ox + this.vx * dt / n, oz, this.y + .75), gz = groundAt(ox, oz + this.vz * dt / n, this.y + .75); if (gx <= this.y + up) this.x += this.vx * dt / n; else if (gz <= this.y + up) this.z += this.vz * dt / n; } }
    const g = this.g = groundAt(this.x,this.z,this.y+.75);
    if (this.jumpBuffer > 0 && this.grace > 0 && this.stam > .05) {
      this.jumpBuffer = this.grace = this.landing = 0;
      this.flight = takeoff(Math.min(this.sp,Math.hypot(this.vx,this.vz)));
      this.flight.lead = (this.b.motion?.phase || 0)<.5 ? -1 : 1;
      this.vy = this.flight.launch;
      this.ground = false;
      this.stam -= .05;
      ev('jump');
    }
    let landed = false;
    if (this.ground && this.y-g < .5) {
      this.y = lerp(this.y,g,1-Math.exp(-dt*20));
      this.vy = 0;
    } else {
      this.y += (this.vy - 4.905*dt)*dt;
      this.vy -= 9.81*dt;
      this.ground = false;
      if (this.y <= g && this.vy <= 0) {
        const impact = -this.vy;
        this.y = g;
        this.vy = 0;
        this.ground = landed = true;
        this.landing = .32;
        this.impact = clamp((impact-1)/5);
        if (impact > 9) { ev('fall',impact); if (this.b.rag) return; }
        else if (impact > 2) ev('land');
      }
    }
    this.x = clamp(this.x, W.x0 + 12, W.x1 - 12); this.z = clamp(this.z, W.z0 + 12, W.z1 - 12); // Locomotion, footfalls and traffic prediction use the displacement after collision.
    if (this.ground && dt > 0) {
      const dx = (this.x - oldX) / dt, dz = (this.z - oldZ) / dt;
      const scale = Math.min(1, Math.hypot(this.vx, this.vz) / (Math.hypot(dx, dz) || 1));
      this.vx = dx * scale; this.vz = dz * scale;
    }
    const previousSpeed=this.sp;
    this.sp = Math.hypot(this.vx, this.vz);
    const acceleration = clamp((this.sp-previousSpeed)/Math.max(dt,.001),-10,10);
    this.lean = lerp(this.lean || 0,this.ground ? grade*.40 : 0,1-Math.exp(-dt*8));
    const time = .32-this.landing;
    const compression = (this.impact || 0)*sstep(0,.075,time)*(1-sstep(.075,.32,time));
    this.greeting = !!inp.wave;
    this.b.shadowGround = this.ground ? null : g;
    this.b.o.position.set(this.x,this.y,this.z);
    this.b.o.rotation.set(0,this.yaw,0);
    this.b.pose(dt,{
      sp:this.sp, air:!this.ground, look:inp.look, talk:inp.talk, wave:inp.wave, lean:this.lean, turn,
      motion:{...this.flight,vx:this.vx,vz:this.vz,vy:this.vy,acceleration,landed,compression,grade,brakeRate:rate*grip,
        airborne:!this.ground,clearance:Math.max(0,this.y-g),rate:this.turnRate,braking:!moving || facing<0}
    });
    this.wade = riverD(this.x,this.z)<0 || pondD(this.x,this.z)<0;
    if (this.ground && !this.landing) this.flight=null;
    if (this.b.g.contact && this.ground && !landed && this.sp>.4) ev('step');
  }
  collide(cars) { const R = .34; for (const b of W.cellOf(W.bg, this.x, this.z)) { if (this.y > (b.top || b.y + (b.h || 6)) - .4) continue; const q = polyPush(b.p, this.x, this.z, R); if (q) { this.x += q[0] * q[2]; this.z += q[1] * q[2]; } } W.near(W.solids, this.x, this.z, o => { if (o.off || (o.y0 !== undefined ? this.y < o.y0 || this.y > o.y1 : o.h && this.y > heightAt(o.x, o.z) + o.h + 1)) return; const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), m = o.r + R; if (d < m && o.soft && o.soft < 20 && W.props && Math.hypot(this.vx, this.vz) > 4.2) { W.props.knock(o, this.vx * .7, this.vz * .7); return; } if (d < m && d > 0) { this.x += dx / d * (m - d); this.z += dz / d * (m - d); } }); for (const v of cars) separateCar(this, v, R); }
}
