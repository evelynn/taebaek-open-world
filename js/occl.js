// occl.js — what the houses and hills in between hide: a skyline round the eye, kept per distance, asked before anything far off is drawn
import { OCC } from './core.js';
import { W, polyD } from './world.js';
const A = 720, TAU = Math.PI * 2, D = [200, 300, 460, 760, 1200], ND = D.length, S = 2;
export class Skyline {
  /** lowest certain height of every 2 m square: bare ground, or a wall where the whole square lies inside a closed house */
  constructor() {
    const w = this.w = Math.ceil((W.x1 - W.x0) / S), h = this.h = Math.ceil((W.z1 - W.z0) / S), T = this.T = new Float32Array(w * h), g = W.g; for (let j = 0; j < h; j++) { const b = Math.min(W.nz - 1, Math.round((j + .5) * S / g)) * W.nx; for (let i = 0; i < w; i++) T[j * w + i] = W.H[b + Math.min(W.nx - 1, Math.round((i + .5) * S / g))] - .4; }
    for (const b of W.b) { if (b.extra || !b.h || ['deck', 'stage', 'gas', 'station'].includes(b.s) || b.open) continue; const y = b.y + b.h - .7; for (let j = Math.max(0, Math.floor((b.bb[1] - W.z0) / S)); j <= Math.min(h - 1, (b.bb[3] - W.z0) / S); j++) for (let i = Math.max(0, Math.floor((b.bb[0] - W.x0) / S)); i <= Math.min(w - 1, (b.bb[2] - W.x0) / S); i++) if (polyD(b.p, W.x0 + (i + .5) * S, W.z0 + (j + .5) * S) < -1.3) T[j * w + i] = Math.max(T[j * w + i], y); }
    this.P = new Float32Array(A * ND).fill(-9); this.k = A; this.x = this.z = 1e9; this.y = 0; OCC.hidden = (x0, x1, z0, z1, y) => !this.off && this.hidden(x0, x1, z0, z1, y);
  }
  ray(k) { const a = k / A * TAU, c = Math.cos(a), s = Math.sin(a), { T, w, h, P } = this, X = this.x - W.x0, Z = this.z - W.z0, y = this.y; let m = -9, q = 0; for (let d = 3; q < ND; d += d < 300 ? 2 : d < 700 ? 4 : 8) { while (q < ND && d >= D[q]) P[k * ND + q++] = m; const i = (X + c * d) / S | 0, j = (Z + s * d) / S | 0; if (i < 0 || j < 0 || i >= w || j >= h) { while (q < ND) P[k * ND + q++] = m; break; } const t = (T[j * w + i] - y) / d; if (t > m) m = t; } }
  /** the skyline follows the eye an eighth at a time */
  update(p, all) { const mv = Math.hypot(p.x - this.x, p.z - this.z) + Math.abs(p.y - this.y); if (this.k >= A && mv > (all ? .01 : 2.5) || mv > 14) { this.x = p.x; this.y = p.y; this.z = p.z; this.k = 0; if (mv > 14) all = true; } for (let n = all ? A : 90; n-- && this.k < A;) this.ray(this.k++); }
  hidden(x0, x1, z0, z1, y) { const px = this.x, pz = this.z, nx = Math.max(x0 - px, 0, px - x1), nz = Math.max(z0 - pz, 0, pz - z1), dn = Math.sqrt(nx * nx + nz * nz); if (dn < D[0]) return false; let q = ND - 1; while (D[q] > dn) q--;
    const fx = Math.max(Math.abs(x0 - px), Math.abs(x1 - px)), fz = Math.max(Math.abs(z0 - pz), Math.abs(z1 - pz)), up = y + .5 - this.y, t = up > 0 ? up / dn : up / Math.sqrt(fx * fx + fz * fz), a = Math.atan2((z0 + z1) / 2 - pz, (x0 + x1) / 2 - px); let hw = 0; for (let k = 0; k < 4; k++) { let e = Math.abs(Math.atan2((k & 1 ? z1 : z0) - pz, (k & 2 ? x1 : x0) - px) - a); if (e > Math.PI) e = TAU - e; if (e > hw) hw = e; }
    const P = this.P, i0 = Math.floor((a - hw) / TAU * A) - 3, i1 = Math.ceil((a + hw) / TAU * A) + 3; for (let i = i0; i <= i1; i++) if (P[((i % A + A) % A) * ND + q] <= t) return false; return true; }
}
