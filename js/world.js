import {correctBends,tangentField} from './bends.js';
import {localStreets,streetUses} from './localStreets.js';
// world.js — loads the Taebaek data set and answers spatial questions about it
import { correctStreets, correctBuildings } from './mapCorrections.js';
import { THREE, sstep, clamp, lerp, G, hash2 } from './core.js';
export const W = {};
import { level, underpass, easeLanes, iron, planFlights } from './survey.js';
import { grounds } from './grounds.js';
import { layLots } from './lots.js';
const Y0 = 650; // metres above sea level that map to y = 0
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r; };
async function bitmapPixels(url) {
  const b = await (await get(url)).blob(); let bm; try { bm = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { bm = await createImageBitmap(b); }
  const c=document.createElement('canvas');
  try {
    c.width=bm.width; c.height=bm.height;
    const x=c.getContext('2d',{willReadFrequently:true});
    x.drawImage(bm,0,0);
    return { w:bm.width, h:bm.height, d:x.getImageData(0,0,bm.width,bm.height).data };
  } finally {
    bm.close?.();
    c.width=c.height=1;
  }
}
export async function loadWorld(progress, yieldFrame) {
  let stamp=performance.now();
  const pause=yieldFrame && (async value=>{
    if (value) progress(value);
    await yieldFrame();
    stamp=performance.now();
  });
  if (pause) pause.due=()=>performance.now()-stamp>40;
  const files = ['data/world.json', 'data/models.json']; let n = 0; const tick = r => (progress(++n / (pause ? 18 : 6)), r);
  const [w, models, hp, lp, fp, vp, cars, models3, carlod, lots] = await Promise.all([get(files[0]).then(r => r.json()).then(tick), get(files[1]).then(r => r.json()).then(tick), bitmapPixels('data/height.png').then(tick), bitmapPixels('data/land.png').then(tick), bitmapPixels('data/far.png').then(tick), bitmapPixels('data/veg.png').then(tick), get('data/cars.json').then(r => r.json()), get('data/places.json').then(r => r.json()), get('data/carlod.json').then(r => r.json()).catch(() => null), get('data/lots.json').then(r => r.json()).catch(() => null)]); W.lots = lots;
  Object.assign(W, w, { models, cars, models3, carlod }); W.trails = w.trails.map(p => ({ p })); const M = w.meta; W.Y0 = Y0;
  const n0 = M.nx, m0 = M.nz, H0 = new Float32Array(n0 * m0); for (let i = 0; i < H0.length; i++) H0[i] = (hp.d[i * 4] * 256 + hp.d[i * 4 + 1]) / 64 + M.hmin - Y0;
  // the survey grid is 4 m; halve it so that house plots, terraces and road shoulders can be shaped
  const nx = n0 * 2 - 1, nz = m0 * 2 - 1, H = new Float32Array(nx * nz), c4 = (a, b, c, d) => (9 * (b + c) - a - d) / 16; for (let j = 0; j < m0; j++) for (let i = 0; i < n0; i++) { const k = j * n0 + i; H[j * 2 * nx + i * 2] = H0[k]; if (i < n0 - 1) H[j * 2 * nx + i * 2 + 1] = c4(H0[i ? k - 1 : k], H0[k], H0[k + 1], H0[i < n0 - 2 ? k + 2 : k + 1]); } for (let j = 0; j < m0 - 1; j++) for (let i = 0; i < nx; i++) { const k = j * 2 * nx + i, d = nx * 2; H[k + nx] = c4(H[j ? k - d : k], H[k], H[k + d], H[j < m0 - 2 ? k + 2 * d : k + d]); }
  W.H = H; W.nx = nx; W.nz = nz; W.g = M.G / 2; W.x0 = M.X0; W.z0 = M.Z0; W.x1 = M.X0 + (n0 - 1) * M.G; W.z1 = M.Z0 + (m0 - 1) * M.G;
  G.uWorld.value.set(W.x0, W.z0, W.x1 - W.x0, W.z1 - W.z0);
  { const t = new THREE.DataTexture(new Uint8Array(vp.d.buffer, vp.d.byteOffset, vp.d.byteLength), vp.w, vp.h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; G.uVeg.value = t; W.veg = vp; }
  W.land = lp; const F = new Float32Array(fp.w * fp.h); for (let i = 0; i < F.length; i++) F[i] = (fp.d[i * 4] * 256 + fp.d[i * 4 + 1]) / 32 - Y0; W.far = { w: fp.w, h: fp.h, d: F };
  correctStreets(W); localStreets(W); correctBends(W);
  correctBuildings(W, heightAt);
  // ---- roads: segments in a hash grid
  W.roads.forEach(prepareRoad);
  W.inc = W.nodes.map(() => []); W.roads.forEach(r => { W.inc[r.a].push([r, 1]); W.inc[r.b].push([r, -1]); }); W.over = W.roads.filter(r => r.dk); W.roads = W.roads.filter(r => !r.dk); W.roads.forEach((r, i) => { r.i = i; }); W.over.forEach((r, i) => { r.i = 9000 + i; }); for (const r of W.over) { r.ta = r.tb = 0; r.walk = 0; }
  streetUses(W.roads);
  const C = 24; W.rg = new Map(); const push = (m, x, z, v) => { const k = x + z * 4096; let a = m.get(k); if (!a) m.set(k, a = []); a.push(v); };
  const rast = (m, s, pad) => { const x0 = Math.floor((Math.min(s[0], s[2]) - pad - W.x0) / C), x1 = Math.floor((Math.max(s[0], s[2]) + pad - W.x0) / C), z0 = Math.floor((Math.min(s[1], s[3]) - pad - W.z0) / C), z1 = Math.floor((Math.max(s[1], s[3]) + pad - W.z0) / C); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) push(m, x, z, s); };
  for (const r of W.roads) for (let k = 1; k < r.p.length; k++) rast(W.rg, [...r.p[k - 1], ...r.p[k], r.w, r, k - 1], 12);
  W.vg = new Map(); W.rivers.forEach(v => { for (let k = 1; k < v.p.length; k++) rast(W.vg, [...v.p[k - 1], ...v.p[k], v.hw, v, k - 1], 14); });
  W.tg = new Map(); const R = W.rail.map(p => [p[0], p[1], p[2] - Y0]); W.rail = R; W.railS = [0]; for (let k = 1; k < R.length; k++) { W.railS.push(W.railS[k - 1] + Math.hypot(R[k][0] - R[k - 1][0], R[k][1] - R[k - 1][1])); rast(W.tg, [R[k - 1][0], R[k - 1][1], R[k][0], R[k][1], 5, k - 1], 16); } W.railLen = W.railS[W.railS.length - 1];
  // ---- buildings: collision + density
  W.bg = new Map(); W.b.forEach((b, i) => { b.i = i; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, cx = 0, cz = 0; for (const [x, z] of b.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cx += x; cz += z; } b.cx = cx / b.p.length; b.cz = cz / b.p.length; b.bb = [x0, z0, x1, z1]; b.y0 -= Y0; b.y1 -= Y0; b.lo = b.y0; b.y = lerp(b.y0, b.y1, .55); // finished floor level
    const a = b.p.reduce((s, p, k) => { const q = b.p[(k + 1) % b.p.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0); if (a > 0) b.p.reverse(); // outward normals when walking the ring
    if (b.retired) return;
    for (let x = Math.floor((x0 - 2 - W.x0) / C); x <= Math.floor((x1 + 2 - W.x0) / C); x++) for (let z = Math.floor((z0 - 2 - W.z0) / C); z <= Math.floor((z1 + 2 - W.z0) / C); z++) push(W.bg, x, z, b); });
  W.solids = new Map(); // round obstacles: trees, poles
  W.addSolid = (x, z, r, h, kind) => { const o = { x, z, r, h, kind }; push(W.solids, Math.floor((x - W.x0) / C), Math.floor((z - W.z0) / C), o); return o; };
  W.cellOf = (m, x, z) => m.get(Math.floor((x - W.x0) / C) + Math.floor((z - W.z0) / C) * 4096) || EMPTY;
  W.near = (m, x, z, f) => { const i = Math.floor((x - W.x0) / C), j = Math.floor((z - W.z0) / C); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = m.get(i + a + (j + b) * 4096); if (c) for (const o of c) f(o); } };
  if (pause) await pause(.4);
  summits(); await level(pause); underpass(); streamPark();
  if (pause) await pause(.52);
  await terrace(pause);
  if (pause) await pause(.85);
  repairCrossfalls();
  // ---- smoothed river levels
  for (const v of W.rivers) {
    const L = v.p, s = [0]; for (let k = 1; k < L.length; k++) s.push(s[k - 1] + Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1])); v.s = s; v.len = s[s.length - 1]; const n = Math.max(2, Math.ceil(v.len / 5)); v.q = [];
    let k = 1; for (let i = 0; i <= n; i++) { const d = i / n * v.len; while (k < L.length - 1 && s[k] < d) k++; const t = (d - s[k - 1]) / (s[k] - s[k - 1] || 1); v.q.push([lerp(L[k - 1][0], L[k][0], t), lerp(L[k - 1][1], L[k][1], t)]); }
    v.t = v.q.map((p, i) => { const a = v.q[Math.max(0, i - 1)], b = v.q[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
    let lv = v.q.map((p, i) => { const [tx, tz] = v.t[i], w = v.hw + 1.5; return Math.min(heightAt(p[0] - tz * w, p[1] + tx * w), heightAt(p[0] + tz * w, p[1] - tx * w), heightAt(p[0], p[1])); });
    for (let it = 0; it < 14; it++) lv = lv.map((y, i) => (lv[Math.max(0, i - 1)] + y * 2 + lv[Math.min(n, i + 1)]) / 4);
    if (lv[0] < lv[n]) { v.rev = true; } if (!v.rev) for (let i = 1; i <= n; i++) lv[i] = Math.min(lv[i], lv[i - 1] - .002); else for (let i = n - 1; i >= 0; i--) lv[i] = Math.min(lv[i], lv[i + 1] - .002);
    const drop = v.brook ? .72 : v.hw > 5 ? 3.1 : v.hw > 3.5 ? 2.5 : 1.7; v.wl = lv.map(y => y - drop); v.drop = drop; if (v.hw > 3.5) { const o = v.wl.slice(); for (let i = 0; i <= n; i++) { let b = i; if (!v.rev) { while (b < n && b % 9 !== 4) b++; } else while (b > 0 && b % 9 !== 4) b--; v.wl[i] = Math.max(o[b], o[i] - .75) + .001 * Math.abs(b - i); } }
  }
  carveFall(); templePad(); iron(); gradeJunctions(); grounds(); if (pause) await pause(.93); await yards(pause); easeBanks(); W.polyAt = polyAt; layLots(); planFlights(); if (pause) progress(1); return W;
}
const EMPTY = [];
/** Terrain height; interpolates the same two triangles per cell that the mesh draws. */
export function heightAt(x, z) {
  let u = (x - W.x0) / W.g, v = (z - W.z0) / W.g; u = clamp(u, 0, W.nx - 1.001); v = clamp(v, 0, W.nz - 1.001); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W.nx + i, H = W.H, h00 = H[k], h10 = H[k + 1], h01 = H[k + W.nx], h11 = H[k + W.nx + 1];
  return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}
export function farHeight(x, z) { // coarse DEM for the horizon (z11 terrarium tiles 1757..1758 / 795..796)
  const M = W.meta, f = 64, gx = (M.gx + M.W / 2 + x / M.sc) / f - 1757 * 256 - .5, gy = (M.gy + M.H / 2 + z / M.sc) / f - 795 * 256 - .5, F = W.far, u = clamp(gx, 0, F.w - 1.01), v = clamp(gy, 0, F.h - 1.01), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * F.w + i, d = F.d;
  return lerp(lerp(d[k], d[k + 1], a), lerp(d[k + F.w], d[k + F.w + 1], a), b);
}
export const inside = (x, z, m = 0) => x > W.x0 + m && x < W.x1 - m && z > W.z0 + m && z < W.z1 - m;
export function segD(s, x, z) { const dx = s[2] - s[0], dz = s[3] - s[1]; let t = ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; s.t = t; const a = x - s[0] - dx * t, b = z - s[1] - dz * t; return Math.sqrt(a * a + b * b); }
/** signed distance to the nearest road edge, with the segment in .seg */
// A wall attachment must clear the road along its entire width. Distance to
// the road can drop by at most the distance travelled along the wall.
// Subdivide only spans that might set the limit, including at bends and ends.
export function roadRoom(x, z, nx, nz, half, depth, margin = .05) {
  let limit = depth;
  function inspect(offset, radius) {
    const d = roadD(x + nz * offset, z - nx * offset) - margin;
    if (d - radius >= limit) return;
    if (d <= 0 || radius <= .035) {
      limit = Math.max(0, d - radius);
      return;
    }
    limit = Math.min(limit, d);
    const r = radius * .5;
    inspect(offset - r, r);
    if (limit > 0) inspect(offset + r, r);
  }
  inspect(0, half);
  return limit;
}
export function roadD(x, z, skip, majOnly) { let b = 99; roadD.seg = null; for (const s of W.cellOf(W.rg, x, z)) { if (s[5] === skip || majOnly && !s[5].maj) continue; const px=s[0], pz=s[1], ex=s[2], ez=s[3], w=s[4], limit=b+w+1e-8;
    if ((px-x>limit && ex-x>limit) || (x-px>limit && x-ex>limit) ||
        (pz-z>limit && ez-z>limit) || (z-pz>limit && z-ez>limit)) continue;
    const dx=ex-px, dz=ez-pz, vx=x-px, vz=z-pz;
    const u=(vx*dx+vz*dz)/(dx*dx+dz*dz || 1), t=u<0?0:u>1?1:u;
    const ax=vx-dx*t, az=vz-dz*t, d=Math.sqrt(ax*ax+az*az)-w;
    if (d<b) { b=d; roadD.seg=s; roadD.t=s.t=t; } } return b; }
export function riverD(x, z) { let b = 99; riverD.seg = null; for (const s of W.cellOf(W.vg, x, z)) { const d = segD(s, x, z) - s[4]; if (d < b) { b = d; riverD.seg = s; riverD.t = s.t; } } return b; }
export function riverLevel(v, k, t) { const d = v.s[k] + (v.s[k + 1] - v.s[k]) * t, n = v.wl.length - 1, u = clamp(d / v.len * n, 0, n - .001), i = u | 0; return lerp(v.wl[i], v.wl[i + 1], u - i); }
export function railD(x, z) { let b = 99; railD.seg = null; for (const s of W.cellOf(W.tg, x, z)) { const d = segD(s, x, z); if (d < b) { b = d; railD.seg = s; railD.y = lerp(W.rail[s[5]][2], W.rail[s[5] + 1][2], s.t); railD.t = s.t; } } return b; }
export function pondD(x, z) { let b = 99; for (const p of W.ponds) { const c = p.c || (p.c = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]); if (Math.hypot(x - c[0], z - c[1]) > 40) continue; const d = polyD(p, x, z); if (d < b) b = d; } return b; }
export function polyD(P, x, z) { let d = 1e9, inn = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j], ex = b[0] - a[0], ez = b[1] - a[1], wx = x - a[0], wz = z - a[1]; let t = (wx * ex + wz * ez) / (ex * ex + ez * ez || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = wx - ex * t, qz = wz - ez * t, q = qx * qx + qz * qz; if (q < d) d = q; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inn = !inn; } return inn ? -Math.sqrt(d) : Math.sqrt(d); }
/** satellite reading of the ground: 0 dark evergreen .. 1 bright broadleaf */
export function vegAt(x, z) { const L = W.veg, u = clamp((x - W.x0) / (W.x1 - W.x0) * L.w - .5, 0, L.w - 1.01), v = clamp((z - W.z0) / (W.z1 - W.z0) * L.h - .5, 0, L.h - 1.01), i = u | 0, j = v | 0, a = u - i, b = v - j, at = (p, q) => L.d[(q * L.w + p) * 4] / 255; return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); }
export function landAt(x, z) { const L = W.land, i = clamp((x - W.x0) / (W.x1 - W.x0) * L.w | 0, 0, L.w - 1), j = clamp((z - W.z0) / (W.z1 - W.z0) * L.h | 0, 0, L.h - 1), k = (j * L.w + i) * 4; return [L.d[k] / 255, L.d[k + 1] / 255, L.d[k + 2] / 255]; }
export const SIDE_H = .14;
/** too steep for wheels: there are steps here, or nothing is left standing on it */
export const steep = (r, d) => { const a = polyAt(r, clamp(d - 2, 0, r.len)), b = polyAt(r, clamp(d + 2, 0, r.len)); return Math.abs(heightAt(a[0], a[1]) - heightAt(b[0], b[1])) > .19 * Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])); };
/** what a foot or a tyre stands on. y = current height, so decks and what is under them stay distinct */
/** walkable slabs near a point, from a grid rebuilt whenever one is added */
export function platformsIn(x,z,X,Z) {
  const result = new Set();
  for (let i=Math.floor(x/12); i<=Math.floor(X/12); i++)
    for (let j=Math.floor(z/12); j<=Math.floor(Z/12); j++)
      for (const p of platsAt(12*i,12*j)) result.add(p);
  return result;
}
let pg = null, pgN = -1, pgSource; const platsAt = (x, z) => { const L = W.platforms; if (!L) return EMPTY; if (L !== pgSource || L.length !== pgN) { pgSource=L; pg = new Map(); pgN = L.length; for (const p of L) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of p.p) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } for (let i = Math.floor((a - .1) / 12); i <= Math.floor((b + .1) / 12); i++) for (let j = Math.floor((c - .1) / 12); j <= Math.floor((d + .1) / 12); j++) { const k = i * 4096 + j; (pg.get(k) || pg.set(k, []).get(k)).push(p); } } } return pg.get(Math.floor(x / 12) * 4096 + Math.floor(z / 12)) || EMPTY; };
export function groundAt(x, z, y = 1e4) {
  let h = heightAt(x, z); const rd = roadD(x, z);
  if (rd > 0) { const v = riverD(x, z); if (v < 0 && !(rd < (roadD.seg?.[5].walk || 0))) { const s = riverD.seg, e = riverLevel(s[5], s[6], riverD.t) - .35; h = Math.min(h, e); } else { const p = pondD(x, z); if (p < 0) h -= Math.min(1.3, .25 - p * .35); else if (rd < (roadD.seg?.[5].walk || 0) && !(W.apr && W.apr(x, z)) && roadD(x, z, null) > .05) { const m = roadD(x, z, null, true); if (m < (roadD.seg?.[5].walk || 0)) { const S = roadD.seg, r = S[5]; let k = 1; if (r.drops && m < 1.3 && W.kerbF) { const d = lerp(r.s[S[6]], r.s[S[6] + 1], roadD.t), sd = (S[2] - S[0]) * (z - S[1]) - (S[3] - S[1]) * (x - S[0]) > 0 ? 1 : -1; k = lerp(.13, 1, Math.max(W.kerbF(r, d, sd), clamp((m - .16) / 1.14))); } h += SIDE_H * k; } } } }
  const r = railD(x, z); if (r < 5.4 && y > railD.y - 1.3) h = Math.max(h, railD.y);
  if (rd <= 0 && W.bumpAt) h += W.bumpAt(x, z);
  for (const p of platsAt(x, z)) { const py = p.f ? p.f(x, z) : p.y; if (y > py - 1.1 && !(p.hi && y > 9e3) && polyD(p.p, x, z) < (p.hi ? .03 : 0)) h = Math.max(h, py); }
  return h;
}
export function prepareRoad(r,i) { r.i = i; const p = r.p, P = []; for (let k = 0; k < p.length; k += 2) P.push([p[k], p[k + 1]]); for (let q = 0; q < 2; q++) { // ease the corners of the surveyed centre line
      if (P.length < 3) break; const O = [P[0]]; for (let k = 1; k < P.length - 1; k++) { const A = P[k - 1], B = P[k], C = P[k + 1], l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]), t1 = Math.min(.3, 5 / (l1 || 1)), t2 = Math.min(.3, 5 / (l2 || 1)); O.push([lerp(B[0], A[0], t1), lerp(B[1], A[1], t1)], [lerp(B[0], C[0], t2), lerp(B[1], C[1], t2)]); } O.push(P[P.length - 1]); P.length = 0; P.push(...O); }
    r.p = P; r.s = [0]; for (let k = 1; k < P.length; k++) r.s.push(r.s[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); r.len = r.s[r.s.length - 1]; if(P.length>2 && !r.dk) r.dirs=tangentField(r); r.maj = 'tpm'.includes(r.c); r.lanes = r.c === 't' || r.c === 'p' ? 2 : 1; r.walk = r.maj ? r.walkWidth ?? 2.5 : 0; }
export function polyAt(r,d) {
  const s=r.s;
  let k=1;
  while(k<s.length-1 && s[k]<d) k++;
  const a=r.p[k-1], b=r.p[k], L=s[k]-s[k-1]||1, t=clamp((d-s[k-1])/L);
  const x=lerp(a[0],b[0],t), z=lerp(a[1],b[1],t), T=r.dirs;
  if(T) {
    const i=2*k, dx=lerp(T[i-2],T[i],t), dz=lerp(T[i-1],T[i+1],t);
    const len=Math.sqrt(dx*dx+dz*dz);
    if(len>.001) return [x,z,dx/len,dz/len];
  }
  return [x,z,(b[0]-a[0])/L,(b[1]-a[1])/L];
}

/** Every house stands on its own levelled plot. The floor follows the street it opens on, the cut and fill run out within a few metres,
 *  and roads, rivers and the railway keep their surveyed height. */
// Isolate the solver from the large grading routine so its inner loop
// stays monomorphic. Alternating sweep order is part of the height data.
function sweep(H, nx, cells, it, w) {
  const step=it&1 ? -1 : 1;
  for(let i=it&1 ? cells.length-1 : 0, count=cells.length; count>0; count--,i+=step) {
    const k=cells[i], a=(H[k-1]+H[k+1]+H[k-nx]+H[k+nx])/4;
    H[k]=w===0 ? a : H[k]+(a-H[k])*w;
  }
}
async function terrace(pause) {
  const S = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); }, N = W.H.length, num = new Float32Array(N), den = new Float32Array(N), mx = new Float32Array(N), G2 = W.g;
  for (const b of W.b) { if (pause && !(b.i&63) && pause.due()) await pause(); if (b.retired) continue; const P = b.p, n = P.length, h = [heightAt(b.cx, b.cz)]; let rd = 99, rh = 0; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(L / 3)); for (let k = 0; k < m; k++) { const x = lerp(p[0], q[0], k / m), z = lerp(p[1], q[1], k / m); h.push(heightAt(x, z)); if (L > 2) { const d = roadD(x, z); if (d < rd) { rd = d; const s = roadD.seg; if (s) { const t = segD(s, x, z) && s.t, a = lerp(s[0], s[2], t), c = lerp(s[1], s[3], t); rh = heightAt(lerp(x, a, .3), lerp(z, c, .3)); } } } } }
    h.sort((a, c) => a - c); const lo = h[0], hi = h[h.length - 1], md = h[h.length >> 1], span = hi - lo, lim = b.t === 2 ? 2.6 : b.t === 3 || b.t === 4 ? .8 : 1.5; b.pad = rd < 9 ? lerp(md, clamp(rh + .06, md - lim, md + lim), S(9, 5.5, rd)) : md; b.span = span; if (b.s === 'station') { /* the station stands at the level of its square, with the platforms a storey-foot above behind it */ const f = b.p.map((p, i) => { const q = b.p[(i + 1) % b.p.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [heightAt((p[0] + q[0]) / 2 + (q[1] - p[1]) / L * -4, (p[1] + q[1]) / 2 + (q[0] - p[0]) / L * 4), L]; }).filter(e => e[1] > 6).sort((u, v) => u[0] - v[0]); b.pad = f[Math.min(1, f.length - 1)][0] + .12; b.lvl = 1; } }
  for (const b of W.b) { if (pause && !(b.i&63) && pause.due()) await pause(); if (b.retired) continue; const R = 2.9 + Math.min(2.3, b.span * .4), x0 = Math.max(0, Math.floor((b.bb[0] - R - W.x0) / G2)), x1 = Math.min(W.nx - 1, Math.ceil((b.bb[2] + R - W.x0) / G2)), z0 = Math.max(0, Math.floor((b.bb[1] - R - W.z0) / G2)), z1 = Math.min(W.nz - 1, Math.ceil((b.bb[3] + R - W.z0) / G2));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = polyD(b.p, W.x0 + i * G2, W.z0 + j * G2); if (d > R) continue; const w = 1 - S(1.3, R, d), k = j * W.nx + i, ww = (d < 0 ? 400 : 1 / (d * d * d + .02)) * w; num[k] += ww * b.pad; den[k] += ww; if (w > mx[k]) mx[k] = w; } }
  // Reuse each consumed numerator for the original height, and mx for
  // both road clearance tests. All foundation samples have d<.3 and positive weight.
  if (pause) await pause(.60);
  for (let j = 0; j < W.nz; j++) { if (pause && !(j&31) && pause.due()) await pause(); for (let i = 0; i < W.nx; i++) { const k = j * W.nx + i; if (!(den[k] > 0)) continue; const x = W.x0 + i * G2, z = W.z0 + j * G2, dh = S(.45, 1.3, Math.abs(num[k] / den[k] - W.H[k])) * mx[k], road=roadD(x,z), keep = S(lerp(-.2, 1.7, dh), lerp(1.5, 3.3, dh), road) * S(.8, 3, riverD(x, z)) * S(6.5, 11, railD(x, z)) * S(1, 4, pondD(x, z)); const original=W.H[k]; W.H[k] = lerp(original, num[k] / den[k], mx[k] * keep); num[k]=original; mx[k]=(road>.2 ? 1 : 0)+(road>=.4 ? 1 : 0); } }
  // paving between fixed levels (street, house floors, what grows wild) is drawn tight like a screed: no mounds, no dips
  { const nx = W.nx, nz = W.nz, L = W.land, cells = [], lane = [], fix = new Uint8Array(N); for (const b of W.b) { if (pause && !(b.i&63) && pause.due()) await pause(); if (b.retired) continue; const x0 = Math.max(1, Math.ceil((b.bb[0] - W.x0) / G2)), x1 = Math.min(nx - 2, Math.floor((b.bb[2] - W.x0) / G2)), z0 = Math.max(1, Math.ceil((b.bb[1] - W.z0) / G2)), z1 = Math.min(nz - 2, Math.floor((b.bb[3] - W.z0) / G2)); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) if (polyD(b.p, W.x0 + i * G2, W.z0 + j * G2) < .3) { const k = j * nx + i; if (den[k]>0 ? mx[k]>0 : roadD(W.x0 + i * G2, W.z0 + j * G2) > .2) { const up = b.pad - num[k]; /* a floor far above its slope stands on a plinth, not on a heap of earth */ W.H[k] = up > .7 ? b.pad - Math.min(1.9, (up - .7) * .85) : b.pad; fix[k] = 1; } } }
    const near = new Uint8Array(num.buffer,0,N); near.fill(0); for (let j = 7; j < nz - 7; j++) for (let i = 7; i < nx - 7; i++) if (den[j * nx + i] > 0) for (let q = -6; q <= 6; q += 3) for (let p = -6; p <= 6; p += 3) near[(j + q) * nx + i + p] = 1;
    for (let j = 2; j < nz - 2; j++) { if (pause && !(j&31) && pause.due()) await pause(); for (let i = 2; i < nx - 2; i++) { const k = j * nx + i; if (!(near[k] || den[k] > 0) || fix[k]) continue; const x = W.x0 + i * G2, z = W.z0 + j * G2; const la = landAt(x, z); if (la[2] < .3 && la[0] > (den[k] > 0 ? .6 : .42) || riverD(x, z) < 2.4 || railD(x, z) < 10 || pondD(x, z) < 3 || W.overD && x > 330 && x < 510 && z > -780 && z < -640) continue; if (den[k]>0 ? mx[k]<2 : roadD(x,z)<.4) { lane.push(k); continue; } cells.push(k); } }
    for (let it = 0; it < 14; it++) for (let q = 0; q < lane.length; q++) { const k = lane[it & 1 ? lane.length - 1 - q : q]; W.H[k] = lerp(W.H[k], (W.H[k - 1] + W.H[k + 1] + W.H[k - nx] + W.H[k + nx]) / 4, .5); }
    if (pause) await pause(.68);
    for(let it=0; it<70; it++) {
      sweep(W.H,nx,cells,it,it<60 ? 1.55 : 1);
      if (pause && pause.due()) await pause();
    }
    W.screed=cells.length;
    await easeLanes(fix,pause);
    for(let it=0; it<24; it++) {
      sweep(W.H,nx,cells,it,0);
      if (pause && pause.due()) await pause();
    }
    if (pause) await pause(.76);
    // car parks and school yards are graded to one plane each, with a fall for the rain and not a hump
    for (const [cx, cz, A0, B0, th] of W.parking) { if (A0 * B0 < 260) continue; const c = Math.cos(th), s = Math.sin(th), hx = A0 / 2, hz = B0 / 2, R = Math.hypot(hx, hz) + 7, M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Bv = [0, 0, 0], K = []; const sdr = (x, z) => { const u = Math.abs(x * c + z * s) - hx, v = Math.abs(-x * s + z * c) - hz; return Math.max(u, v) > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v); };
      for (let j = Math.max(2, Math.ceil((cz - R - W.z0) / G2)); j <= Math.min(nz - 3, (cz + R - W.z0) / G2); j++) for (let i = Math.max(2, Math.ceil((cx - R - W.x0) / G2)); i <= Math.min(nx - 3, (cx + R - W.x0) / G2); i++) { const x = i * G2 + W.x0 - cx, z = j * G2 + W.z0 - cz, d = sdr(x, z), k = j * nx + i; if (d > 6 || fix[k] || pondD(x + cx, z + cz) < 4 || riverD(x + cx, z + cz) < 2.5 || railD(x + cx, z + cz) < 9) continue; K.push([k, x, z, d]); if (d < 0) { const v = [x, z, 1]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) M[a][b] += v[a] * v[b]; Bv[a] += v[a] * W.H[k]; } } }
      if (M[2][2] < 24) continue; for (let a = 0; a < 3; a++) { const p = M[a][a] || 1; for (let b = a + 1; b < 3; b++) { const f = M[b][a] / p; for (let e = a; e < 3; e++) M[b][e] -= f * M[a][e]; Bv[b] -= f * Bv[a]; } } const X = [0, 0, 0]; for (let a = 2; a >= 0; a--) { let v = Bv[a]; for (let e = a + 1; e < 3; e++) v -= M[a][e] * X[e]; X[a] = v / (M[a][a] || 1); } const g = Math.hypot(X[0], X[1]); if (g > .2) continue; if (g > .065) { X[0] *= .065 / g; X[1] *= .065 / g; } for (const [k, x, z, d] of K) W.H[k] = lerp(W.H[k], X[0] * x + X[1] * z + X[2], (1 - S(-1, 6, d)) * S(.2, 3.2, roadD(x + cx, z + cz))); }
    // squares are laid to one plane
    for (const [cx, cz, R] of [[565, -856, 30], [-6, -1290, 34], [150, 185, 0]]) { if (!R) continue; const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0], K = []; for (let j = Math.ceil((cz - R - W.z0) / G2); j <= (cz + R - W.z0) / G2; j++) for (let i = Math.ceil((cx - R - W.x0) / G2); i <= (cx + R - W.x0) / G2; i++) { const x = i * G2 + W.x0 - cx, z = j * G2 + W.z0 - cz, d = Math.hypot(x, z), k = j * nx + i; if (d > R || pondD(x + cx, z + cz) < 4) continue; if (roadD(x + cx, z + cz) < .5 || fix[k]) { continue; } K.push([k, x, z, d]); if (d < R * .8) { const v = [x, z, 1]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += v[a] * v[b]; B[a] += v[a] * W.H[k]; } } }
      for (let a = 0; a < 3; a++) { const p = A[a][a] || 1; for (let b = a + 1; b < 3; b++) { const f = A[b][a] / p; for (let c = a; c < 3; c++) A[b][c] -= f * A[a][c]; B[b] -= f * B[a]; } } const X = [0, 0, 0]; for (let a = 2; a >= 0; a--) { let v = B[a]; for (let c = a + 1; c < 3; c++) v -= A[a][c] * X[c]; X[a] = v / (A[a][a] || 1); }
      for (const [k, x, z, d] of K) W.H[k] = lerp(W.H[k], X[0] * x + X[1] * z + X[2], (1 - S(R * .62, R, d)) * S(.4, 4, roadD(x + cx, z + cz))); } }
  // where a big building stands higher than its street the paving stays with the street and the wall shows its plinth
  { const cut = new Map(); for (const b of W.b) { if (b.retired) continue; if (b.t < 3 && b.s !== 'church') continue; const P = b.p, n = P.length; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(L)); for (let k = 0; k < m; k++) { const x = lerp(p[0], q[0], k / m), z = lerp(p[1], q[1], k / m), rd = roadD(x, z), s = roadD.seg; if (!s || rd > 4 || rd < .1) continue; const t = roadD.t, hr = heightAt(lerp(s[0], s[2], t), lerp(s[1], s[3], t)); if (heightAt(x, z) - hr < .30 + .08 * rd) continue;
          for (let j = Math.ceil((z - 2.6 - W.z0) / G2); j <= (z + 2.6 - W.z0) / G2; j++) for (let e = Math.ceil((x - 2.6 - W.x0) / G2); e <= (x + 2.6 - W.x0) / G2; e++) { const X = W.x0 + e * G2, Z = W.z0 + j * G2, d = Math.hypot(X - x, Z - z), r2 = roadD(X, Z); if (d > 2.6 || r2 < .2 || r2 > 5.2) continue; let other = false; for (const o of W.cellOf(W.bg, X, Z)) if (o !== b && polyD(o.p, X, Z) < 1) other = true; if (other) continue; const kk = j * W.nx + e, y = hr + .06 + .07 * r2, w = (1 - S(1.6, 2.6, d)) * (1 - S(3.4, 5.2, r2)); if (W.H[kk] <= y || w <= 0) continue; const v = lerp(W.H[kk], y, w); if (!cut.has(kk) || cut.get(kk) > v) cut.set(kk, v); } } } } for (const [k, v] of cut) W.H[k] = v; W.nPlinth = cut.size; }
  // the footway under 문예교 runs level along the abutment; the fill behind it had spilled through
  for (const z of [-710, -712]) { const at = x => Math.round((z - W.z0) / G2) * W.nx + Math.round((x - W.x0) / G2), a = 372, b = 386, ya = W.H[at(a)], yb = W.H[at(b)]; for (let x = a + 2; x < b; x += 2) W.H[at(x)] = Math.min(W.H[at(x)], lerp(ya, yb, (x - a) / (b - a))); }
  // Station square, 1194956416. Continue the shop pavement around the
  // corner. Blend into the descending side street before the next block.
  const shopLevel = W.b[400].pad;
  patchGround(-18,-1328,16,-1298,(x,z,h) => {
    const u = .522*(x+3.3) - .853*(z+1307.02);
    const v = .853*(x+3.3) + .522*(z+1307.02);
    const across = S(-10,-3,v)*(1-S(2,11,v));
    const along = S(-6,-1,u)*(1-S(10,17,u));
    const target = shopLevel - .09*Math.max(0,u) - .055*Math.max(0,v);
    return lerp(h, Math.max(h,target), across*along*S(0,2,roadD(x,z)));
  });
  // 서학로, 공공산후조리원. Shape the forecourt to the lower floor of the
  // new wing. The original hillside sample was from the rear of the lot.
  const care = W.b[133];
  if (care.u && care.n === '태백시 공공산후조리원') {
    const grade = heightAt(-988,931);
    patchGround(-1020,907,-958,953,(x,z,h)=>{
      const u = -.92*(x+974.35)-.391*(z-937.65);
      const v = .391*(x+974.35)-.92*(z-937.65);
      const weight = S(-5,1,u)*(1-S(24,37,u))*S(-7,-1,v)*(1-S(2,12,v));
      return lerp(h,grade-.08*Math.max(v,0),weight*S(1,4,roadD(x,z)));
    });
    care.pad = grade;
    care.lvl = true;
  }
  easeLaneGrades();
  gradeCourts();

  // The DEM sloped through a long, level building and its courts. Keep
  // the original access height at the east junction and blend uphill.
  if(W.b[4]?.campus) {
    const base=98.6, entry=heightAt(...W.nodes[607]);
    patchGround(-959,347,-769,495,(x,z,y)=>{
      const along=z-.149*(x+918);
      const mask=S(-959,-928,x)*(1-S(-790,-772,x))*S(354,375,along)*(1-S(457,486,along));
      const fall=clamp((x+837)/57);
      return lerp(y,base-(base-entry)*fall,mask);
    });
    for(const i of [4,919,2614]) W.b[i].pad=base;
    for(const P of W.pads) if(P.campus) P.y=Math.min(...P.p.map(p=>heightAt(...p)));
  }
  for (const b of W.b) { if (b.retired) continue; let lo = 1e9, hi = -1e9; const P = b.p, n = P.length; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.ceil(L / 2)); for (let k = 0; k < m; k++) { const h = heightAt(lerp(p[0], q[0], k / m), lerp(p[1], q[1], k / m)); lo = Math.min(lo, h); hi = Math.max(hi, h); } } b.y0 = b.lo = lo; b.y1 = hi; b.y = (b.lvl ? b.pad : Math.max(b.pad, hi - .42)) + .12; }
}
/** official administrative districts, from the address register of the shops on every 100 m square */
export function dongAt(x, z) { const D = W.dong; if (!D) return '황지동'; const j = clamp(Math.floor((z - W.z0) / D.g), 0, D.m.length - 1), i = clamp(Math.floor((x - W.x0) / D.g), 0, D.m[0].length - 1); return D.n[+D.m[j][i]]; }

function patchGround(x0, z0, x1, z1, sample) {
  const { H, nx, nz, g } = W;
  const left = Math.max(0, Math.ceil((x0 - W.x0) / g)), right = Math.min(nx - 1, (x1 - W.x0) / g);
  const near = Math.max(0, Math.ceil((z0 - W.z0) / g)), far = Math.min(nz - 1, (z1 - W.z0) / g);
  for (let j = near; j <= far; j++) for (let i = left; i <= right; i++) {
    const k = j * nx + i;
    H[k] = sample(W.x0 + i * g, W.z0 + j * g, H[k]);
  }
}

// Suppress isolated terrain spikes on surveyed climbs while preserving their
// measured profiles and both junction heights. Work on a frozen height profile.
function easeLaneGrades() {
  const sideStreets=[773,1231,1195,961,971,1214,914,918,1600,1184,1370,1197,764];
  for (const id of [...sideStreets,772,377,394,868,529,822,723,124]) {
    const r = W.roads[id], n = Math.ceil(r.len);
    const h = Array.from({length:n+1}, (_,i)=>heightAt(...polyAt(r,r.len*i/n)));
    const radius = Math.min(24,Math.floor(n/2));
    const grade = h.map((_,i)=>{
      let sum=0;
      for (let j=-radius;j<=radius;j++) {
        const k=i+j;
        const y=k<0 ? 2*h[0]-h[-k] : k>n ? 2*h[n]-h[2*n-k] : h[k];
        sum+=y*(radius+1-Math.abs(j));
      }
      return id===124 ? lerp(h[0],h[n],i/n) : sum/((radius+1)**2);
    });
    const xs=r.p.map(p=>p[0]), zs=r.p.map(p=>p[1]);
    patchGround(Math.min(...xs)-7,Math.min(...zs)-7,Math.max(...xs)+7,Math.max(...zs)+7,(x,z,y)=>{
      let edge=Infinity,u=0;
      for (let k=1;k<r.p.length;k++) {
        const seg=[...r.p[k-1],...r.p[k]];
        const distance=segD(seg,x,z);
        if (distance<edge) {
          edge=distance;
          u=n*lerp(r.s[k-1],r.s[k],seg.t)/r.len;
        }
      }
      const d=edge-r.w;
      if (d>=6) return y;
      // Carry the centre height across the rounded end of a lane.
      // Fade into the intersecting street outside its carriageway.
      const interior=sstep(0,3,Math.min(u,n-u));
      const j=Math.min(n-1,Math.floor(u));
      // The narrow dead end meets an existing entrance pad at both sides.
      const cap=id===124 ? 0 : sstep(2.5,.35,d);
      let blend=lerp(cap,sstep(6,1.5,d),interior);
      // Retain the crossfall of the receiving street and the height of
      // every shared junction. Only soften the slope inside the alley.
      if(sideStreets.includes(id)) blend*=sstep(.1,4,roadD(x,z,r))*sstep(0,6,Math.min(u,n-u));
      if (d>.7) for (const b of W.cellOf(W.bg,x,z))
        blend*=lerp(1,sstep(0,2,polyD(b.p,x,z)),sstep(.7,3.6,d));
      return lerp(y,lerp(grade[j],grade[j+1],u-j),blend);
    });
  }
}

// The hillside DEM goes under the garage approach at 이원예채. Interpolate
// the paved surface from the landing levels, leaving the outer bank intact.
function gradeCourts() {
  const profiles=new Map();
  for(const r of W.roads) if(r.courtGrade) {
    const [a,b,end,start=0]=r.courtGrade;
    profiles.set(r,[heightAt(...W.nodes[a])+start,heightAt(...W.nodes[b])+end]);
  }
  if(!profiles.size) return;
  const points=[...profiles.keys()].flatMap(r=>r.p);
  const x=points.map(p=>p[0]),z=points.map(p=>p[1]);
  patchGround(Math.min(...x)-9,Math.min(...z)-9,Math.max(...x)+9,Math.max(...z)+9,(x,z,h)=>{
    const d=roadD(x,z),s=roadD.seg,r=s?.[5],levels=profiles.get(r);
    if(!levels || d>=6) return h;
    const j=s[6], t=lerp(r.s[j],r.s[j+1],roadD.t)/r.len;
    let weight=sstep(6,.95,d);
    for(const b of W.cellOf(W.bg,x,z)) weight*=sstep(-1.6,0,polyD(b.p,x,z));
    return lerp(h,lerp(levels[0],levels[1],t),weight);
  });
}

// On a hillside the 2 m grid can place one wheel on a house pad and the
// other on the bank below. Correct the road ribbon after fixing the existing
// floor levels. Sample all profiles first so adjoining lanes see the same DEM.
function repairCrossfalls() {
  const profiles=[], fixed=new Set();
  for(const [x,z] of W.nodes) {
    const k=Math.floor((x-W.x0)/W.g)+W.nx*Math.floor((z-W.z0)/W.g);
    fixed.add(k); fixed.add(k+1); fixed.add(k+W.nx); fixed.add(k+W.nx+1);
  }
  for(const r of W.roads) {
    if(r.maj || r.k || r.campus || r.trail || r.len<8) continue;
    // gradeJunctions sets these two whole approaches from their tie-ins.
    if((r.a===953 && r.b===952) || (r.a===869 && r.b===868)) continue;
    const n=Math.ceil(r.len), step=r.len/n, h=[], w=r.w*.84;
    let roll=0, kink=0, rise=0;
    for(let i=0;i<=n;i++) {
      const [x,z,u,v]=polyAt(r,i*step);
      h.push(heightAt(x,z));
      if(i>2 && i<n-2) {
        const a=heightAt(x-v*w,z+u*w), b=heightAt(x+v*w,z-u*w);
        roll=Math.max(roll,Math.abs(a-b)/(2*w));
      }
      if(i>=6) {
        rise=Math.max(rise,Math.abs(h[i]-h[i-6])/(6*step));
        kink=Math.max(kink,Math.abs(h[i]-2*h[i-3]+h[i-6])/(3*step));
      }
    }
    if(roll<.085 && kink<.105 && rise<.20) continue;
    // A sustained steep climb with a stable cross section (e.g. the
    // Seohak access) already has a ramp or a staircase at each landing.
    if(roll<.07 && Math.abs(h[n]-h[0])>.20*r.len) continue;
    // Symmetric extension preserves a constant uphill grade, even at ends.
    const radius=Math.min(14,n>>1), grade=h.map((_,i)=>{
      let sum=0;
      for(let j=-radius;j<=radius;j++){
        const k=i+j;
        sum+=(radius+1-Math.abs(j))*(k<0 ? 2*h[0]-h[-k] : k>n ? 2*h[n]-h[2*n-k] : h[k]);
      }
      return sum/((radius+1)**2);
    });
    profiles.push({r,n,step,grade});
  }
  for(const {r,n,step,grade} of profiles) {
    const xs=r.p.map(p=>p[0]), zs=r.p.map(p=>p[1]), pad=r.w+4;
    patchGround(Math.min(...xs)-pad,Math.min(...zs)-pad,Math.max(...xs)+pad,Math.max(...zs)+pad,(x,z,y)=>{
      const edge=roadD(x,z), seg=roadD.seg;
      if(edge>=4 || seg?.[5]!==r ||
         fixed.has(Math.round((x-W.x0)/W.g)+W.nx*Math.round((z-W.z0)/W.g))) return y;
      const j=seg[6], d=lerp(r.s[j],r.s[j+1],seg.t);
      if(Math.min(d,r.len-d)<1 || railD(x,z)<6 || riverD(x,z)<2) return y;
      let weight=sstep(4,1.05,edge)*sstep(.05,1.3,roadD(x,z,r))*sstep(1,3,Math.min(d,r.len-d));
      if(!weight) return y;

      const t=d/step, k=Math.min(n-1,t|0);
      const target=lerp(grade[k],grade[k+1],t-k);
      // Keep foundations covered. Grid vertices just inside the outer wall
      // also support the last metre of the road when lots almost touch.
      for(const b of W.cellOf(W.bg,x,z)) {
        const gap=polyD(b.p,x,z);
        weight*=sstep(-1.9,-.6,gap);
      }
      const level=y+weight*clamp(target-y,-2.5,lerp(7,2,sstep(.9,1.65,edge)));
      if(level<y) for(const b of W.cellOf(W.bg,x,z)) {
        if(level<b.lo && polyD(b.p,x,z)<W.g*1.42) b.lo=level;
      }
      return level;
    });
  }
}

// A two-metre DEM cell can span both a driveway and its bank. Fit the
// transverse slope in the affected lanes using the same triangles as heightAt.
// Preserve junctions, bridge approaches, rivers and the original floor levels.
function easeBanks() {
  const {nx,x0,z0,g,H}=W, pinned=new Set(), base=new Map(), slices=[];
  function weights(x,z) {
    const X=(x-x0)/g,Z=(z-z0)/g,i=Math.floor(X),j=Math.floor(Z);
    const a=X-i,b=Z-j,k=j*nx+i;
    return a+b<1 ? [[k,1-a-b],[k+1,a],[k+nx,b]] :
      [[k+nx+1,a+b-1],[k+nx,1-a],[k+1,1-b]];
  }
  for(const [x,z] of W.nodes) for(const [k] of weights(x,z)) pinned.add(k);
  for(const id of [341,350,403,503,693,925,965,983,1019,1047,1069,1197,1249,1291,1390,1462]){
    const r=W.roads[id], w=r.w*.84;
    // The two pedestrian approaches (r.k) also use this ground surface.
    if(r.maj) continue;
    for(let d=3;d<=r.len-3;d+=.5){
      const [x,z,u,v]=polyAt(r,d);
      if(roadD(x,z,r)<1) continue;
      const a=weights(x-v*w,z+u*w),b=weights(x+v*w,z-u*w);
      const row=new Map(a);
      for(const [k,t] of b) row.set(k,(row.get(k)||0)-t);
      let norm=0;
      for(const [k,t] of row) {
        if(!base.has(k)){
          const X=x0+k%nx*g,Z=z0+Math.floor(k/nx)*g;
          if(railD(X,Z)<3 || riverD(X,Z)<.6 || roadD(X,Z,null,true)<-.1 ||
              W.cellOf(W.bg,X,Z).some(b=>polyD(b.p,X,Z)<-.15)) pinned.add(k);
          base.set(k,H[k]);
        }
        if(!pinned.has(k)) norm+=t*t;
      }
      if(norm>.01) slices.push({row,norm,limit:w*.14});
    }
  }
  // Project only excess roll, bounding the change even at a fixed corner.
  for(let it=0;it<8;it++) for(const {row,norm,limit} of slices){
    let rise=0;
    for(const [k,t] of row) rise+=H[k]*t;
    if(Math.abs(rise)<=limit) continue;
    const excess=(rise-clamp(rise,-limit,limit))*.65/norm;
    for(const [k,t] of row) if(!pinned.has(k)) {
      const y=base.get(k);
      H[k]=clamp(H[k]-t*excess,y-.24,y+.24);
    }
  }
  for(const [k,y] of base) if(H[k]<y){
    const x=x0+k%nx*g,z=z0+Math.floor(k/nx)*g;
    for(const b of W.cellOf(W.bg,x,z)) if(H[k]<b.lo && polyD(b.p,x,z)<g*1.42) b.lo=H[k];
  }
}


function gradeJunctions() {
  // 번영로, southbound through the two slip roads. Preserve the rise
  // between the existing tie-ins, removing the artificial ridge in between.
  const start = heightAt(212, 1082), end = heightAt(240, 1210);
  patchGround(175, 1082, 276, 1210, (x, z, h) => {
    const axis = 217.8 + (z - 1108) * .211;
    const width = Math.abs(x - axis), t = (z - 1082) / 128;
    const grade = lerp(start, end, .68 * t + .32 * sstep(0, 1, t));
    const blend = sstep(1082, 1102, z) * sstep(1210, 1183, z) * sstep(37, 10, width);
    if (!blend || railD(x, z) < 8 || riverD(x, z) < 3) return h;
    let weight = blend;
    for (const b of W.cellOf(W.bg, x, z)) weight *= sstep(1, 6, polyD(b.p, x, z));
    return lerp(h, grade, weight);
  });

  // Short straight approaches. Finish the change in height at the kerb,
  // keeping the cross street and the pads at the uphill end in place.
  for (const [tail, head, from, to] of [[953, 952, 2, 46], [869, 868, 0, 23]]) {
    const r = W.roads.find(r => r.a === tail && r.b === head);
    if (!r || r.p.length !== 2 || r.len <= to) continue;
    const [a, b] = r.p;
    const [x0, z0, tx, tz] = polyAt(r, 0);
    const y0 = heightAt(...polyAt(r, from)), y1 = heightAt(...polyAt(r, to + 2));
    patchGround(Math.min(a[0], b[0]) - 8, Math.min(a[1], b[1]) - 8,
      Math.max(a[0], b[0]) + 8, Math.max(a[1], b[1]) + 8, (x, z, h) => {
        const s = (x - x0) * tx + (z - z0) * tz;
        const width = Math.abs((x - x0) * tz - (z - z0) * tx);
        const weight = sstep(8, r.w + 1, width) * sstep(from, from + 8, s) * sstep(0, 1, roadD(x, z, r, true));
        return lerp(h, lerp(y0, y1, clamp((s - from) / (to - from))), weight);
      });
  }
}

// OSM 10252867475 and 10252867462. Keep the marker and summit together
// even where bilinear sampling of the source DEM leaves a higher shoulder.
function summits() {
  const peaks = { '학봉': [-570.97, 993.13, 756.3], '잠봉': [1591.84, 1357.10, 1099] };
  for (const p of W.poi) {
    if (p[0] !== 'peak') continue;
    const name = p[1].split(' ')[0], point = peaks[name];
    if (!point) continue;
    const [cx, cz, elevation] = point, top = elevation - Y0;
    p[1] = name + ' ' + elevation + 'm';
    p[2] = cx; p[3] = cz;
    const lift = top - heightAt(cx, cz);
    if (Math.abs(lift) > 30) continue;
    patchGround(cx - 95, cz - 95, cx + 95, cz + 95, (x, z, h) => {
      const d = Math.hypot(x - cx, z - cz);
      if (d >= 95) return h;
      const raised = h + lift * sstep(95, 0, d);
      const cap = top - .055 * (Math.sqrt(d * d + 16) - 4);
      const target = lerp(Math.min(raised, cap), cap, sstep(14, 3, d));
      return lerp(h, lerp(raised, target, sstep(88, 40, d)), sstep(3, 25, roadD(x, z)));
    });
  }
}
/** 연화폭포: a 48.9 m man-made fall on the river side of 연화산. The 30 m height model has smoothed the rock face away, so it is cut back in:
 *  a level foot by the stream, four rock steps climbing 49 m, and the hillside behind drawn up to the lip. */
export const FALL_H = 48.9, FALL_T = [13, 25.5, 37.5];
function carveFall() {
  const p = W.poi.find(q => q[0] === 'waterfall'); if (!p) return; const x = 640, z = 1105.5, a = -.2, dx = Math.cos(a), dz = Math.sin(a), nx = -dz, nz = dx, S = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); }, G = W.g, out = [], L = heightAt(614, 1110) + 1.6;
  const K = [[3, -3], [12, 9.5], [21.5, 22], [31, 34], [36, FALL_H - .5], [999, FALL_H - .3]], ramp = u => { for (let i = 1; i < K.length; i++) if (u < K[i][0]) return lerp(K[i - 1][1], K[i][1], clamp((u - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return FALL_H; };
  for (let j = 0; j < W.nz; j++) { const wz = W.z0 + j * G; if (Math.abs(wz - z) > 110) continue; for (let i = 0; i < W.nx; i++) { const wx = W.x0 + i * G; if (Math.abs(wx - x) > 110) continue; const rx = wx - x, rz = wz - z, u = rx * dx + rz * dz, s = Math.abs(rx * nx + rz * nz), k = j * W.nx + i, h = W.H[k]; if (s > 47 || u < -32 || u > 100) continue; const keep = S(2, 7, roadD(wx, wz)) * S(1, 7, riverD(wx, wz)); let y = h;
    if (u < 3) y = lerp(h, L, (1 - S(13, 30, s)) * S(-32, -20, u) * keep); else { const T = L + Math.max(0, ramp(u)), side = 1 - S(20, 46, s), back = 1 - S(36, 96, u); y = lerp(h, T, side * back * keep); if (u < 12) y = Math.min(y, lerp(h, T, side * keep)); } out.push([k, y]); } }
  for (const [k, y] of out) W.H[k] = y; W.fallAt = [x, z, a, L];
}

/** 심원사 stands on a terrace cut into the slope: level court, the hall facing downhill */
function templePad() {
  const h = (W.halls || []).slice().sort((a, b) => b[5] - a[5])[0]; if (!h) return; const x = h[0] + 1.5, z = h[1], up = a => heightAt(x + Math.sin(a) * 13, z + Math.cos(a) * 13), yaw = up(h[4]) < up(h[4] + Math.PI) ? h[4] : h[4] + Math.PI, sn = Math.sin(yaw), cs = Math.cos(yaw), y = heightAt(x + sn * 2.5, z + cs * 2.5), G = W.g, S = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); }, R = 34;
  for (let j = Math.floor((z - R - W.z0) / G); j <= (z + R - W.z0) / G; j++) for (let i = Math.floor((x - R - W.x0) / G); i <= (x + R - W.x0) / G; i++) { const X = W.x0 + i * G, Z = W.z0 + j * G, dx = X - x, dz = Z - z, u = dx * cs - dz * sn, v = dx * sn + dz * cs, o = Math.hypot(Math.max(0, Math.abs(u + .3) - 16.6), Math.max(0, -6 - v, v - 10.6)), k = j * W.nx + i; W.H[k] = lerp(W.H[k], y, (1 - S(0, 9, o)) * S(.5, 5, roadD(X, Z))); }
  W.temple = { x, z, yaw, y };
}

/** What fills the ground between houses in a highland town: rough grass, allotments behind netting, cars left in rows, builders' stuff.
 *  Works on every open patch of paving that is neither street, square, school yard nor a marked car park. */
/** 황지천 옛 물길: the culverted brook that was opened again as a narrow park south of Beonyeong-ro; its strip is lawn and nobody builds on it */
function streamPark() { const L = W.land, sx = L.w / (W.x1 - W.x0), sz = L.h / (W.z1 - W.z0), v = W.rivers.find(r => r.brook); if (!v) return; W.brook = v; const xs = v.p.map(p => p[0]), zs = v.p.map(p => p[1]); for (let z = Math.min(...zs) - 10; z < Math.max(...zs) + 10; z += .5 / sz) for (let x = Math.min(...xs) - 10; x < Math.max(...xs) + 10; x += .5 / sx) { let d = 99; for (let k = 1; k < v.p.length; k++) d = Math.min(d, segD([...v.p[k - 1], ...v.p[k]], x, z)); if (d > 7.2 || roadD(x, z) < .6) continue; const k = (Math.floor((z - W.z0) * sz) * L.w + Math.floor((x - W.x0) * sx)) * 4; L.d[k] = 0; L.d[k + 1] = 40; L.d[k + 2] = 0; }
  W.noYard = (x, z) => { if (x < Math.min(...xs) - 12 || x > Math.max(...xs) + 12 || z < Math.min(...zs) - 10 || z > Math.max(...zs) + 10) return false; for (let k = 1; k < v.p.length; k++) if (segD([...v.p[k - 1], ...v.p[k]], x, z) < 10) return true; return false; }; }
async function yards(pause) {
  // Nine-metre rows jitter by at most three metres. With radii <=9
  // only the last 3 rows can overlap, even at opposite jitter extremes.
  let first=0;
  const parking=W.parking.map(p=>[p[0],p[1],p[2]/2+3,p[3]/2+3,Math.cos(p[4]),Math.sin(p[4])]);
  const schools=W.poi.filter(p=>p[0]==='school');
  const L = W.land, sx = L.w / (W.x1 - W.x0), sz = L.h / (W.z1 - W.z0), out = [], keep = [[-988,927,21], [171,-1367,19], [36, 226, 24], [-66, -1282, 26], [-2, 875, 66], [118, 118, 44], [565, -856, 40], [-6, -1290, 44], [92, -1312, 52], [107, 95, 62], [150, 196, 78], [572, -923, 60], [520, -803, 26]]; W.stuff = []; W.pock = W.pock || [];
  const paint = (x, z, r, seed) => { for (let j = Math.floor((z - r - W.z0) * sz); j <= (z + r - W.z0) * sz; j++) for (let i = Math.floor((x - r - W.x0) * sx); i <= (x + r - W.x0) * sx; i++) { if (i < 0 || j < 0 || i >= L.w || j >= L.h) continue; const X = (i + .5) / sx + W.x0, Z = (j + .5) / sz + W.z0, a = Math.atan2(Z - z, X - x), q = r * (.74 + .16 * Math.sin(a * 3 + seed) + .10 * Math.sin(a * 5 + seed * 2.3)); if (Math.hypot(X - x, Z - z) > q || roadD(X, Z) < 1.0) continue; const k = (j * L.w + i) * 4; L.d[k + 1] = 255; L.d[k + 2] = 0; L.d[k] = 0; } };
  for (let z = W.z0 + 20; z < W.z1 - 20; z += 9) { if (pause && pause.due()) await pause(); for (let x = W.x0 + 20; x < W.x1 - 20; x += 9) { const X = x + (hash2(x, z) - .5) * 6, Z = z + (hash2(z, x) - .5) * 6; if (X> -933 && X< -795 && Z>390 && Z<465) continue; const l = landAt(X, Z), wild = l[2] < .5; if (l[0] > .3 || W.noYard && W.noYard(X, Z)) continue; const rd = roadD(X, Z), sg = roadD.seg; if (rd < 3 || riverD(X, Z) < 4 || railD(X, Z) < 11 || pondD(X, Z) < 12 || keep.some(k => Math.hypot(k[0] - X, k[1] - Z) < k[2])) continue; let hb = 0; { let d = 16, near = 0; W.near(W.bg, X, Z, b => { const q = polyD(b.p, X, Z); if (q < d) d = q; if (q < 14) near = 1; }); if (d < 3.2) continue; hb = d; if (!near && rd > 13) continue; }
    if (parking.some(p => { const c = p[4], s = p[5], dx = X - p[0], dz = Z - p[1]; return Math.abs(dx * c + dz * s) < p[2] && Math.abs(-dx * s + dz * c) < p[3]; })) continue; if (schools.some(p => Math.hypot(p[2] - X, p[3] - Z) < 85)) continue; const r = Math.min(hb - .8, rd - 1, 9), h = hash2(X * 3.1, Z * 1.7), yw = sg ? Math.atan2(sg[2] - sg[0], sg[3] - sg[1]) : h * 6; while(first<out.length && out[first][1]<z-19) first++;
    let blocked=false;
    for(let m=first;m<out.length;m++) {
      const o=out[m];
      if ((o[0]-X)**2+(o[1]-Z)**2<(o[2]+r*.7)**2) { blocked=true; break; }
    }
    if(blocked) continue; out.push([X, Z, r]);
    if (wild) { const q = hash2(Z * 2.3, X * 1.9); if (hb > 9 || r < 3) continue; if (q < .16) W.garden.push([X, Z, Math.min(9, r * 1.35), Math.min(5.5, r), Math.PI / 2 - yw]); else if (q < .21) W.stuff.push([['tarp', 'pallet', 'coal'][Math.floor(q * 997) % 3], X, Z, yw, r]); else if (q < .27 && rd < 6) W.pock.push([+X.toFixed(2), +Z.toFixed(2), yw]); }
    else if (h < .40 || r < 2.6) { paint(X, Z, r + .6, h * 40); if (r > 3.4 && h < .12) W.stuff.push(['weed', X, Z, yw, r]); }
    else if (h < .60 && r > 3.4) { paint(X, Z, r + .4, h * 40); W.garden.push([X, Z, Math.min(9, r * 1.35), Math.min(5.5, r * 1.0), Math.PI / 2 - yw]); }
    else if (h < .84) { const n = Math.min(4, Math.floor(r / 1.25)), c = Math.cos(yw), s = Math.sin(yw), a = yw + Math.PI / 2; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 2.55; if (hash2(i + X, Z) < .78) W.pock.push([+(X + s * u).toFixed(2), +(Z + c * u).toFixed(2), a]); } if (r > 4.6) { paint(X + c * (r - .8), Z - s * (r - .8), 2.2, h * 9); } }
    else W.stuff.push([['cont', 'pallet', 'tarp', 'pipe', 'coal'][Math.floor(hash2(Z, X) * 5)], X, Z, yw, r]); } }
  W.nyard = out.length;
}
