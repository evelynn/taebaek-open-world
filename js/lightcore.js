// lightcore.js — the WASM light tracer behind one small class; the same code serves the worker and the tests
import B64 from './lightwasm.js';
export const N = 72, K = 8, CELLS = N * N * K;
export class LightCore {
  async init(S) { const bin = Uint8Array.from(atob(B64), c => c.charCodeAt(0)), { instance } = await WebAssembly.instantiate(bin, {}); const x = this.x = instance.exports; this.S = S;
    const put = a => { const p = x.alloc(a.byteLength); new Uint8Array(x.memory.buffer, p, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); return p; };
    const p = {}; for (const k of ['H', 'W', 'B', 'cs', 'ci', 'A', 'S', 'L']) p[k] = put(S[k]); this.p = p; this.out = x.alloc(CELLS * 12 * 2); x.scene(p.H, S.nx, S.nz, S.g, S.x0, S.z0, p.W, S.W.length / 9, p.B, S.B.length / 11, p.cs, p.ci, S.cx, S.cz, S.cg, p.A, S.ax, S.az, S.ag, p.S, S.sx, S.sz, p.L); this.at = null; return this; }
  set(k, a) { const m = this.x.memory.buffer; new Uint8Array(m, this.p[k], a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
  sun(d, e) { this.x.sun(d[0], d[1], d[2], e[0], e[1], e[2]); }
  place(x, z, sp) { const q = sp * 4, a = Math.round(x / q) * q - N / 2 * sp, b = Math.round(z / q) * q - N / 2 * sp; if (this.at && this.at[0] === a && this.at[1] === b) return false; this.x.place(a, b, sp); this.at = [a, b, sp]; return true; }
  emit() { this.x.emit(this.out); return new Uint16Array(this.x.memory.buffer, this.out, CELLS * 12).slice(); }
}
