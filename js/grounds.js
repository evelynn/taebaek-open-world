// grounds.js — forecourts and yards that are laid out before the ground is drawn: the station square, the court of the city hall, the
// substation. Asphalt outside the mapped carriageways is a list of round-ended strips (W.aprons); the ground shader draws them with the roads
import { clamp, lerp } from './core.js';
import { W, heightAt, roadD, polyD } from './world.js';

const S = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); };
/** station front: u runs west along the building, v out of it towards the square (metres from the middle of the footprint) */
export const STN = { c: [-33.1014, -1257.4426], T: [-.87365, -.48655], N: [.48655, -.87365], X(u, v) { return [this.c[0] + this.T[0] * u + this.N[0] * v, this.c[1] + this.T[1] * u + this.N[1] * v]; }, isle: [-7, 33.5, 4.7] };
/** city hall front: u runs east from its south-west corner, v out of the south wall */
export const HALL = { c: [70.13, 108.09], T: [.98672, -.16264], N: [.16264, .98672], X(u, v) { return [this.c[0] + this.T[0] * u + this.N[0] * v, this.c[1] + this.T[1] * u + this.N[1] * v]; }, uv(x, z) { const a = x - this.c[0], b = z - this.c[1]; return [a * this.T[0] + b * this.T[1], a * this.N[0] + b * this.N[1]]; }, isle: [30.1, 21.6, 6.7], cu: 32, y: 0 };
/** the substation: one almost level gravel yard, cut into the slope on the west and banked up on the east */
export const SUB = { P: [[-50, 842], [46, 842], [46, 908], [-24, 908], [-50, 876]], y: (x, z) => 49.45 - .008 * (x + 2) - .004 * (z - 875) };

export function grounds() {
  const { H, nx, nz, g } = W, L = W.land, sx = L.w / (W.x1 - W.x0), sz = L.h / (W.z1 - W.z0);
  const node = (x0, z0, x1, z1, f) => { for (let j = Math.max(0, Math.floor((z0 - W.z0) / g)); j <= Math.min(nz - 1, Math.ceil((z1 - W.z0) / g)); j++) for (let i = Math.max(0, Math.floor((x0 - W.x0) / g)); i <= Math.min(nx - 1, Math.ceil((x1 - W.x0) / g)); i++) f(W.x0 + i * g, W.z0 + j * g, j * nx + i); };
  const cover = (x0, z0, x1, z1, f) => { for (let j = Math.floor((z0 - W.z0) * sz); j <= (z1 - W.z0) * sz; j++) for (let i = Math.floor((x0 - W.x0) * sx); i <= (x1 - W.x0) * sx; i++) { if (i < 0 || j < 0 || i >= L.w || j >= L.h) continue; const c = f((i + .5) / sx + W.x0, (j + .5) / sz + W.z0); if (c) { const k = (j * L.w + i) * 4; L.d[k] = c[0]; L.d[k + 1] = c[1]; L.d[k + 2] = c[2]; } } };
  W.apr0 = (x, z, m) => { for (const a of W.aprons) { const dx = a[2] - a[0], dz = a[3] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < a[4] + m) return true; } return false; };
  const house = (x, z, m) => { for (const b of W.cellOf(W.bg, x, z)) if (polyD(b.p, x, z) < m) return true; return false; }, A = W.aprons = [], add = (F, pts, hw) => { for (let i = 1; i < pts.length; i++) A.push([...F.X(...pts[i - 1]), ...F.X(...pts[i]), hw]); };
  // Access from the existing service lane between the long sides of
  // blocks 1 and 2. Surface only: no through traffic or new route IDs.
  if(W.b[217].n==='황지연립주택' && W.b[391].n===W.b[217].n)
    A.push([-170.4,-1410.85,-165.65,-1359.1,2.85]);
  // ------------------------------------------------------------- 태백역: asphalt right up to the station kerb, round the island, and a strip for cars on the west
  add(STN, [[-15, 17.6], [6, 17.4], [17, 16.2]], 3.4); add(STN, [[-13, 32], [-6, 33.5], [2, 30.6], [12, 27], [22, 23]], 4.2); add(STN, [[-15, 36], [-8, 38.6]], 4); add(STN, [[31, 11], [46, 11]], 5.4); add(STN, [[30, 13], [31, 21]], 3.4);
  cover(-90, -1300, 10, -1240, (x, z) => { const a = x - STN.c[0], b = z - STN.c[1], u = a * STN.T[0] + b * STN.T[1], v = a * STN.N[0] + b * STN.N[1]; return u > -26 && u < 54 && v > 3 && v < 30 && !(u > 22 && v < 5) ? [0, 0, 255] : null; });
  { const c = STN.X(38.5, 11.2); W.parking.push([c[0], c[1], 17, 9.6, Math.atan2(STN.T[1], STN.T[0])]); }
  // ------------------------------------------------------------- 태백시청: the drive under the porch is level with the door, the court falls gently to the south
  { const F = HALL, b = W.b[6066], y0 = b.y - .16; F.y = b.y; const c = F.X(43, 20), yT = v => y0 - Math.max(0, v - 13) * .068;
    node(c[0] - 62, c[1] - 42, c[0] + 62, c[1] + 42, (x, z, k) => { const [u, v] = F.uv(x, z), o = Math.hypot(Math.max(0, 6 - u, u - 74), Math.max(0, .5 - v, v - 38)); if (o > 11 || v < -.6 || house(x, z, .2)) return; const m = (1 - S(0, 11, o)) * (1 - S(66, 84, u)); H[k] = lerp(H[k], yT(clamp(v, 0, 38)), m); });
    add(F, [[14, 9], [20, 9.5], [42, 10.5], [60, 12], [80, 14]], 5.2); add(F, [[17, 14], [20, 27], [30, 32.4], [44, 27]], 4.6); add(F, [[42, 16], [58, 21], [84, 20]], 6.4); add(F, [[44, 28], [80, 27]], 7); add(F, [[36, 41], [92, 38]], 9); add(F, [[37, 55], [70, 53]], 8);
    cover(c[0] - 50, c[1] - 32, c[0] + 60, c[1] + 32, (x, z) => { const [u, v] = F.uv(x, z); return u > 10 && u < 88 && v > 0 && v < 34 - S(30, 12, u) * 14 ? [0, 0, 255] : u > -8 && u < 26 && v > 5 && v < 40 ? [0, 235, 0] : null; }); }
  // ------------------------------------------------------------- 태백국민체육센터: car park between the street and the entrance, joined to the one on the south
  A.push([36, 207, 36, 217, 5.6], [34.2, 219, 36.6, 238, 7.2], [38, 239, 45, 248, 6]); cover(22, 198, 50, 254, (x, z) => W.apr0(x, z, 1.2) && roadD(x, z) > 2.6 ? [0, 0, 255] : null);
  // ------------------------------------------------------------- 연화정: a glade round it, and the trees kept down towards the town so that there is a view
  { const p = W.poi.find(q => q[0] === 'pavilion'); if (p) cover(p[2] - 62, p[3] - 40, p[2] + 14, p[3] + 40, (x, z) => { const dx = x - p[2], dz = z - p[3], r = Math.hypot(dx, dz); return r < 8.5 || r < 60 && dx < 0 && Math.abs(dz) < 3 - dx * .42 ? [0, 235, 0] : null; }); }
  // ------------------------------------------------------------- 태백변전소
  { const P = SUB.P; node(-64, 828, 62, 922, (x, z, k) => { const d = polyD(P, x, z); if (d > 10) return; H[k] = lerp(H[k], SUB.y(clamp(x, -50, 46), clamp(z, 842, 908)), (1 - S(1.4, 10, d)) * S(.4, 3.4, roadD(x, z))); }); cover(-68, 824, 64, 926, (x, z) => { const d = polyD(P, x, z); return d < .6 ? [0, 0, 255] : d < 15 && roadD(x, z) > .7 && !house(x, z, 2) && !(x < -48 && z > 857 && z < 867) ? [0, 235, 0] : null; }); }
  // ------------------------------------------------------------- 고용노동부 태백지청: the slope between the office and Munhwa-ro becomes a paved court held by a wall on the east
  { const yT = (x, z) => lerp(34.86, lerp(33.72, 32.98, clamp((x - 615.5) / 15.5)), S(-497, -477, z) * .5 + clamp((z + 497) / 20) * .5); node(608, -506, 640, -472, (x, z, k) => { const o = Math.hypot(Math.max(0, 614.6 - x, (x - 631) * 1.6), Math.max(0, -500.6 - z, z + 477)); if (o > 4 || house(x, z, .2)) return; H[k] = lerp(H[k], yT(clamp(x, 615.5, 631), clamp(z, -500, -477)), (1 - S(.3, 4, o)) * S(-.2, 1.8, roadD(x, z))); });
    A.push([623, -473.6, 623, -482, 3.1], [619.9, -492.2, 626.1, -492.2, 4.3], [619.9, -485.4, 626.1, -485.4, 4.3]); cover(614, -502, 633, -475, (x, z) => x > 615 && x < 631.6 && z > -500.6 && z < -476 && !house(x, z, 0) ? [0, 0, 255] : null); }
  const bb = A.map(a => [Math.min(a[0], a[2]) - a[4] - 1, Math.min(a[1], a[3]) - a[4] - 1, Math.max(a[0], a[2]) + a[4] + 1, Math.max(a[1], a[3]) + a[4] + 1]), all = [Math.min(...bb.map(b => b[0])), Math.min(...bb.map(b => b[1])), Math.max(...bb.map(b => b[2])), Math.max(...bb.map(b => b[3]))];
  /** is this point on asphalt that belongs to a forecourt rather than to a street? */
  W.apr = (x, z, m = 0) => { if (x < all[0] || z < all[1] || x > all[2] || z > all[3]) return false; for (let i = 0; i < A.length; i++) { const b = bb[i]; if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) continue; const a = A[i], dx = a[2] - a[0], dz = a[3] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < a[4] - m) return true; } return false; };
}
