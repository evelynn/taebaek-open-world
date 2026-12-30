// gi.js — hands the town to the light tracer and binds the probes it returns to every material
import { THREE, G, clamp } from './core.js';
import { W, polyAt } from './world.js';
import { LightCore, N, K } from './lightcore.js';
const f16 = h => { const s = h & 32768 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * m / 1024; };
export class GI {
  constructor(sky, q) { this.sky = sky; this.q = q; this.sp = 2; const d = new Uint16Array(N * N * K * 3 * 4), t = this.tex = new THREE.Data3DTexture(d, N, N, K * 3); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; G.uGi.value = t; G.uGiO.value.w=0; this.last = {}; }
  /** the scene in numbers: walls and roofs with their colours, bridge decks, what the ground is made of, how dense the woods are */
  scene() { const c = new THREE.Color(), P = [], Q = []; const lin = (h, k) => { c.set(h); return [c.r * k, c.g * k, c.b * k]; }; const add = (p, y0, y1, w, r) => { const a = Q.length / 9; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; Q.push(u[0], u[1], v[0], v[1], y0, y1, w[0], w[1], w[2]); x0 = Math.min(x0, u[0]); x1 = Math.max(x1, u[0]); z0 = Math.min(z0, u[1]); z1 = Math.max(z1, u[1]); } P.push(a, p.length, y0, y1, r[0], r[1], r[2], x0, z0, x1, z1); };
    for (const b of W.b) { if (b.retired || b.custom === 1) continue; add(b.p, (b.lo ?? b.y) - 1, (b.top || b.y + (b.h || 5)) - (b.k === 'f' ? 0 : .3), lin(b.wc || '#b5aea0', .78), lin(b.rc || '#77736c', .8)); } for (const d of W.shade || []) add(d.p, d.y - .3, d.y + .8, [.34, .34, .33], [.09, .09, .09]);
    const B = new Float32Array(P), nb = B.length / 11, cg = 8, cx = Math.ceil((W.x1 - W.x0) / cg), cz = Math.ceil((W.z1 - W.z0) / cg), L = Array.from({ length: cx * cz }, () => null); let n = 0; for (let i = 0; i < nb; i++) { const o = i * 11, a = clamp((B[o + 7] - W.x0) / cg | 0, 0, cx - 1), e = clamp((B[o + 9] - W.x0) / cg | 0, 0, cx - 1), f = clamp((B[o + 8] - W.z0) / cg | 0, 0, cz - 1), g = clamp((B[o + 10] - W.z0) / cg | 0, 0, cz - 1); for (let z = f; z <= g; z++) for (let x = a; x <= e; x++) { (L[z * cx + x] ||= []).push(i); n++; } } const cs = new Int32Array(cx * cz + 1), ci = new Int32Array(n + 1); let k = 0; L.forEach((l, i) => { cs[i] = k; if (l) for (const v of l) ci[k++] = v; }); cs[cx * cz] = k;
    const T = this.sky.ts; return { H: Float32Array.from(W.H), nx: W.nx, nz: W.nz, g: W.g, x0: W.x0, z0: W.z0, W: new Float32Array(Q), B, cs, ci, cx, cz, cg, ...this.ground(), S: this.ridge(), sx: T.w, sz: T.h, L: this.table() }; }
  ground() { const ag = 4, ax = Math.ceil((W.x1 - W.x0) / ag), az = Math.ceil((W.z1 - W.z0) / ag), A = new Uint8Array(ax * az * 4), D = W.land, se = W.season || 'autumn', gr = { spring: [58, 82, 30], summer: [40, 66, 22], autumn: [92, 74, 38], winter: [96, 82, 54] }[se], fo = { spring: .8, summer: 1, autumn: .8, winter: .4 }[se]; for (let j = 0; j < az; j++) for (let i = 0; i < ax; i++) { const a = clamp(i / ax * D.w | 0, 0, D.w - 1), b = clamp(j / az * D.h | 0, 0, D.h - 1), q = (b * D.w + a) * 4, f = D.d[q] / 255, g = D.d[q + 1] / 255, p = D.d[q + 2] / 255, o = (j * ax + i) * 4, w = 1 - Math.min(1, f + g + p); for (let m = 0; m < 3; m++) A[o + m] = Math.min(255, f * [44, 34, 20][m] + g * gr[m] + p * [74, 71, 66][m] + w * [78, 68, 52][m]); A[o + 3] = f * fo * 255; }
    for (const R of W.roads) for (let d = 0; d <= R.len; d += 3) { const [x, z] = polyAt(R, d), r = Math.ceil(R.w / ag), i0 = (x - W.x0) / ag | 0, j0 = (z - W.z0) / ag | 0; for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) { if (i < 0 || j < 0 || i >= ax || j >= az || Math.hypot(W.x0 + (i + .5) * ag - x, W.z0 + (j + .5) * ag - z) > R.w + 1) continue; const o = (j * ax + i) * 4; A[o] = 27; A[o + 1] = 27; A[o + 2] = 28; A[o + 3] = 0; } }
    const s = G.uSnow.value; if (s > .02) for (let o = 0; o < A.length; o += 4) for (let m = 0; m < 3; m++) A[o + m] += (205 - A[o + m]) * Math.min(1, s * 1.3); return { A, ax, az, ag }; }
  ridge() { const c = this.sky.ts.cur, o = new Float32Array(c.length); for (let i = 0; i < o.length; i++) o[i] = f16(c[i]) * 700 - 20; return o; }
  table() { const l = this.sky.lut, o = new Float32Array(64 * 32 * 3), e = this.sky.scene.environmentIntensity || 1; for (let i = 0; i < 2048; i++) { const r = f16(l[i * 4]), g = f16(l[i * 4 + 1]), b = f16(l[i * 4 + 2]), m = r * .3 + g * .55 + b * .15; o[i * 3] = (m + (r - m) * .94) * e; o[i * 3 + 1] = (m + (g - m) * .94) * e; o[i * 3 + 2] = (m + (b - m) * .94) * e; } return o; }
  light() { const s = this.sky.sun, c = s.color, i = s.intensity, d = this.sky.lightDir; return { d: [d.x, d.y, d.z], e: [c.r * i, c.g * i, c.b * i] }; }
  quality(q) {
    this.q=q;
    if(q.pixels) this.stop();
    else if(this.enabled) this.start();
  }
  stop() {
    this.w?.terminate();
    this.w=null;
    this.ok=0;
    this.last={};
    G.uGiO.value.w=0;
  }
  start() {
    this.enabled=true;
    // Mobile retains sky occlusion and sun bounce without a duplicate world.
    if(this.q.pixels || this.w) return;
    try {
      const w=this.w=new Worker(new URL('./lightworker.js',import.meta.url),{type:'module'});
      w.onerror=e=>{ if(this.w===w){ console.warn('light worker',e.message); this.stop(); } };
      w.onmessage=e=>{
        if(this.w!==w) return;
        const m=e.data;
        if(m.ready) this.ok=1;
        else this.bind(m.o,m.at);
      };
      // scene() owns its buffers, including the copy of W.H.
      const scene=this.scene();
      const transfers=Object.values(scene).filter(ArrayBuffer.isView).map(a=>a.buffer);
      w.postMessage({scene},[...new Set(transfers)]);
    } catch(e) { console.warn('light worker',e); this.stop(); }
  }
  bind(o, at) { this.tex.image.data.set(o); this.tex.needsUpdate = true; const n = 1 / (N * at[2]); G.uGiO.value.set(at[0] - .5 * at[2], at[1] - .5 * at[2], n, 1); this.n = (this.n | 0) + 1; }
  update(p, dt) { if (!this.w || !this.ok) return; const l = this.last, S = this.light(), wx = this.sky.w, sig = [wx.cloud, wx.fog, wx.snow].map(v => Math.round(v * 12)).join(), dd = l.d ? Math.hypot(S.d[0] - l.d[0], S.d[1] - l.d[1], S.d[2] - l.d[2]) : 9, de = l.e ? Math.abs(S.e[1] - l.e[1]) / (l.e[1] + .05) : 9; l.t = (l.t || 0) + dt; const mv = l.x === undefined || Math.hypot(p.x - l.x, p.z - l.z) > 5, ch = (dd > .012 || de > .06 || sig !== l.sig) && l.t > .8 && !this.sky.lj; if (!mv && !ch) return; const m = { x: p.x, z: p.z, sp: this.sp }; l.x = p.x; l.z = p.z; if (ch) { Object.assign(m, S, { L: this.table(), S: this.ridge(), cut: dd > .15 || sig !== l.sig }); Object.assign(l, { d: S.d, e: S.e, sig, t: 0 }); } this.w.postMessage(m); }
  /** the same thing in one go, for still pictures */
  async prepare() { this.core = await new LightCore().init(this.scene()); }
  still(p, n = 3, R = 40) { const C = this.core; if (!C) return; const S = this.light(); C.set('L', this.table()); C.set('S', this.ridge()); C.sun(S.d, S.e); C.at = null; C.x.forget(0); C.place(p.x, p.z, this.sp); C.x.forget(0); for (let i = 0; i < n; i++) C.x.trace(0, 1e9, R, i ? 2 : 1, 1); C.x.trace(0, 1e9, R, 3, 1); this.bind(C.emit(), C.at); }
}
