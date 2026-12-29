// access.js — makes sure the town can be used: lanes are not shut by loose things, every place with something to do can be walked up to,
// and somebody who has got wedged is put back on the pavement
import { clamp } from './core.js';
import { W, heightAt, groundAt, roadD, riverD, railD, pondD, polyD, polyAt, inside } from './world.js';

const S = .3, R = .32;
/** would the player's body fit here? the same rules as Player.collide */
export function free(x, z, y, cars = [], pad = R) {
  for (const b of W.cellOf(W.bg, x, z)) { if (y > (b.top || b.y + (b.h || 6)) - .4) continue; const q = b.bb; if (x < q[0] - pad || x > q[2] + pad || z < q[1] - pad || z > q[3] + pad) continue; if (polyD(b.p, x, z) < pad) return false; }
  let ok = true; W.near(W.solids, x, z, o => { if (!ok || o.off || o.soft && o.soft < 20) return; const dx = x - o.x, dz = z - o.z, m = o.r + pad; if (dx * dx + dz * dz < m * m && !(o.y0 !== undefined ? y < o.y0 || y > o.y1 : o.h && y > heightAt(o.x, o.z) + o.h + 1)) ok = false; }); if (!ok) return false;
  for (const v of cars) { const dx = x - v.x, dz = z - v.z; if (dx * dx + dz * dz > 45 || y > v.y + 1.3) continue; const s = Math.sin(v.yaw), c = Math.cos(v.yaw); if (Math.abs(dx * c - dz * s) < v.T.W + pad && Math.abs(dx * s + dz * c) < v.T.L + pad) return false; } return true; }

/** flood from (x,z): calls hit(x,z,y) on every cell that can be stood on, stops when it answers true */
function flood(x0, z0, y0, rad, max, cars, hit, seed = .9) { const seen = new Set(), st = [], q = Math.ceil(seed / S); for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) { const x = x0 + i * S, z = z0 + j * S; if (Math.hypot(i, j) * S > seed) continue; const y = groundAt(x, z, y0 + .75); if (Math.abs(y - y0) < 1.2 && free(x, z, y, cars)) { seen.add(i * 4096 + j); st.push([i, j, y]); } }
  for (let n = 0; n < st.length && n < 4500; n++) { const [i, j, y] = st[n], X = x0 + i * S, Z = z0 + j * S; if (hit(X, Z, y)) return true; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, k = u * 4096 + v; if (seen.has(k) || Math.hypot(u, v) * S > max) continue; const x = x0 + u * S, z = z0 + v * S, g = groundAt(x, z, y + .75); if (g > y + .52 || g < y - 3) continue; seen.add(k); if (free(x, z, g, cars)) st.push([u, v, g]); } } return false; }

export class Access {
  constructor(g) { this.g = g; this.n = { lane: 0, car: 0, spot: 0 }; this.lanes(); }
  /** a barrow or a car that leaves no gap at all across a lane is taken away */
  lanes() { const T = this.g.traffic, gap = (r, d, off) => { for (const e of [-.5, 0, .5]) { const q = polyAt(r, clamp(d + e, 0, r.len)), y0 = heightAt(q[0], q[1]); let ok = false; for (let o = 0; o < r.w + 1 && !ok; o += .25) for (const s of [1, -1]) { const x = q[0] - q[3] * s * o, z = q[1] + q[2] * s * o, y = groundAt(x, z, y0 + .9); if (Math.abs(y - y0) < 1 && free(x, z, y, off)) { ok = true; break; } } if (!ok) return false; } return true; }, at = (x, z) => { const e = roadD(x, z), s = roadD.seg; return s && !s[5].maj ? [e, s[5], s[5].s[s[6]] + roadD.t * (s[5].s[s[6] + 1] - s[5].s[s[6]])] : null; };
    for (const v of [...T.parked]) { const a = at(v.x, v.z); if (!a || a[0] > 1.1 || v.type === 'bus') continue; if (!gap(a[1], a[2], T.near(v.x, v.z, 9))) { T.unidx(v); this.n.car++; } }
    for (const c of W.solids.values()) for (const o of c) { if (!o.soft || !o.ref || o.off) continue; const a = at(o.x, o.z); if (!a || a[0] > o.r) continue; if (!gap(a[1], a[2], [])) { if (o.ref.S.take(o.ref)) { o.off = 1; this.n.lane++; } } } }
  /** is there a way on foot between a place and the street? */
  open(x, z, y, r = 1.6) { const cars = this.g.traffic.near(x, z, 24); return flood(x, z, y ?? heightAt(x, z), 0, 11, cars, (a, b) => roadD(a, b) < -.2 || Math.hypot(a - x, b - z) > 9, r); }
  /** a door that lies inside its neighbour's wall is answered at the nearest spot on the pavement instead */
  fix(s) { s.seen = 1; if (s.fixed || s.type === 'lift' || s.y !== undefined && Math.abs(s.y - heightAt(s.x, s.z)) > 2) return; const y = heightAt(s.x, s.z); if (this.open(s.x, s.z, y, Math.max(.6, s.r - .15))) return; roadD(s.x, s.z); let q = null; if (roadD.seg) { const e = roadD.seg, t = roadD.t; q = [e[0] + (e[2] - e[0]) * t, e[1] + (e[3] - e[1]) * t]; } else q = this.g.map.nearRoad(s.x, s.z).p; const cars = this.g.traffic.near(s.x, s.z, 24); let b = null, bd = 1e9; const d0 = Math.hypot(q[0] - s.x, q[1] - s.z); if (d0 > 40) return; flood(q[0], q[1], heightAt(q[0], q[1]), 0, d0 + 6, cars, (x, z) => { const d = Math.hypot(x - s.x, z - s.z) + (roadD(x, z) < .1 ? 3 : 0); if (d < bd) { bd = d; b = [x, z]; } return bd < .5; }, 1.6); if (!b) return; this.n.spot++; s.ox = s.x; s.oz = s.z; const G = this.g, k = (x, z) => Math.floor(x / 30) + ',' + Math.floor(z / 30), L = G.sg.get(k(s.x, s.z)); if (L) { const i = L.indexOf(s); if (i >= 0) L.splice(i, 1); } s.x = b[0]; s.z = b[1]; s.r = Math.max(s.r, 1.8); const m = k(s.x, s.z); (G.sg.get(m) || G.sg.set(m, []).get(m)).push(s); }
  /** a few places a time, just before the player gets there */
  tick(px, pz) { let n = 6; for (const s of W.spots) { if (s.seen) continue; if (Math.abs(s.x - px) > 70 || Math.abs(s.z - pz) > 70) continue; this.fix(s); if (--n <= 0) return; } }
  /** nearest free ground by the side of a street */
  safe(x, z) { const g = this.g, q = g.map.nearRoad(x, z), r = q.r, c = g.traffic.near(q.p[0], q.p[1], 40); for (let k = 0; k < 40; k++) for (const e of [1, -1]) { const d = q.d + (k >> 1) * (k & 1 ? 1 : -1) * 1.2; if (d < 0 || d > r.len) continue; const p = polyAt(r, d), o = r.maj ? r.w + 1.2 : r.w * .4, X = p[0] - p[3] * e * o, Z = p[1] + p[2] * e * o, y = groundAt(X, Z, heightAt(X, Z) + .9); if (inside(X, Z, 16) && riverD(X, Z) > .3 && pondD(X, Z) > .3 && free(X, Z, y, c)) return [X, Z, Math.atan2(p[2], p[3]), p, r]; } return [q.p[0], q.p[1], 0, polyAt(r, q.d), r]; }
}
