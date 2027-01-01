// signs.js — every shop's own signboard, painted from the public register of shops when you come near: light boxes in aluminium frames, LED letters standing on a steel panel or on bars,
// old painted sheets under goose-neck lamps, projecting boxes and discs, market tiles, vinyl on the glass
import { THREE, std, col } from './core.js';
import { W, roadRoom } from './world.js';

import { look, NAMED, lettering, paintPart } from './signPaint.js';
export { look, paintBoard, paintBlade } from './signPaint.js';

/* faces: 0 bare metal or plastic, 1 light box, 2 panel behind LED letters, 3 the letters in layers, 4 vinyl on glass, 5 painted sheet, 6 print, 7 market tile, 8 lamp */
const FACE_ = `{ vec3 c=vC; float ty=floor(vT.x+.5),nk=vNk; float on=step(uNight*.34,(nk-.5)*2.+.0001)*step(.45,nk); vec4 t=vec4(vC,1.); bool pic=ty>.5&&ty<7.5; if(pic) t=texture2D(uTx,vQ);
 if(ty==3.||ty==4.){ if(uHas<.5||t.a<(ty==3.?.5:.42)) discard; c=t.rgb/max(t.a,.2); } else if(pic) c=mix(c,t.rgb,uHas); float lu=dot(c,vec3(.3,.6,.1)); float gain=mix(1.15,.34,smoothstep(.10,.70,lu)); vec2 e=vL.zw-abs(vL.xy);
 if(ty==1.){ float tb=.80+.20*cos(vL.x/.29*6.2832+vT.y*9.); float ed=.72+.28*smoothstep(0.,.16,min(e.x,e.y)); float dd=step(.80,vT.z)*smoothstep(.10,.0,abs(vL.x/vL.z-(vT.y*1.6-.8))-.22); c=mix(c,c*vec3(.96,.93,.84),vT.z*.5); totalEmissiveRadiance+=c*uNight*on*gain*mix(1.,tb*ed,.75)*(1.-dd*.82)*mix(vec3(1.),vec3(1.,.95,.84),vT.z*.6); c*=mix(.62,1.,smoothstep(.0,.012,min(e.x,e.y))); roughnessFactor=mix(.30,.55,vT.z); }
 else if(ty==2.){ float l=log2(max(uPm*.075,1.)); float px=1./uPm; vec4 h=textureLod(uTx,vQ2,l),h2=textureLod(uTx,vQ2,l+1.6),sh=textureLod(uTx,vQ2+vec2(-.020,.030)*uUv,max(l-1.4,0.)); vec3 lc=h2.rgb/max(h2.a,.03); if(uHas>.5){ c*=1.-.42*sh.a*(1.-uNight*on); totalEmissiveRadiance+=min(lc,vec3(1.2))*(h.a*.55+h2.a*.75)*(.12+c*.95)*uNight*on*mix(1.,.16,smoothstep(.18,.55,lu)); } roughnessFactor=.42; metalnessFactor=.15; }
 else if(ty==3.){ float top=step(.95,vT.w); totalEmissiveRadiance+=c*uNight*on*(top>.5?mix(1.9,.95,smoothstep(.2,.9,lu)):.30); c*=top>.5?1.:.42; roughnessFactor=.32; }
 else if(ty==4.){ if(on<.5&&uNight>.3) discard; /* behind the shutter */ if(abs(dot(normal,normalize(vViewPosition)))<.17) discard; totalEmissiveRadiance+=c*uNight*on*.10; }
 else if(ty==5.){ float u=(fract(vL.x/1.15+.5)-.5)*1.15,v=vL.w-vL.y; float k=exp(-u*u*4.5/(1.+v*1.6))*exp(-v*1.05); float g=texture2D(uNoise,vL.xy*vec2(.8,.25)+vT.y*7.).a; c=mix(c,mix(c*.8,vec3(dot(c,vec3(.34)))*1.1+.05,.35),vT.z*.8); c=mix(c,vec3(.17,.085,.045),smoothstep(.62,.78,g+.18*smoothstep(.10,.0,min(e.x,e.y)))*vT.z); totalEmissiveRadiance+=c*vec3(1.,.84,.60)*k*1.15*uNight*on; roughnessFactor=.62; }
 else if(ty==6.){ if(vT.w>.5&&on<.5&&uNight>.3) discard; totalEmissiveRadiance+=c*uNight*on*.16; roughnessFactor=.5; }
 else if(ty==7.){ float ed=.7+.3*smoothstep(0.,.09,min(e.x,e.y)); totalEmissiveRadiance+=c*ed*mix(.16,.62,uNight); roughnessFactor=.28; }
 else if(ty==8.){ totalEmissiveRadiance+=vec3(1.,.86,.62)*uNight*on*3.2; }
 else { roughnessFactor=mix(.42,.6,vT.z); metalnessFactor=.35*vT.w; totalEmissiveRadiance+=c*uNight*on*.22*(1.-vT.w); }
 diffuseColor.rgb=c; }`;
const MT = { r: .33, g: .335, b: .34 }, DKM = { r: .055, g: .057, b: .06 };
const CELL = 30;
export class Signs {
  constructor(scene, q) { this.scene = scene; this.hi = q && q.trees < .7 ? 84 : 150; this.lo = this.hi * .20; this.cells = new Map(); this.n = 0; W.signs = this;
    if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined') {
      try {
        const worker = this.worker = new Worker(new URL('./signWorker.js',import.meta.url), {type:'module'});
        worker.onerror = () => this.disableWorker();
        worker.onmessage = ({data}) => {
          if (data.error) { this.disableWorker(); return; }
          const {c,lod,s,cancelled} = this.pending;
          this.pending = null;
          if (cancelled || c.d > 265 || c.lod === lod) data.close();
          else this.install(c,lod,s,data);
        };
      } catch { this.disableWorker(); }
    } }
  /** k: kind of painter, t: what to paint, at (x,y,z) facing n, w × h metres, d deep; both: legible from either side; nk: goes dark at night below 1 */
  add(k, t, x, y, z, nx, nz, w, h, d = .16, nk = 1, both = 0) { if (!t || !(w > .1 && h > .05)) return; if (both) {
      // Omit an optional blade when its bracket would project into traffic.
      const reach = w + (k === 'tile' ? .12 : .22);
      if (roadRoom(x, z, nx, nz, d/2 + .06, reach) < reach) return;
    } else if (k !== 'air') {
      const gap = roadRoom(x, z, nx, nz, w/2, .54, .01);
      if (gap < .54) {
        if (gap < .035) {
          // Narrow the panel around its anchor at chamfered corners.
          while (w > .4 && roadRoom(x,z,nx,nz,w/2,.045,.005) < .045) w *= .86;
          if (w <= .4) return;
        }
        d = Math.min(d, Math.max(.028, Math.min(.09, gap - .02)));
      }
    }
    if (NAMED.has(k)) t.vis = (t.vis || 0) + 1; const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = this.cells.get(key); if (!c) this.cells.set(key, c = { L: [], x: (Math.floor(x / CELL) + .5) * CELL, z: (Math.floor(z / CELL) + .5) * CELL, y: 0, lod: 0 }); const q = { k, t, x, y, z, nx, nz, w, h, d, nk, both, mk: k === 'board' ? look(t).mk : 0 }; if (k === 'board' && d < .1) q.mk = 0; else if (h < .46 && q.mk !== 3) q.mk = 0; c.L.push(q); c.y = Math.max(c.y, y); this.n++; return q; }
  finish() { this.list = [...this.cells.values()]; for (const c of this.list) this.pack(c); this.blocks(); }
  /** beyond the reach of lettering a whole block of boards is one plain-coloured mesh: only the faces wide enough to be a pixel */
  blocks() { const Q = 200, M = new Map(); this.B = []; for (const c of this.list) { const k = Math.floor(c.x / Q) + ',' + Math.floor(c.z / Q); let b = M.get(k); if (!b) { M.set(k, b = { L: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, on: false }); this.B.push(b); } b.L.push(c); c.B = b; b.x0 = Math.min(b.x0, c.x - CELL * .6); b.x1 = Math.max(b.x1, c.x + CELL * .6); b.z0 = Math.min(b.z0, c.z - CELL * .6); b.z1 = Math.max(b.z1, c.z + CELL * .6); }
    for (const b of this.B) { const out = {}, I = []; let n = 0; const A0 = b.L[0].m.geometry.attributes; for (const k in A0) out[k] = []; for (const c of b.L) { const g = c.m.geometry, x = g.index.array, P = g.attributes.position.array, map = new Map(); for (let t = 0; t < c.n0; t += 3) { const v = [x[t], x[t + 1], x[t + 2]], e = v.map((i, k) => { const j = v[(k + 1) % 3]; return [P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]]; }), l = Math.max(...e.map(q => Math.hypot(...q))), ar = Math.hypot(e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]); if (ar / (l || 1) < .2) continue; for (const i of v) { let q = map.get(i); if (q === undefined) { map.set(i, q = n++); for (const k in A0) { const a = g.attributes[k], s = a.itemSize; for (let z = 0; z < s; z++) out[k].push(a.array[i * s + z]); } } I.push(q); } } }
      if (!I.length) continue; const g = new THREE.BufferGeometry(); for (const k in A0) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(out[k]), A0[k].itemSize)); g.setIndex(I); g.computeBoundingSphere(); b.m = new THREE.Mesh(g, this.bm = this.bm || this.mk({ uTx: { value: null }, uHas: { value: 0 }, uPm: { value: 1 }, uUv: { value: new THREE.Vector2(1, 1) } })); b.m.receiveShadow = true; b.m.matrixAutoUpdate = false; b.m.visible = false; this.scene.add(b.m); } }
  far(p) { for (const b of this.B) { if (!b.m) continue; const d = Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1)), on = d > (b.on ? 262 : 270); if (on !== b.on) { b.on = on; b.m.visible = on; for (const c of b.L) c.m.visible = !on; } } }
  pack(c) { // shelf packing in metres; the canvas is that layout times a scale. A board with LED letters takes two places: the panel, and the letters by themselves
      const R = c.R = []; for (const q of c.L) { q.r = { q, w: q.w, h: q.h, part: 0 }; if (q.k === 'board' && (q.mk === 1 || q.mk === 2)) { q.r2 = { q, w: q.w, h: q.h, part: 2 }; R.push(q.r2); if (q.mk === 1) { q.r.part = 1; R.push(q.r); } else q.r = q.r2; } else R.push(q.r); }
      R.sort((a, b) => b.h - a.h); const wd = Math.max(7, ...R.map(q => q.w + .1), Math.sqrt(R.reduce((s, q) => s + (q.w + .06) * (q.h + .06), 0) * 1.15)); let X = 0, Y = 0, rh = 0; for (const q of R) { if (X + q.w + .06 > wd) { X = 0; Y += rh; rh = 0; } q.u = X + .03; q.v = Y + .03; X += q.w + .06; rh = Math.max(rh, q.h + .06); } c.W = wd; c.H = Y + rh;
      const P = [], N = [], U = [], U2 = [], C = [], K = [], L4 = [], T4 = [], I0 = [], J = [], NO = [0, 0, 0, 0, 0, 0, 0, 0], rc = r => { const u0 = r.u / c.W, u1 = (r.u + r.w) / c.W, v0 = 1 - (r.v + r.h) / c.H, v1 = 1 - r.v / c.H; return [u0, v0, u1, v0, u1, v1, u0, v1]; };
      for (const q of c.L) { const Tx = q.nz, Tz = -q.nx, lk = NAMED.has(q.k) ? look(q.t) : null, cl = col(q.k === 'glass' ? '#000000' : q.k === 'paper' ? q.t.bg || '#f7f4ea' : q.k === 'tile' ? '#7a3a8a' : look(q.t).p[0]), sd = lk ? (lk.h % 97) / 97 : .5, ag = lk ? lk.age : .3, w = q.w / 2, h = q.h / 2, nk = q.nk, X = q.x, Y0 = q.y, Z = q.z, hash = lk ? lk.h : 0;
        // local frame: s along the wall, b up, o out of it
        let I = I0; const quad = (pts, n, r, cc, ty, fr = 0, r2 = null, nn = nk) => { let a = pts.map(([s, b, o]) => [X + Tx * s + q.nx * o, Y0 + b, Z + Tz * s + q.nz * o]); const N3 = [Tx * n[0] + q.nx * n[2], n[1], Tz * n[0] + q.nz * n[2]]; let ix = [0, 1, 2, 3]; const e = a[1].map((v, k) => v - a[0][k]), f = a[2].map((v, k) => v - a[0][k]); if ((e[1] * f[2] - e[2] * f[1]) * N3[0] + (e[2] * f[0] - e[0] * f[2]) * N3[1] + (e[0] * f[1] - e[1] * f[0]) * N3[2] < 0) ix = [1, 0, 3, 2]; const A = r ? rc(r) : NO, B = r2 ? rc(r2) : NO, i = P.length / 3; for (const k of ix) { P.push(...a[k]); N.push(...N3); U.push(A[k * 2], A[k * 2 + 1]); U2.push(B[k * 2], B[k * 2 + 1]); C.push(cc.r, cc.g, cc.b); K.push(nn); L4.push((k === 1 || k === 2 ? 1 : -1) * w, (k > 1 ? 1 : -1) * h, w, h); T4.push(ty, sd, ag, fr); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
        const box = (s0, s1, b0, b1, o0, o1, cc, m = 1, ty = 0, back = 0, keep = 0) => { I = keep ? I0 : J; quad([[s0, b0, o1], [s1, b0, o1], [s1, b1, o1], [s0, b1, o1]], [0, 0, 1], null, cc, ty, m); quad([[s0, b1, o1], [s1, b1, o1], [s1, b1, o0], [s0, b1, o0]], [0, 1, 0], null, cc, ty, m); quad([[s0, b0, o0], [s1, b0, o0], [s1, b0, o1], [s0, b0, o1]], [0, -1, 0], null, cc, ty, m); quad([[s1, b0, o1], [s1, b0, o0], [s1, b1, o0], [s1, b1, o1]], [1, 0, 0], null, cc, ty, m); quad([[s0, b0, o0], [s0, b0, o1], [s0, b1, o1], [s0, b1, o0]], [-1, 0, 0], null, cc, ty, m); if (back) quad([[s1, b0, o0], [s0, b0, o0], [s0, b1, o0], [s1, b1, o0]], [0, 0, -1], null, cc, ty, m); I = I0; };
        const front = (o, r, ty, fr = 0, r2 = null, m = 0) => quad([[-w + m, -h + m, o], [w - m, -h + m, o], [w - m, h - m, o], [-w + m, h - m, o]], [0, 0, 1], r, cl, ty, fr, r2);
        if (q.both) { // projecting: arms out of the wall, a face to either side
          const o0 = q.k === 'tile' ? .12 : .22, o1 = o0 + q.w, e = q.d / 2, F = q.k === 'tile' ? 7 : 1, side = (s, o) => { quad(s > 0 ? [[e, -h, o1 - o], [e, -h, o0 + o], [e, h, o0 + o], [e, h, o1 - o]] : [[-e, -h, o0 + o], [-e, -h, o1 - o], [-e, h, o1 - o], [-e, h, o0 + o]], [s, 0, 0], q.r, cl, F); };
          if (q.k === 'disc') { const n = 20, cx = (o0 + o1) / 2, R0 = q.w / 2, A = rc(q.r), um = (A[0] + A[2]) / 2, vm = (A[1] + A[5]) / 2, du = (A[2] - A[0]) / 2, dv = (A[5] - A[1]) / 2; for (const s of [1, -1]) { const i = P.length / 3, V = (o, b, u, v) => { P.push(X + Tx * e * s + q.nx * o, Y0 + b, Z + Tz * e * s + q.nz * o); N.push(Tx * s, 0, Tz * s); U.push(u, v); U2.push(0, 0); C.push(cl.r, cl.g, cl.b); K.push(nk); L4.push(0, 0, w, h); T4.push(1, sd, ag, 0); }; V(cx, 0, um, vm); for (let k = 0; k <= n; k++) { const a = k / n * 6.28318, ca = Math.cos(a), sa = Math.sin(a); V(cx + ca * R0, sa * R0, um - s * ca * du, vm + sa * dv); } for (let k = 1; k <= n; k++) s > 0 ? I.push(i, i + k + 1, i + k) : I.push(i, i + k, i + k + 1); } for (let k = 0; k < n; k++) { const a = k / n * 6.28318, b = (k + 1) / n * 6.28318, m = (a + b) / 2; quad([[-e, Math.sin(a) * R0, cx + Math.cos(a) * R0], [e, Math.sin(a) * R0, cx + Math.cos(a) * R0], [e, Math.sin(b) * R0, cx + Math.cos(b) * R0], [-e, Math.sin(b) * R0, cx + Math.cos(b) * R0]], [0, Math.sin(m), Math.cos(m)], null, MT, 0, 1); } box(-.018, .018, -.018, .018, 0, o0 + .03, DKM); box(-.012, .012, h * .60, h * .60 + .02, 0, o0 + q.w * .24, DKM); box(-.05, .05, -.09, .09, 0, .012, MT); continue; }
          side(1, 0); side(-1, 0); const b = .016; for (const s of [1, -1]) { const f = (b0, b1, a0, a1) => box(Math.min(s * e, s * (e + .010)), Math.max(s * e, s * (e + .010)), b0, b1, a0, a1, MT, 1, 0, 1); f(h - b * 1.6, h, o0, o1); f(-h, -h + b * 1.6, o0, o1); f(-h, h, o0, o0 + b * 1.6); f(-h, h, o1 - b * 1.6, o1); }
          quad([[-e, -h, o1], [e, -h, o1], [e, h, o1], [-e, h, o1]], [0, 0, 1], null, MT, 0, 1); quad([[e, -h, o0], [-e, -h, o0], [-e, h, o0], [e, h, o0]], [0, 0, -1], null, MT, 0, 1); quad([[-e, h, o1], [e, h, o1], [e, h, o0], [-e, h, o0]], [0, 1, 0], null, MT, 0, 1); quad([[-e, -h, o0], [e, -h, o0], [e, -h, o1], [-e, -h, o1]], [0, -1, 0], null, MT, 0, 1);
          for (const s of h > .4 ? [h * .62, -h * .62] : [h * .5]) { box(-.02, .02, s - .02, s + .02, 0, o0, DKM, 1, 0); box(-.045, .045, s - .07, s + .07, 0, .012, MT); } if (q.k === 'blade' && h > .5) { quad([[-.006, h * .62 + .30, 0], [.006, h * .62 + .30, 0], [.006, h + .0, o0 + q.w * .7], [-.006, h + .0, o0 + q.w * .7]], [0, 1, .4], null, DKM, 0, 1); box(e + .002, e + .05, -h - .16, -h - .06, .02, .16, MT); } continue; }
        if (q.k === 'air') { const n = 18, A = rc(q.r), pr = [[-h, .80], [-h * .96, .98], [-h * .5, 1.03], [0, 1], [h * .6, .97], [h * .93, .88], [h, .55]], R0 = w * .62; for (let j = 0; j < pr.length - 1; j++) for (let k = 0; k < n; k++) { const V = (kk, jj) => { const a = kk / n * 6.28318, rr = R0 * pr[jj][1]; return [Math.sin(a) * rr, pr[jj][0], Math.cos(a) * rr]; }, a = [V(k, j), V(k + 1, j), V(k + 1, j + 1), V(k, j + 1)], i = P.length / 3; [[k, j], [k + 1, j], [k + 1, j + 1], [k, j + 1]].forEach(([kk, jj], z) => { const [s, b, o] = a[z], an = kk / n * 6.28318, u = ((kk + n * .25) % (n * .5)) / (n * .5), uu = u === 0 && z && z < 3 ? 1 : u; P.push(X + Tx * s + q.nx * o, Y0 + b, Z + Tz * s + q.nz * o); N.push(Tx * Math.sin(an) + q.nx * Math.cos(an), .1, Tz * Math.sin(an) + q.nz * Math.cos(an)); U.push(A[0] + (A[2] - A[0]) * uu, A[1] + (A[5] - A[1]) * (b + h) / (2 * h)); U2.push(0, 0); C.push(cl.r, cl.g, cl.b); K.push(nk); L4.push(0, b, 1, h); T4.push(1, sd, .3, 0); }); I.push(i, i + 1, i + 2, i, i + 2, i + 3); } box(-.24, .24, -h - .19, -h + .02, -.24, .24, DKM); box(-.30, .30, -h - .19, -h - .16, -.30, .30, DKM); continue; }
        if (q.k === 'glass') { front(q.d, q.r, 4); continue; } if (q.k === 'paper' || q.k === 'film') { front(q.d, q.r, 6, q.k === 'film' ? 1 : 0); if (q.d > .05) box(-w, w, -h, h, 0, q.d - .001, { r: cl.r * .5, g: cl.g * .5, b: cl.b * .5 }, 0); continue; }
        // ---- boards on the wall
        const d = q.d, off = d > .1 ? .045 : 0, D0 = d + off, thin = d < .1, ed = { r: cl.r * .6, g: cl.g * .6, b: cl.b * .6 }; if (off) for (const b of [h * .55, -h * .55]) box(-w * .94, w * .94, b - .02, b + .02, 0, off + .01, DKM);
        if (q.mk === 0) { box(-w, w, -h, h, off, D0 - .012, ag > .5 ? MT : ed, ag > .5 ? 1 : 0, 0, 0, 1); front(D0 - .010, q.r, 1, 0, null, .004); const b = thin ? .012 : .024, m = ag > .7 ? { r: .25, g: .24, b: .22 } : MT; box(-w, w, h - b, h, D0 - .014, D0 + .006, m); box(-w, w, -h, -h + b, D0 - .014, D0 + .006, m); box(-w, -w + b, -h + b, h - b, D0 - .014, D0 + .006, m); box(w - b, w, -h + b, h - b, D0 - .014, D0 + .006, m); if (w > 2.2) box(-.012, .012, -h + b, h - b, D0 - .012, D0 - .004, m); }
        else if (q.mk === 1) { const D1 = off + .07; box(-w, w, -h, h, off, D1 - .002, ed, 0, 0, 0, 1); front(D1, q.r, 2, 0, q.r2); for (let k = 0; k < 5; k++) { I = k < 4 ? J : I0; front(D1 + .016 + k * .0125, q.r2, 3, k / 4); } }
        else if (q.mk === 2) { for (const b of [h * .34, -h * .34]) box(-w * .9, w * .9, b - .022, b + .022, off, off + .05, { r: .14, g: .14, b: .145 }); for (let k = 0; k < 6; k++) { I = k < 5 ? J : I0; front(off + .055 + k * .013, q.r, 3, k / 5); } }
        else { box(-w, w, -h, h, off, off + .035, { r: cl.r * .4 + .05, g: cl.g * .4 + .05, b: cl.b * .4 + .05 }, .5); front(off + .037, q.r, 5); const n = Math.max(1, Math.round(q.w / 1.15)); if (!thin) for (let k = 0; k < n; k++) { const s = (k - (n - 1) / 2) * 1.15; if (Math.abs(s) > w) continue; box(s - .010, s + .010, h + .13, h + .15, 0, .42, DKM); box(s - .010, s + .010, h - .02, h + .14, 0, .02, DKM); box(s - .075, s + .075, h + .07, h + .135, .36, .50, { r: .06, g: .10, b: .08 }); quad([[s - .06, h + .069, .375], [s + .06, h + .069, .375], [s + .06, h + .069, .485], [s - .06, h + .069, .485]], [0, -1, 0], null, { r: .8, g: .78, b: .7 }, 8); } }
        // the driver box and its lead
        if (!thin && q.mk < 3 && q.w > 1.2) { const s = (hash & 1 ? 1 : -1) * (w - .34), t = hash % 3 ? h + .005 : -h - .075; box(s - .12, s + .12, t, t + .07, .02, .10, hash % 5 < 2 ? { r: .55, g: .56, b: .55 } : MT, 1, 0, 0); box(s + .125, s + .135, t + .03, t + .04, 0, .05, DKM); const s2 = s + (hash & 1 ? .22 : -.22), y1 = Math.min(t, t + .28), y2 = Math.max(t + .04, t + .30); box(Math.min(s, s2), Math.max(s, s2), t + .03, t + .042, .008, .020, DKM); if (hash % 3) box(s2 - .006, s2 + .006, y1 + .03, y2 + (hash % 7) * .05, .008, .020, DKM); } }
      const g = new THREE.BufferGeometry(); const A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); A('position', P, 3); A('normal', N, 3); A('aQ', U, 2); A('aQ2', U2, 2); A('aC', C, 3); A('aNk', K, 1); A('aL', L4, 4); A('aT', T4, 4); g.setIndex([...I0, ...J]); c.n0 = I0.length; c.n1 = I0.length + J.length; g.setDrawRange(0, c.n0); g.computeBoundingSphere(); c.L = c.L.map(q => ({ k: q.k, t: q.t }));
      c.u = { uTx: { value: null }, uHas: { value: 0 }, uPm: { value: 1 }, uUv: { value: new THREE.Vector2(1 / c.W, 1 / c.H) } }; const mk = this.mk = this.mk || (u => std({ color: 0xffffff, roughness: .46 }, { key: 'rsign2', uniforms: u, vhead: 'attribute vec2 aQ,aQ2; attribute vec3 aC; attribute float aNk; attribute vec4 aL,aT; varying vec2 vQ,vQ2; varying vec3 vC; varying float vNk; varying vec4 vL,vT;', vert: 'vQ=aQ;vQ2=aQ2;vC=aC;vNk=aNk;vL=aL;vT=aT;', head: 'varying vec2 vQ,vQ2; varying vec3 vC; varying float vNk; varying vec4 vL,vT; uniform sampler2D uTx; uniform float uHas,uPm; uniform vec2 uUv;', color: FACE_ })); const m = mk(c.u);
      c.m = new THREE.Mesh(g, m); c.m.userData.signTexture=c.u.uTx; c.m.castShadow = c.m.receiveShadow = true; c.m.matrixAutoUpdate = false; this.scene.add(c.m); }
  disableWorker() {
    this.worker?.terminate();
    this.worker = this.pending = null;
  }
  free(c) {
    if (c.tx) {
      c.tx.onUpdate?.();
      c.tx.dispose();
      c.tx = null;
    }
    c.u.uTx.value = null;
    c.u.uHas.value = c.lod = 0;
  }
  install(c,lod,s,image) {
    const t = new THREE.CanvasTexture(image);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.onUpdate = () => {
      if (image.close) image.close();
      else image.width = image.height = 1;
      t.onUpdate = null;
    };
    this.free(c);
    c.tx = c.u.uTx.value = t;
    c.u.uHas.value = 1;
    c.u.uPm.value = s;
    c.lod = lod;
  }
  begin(c,lod,async) {
    const s = Math.min(lod === 3 ? this.hi : lod === 2 ? this.hi*.5 : this.lo,4090/c.W,4090/c.H);
    const width = Math.max(4,Math.round(c.W*s)), height = Math.max(4,Math.round(c.H*s));
    if (async && this.worker) {
      // Only one sheet in flight. Re-evaluate priority at the next frame
      // instead of queuing obsolete work during a fast drive or teleport.
      this.pending = {c,lod,s};
      try {
        const parts = c.R.map(({q,part,u,v,w,h}) => ({q:{k:q.k,t:q.t},part,u,v,w,h}));
        this.worker.postMessage({parts,width,height,s});
        return;
      } catch { this.disableWorker(); }
    }
    const cv = document.createElement('canvas');
    cv.width = width; cv.height = height;
    this.job = {c,lod,s,cv,x:cv.getContext('2d',{willReadFrequently:true}),i:0};
  }
  advance(deadline) {
    const job = this.job, {c,lod,s,cv,x} = job;
    do {
      paintPart(x,s,c.R[job.i++]);
      if (job.i === c.R.length) {
        this.install(c,lod,s,cv);
        this.job = null;
        return;
      }
    } while (performance.now() < deadline);
  }
  paint(c,lod) { this.begin(c,lod,false); this.advance(Infinity); }
  fonts(c) {
    if (c.fr) return true;
    if (!c.fp) {
      const done = () => { c.fr = 1; };
      c.fp = lettering(c.L,document.fonts).then(done,done);
      setTimeout(done,3500);
    }
    return false;
  }
  update(cam) {
    const p = cam.position, e = cam.matrixWorld.elements;
    this.far(p);
    let best, target, score = Infinity;
    for (const c of this.list) {
      const dx = c.x-p.x, dz = c.z-p.z, dy = Math.max(0,p.y-c.y-20);
      const d = c.d = Math.sqrt(dx*dx+dz*dz+dy*dy);
      c.m.geometry.setDrawRange(0,d < 75 ? c.n1 : c.n0);
      if (d > 265) { if (c.lod) this.free(c); continue; }
      if (this.pending || this.job) continue;
      const lod = d < 44 ? 3 : d < 88 ? 2 : d < 215 ? 1 : 0;
      if (lod <= c.lod && !(c.lod === 3 && d > 66 || c.lod === 2 && d > 125)) continue;
      const ahead = Math.max(0,-dx*e[8]-dz*e[10]);
      const rank = d - .38*ahead + (c.lod ? 42 : 0) + (lod < c.lod ? 30 : 0);
      if (rank < score && (this.worker || this.fonts(c))) {
        best = c; target = lod || 1; score = rank;
      }
    }
    if (this.job?.c.d > 265) this.job = null;
    if (best) this.begin(best,target,true);
    if (this.job) this.advance(performance.now()+1.25);
  }
  /** paint everything about a point at once */
  flush(p) { this.job = null; if (this.pending) this.pending.cancelled = true; this.far(p); for (const c of this.list) { const d = Math.hypot(c.x - p.x, c.z - p.z); c.m.geometry.setDrawRange(0, d < 75 ? c.n1 : c.n0); const w = d < 44 ? 3 : d < 88 ? 2 : d < 230 ? 1 : 0; if (w) { if (c.lod !== w) { this.paint(c, w); W.upTex && W.upTex(c.tx); } } else if (c.lod) this.free(c); } }
}
