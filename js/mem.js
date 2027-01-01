// mem.js — keeps the world small on the graphics card: compact vertices, town-wide meshes cut into blocks, small things let go of when far away
import { THREE, G } from './core.js';
import { Skyline } from './occl.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Shadow depth is read straight from a 16-bit depth texture (700 m over 65536 steps = 1 cm, under the 8 cm bias) instead of being packed into a second, 32-bit colour map. */
export function sunMap(sun, n, r) { const s = sun.shadow; s.map && s.map.dispose(); s.mapSize.set(n, n); const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType); d.minFilter = d.magFilter = THREE.NearestFilter; s.map = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); s.map.texture.name = 'sun'; s.camera.updateProjectionMatrix(); s.needsUpdate = true; G.uShD.value = d; depthOnly(r, s.map); }
/** three insists on a colour picture beside every depth map; nobody reads it, so it goes once the framebuffer exists */
export function depthOnly(r, rt) { const gl = r.getContext(), old = r.getRenderTarget(), p = r.properties; r.setRenderTarget(rt); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) gl.deleteTexture(p.get(rt.texture).__webglTexture); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p.get(rt.texture).__webglTexture, 0); r.setRenderTarget(old); }
/** the faces of the mirror cubes are drawn one after the other and cleared each time: one depth buffer serves them all instead of twelve */
export function oneDepth(r, list) { const gl = r.getContext(), old = r.getRenderTarget(); let d = null; for (const rt of list) for (let i = 0; i < 6; i++) { r.setRenderTarget(rt, i); const D = r.properties.get(rt).__webglDepthbuffer; if (!D || !D[i]) continue; if (!d) { d = D[i]; continue; } gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.deleteRenderbuffer(D[i]); D[i] = d; } r.setRenderTarget(old); }
/** a baked picture without the depth and the multisample buffers it was drawn with */
export function slim(r, rt) { const t = rt.texture, o = new THREE.WebGLRenderTarget(rt.width, rt.height, { depthBuffer: false, type: t.type, minFilter: t.minFilter, magFilter: t.magFilter, wrapS: t.wrapS, wrapT: t.wrapT, generateMipmaps: t.generateMipmaps, anisotropy: t.anisotropy }), q = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: t } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; void main(){ gl_FragColor=texelFetch(t,ivec2(gl_FragCoord.xy),0); }' })), old = r.getRenderTarget(); r.setRenderTarget(o); q.render(r); r.setRenderTarget(old); q.material.dispose(); q.dispose(); rt.dispose(); return o; }

// ---- compact vertices
const keyOf = m => m && !Array.isArray(m) && m.customProgramCacheKey ? m.customProgramCacheKey() : '';
const H = THREE.DataUtils.toHalfFloat, FH = THREE.DataUtils.fromHalfFloat;
/** the most compact format an attribute survives: 1 bytes, 2 sixteenths of 0..1, 4 half float (or 0: leave it alone) as a set of bits */
function fits(name, a) {
  const s = a.array, n = a.itemSize; if (!(s instanceof Float32Array) || a.normalized || !a.isBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage || name === 'position' || !a.count) return 0;
  if (name === 'normal') { if (n !== 3) return 0; for (let i = 0; i < s.length; i++) if (!(Math.abs(s[i]) < 1e3)) return 0; return 8; }
  if (name === 'color') { if (n !== 3) return 0; for (let i = 0; i < s.length; i++) if (!(s[i] >= 0 && s[i] <= 1.0001)) return 0; return 16; }
  let f = (n + 3 & ~3) === n ? 5 : n === 2 ? 6 : 0; for (let i = 0; i < s.length && f; i++) { const v = s[i]; if (!(v === v)) return 0; if (f & 1 && (v !== (v | 0) || v < 0 || v > 255)) f &= ~1; if (f & 2 && (v < 0 || v > 1)) f &= ~2; if (f & 4) { const e = Math.abs(v) < 6e4 ? FH(H(v)) - v : 1; if (e > .0011 || e < -.0011) f &= ~4; } } return f;
}
function pack(name, a, f) {
  const s = a.array, n = a.itemSize, c = a.count;
  if (f & 8) { const o = new Int8Array(c * 4); for (let i = 0, j = 0; i < s.length; i += 3, j += 4) { const x = s[i], y = s[i + 1], z = s[i + 2], l = x * x + y * y + z * z, k = l > 1.008 ? 127 / Math.sqrt(l) : 127; o[j] = Math.round(x * k); o[j + 1] = Math.round(y * k); o[j + 2] = Math.round(z * k); } return new THREE.BufferAttribute(o, 4, true); }
  if (f & 16) { const o = new Uint8Array(c * 4); for (let i = 0, j = 0; i < s.length; i += 3, j += 4) { for (let k = 0; k < 3; k++) o[j + k] = Math.min(255, Math.round(Math.sqrt(s[i + k]) * 255)); o[j + 3] = 255; } return new THREE.BufferAttribute(o, 4, true); } // four parts: color_vertex squares it back (core.js)
  if (f & 1) return new THREE.BufferAttribute(Uint8Array.from(s), n);
  if (f & 2) { const o = new Uint16Array(s.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(s[i] * 65535); return new THREE.BufferAttribute(o, n, true); }
  const o = new Uint16Array(s.length); for (let i = 0; i < o.length; i++) o[i] = H(s[i]); return new THREE.Float16BufferAttribute(o, n);
}
const done = new WeakSet(), same = new WeakMap(); // geometries that share a buffer go on sharing it
const fresh = g => !done.has(g) && !g.isInstancedBufferGeometry && !(g._listeners && g._listeners.dispose && g._listeners.dispose.length);
/** Every geometry of one material gets one layout: each further layout would be another pipeline for the driver to build. Channels the shader never reads are dropped. */
function compact(list) {
  const K = new Map(), U = new Map(); for (const [g, m] of list) { if (!fresh(g)) continue; const k = keyOf(m) || m.type, u = m.userData, t = m.map || m.normalMap || m.alphaMap || m.emissiveMap || m.roughnessMap; let q = U.get(g); if (!q) U.set(g, q = { k, uv: 0, col: 0, n: 0 }); else if (q.k !== k) q.k = k < q.k ? k + '+' + q.k : q.k + '+' + k; if (t || u.uv !== 0) q.uv = 1; if (m.vertexColors || u.col !== 0) q.col = 1; }
  for (const [g, q] of U) { done.add(g); if (!g.boundingSphere) g.computeBoundingSphere(); if (!q.uv && g.attributes.uv) g.deleteAttribute('uv'); if (!q.col && g.attributes.color) g.deleteAttribute('color'); for (const n in g.attributes) { const a = g.attributes[n]; let f = same.get(a); if (f === undefined) same.set(a, f = { f: fits(n, a), b: null }); const k = q.k + '|' + n; K.set(k, K.has(k) ? K.get(k) & f.f : f.f); } const x = g.index; if (x && x.array instanceof Uint32Array && g.attributes.position.count < 65536) g.setIndex(new THREE.BufferAttribute(Uint16Array.from(x.array), 1)); }
  for (const [g, q] of U) for (const n in g.attributes) { const f = K.get(q.k + '|' + n); if (!f) continue; const a = g.attributes[n], r = same.get(a); if (!r) continue; g.setAttribute(n, r.b || (r.b = pack(n, a, f))); }
}

// ---- one mesh that spans the town becomes one per block, so that only what is in sight is kept and drawn
function split(m, cs) {
  const g = m.geometry, ix = g.index.array, P = g.attributes.position.array, nt = ix.length / 3, key = new Int32Array(nt), M = new Map(), cnt = []; for (let t = 0; t < nt; t++) { const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3, k = Math.floor((P[a] + P[b] + P[c]) / 3 / cs) * 4096 + Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / cs); let i = M.get(k); if (i === undefined) { M.set(k, i = cnt.length); cnt.push(0); } key[t] = i; cnt[i]++; } if (cnt.length < 2) return null;
  const off = [0]; for (const c of cnt) off.push(off[off.length - 1] + c); const at = off.slice(0, -1), ord = new Uint32Array(nt); for (let t = 0; t < nt; t++) ord[at[key[t]]++] = t; const nv = g.attributes.position.count, map = new Int32Array(nv), stamp = new Int32Array(nv).fill(-1), out = [];
  for (let i = 0; i < cnt.length; i++) { const src = [], I = new Uint32Array(cnt[i] * 3); let q = 0; for (let k = off[i]; k < off[i + 1]; k++) { const t = ord[k] * 3; for (let e = 0; e < 3; e++) { const v = ix[t + e]; if (stamp[v] !== i) { stamp[v] = i; map[v] = src.length; src.push(v); } I[q++] = map[v]; } }
    const h = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, s = a.array, d = new s.constructor(src.length * n); for (let j = 0; j < src.length; j++) { const f = src[j] * n; for (let e = 0; e < n; e++) d[j * n + e] = s[f + e]; } h.setAttribute(k, new THREE.BufferAttribute(d, n, a.normalized)); } h.setIndex(new THREE.BufferAttribute(src.length > 65535 ? I : Uint16Array.from(I), 1)); h.computeBoundingSphere(); out.push(h); }
  return out;
}
// ---- detail by distance: the triangles of a mesh lie in its index from broad to thin, so that far off only the front part is drawn
const THK = [1.6, .8, .4, .2, .1, .05, .025, 0];
function sorted(g) { const x = g.index && g.index.array, P = g.attributes.position.array, n = x ? x.length / 3 : 0; if (n < 40) return null; const b = new Uint8Array(n), c = new Uint32Array(8); for (let t = 0; t < n; t++) { const i = x[t * 3] * 3, j = x[t * 3 + 1] * 3, k = x[t * 3 + 2] * 3, ax = P[j] - P[i], ay = P[j + 1] - P[i + 1], az = P[j + 2] - P[i + 2], bx = P[k] - P[i], by = P[k + 1] - P[i + 1], bz = P[k + 2] - P[i + 2], ex = bx - ax, ey = by - ay, ez = bz - az, u = ay * bz - az * by, v = az * bx - ax * bz, w = ax * by - ay * bx, h = Math.sqrt((u * u + v * v + w * w) / (Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz, ex * ex + ey * ey + ez * ez) || 1)); let q = 0; while (q < 7 && h < THK[q]) q++; b[t] = q; c[q]++; }
  const at = new Uint32Array(8), end = []; let s = 0; for (let q = 0; q < 8; q++) { at[q] = s; s += c[q]; end.push(s * 3); } const o = new x.constructor(x.length); for (let t = 0; t < n; t++) { const d = at[b[t]]++ * 3; o[d] = x[t * 3]; o[d + 1] = x[t * 3 + 1]; o[d + 2] = x[t * 3 + 2]; } g.setIndex(new THREE.BufferAttribute(o, 1)); return end; }
/** how far off each kind of small thing is still worth a pixel (by material key, metres) */
export const REACH = { gutter: 420, stuff: 420, redkerb: 420, hump: 520, roadword: 620, paint: 900, plate: 380, line: 440, soil: 700, festoon: 520, sign: 800, yard: 900, board: 520 };
const LOSE = new Set(['facade', 'walk', 'rwall']), drop = function () { this.array = null; }; // never read again and never let go of: the copy in main memory ends with the upload
/** what glass, chrome and the pond show; everything else is on layer 5, which only the eye's own camera (and its shadow pass) looks at */
const SHOWN = new Set(['facade', 'terrain', 'far', 'farS', 'imp', 'walk', 'prop', 'std', 'trunk', 'fol0', 'fol1', 'fol2', 'fol3', 'fol4', 'carbody', 'carwheel', 'rsign2', 'water', 'model3', 'rwall', 'glow', 'cliff', 'rock']);
const NEAR = 200; // metres within which nothing is ever hidden
export class Mem {
  constructor(scene, r, retain=false) { this.retain=retain; this.scene = scene; this.r = r; this.L = []; this.i = 0; this.sky = new Skyline(); this.pack(scene);
  }
  /** go through everything below root that has not been drawn yet */
  pack(root) { const big = [], M = []; root.updateMatrixWorld(); root.traverse(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; const g = o.geometry, m = o.material, mw = o.matrixWorld.elements, k = keyOf(m); if (!o.isInstancedMesh && !o.isSkinnedMesh && !g.isInstancedBufferGeometry && g.index && g.index.count > 24000 && !done.has(g) && !Array.isArray(m) && (!(m.userData && m.userData.moves) || k === 'farS') && !o.children.length && mw[0] === 1 && mw[5] === 1 && mw[12] === 0 && mw[13] === 0 && mw[14] === 0 && !g.groups.length) { if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere.radius; if (r > 230 && r < 2700) big.push([o, 130]); else if (k === 'far' || k === 'farS') big.push([o, r / 4]); } });
    for (const [o, cs] of big) { const S = split(o, cs); if (!S) continue; o.geometry = S[0]; o.frustumCulled = true; for (let k = 1; k < S.length; k++) { const c = new THREE.Mesh(S[k], o.material); c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.renderOrder = o.renderOrder; c.layers.mask = o.layers.mask; c.name = o.name; c.matrixAutoUpdate = false; c.customDepthMaterial = o.customDepthMaterial; c.userData = o.userData; c.matrixWorld.copy(o.matrixWorld); o.add(c); } if (keyOf(o.material) === 'farS') for (const h of S) h.boundingSphere.radius += 8; o.matrixAutoUpdate = false; }
    root.traverse(o => { if ((o.isMesh || o.isLineSegments) && o.geometry && o.geometry.attributes.position && !Array.isArray(o.material)) M.push(o); }); compact(M.filter(o => o.isMesh).map(o => [o.geometry, o.material]));
    for (const o of M) { const k = keyOf(o.material), g = o.geometry, m = o.material; if (o.isMesh && k && o.layers.mask === 1 && (!SHOWN.has(k) || o.isInstancedMesh && o.name && !o.name.startsWith('model') && g.boundingSphere && g.boundingSphere.radius < 1.4)) o.layers.set(5);
      // a thing that stands still for good: placed by its vertices, or placed once
      const still = !o.isInstancedMesh && !o.isSkinnedMesh && o.frustumCulled && (o.parent === root || o.parent && o.parent.isMesh && !o.parent.matrixAutoUpdate) && (!o.matrixAutoUpdate || k === 'board' || k === 'line' || !o.position.lengthSq() && g.boundingSphere && g.boundingSphere.center.lengthSq() > 25); if (still && (o.isLineSegments ? k === 'line' : true)) this.reach(o, k === 'far' || k === 'farS' ? 1e9 : REACH[k] || 1e9, k);
      if (!this.retain && LOSE.has(k)) { for (const a in g.attributes) g.attributes[a].onUpload(drop); g.index && g.index.onUpload(drop); } } }
  reach(o, R, k) { const g = o.geometry, inst = g.isInstancedBufferGeometry; let b; if (inst) { const a = g.attributes.a0 && g.attributes.a0.data; if (!a || a.stride !== 8) return; b = new THREE.Box3(); for (let i = 0; i < a.array.length; i += 8) { b.min.x = Math.min(b.min.x, a.array[i]); b.max.x = Math.max(b.max.x, a.array[i]); b.min.z = Math.min(b.min.z, a.array[i + 2]); b.max.z = Math.max(b.max.z, a.array[i + 2]); b.max.y = Math.max(b.max.y, a.array[i + 1] + a.array[i + 3]); } b.min.y = b.max.y - 40; } else { if (!g.boundingBox) g.computeBoundingBox(); b = g.boundingBox.clone().applyMatrix4(o.matrixWorld); } if (!(b.max.x > -1e5 && b.max.x < 1e5)) return;
    const own = k === 'rsign2' || inst || o.isLineSegments || o.material.transparent || this.seen && this.seen.has(g) || !g.attributes.position.array, end = own ? null : sorted(g); (this.seen = this.seen || new Set()).add(g); this.L.push({ o, b, R, l: o.layers.mask, on: true, end, n: -1, f: k === 'facade' ? .0008 : .00026, hid: k !== 'far' && k !== 'farS' }); }
  /** a slice of the list each frame: switch off what is out of reach or behind the houses, thin out what is far, and give memory back once well out of reach */
  update(cam, all) { const L = this.L, p = cam.position; if (!(Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) < 1e6)) return; const a = this.at || (this.at = { x: 1e9, y: 0, z: 0 }); /* after a jump (travel, a loaded game, a cut) nothing decided for the old place holds */ if (Math.abs(p.x - a.x) + Math.abs(p.y - a.y) + Math.abs(p.z - a.z) > 12) all = true; a.x = p.x; a.y = p.y; a.z = p.z; this.sky.update(p, all);
    // Static world bounds. The expanded candidate set covers all positions
    // within 24 m of its anchor, including diagonal movement. Rebuild after pack.
    const near=this.near || (this.near=[]), anchor=this.anchor;
    if(all || !anchor || anchor.length!==L.length ||
       (p.x-anchor.x)**2+(p.y-anchor.y)**2+(p.z-anchor.z)**2>=24*24) {
      near.length=0;
      this.anchor={x:p.x,y:p.y,z:p.z,length:L.length};
      for(const e of L) {
        const b=e.b;
        if(b.min.x-p.x<=NEAR+24 && p.x-b.max.x<=NEAR+24 &&
           b.min.z-p.z<=NEAR+24 && p.z-b.max.z<=NEAR+24 &&
           b.min.y-p.y<=NEAR+24 && p.y-b.max.y<=NEAR+24) near.push(e);
      }
    }
    for (let i=0;i<near.length;i++) { const e=near[i]; if (e.on) continue; const b = e.b, x = Math.max(b.min.x - p.x, 0, p.x - b.max.x), z = Math.max(b.min.z - p.z, 0, p.z - b.max.z), y = Math.max(b.min.y - p.y, 0, p.y - b.max.y); if (x * x + y * y + z * z < NEAR * NEAR) { e.on = true; e.up = 1; e.o.layers.mask = e.l; if (e.end) { e.n = e.end[7]; e.o.geometry.setDrawRange(0, e.n); } } }
    // A whole block may pass the eviction threshold at once. Spread GPU
    // deletes across visits, and recheck distance if the driver turns back.
    let evictions = all ? L.length : 6;
    for (let n = all ? L.length : Math.min(L.length, Math.max(300, L.length / 10 | 0)); n--;) { const e = L[this.i = (this.i + 1) % L.length], b = e.b, dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d = Math.sqrt(dx * dx + dy * dy + dz * dz); let on = d < e.R + (e.on ? 12 : 0), k = -1; if (on && e.end) { const t = d * e.f; let q = 7; while (q > 0 && THK[q - 1] <= t) q--; if (this.off) q = 7; k = e.end[q]; if (k !== e.n) { e.n = k; e.o.geometry.setDrawRange(0, k); } if (!k && d > NEAR) on = false; } if (this.off) on = true; else if (on && e.hid && d > NEAR && this.sky.hidden(b.min.x, b.max.x, b.min.z, b.max.z, b.max.y)) on = false;
      if (on !== e.on) { e.on = on; e.o.layers.mask = on ? e.l : d < 600 ? e.l & 4 : 0; } if (!on && evictions && e.up !== 0 && d > e.R * 1.25 + 30) { evictions--; e.o.geometry.dispose(); e.up = 0; } else if (on) e.up = 1; } }
}
