// people_wear.js — what townspeople are made of: dressed bodies, heads and hair from data/people_mesh.json, the materials that light them, and the things they carry
import { THREE, G, std, Geo, clamp, TAU } from './core.js';
import { decodeModel } from './cars.js';
import { W } from './world.js';

const BLANK = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const GREY = BLANK(128, 128, 128), FLAT = BLANK(128, 128, 200); GREY.colorSpace = THREE.SRGBColorSpace;
let P = null, BUF = null; const GEO = {}, TEX = {}, DEP = [];
export const wear = () => P;
/** index and geometry of every outfit, head and hair style (textures follow when somebody wears them) */
/** base64 text to bytes, a slice at a time */
const unb64 = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s).buffer; const n = s.length, out = new Uint8Array(n / 4 * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0)); let k = 0; for (let i = 0; i < n; i += 65536) { const c = atob(s.slice(i, i + 65536)); for (let j = 0; j < c.length; j++) out[k++] = c.charCodeAt(j); } return out.buffer; };
export async function loadPeople() { [P, BUF] = await Promise.all([fetch('data/people.json').then(r => r.json()), fetch('data/people_mesh.json').then(r => r.json()).then(unb64)]); return P; }
const file = n => fetch(`data/pp_${n}.webp`).then(r => r.blob()), dec = (b, srgb, small) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(small ? { resizeWidth: small, resizeHeight: small, resizeQuality: 'high' } : {}) }).then(bm => { const t = new THREE.Texture(bm); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; }), pic = (n, srgb, small) => file(n).then(b => dec(b, srgb, small));
/** colour (c) and relief (n) of an outfit or head. Everybody shares a small pair (s, sn); the full pictures are unpacked only while somebody stands close enough to show them */
export function atlas(n) { if (TEX[n]) return TEX[n]; const h = n[0] === 'h', u = TEX[n] = { c: { value: GREY }, n: { value: FLAT }, s: { value: GREY }, sn: { value: FLAT }, use: 0, near: 0 }; u.job = Promise.all([file(n + '_c'), file(n + '_n')]).then(async ([a, b]) => { const [c, m] = await Promise.all([dec(a, 1, h ? 256 : 512), dec(b, 0, h ? 256 : 512)]); u.f = [a, b]; u.s.value = u.c.value = c; u.sn.value = u.n.value = m; if (u.near > 0) unpack(u); }).catch(e => console.warn('people', n, e)); return u; }
const gone = t => { if (t === GREY || t === FLAT) return; t.dispose(); t.image && t.image.close && t.image.close(); };
// Hold at most five full-resolution albedo/normal pairs, including
// pending decodes. A nearby face must not stay on its small atlas just
// because all slots were busy when it crossed the distance threshold.
let full=0;
const waiting=new Set();
function drain() {
  if(W.lowq) return;
  for(const u of waiting) {
    if(full>=5) break;
    waiting.delete(u);
    if(u.near>0) unpack(u);
  }
}
function unpack(u) {
  if(u.full || u.busy || !u.f || W.lowq) return;
  if(full>=5) { waiting.add(u); return; }
  full++;
  u.busy=Promise.allSettled([dec(u.f[0],1),dec(u.f[1],0)]).then(pair=>{
    u.busy=null;
    if(u.near>0 && pair.every(t=>t.status==='fulfilled')) {
      u.c.value=pair[0].value;
      u.n.value=pair[1].value;
      u.full=1;
    } else {
      for(const t of pair) if(t.status==='fulfilled') gone(t.value);
      full--;
      drain();
    }
  });
  return u.busy;
}
export const close=(n,k)=>{
  const u=atlas(n);
  u.near+=k;
  if(u.near>0) { unpack(u); return; }
  waiting.delete(u);
  if(!u.full) return;
  const a=u.c.value, b=u.n.value;
  u.c.value=u.s.value; u.n.value=u.sn.value;
  u.full=0; full--;
  gone(a); gone(b);
  drain();
};
/** worn by one more, or one fewer: what nobody wears any more leaves the graphics card (and comes back by itself when it is worn again) */
export const worn = (n, k) => { const u = atlas(n); u.use += k; if (u.use <= 0 && k < 0) for (const q of [u.s, u.sn]) if (q.value !== GREY && q.value !== FLAT) q.value.dispose(); };
/** bytes of people pictures on the card right now, for measuring */
export const texMB = () => { let b = 0; for (const k in TEX) { const u = TEX[k]; for (const q of u.full ? [u.c, u.n, u.s, u.sn] : [u.s || u.c, u.sn || u.c]) if (q && q.value.image && (u.use > 0 || k === 'strand')) b += q.value.image.width * q.value.image.height * 5.33; } return +(b / 1048576).toFixed(1); };
export function strand() { if (!TEX.strand) { const u = TEX.strand = { c: { value: GREY } }; u.job = pic('strand', 0).then(t => { u.c.value = t; for (const m of DEP) { m.map = t; m.needsUpdate = true; } }).catch(e => console.warn('strand', e)); } return TEX.strand; }

// ---------------------------------------------------------------- geometry
/** vertex data of one outfit or head; its four levels share it */
// Each outfit has its own offsets. Seat the outsole at the ankle rig's ground
// plane and taper only the lower trouser leg above the shoe.
function fitFootwear(X, regions) {
  let sole = Infinity, hem = Infinity;
  for (let i=0; i<X.length/3; i++) {
    if (regions[i*2] === 2) sole = Math.min(sole,X[i*3+1]);
    if (regions[i*2] === 1) hem = Math.min(hem,X[i*3+1]);
  }
  if (!Number.isFinite(sole)) return;
  for (let i=0; i<X.length/3; i++) {
    const k = i*3+1, y = X[k];
    if (regions[i*2] === 2) X[k] += .006-sole;
    if (regions[i*2] === 1 && hem < .055 && y < .33) {
      const t = clamp((.33-y)/(.33-hem));
      X[k] += (.055-hem)*t*t*(3-2*t);
    }
  }
}
function base(kind, n) { const key = kind + n; if (GEO[key]) return GEO[key]; if (n.endsWith('~')) return GEO[key] = young(kind, base(kind, n.slice(0, -1))); const M = P[kind][n], N = M.n; let o = M.at; const take = (T, c) => { const a = new T(BUF, o, c); o += c * T.BYTES_PER_ELEMENT; return a; }; const q = take(Uint16Array, N * 3), uv = take(Uint16Array, N * 2), L = M.l.map(t => take(Uint16Array, t * 3)), nm = take(Int8Array, N * 4), si = take(Uint8Array, N * 4), sw = take(Uint8Array, N * 4), ra = take(Uint8Array, N * 2), vc = take(Uint8Array, N * 4), mo = M.mo.map(() => take(Int8Array, N * 4)), X = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) X[i] = q[i] / 65535 * M.s + M.lo[i % 3]; if (kind === 'o') fitFootwear(X,ra); return GEO[key] = { M, N, X, uv, L, nm, si, sw, ra, vc, mo, lod: [] }; }
/** a child of ten next to an adult: head a good deal larger, legs and arms shorter, narrower throughout; stored as its own shape so that every joint still fits */
const grow = M => { const J = Object.fromEntries(M.bones.map(b => [b[0], b.slice(1)])), leg = J.lth[1], cut = leg * .085, hd = J.head; return { J, p(x, y, z, arm, head) { const s = x > 0 ? 'lua' : 'rua', a = J[s]; let u = [x, y, z]; if (arm > 0) { const v = [a[0] + (x - a[0]) * .90, a[1] + (y - a[1]) * .90, a[2] + (z - a[2]) * .90]; u = [x + (v[0] - x) * arm, y + (v[1] - y) * arm, z + (v[2] - z) * arm]; } const q = u[1] < leg ? u[1] * (1 - .085) : u[1] - cut, w = head > 0 ? 1 : .93; u = [u[0] * w, q, hd[2] + (u[2] - hd[2]) * w]; if (head > 0) { const hy = hd[1] - cut; u = [u[0] * (1 + .19 * head) * (.93 + .07 * head), hy + (u[1] - hy) * (1 + .17 * head), hd[2] + (u[2] - hd[2]) * (1 + .16 * head)]; } return u; } }; };
const ARM = new Set([5, 6, 7, 8, 9, 10, 21, 22]);
function young(kind, B) { const g = grow(B.M), X = new Float32Array(B.X.length); for (let i = 0; i < B.N; i++) { let arm = 0, head = 0; for (let k = 0; k < 4; k++) { const j = B.si[i * 4 + k], w = B.sw[i * 4 + k] / 255; if (ARM.has(j)) arm += w; else if (j === 4) head += w; else if (j === 3 && kind === 'h') head += w * .5; } const q = g.p(B.X[i * 3], B.X[i * 3 + 1], B.X[i * 3 + 2], arm, head); X[i * 3] = q[0]; X[i * 3 + 1] = q[1]; X[i * 3 + 2] = q[2]; } return { ...B, X, at: null, lod: [], M: youngMeta(kind, B.M) }; }
function youngMeta(kind, M) { const g = grow(M), A = n => /^[lr](ua|fa|ha|fi)$/.test(n) ? 1 : 0, m = { ...M, bones: M.bones.map(([n, x, y, z]) => [n, ...g.p(x, y, z, A(n), n === 'head' ? 1 : 0)]) }; const c = M.hc, h = g.p(c[0], c[1], c[2], 0, 1); m.hc = [...h, c[3] * 1.19, c[4] * 1.17, c[5] * 1.16]; if (M.eye) m.eye = { l: g.p(...M.eye.l, 0, 1), r: g.p(...M.eye.r, 0, 1) }; if (M.mo) m.mo = M.mo.map(v => v * 1.17); return m; }
/** measurements of an outfit or head, grown-up or (name~) school age */
export const meta = (kind, n) => n.endsWith('~') ? base(kind, n).M : P[kind][n];
const attr = (B, g) => { const A = B.at = B.at || { position: new THREE.BufferAttribute(B.X, 3), normal: new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(B.nm, 4), 3, 0, true), aUv: new THREE.BufferAttribute(B.uv, 2, true), skinIndex: new THREE.BufferAttribute(B.si, 4), skinWeight: new THREE.BufferAttribute(B.sw, 4, true), aRA: new THREE.BufferAttribute(B.ra, 2), ...Object.fromEntries(B.mo.map((m, k) => ['aM' + k, new THREE.BufferAttribute(m, 4, true)])) }; for (const k in A) g.setAttribute(k, A[k]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.4); return g; };
export function bodyGeo(kind, n, l) { const B = base(kind, n); if (B.lod[l]) return B.lod[l]; const g = attr(B, new THREE.BufferGeometry()); g.setIndex(new THREE.BufferAttribute(B.L[l], 1)); return B.lod[l] = g; }
/** a head set on the neck of another body: the same shape, moved to where that body carries it */
export function headGeo(n, l, of, key) { const B = base('h', n), k = 'H' + n + key; const T = GEO[k] = GEO[k] || { ...B, at: null, lod: [], X: B.X.map((v, i) => v + of[i % 3]) }; if (T.lod[l]) return T.lod[l]; const g = attr(T, new THREE.BufferGeometry()); g.setIndex(new THREE.BufferAttribute(B.L[l], 1)); return T.lod[l] = g; }
/** a hair style in head units: cards for the first three levels, a hull for the last */
function hairRaw(n, l) { const H = P.s[n], B = GEO['s' + n] = GEO['s' + n] || { raw: [], g: [] }; if (B.raw[l]) return B.raw[l]; let o = H.at; for (let k = 0; k < l; k++) { const [v, f] = H.lv[k], s = v * 14 + f * 6; o += s + (4 - s % 4) % 4; } const [v, f] = H.lv[l]; return B.raw[l] = { v, X: Float32Array.from(new Int16Array(BUF, o, v * 3), a => a * 6 / 32767), u: new Uint16Array(BUF, o + v * 6, v * 2), i: new Uint16Array(BUF, o + v * 10, f * 3), m: new Int8Array(BUF, o + v * 10 + f * 6, v * 4) }; }
export function hairGeo(n, l) { const R = hairRaw(n, l), B = GEO['s' + n]; if (B.g[l]) return B.g[l]; const g = new THREE.BufferGeometry(), N = new Float32Array(R.v * 3); for (let k = 0; k < R.v; k++) for (let j = 0; j < 3; j++) N[k * 3 + j] = R.m[k * 4 + j] / 127; g.setAttribute('position', new THREE.BufferAttribute(R.X, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(R.u, 2, true)); g.setAttribute('aNa', new THREE.BufferAttribute(R.m, 4, true)); g.setIndex(new THREE.BufferAttribute(R.i, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4); return B.g[l] = g; }
/** outfit, head and hair of one combination sewn into a single light mesh for the distance */
export function farGeo(o, h, s, cap, l) {
  const key = `f${o}|${h}|${s}|${cap ? 1 : 0}|${l}`; if (GEO[key]) return GEO[key]; const A = base('o', o), H = base('h', h), a4 = A.M.bones[4], h4 = H.M.bones[4], of = [a4[1] - h4[1], a4[2] - h4[2], a4[3] - h4[3]], hc = H.M.hc, parts = [];
  const pack = (B, L, off, fl) => { const rm = new Map(), idx = Uint16Array.from(L, v => { let j = rm.get(v); if (j === undefined) rm.set(v, j = rm.size); return j; }); parts.push({ n: rm.size, idx, put: (k, w) => { for (const [v, j] of rm) w(k + j, B.X[v * 3] + off[0], B.X[v * 3 + 1] + off[1], B.X[v * 3 + 2] + off[2], B.nm, v * 4, B.uv, v * 2, B.si, B.sw, v * 4, B.ra[v * 2], B.ra[v * 2 + 1], B.vc, v * 4, fl); } }); };
  pack(A, A.L[l], [0, 0, 0], 0); pack(H, H.L[l], of, 1);
  if (s) { const R = hairRaw(s, l === 2 ? 2 : 3), I = [], si = [4, 0, 0, 0], sw = [255, 0, 0, 0], vc = [128, 128, 128, 255]; for (let k = 0; k < R.i.length; k += 3) if (!cap || (R.X[R.i[k] * 3 + 1] + R.X[R.i[k + 1] * 3 + 1] + R.X[R.i[k + 2] * 3 + 1]) / 3 < .12) I.push(R.i[k], R.i[k + 1], R.i[k + 2]); parts.push({ n: R.v, idx: Uint16Array.from(I), put: (k, w) => { for (let v = 0; v < R.v; v++) w(k + v, R.X[v * 3] * hc[3] + hc[0] + of[0], R.X[v * 3 + 1] * hc[4] + hc[1] + of[1], R.X[v * 3 + 2] * hc[5] + hc[2] + of[2], R.m, v * 4, R.u, v * 2, si, sw, 0, l === 2 ? 9 : 10, 60 + 195 * clamp(R.m[v * 4 + 3] / 127), vc, 0, 1); } }); }
  let n = 0, ni = 0; for (const p of parts) { n += p.n; ni += p.idx.length; } const X = new Float32Array(n * 3), N = new Int8Array(n * 4), U = new Uint16Array(n * 2), I = new Uint8Array(n * 4), S = new Uint8Array(n * 4), R = new Uint8Array(n * 2), C = new Uint8Array(n * 4), F = new Uint8Array(n), ix = new Uint16Array(ni); let k = 0, q = 0;
  const w = (j, x, y, z, nm, a, uv, b, si, sw, c, r, ao, vc, d, fl) => { X[j * 3] = x; X[j * 3 + 1] = y; X[j * 3 + 2] = z; for (let e = 0; e < 3; e++) N[j * 4 + e] = nm[a + e]; U[j * 2] = uv[b]; U[j * 2 + 1] = uv[b + 1]; for (let e = 0; e < 4; e++) { I[j * 4 + e] = si[c + e]; S[j * 4 + e] = sw[c + e]; C[j * 4 + e] = vc[d + e]; } R[j * 2] = r; R[j * 2 + 1] = ao; F[j] = fl; };
  for (const p of parts) { p.put(k, w); for (const v of p.idx) ix[q++] = v + k; k += p.n; } const g = attr({ X, nm: N, uv: U, si: I, sw: S, ra: R, mo: [] }, new THREE.BufferGeometry()); g.setAttribute('aVc', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aFl', new THREE.BufferAttribute(F, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return GEO[key] = g; }

// ---------------------------------------------------------------- light on skin, cloth and hair
/* regions: 0 outer top 1 trousers or skirt 2 shoes 3 skin 4 brow and lash 5 what is worn beneath 6 eye 9 hair cards 10 hair hull
   cloth: 0 cotton 1 down nylon 2 denim 3 knit 4 outdoor shell 5 wool */
const DIRECT = `
	if(gKind>.5){ vec3 L_=directLight.direction, C_=directLight.color, V_=geometryViewDir; float nl=dot(geometryNormal,L_);
		if(gKind<1.5){ /* skin: light seeps past the edge of shadow, red furthest */
			float ns=dot(gSm,L_); vec3 w=vec3(.26,.15,.10), d3=vec3(mix(nl,ns,.75),mix(nl,ns,.35),mix(nl,ns,.18)); reflectedLight.directDiffuse+=smoothstep(-w,vec3(1.),d3)*(1.+w*.35)*C_*BRDF_Lambert(material.diffuseColor);
			// Thin backlit skin, attenuated by the same direct shadow as diffuse.
            float rim=1.-clamp(dot(gSm,V_),0.,1.);
            float through=smoothstep(.05,.82,-ns)*rim*rim;
            reflectedLight.directDiffuse+=through*vec3(.21,.066,.028)*C_*BRDF_Lambert(material.diffuseColor);
            vec3 ir=saturate(nl)*C_; PhysicalMaterial m2=material; m2.roughness=min(1.,material.roughness*1.45); reflectedLight.directSpecular+=ir*.55*(BRDF_GGX(L_,V_,geometryNormal,material)+BRDF_GGX(L_,V_,geometryNormal,m2)); return; }
		if(gKind<2.5){ /* hair: two highlights along the strand, the second one coloured */
			float tl=dot(gTan,L_), sh=(gSh-.5)*.34; vec3 H_=normalize(L_+V_); float a1=dot(normalize(gTan+geometryNormal*(sh+.10)),H_), a2=dot(normalize(gTan+geometryNormal*(sh-.16)),H_); float s1=pow(max(1.-a1*a1,0.),46.), s2=pow(max(1.-a2*a2,0.),13.); float w=saturate(nl*.62+.38); w*=w; vec3 k=C_*saturate(nl*1.3+.35); reflectedLight.directSpecular+=k*gAo*(s1*.050+s2*.55*material.diffuseColor); reflectedLight.directDiffuse+=C_*w*sqrt(max(1.-tl*tl,0.))*BRDF_Lambert(material.diffuseColor); return; }
		/* cloth: fibres standing off the surface catch grazing light */
		float hv=saturate(dot(normalize(L_+V_),geometryNormal)), nv=saturate(dot(geometryNormal,V_)), w=gFuzz*.32, sn=sqrt(max(1.-hv*hv,0.)), D=.954*sn*sn*sn*sn; vec3 ir=saturate(nl)*C_; reflectedLight.directDiffuse+=saturate((nl+w)/((1.+w)*(1.+w)))*C_*BRDF_Lambert(material.diffuseColor); reflectedLight.directSpecular+=ir*gFuzz*D/(4.*(saturate(nl)+nv-saturate(nl)*nv)+.05)*(material.diffuseColor*.75+.02)+ir*(1.-gFuzz*.7)*BRDF_GGX(L_,V_,geometryNormal,material); return; }
`;
const LAST = s => { const c = THREE.ShaderChunk.lights_physical_pars_fragment, b = c.indexOf('{', c.indexOf('void RE_Direct_Physical(')) + 1; s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', () => c.slice(0, b) + DIRECT + c.slice(b)).replace('#include <aomap_fragment>', () => `#include <aomap_fragment>
 { float o_=mix(.45,1.,gAo); reflectedLight.indirectSpecular*=o_*o_; if(gKind>.5&&gKind<1.5) {
   // The neighbourhood light probe is shared over the head. Recover
   // orientation at the scale of the nose, eye sockets and jaw.
   float skyFace=smoothstep(-.75,.77,wNorm(normal).y);
   vec3 fill=mix(vec3(.67,.60,.56),vec3(1.19,1.20,1.21),skyFace);
   reflectedLight.indirectDiffuse*=mix(vec3(1.),fill,1.-.68*uNight)*mix(.76,1.,gAo);
   reflectedLight.indirectSpecular*=.78+.22*skyFace;
 } if(gKind>2.5){ float f_=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); float up_=smoothstep(-.7,.82,wNorm(normal).y);
   float dye_=1.-smoothstep(.01,.11,dot(diffuseColor.rgb,vec3(.3,.6,.1)));
   reflectedLight.indirectDiffuse*=mix(.78,1.23,up_)*(1.+gFuzz*.55*f_);
   reflectedLight.indirectDiffuse+=gFuzz*dye_*o_*vec3(.003,.0033,.0038)*(.23+up_+f_)*(1.-uNight); } }`); };
const COMMON = `float gKind=0.,gSh=.5,gFuzz=0.,gAo=1.; vec3 gSm=vec3(0.,0.,1.),gTan=vec3(0.,1.,0.);
float ign(){ return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy)+uFrm*5.588238,vec2(.06711056,.00583715)))); }
void frame(vec3 n,vec2 uv,out vec3 T,out vec3 B){ vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition); vec2 u1=dFdx(uv)*vec2(1.,-1.),u2=dFdy(uv)*vec2(1.,-1.); vec3 p2=cross(b,n),p1=cross(n,a); T=p2*u1.x+p1*u2.x; B=p2*u1.y+p1*u2.y; float d=max(dot(T,T),dot(B,B)); d=d>1e-24?inversesqrt(d):0.; T*=d; B*=d; }
vec3 relief(vec3 n,vec2 uv,vec2 t){ vec3 T,B; frame(n,uv,T,B); return normalize(T*t.x+B*t.y+n*sqrt(max(1.-dot(t,t),.06))); }
vec3 raise(vec3 n,float h,float k){ vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),r1=cross(b,n),r2=cross(n,a); float d=dot(a,r1); return normalize(abs(d)*n-sign(d)*(dFdx(h)*r1+dFdy(h)*r2)*k); }`;
const VH = `attribute vec2 aUv,aRA; varying vec3 vO; varying vec2 vH; flat varying float vG; flat varying float vNr; varying float vAo; uniform vec4 uBd;
#ifdef FARP
attribute vec4 aVc; attribute float aFl; varying vec4 vVc; flat varying float vFl;
#endif
#ifdef FACEP
attribute vec4 aM0,aM1,aM2; uniform vec3 uMo,uMs,uE0,uE1,uHc,uHs; uniform vec2 uGz; uniform vec4 uFw;
#endif
`;
const VERT = `vec3 o_=modelMatrix[3].xyz; vNr=distance(cameraPosition,vec3(o_.x,clamp(cameraPosition.y,o_.y,o_.y+1.72),o_.z)); vO=position; vG=aRA.x; vH=aUv; vAo=aRA.y/255.; float fl_=0.;
#ifdef FARP
 vVc=aVc; vFl=aFl; fl_=aFl;
#endif
#ifdef FACEP
 { if(aRA.x>5.5&&aRA.x<6.5){ vec3 c=position.x>0.?uE0:uE1,d=transformed-c; float a=uGz.x,b=uGz.y; d=vec3(d.x*cos(a)+d.z*sin(a),d.y,-d.x*sin(a)+d.z*cos(a)); transformed=c+vec3(d.x,d.y*cos(b)-d.z*sin(b),d.y*sin(b)+d.z*cos(b)); } else transformed+=aM0.xyz*uMs.x*uMo.x+aM1.xyz*uMs.y*uMo.y+aM2.xyz*uMs.z*uMo.z;
   /* no two faces quite alike: jaw, cheeks, length, nose */ vec3 q=(transformed-uHc)/uHs; float k=smoothstep(-1.75,-1.1,q.y); transformed.x+=(transformed.x-uHc.x)*(uFw.x*smoothstep(-.15,-.8,q.y)+uFw.y*smoothstep(.5,-.05,abs(q.y+.28)))*k; transformed.y+=uHs.y*uFw.z*smoothstep(0.,-1.,q.y)*k; transformed.z+=uHs.z*uFw.w*smoothstep(.34,0.,abs(q.x))*smoothstep(.95,1.12,q.z)*smoothstep(.42,.1,abs(q.y+.36)); }
#else
 if(fl_<.5&&(aRA.x<1.5||aRA.x==5.)){ float y=position.y, in_=step(abs(position.x),.22), be=exp(-(y-1.06)*(y-1.06)*59.), to=smoothstep(.72,.9,y)*smoothstep(1.42,1.25,y)*in_; transformed+=objectNormal*uBd.x*(to*.6+.4*smoothstep(1.,.6,y))+vec3(0.,0.,1.)*max(objectNormal.z,0.)*be*uBd.y*in_; }
#endif
`;
const FHEAD = `
#ifdef FACEP
uniform float uLead;
uniform vec3 uE0;
#endif
uniform sampler2D tC,tN; uniform vec3 uP[7]; uniform vec4 uFa; uniform float uBald,uFd; varying vec3 vO; varying vec2 vH; flat varying float vG; flat varying float vNr; varying float vAo;
#ifdef FARP
varying vec4 vVc; flat varying float vFl; uniform sampler2D tH;
#endif
/* the weave itself, in metres across the cloth: x height, y shade */
vec2 weave(float k,vec2 p,float px){ float n1=smoothstep(.0022,.0007,px),n2=smoothstep(.007,.0018,px); vec4 a=texture2D(uNoise,p*5.3),b=texture2D(uNoise,p*vec2(37.,3.1)),c=texture2D(uNoise,p*31.);
 if(k<.5){ vec2 q=p*5712.; float w=sin(q.x)*sin(q.y); return vec2(w*.16*n1,(a.r-.5)*.09+(b.a-.5)*.10*n2+w*.04*n1); }
 if(k<1.5){ vec2 q=abs(fract(p/.0048)-.5); float g=smoothstep(.44,.49,max(q.x,q.y)); return vec2(g*.25*n1,(a.r-.5)*.05+g*.05*n1); }
 if(k<2.5){ float w=sin((p.x+p.y*1.7)*3307.); vec4 s=texture2D(uNoise,p*vec2(61.,4.3)); return vec2((w*.30+(s.g-.5)*.4)*n1,(a.r-.5)*.16+(s.a-.5)*.34*n2+(b.r-.5)*.18*n2+w*.07*n1); }
 if(k<3.5){ vec2 q=p/vec2(.0036,.0026); float r=abs(fract(q.x)-.5)*2.,v=sin((q.y+r*.9)*6.2832); return vec2((v*.4*(1.-r*.4)-smoothstep(.75,1.,r)*.7)*n1,(a.r-.5)*.08+(-smoothstep(.7,1.,r)*.16+v*.05)*n1+(c.g-.5)*.08*n2); }
 if(k<4.5) return vec2((c.g-.5)*.2*n1,(a.r-.5)*.06+(c.r-.5)*.06*n2);
 return vec2((c.g-.5)*.9*n2,(a.r-.5)*.10+(c.g-.5)*.26*n2+(texture2D(uNoise,p*11.).b-.5)*.12*n2); }`;
const FCOL = `{ float ig=ign(); if(vNr<.95&&vNr<.55+.40*ig) discard; if(uFd<.999&&(uFd>=0.?ig>uFd:ig<=1.+uFd)) discard;
 float g=floor(vG+.5),ff=0.; vec4 t; vec3 nt=vec3(.5,.5,.8);
#ifdef FARP
 ff=vFl; if(ff>.5) t=vec4(pow(vVc.rgb,vec3(2.2)),vVc.a); else { t=texture2D(tC,vH,-.4); nt=texture2D(tN,vH).xyz; } if(g>8.5&&g<9.5&&texture2D(tH,vH,-1.).a<.42) discard;
#else
 t=texture2D(tC,vH,-.6); nt=texture2D(tN,vH,-.4).xyz;
#endif
 vec3 c=t.rgb,n0=normal; float L=dot(c,vec3(.3,.59,.11)); gAo=vAo; bool skin=g>2.5&&g<3.5,eye=g>5.5&&g<6.5;
 if(g>3.5&&g<4.5){ float a=clamp((t.a-.30)/max(fwidth(t.a),.12)+.5,0.,1.); if(a<.08) discard; diffuseColor.a=a*.72; c=uP[4]*.9+vec3(.012,.008,.006); roughnessFactor=.8; }
 else if(skin){ if(ff<.5) normal=relief(normal,vH,(nt.xy*2.-1.)*1.12); float px=length(fwidth(vWP)); if(px<.0014) normal=raise(normal,(texture2D(uNoise,vH*61.).g-.5)*smoothstep(.0014,.0004,px),.00030);
  c=c/vec3(.57,.345,.24)*uP[3]; c*=1.+vec3(.06,-.01,-.03)*(texture2D(uNoise,vH*2.3+uP[3].r*7.).r-.5); roughnessFactor=clamp(nt.z*.92+.02,.3,.95); float sc=clamp((1.-t.a)*2.,0.,1.); if(sc>.004){ float f=texture2D(uNoise,vH*23.).g; c=mix(c,uP[4]*(.55+.7*f),smoothstep(0.,.9,sc+(f-.5)*.35)*(1.-uBald)); roughnessFactor=mix(roughnessFactor,.72,sc); } gKind=sc>.5?0.:1.; gSm=n0; }
 else if(eye){ c*=.90; roughnessFactor=.07; gAo=max(vAo,.6); }
 else if(g>8.5){ normal*=faceDirection; c=uP[4]*(g>9.5?.62:.8); roughnessFactor=.62; gKind=2.; gTan=normalize(cross(cross(normal,vec3(0.,1.,0.)),normal)); gSh=texture2D(uNoise,vH*vec2(9.,2.)).g; }
 else { float k=g<.5?uFa.x:g<1.5?uFa.y:g>4.5&&g<5.5?uFa.z:-1.; vec3 m=g<.5?uP[0]:g<1.5?uP[1]:g<2.5?uP[2]:uP[6]; float k1=clamp(t.a*2.-1.,0.,1.),k0=clamp(1.-t.a*2.,0.,1.); c=c*(1.-k1-k0)+L*4.67*(m*k1+uP[5]*k0); normal=relief(normal,vH,nt.xy*2.-1.); roughnessFactor=clamp(nt.z,.25,.97); gKind=3.; gFuzz=k<0.?0.:k<.5?.45:k<1.5?.05:k<2.5?.40:k<3.5?.85:k<4.5?.08:1.;
  if(k>-.5){ vec2 p=vH*uFa.w; float px=length(fwidth(p)); if(px<.02){ vec2 w=weave(k,p,px); c*=1.+w.y; if(px<.0022) normal=raise(normal,w.x,.00045); } } }
 #ifdef FACEP
 // Use the eye position in the unposed mesh as the landmark. Preserve
 // the painted eyebrows, scalp and animated eyelids when softening relief.
 if(uLead>.5){
   if(skin && gKind>.5){
     vec3 p=vec3(abs(vO.x)-abs(uE0.x)-.009,vO.y-uE0.y+.029,vO.z-uE0.z);
     vec2 radius=p.xy/vec2(.029,.021);
     float cheek=exp(-dot(radius,radius))*smoothstep(-.052,-.017,p.z);
     c*=vec3(1.+.07*cheek,1.-.054*cheek,1.-.02*cheek);
     normal=normalize(mix(normal,n0,.32));
     gAo=mix(gAo,1.,.14);
     roughnessFactor=clamp(roughnessFactor,.46,.82);
   } else if(eye){
     gAo=max(gAo,.8);
     c*=1.075;
   }
 }
 #endif
 c*=eye?mix(.74,1.,vAo):mix(skin?.50:.40,1.,vAo); diffuseColor.rgb=c; }`;
/** one material per body part (near, face, far); u holds the wearer's own uniforms */
export function skinMat(u, kind) { const d = kind === 'far' ? '#define FARP\n' : kind === 'face' ? '#define FACEP\n' : '', m = std({ color: 0xffffff, roughness: .85, side: THREE.DoubleSide }, { key: 'ppl_' + kind, uniforms: u, vhead: d + VH, vert: VERT, head: d + COMMON + FHEAD, color: FCOL, grime: false, patch: LAST }); m.alphaToCoverage = true; return m; }
export function hairMat(u) { const m = std({ color: 0xffffff, roughness: .6, side: THREE.DoubleSide }, { key: 'ppl_hair', uniforms: u, snow: false, vhead: 'attribute vec4 aNa; varying vec3 vO; varying float vAo; varying vec2 vHu; flat varying float vNr;', vert: 'vO=position; vHu=uv; vAo=max(aNa.w,0.); vNr=distance(cameraPosition,modelMatrix[3].xyz);', head: COMMON + 'uniform sampler2D tC; uniform vec3 uP[7]; uniform float uCapF,uFd; varying vec3 vO; varying float vAo; varying vec2 vHu; flat varying float vNr;', color: `{ float ig=ign(); if(vNr<.75&&vNr<.35+.40*ig) discard; if(uFd<.999&&(uFd>=0.?ig>uFd:ig<=1.+uFd)) discard; if(vO.y>uCapF) discard;
 vec4 t=texture2D(tC,vHu,-.8); float a=clamp((t.a-.38)/max(fwidth(t.a),.08)*.8+.5,0.,1.); if(a<.10+.25*(ig-.5)) discard; diffuseColor.a=a; normal*=faceDirection; /* a lock is lit the same from both sides */ vec3 T,B; frame(normal,vHu,T,B); B-=normal*dot(B,normal); gTan=dot(B,B)>1e-6?normalize(B):vec3(0.,1.,0.); gSh=t.r; gAo=vAo; diffuseColor.rgb=uP[4]*(.30+1.05*t.r)*mix(.45,1.,vAo)*(1.+.12*sin(vHu.x*50.)); roughnessFactor=.55; gKind=2.; }`, patch: LAST }); m.alphaToCoverage = true; return m; }
let HD = null; export function hairDepth() { if (HD) return HD; const t = strand().c.value; HD = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: .4, side: THREE.DoubleSide, map: t === GREY ? null : t }); DEP.push(HD); return HD; }

// ---------------------------------------------------------------- things worn and carried, each pinned to a bone
let KIT = null;
const lathe = (g, prof, n = 20, sx = 1, sz = 1, cz = 0) => { for (let i = 0; i < n; i++) for (let k = 0; k < prof.length - 1; k++) { const a = TAU * i / n, b = TAU * (i + 1) / n, [r0, y0] = prof[k], [r1, y1] = prof[k + 1], p = (t, r, y) => [Math.sin(t) * r * sx, y, cz + Math.cos(t) * r * sz], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, m = t => [Math.sin(t) * dy / l, -dr / l, Math.cos(t) * dy / l], j = g.v(p(a, r0, y0), m(a), [i / n, k]); g.v(p(b, r0, y0), m(b), [(i + 1) / n, k]); g.v(p(b, r1, y1), m(b), [(i + 1) / n, k + 1]); g.v(p(a, r1, y1), m(a), [i / n, k + 1]); g.i.push(j, j + 1, j + 2, j, j + 2, j + 3); } return g; };
/** a curved brim, both faces: p(angle, 0 at the crown .. 1 at the edge) */
const brim = (g, a0, n, rs, p, th) => { const d = v => [v[0], v[1] - th, v[2]]; for (let i = 0; i < n; i++) { const a = -a0 + 2 * a0 * i / n, b = -a0 + 2 * a0 * (i + 1) / n; for (let k = 0; k < rs.length - 1; k++) { const r0 = rs[k], r1 = rs[k + 1]; g.quad(p(a, r1), p(b, r1), p(b, r0), p(a, r0)); g.quad(d(p(b, r1)), d(p(a, r1)), d(p(a, r0)), d(p(b, r0))); } g.quad(d(p(a, 1)), d(p(b, 1)), p(b, 1), p(a, 1)); } return g; };
export function kit() {
  if (KIT) return KIT; const sculpt = k => decodeModel(W.models[k]), N = () => new Geo(), S = Math.sin, C = Math.cos;
  const umb = N(); { const n = 8, R = .56, x0 = -.20, z0 = .16, yT = .86, Q = (a, r) => [x0 + C(a) * r * R, yT - r * r * .20 - (r > .99 ? .015 : 0), z0 + S(a) * r * R]; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, c = (a + b) / 2; for (const [r0, r1] of [[0, .5], [.5, 1]]) { const q = (t, r) => { const p = Q(t, r); if (t === c) p[1] += r * r * .03; return p; }; for (const [u, w] of [[a, c], [c, b]]) { umb.quad(q(w, r0), q(u, r0), q(u, r1), q(w, r1)); umb.quad(q(u, r0), q(w, r0), q(w, r1), q(u, r1)); } } const e = Q(a, .985); e[1] -= .008; umb.tube(Q(a, .05), Q(a, .5), .0022, .0022, 4); umb.tube(Q(a, .5), e, .0022, .0018, 4); } umb.tube([x0, -.02, z0], [x0, yT + .06, z0], .009, .008, 6); umb.tube([x0, -.08, z0], [x0, .02, z0], .016, .016, 7); }
  // head things are in head units (half width, half height, half depth) round the middle of the head
  const visor = lathe(N(), [[1.02, .10], [1.07, .30], [1.05, .42]], 26); brim(visor, 1.12, 16, [0, .5, 1], (t, r) => { const e = .95 * Math.pow(Math.max(0, C(t * 1.36)), .55); return [S(t) * (1.05 + r * e * .85), .14 - r * e * .34 - .05 * S(t) ** 2, C(t) * (1.05 + r * e)]; }, .03);
  const bucket = lathe(N(), [[1.72, -.20], [1.60, -.12], [1.13, .16], [1.12, .22], [1.09, .72], [1.02, .96], [.86, 1.08], [.45, 1.13], [0, 1.14]], 28); lathe(bucket, [[1.10, .14], [1.60, -.15], [1.72, -.215]], 28);
  const hard = lathe(N(), [[1.24, .18], [1.20, .24], [1.17, .34], [1.15, .62], [1.02, .92], [.76, 1.12], [.40, 1.23], [0, 1.26]], 28); lathe(hard, [[1.12, .30], [1.24, .175]], 28); for (const s of [-.16, 0, .16]) hard.path([[s, 1.02, .85], [s, 1.20 - s * s * 2, .5], [s, 1.25 - s * s * 2, 0], [s, 1.19 - s * s * 2, -.55], [s, 1.0, -.88]], [.04, .05, .05, .05, .04], 6); brim(hard, .9, 12, [0, 1], (t, r) => [S(t) * (1.18 + r * .16), .20 - r * .06, C(t) * (1.18 + r * .34 * C(t))], .03);
  const flat = lathe(N(), [[1.08, .12], [1.13, .30], [1.20, .46], [1.12, .74], [.80, .98], [.4, 1.06], [0, 1.08]], 26, 1, 1.02, .05); brim(flat, .95, 12, [0, 1], (t, r) => { const e = .42 * Math.pow(Math.max(0, C(t * 1.5)), .6); return [S(t) * (1.06 + r * e * .4), .26 - r * .16, .05 + C(t) * (1.08 + r * e)]; }, .035);
  const mask = N(); { const nx = 10, ny = 7, p = (i, j) => { const u = i / nx * 2 - 1, v = j / ny * 2 - 1, r = Math.abs(u), w = 1 - .30 * Math.max(0, -v) - .10 * Math.max(0, v); return [u * .80 * w, -.52 + v * .37 * (1 - .32 * r * r), 1.05 - .56 * r ** 2.1 + .20 * (1 - r) ** 1.3 * (1 - .55 * v * v) + (v > 0 ? .07 * (1 - r) * v : -.02)]; }; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) mask.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)); for (const s of [-1, 1]) for (const [a, b] of [[[s * .76, -.30, .58], [s * 1.03, -.10, .02]], [[s * .70, -.70, .52], [s * 1.02, -.42, -.02]]]) mask.tube(a, b, .012, .012, 4); }
  const glass = N(); { const y = -.045, z = 1.05; for (const s of [-1, 1]) { const n = 20, q = k => { const a = k / n * TAU, c = C(a), e = S(a); return [s * .43 + Math.sign(c) * Math.abs(c) ** .72 * .30, y + Math.sign(e) * Math.abs(e) ** .72 * .165, z - .10 * Math.abs(s * .43 + c * .3) ** 1.5]; }; for (let k = 0; k < n; k++) glass.tube(q(k), q(k + 1), .017, .017, 4); glass.tube([s * .73, y + .05, z - .075], [s * 1.02, y + .06, -.02], .017, .014, 4); glass.tube([s * 1.02, y + .06, -.02], [s, y - .12, -.16], .014, .012, 4); } glass.tube([-.13, y + .03, z + .01], [.13, y + .03, z + .01], .015, .015, 5); }
  const phone = N(); phone.box(0, 0, 0, .0365, .0755, .0040); phone.box(-.018, .055, -.0050, .012, .013, .0012); const screen = N(); screen.quad([-.034, -.072, .0045], [.034, -.072, .0045], [.034, .072, .0045], [-.034, .072, .0045]);
  const cane = N(); cane.tube([0, .02, 0], [0, -.80, 0], .0095, .0085, 8, true); cane.path([[0, .02, 0], [0, .045, .012], [0, .058, .040], [0, .046, .072]], [.0095, .0105, .0115, .010], 8); cane.tube([0, -.80, 0], [0, -.825, 0], .013, .014, 8, true);
  const poly = lathe(N(), [[.012, 0], [.020, -.05], [.055, -.10], [.105, -.17], [.122, -.25], [.115, -.32], [.085, -.365], [0, -.372]].reverse(), 18, 1, .62); { const p = poly.d.position, q = poly.d.normal; for (let i = 0; i < p.length; i += 3) { const a = Math.atan2(p[i], p[i + 2]), y = p[i + 1], r = 1 + .10 * S(a * 5 + y * 22) * Math.min(1, -y * 9) + .05 * S(a * 11 - y * 47), e = C(a * 5 + y * 22) * .5; p[i] *= r; p[i + 2] *= r; q[i] += e * C(a); q[i + 2] -= e * S(a); } for (const s of [-1, 1]) poly.tube([s * .018, -.03, 0], [s * .006, .012, 0], .006, .005, 5); }
  const scarf = lathe(N(), [[.066, -.030], [.090, -.045], [.108, -.030], [.112, -.002], [.100, .026], [.080, .036], [.062, .024]], 26, 1, 1.10); { const p = scarf.d.position; for (let i = 0; i < p.length; i += 3) { const a = Math.atan2(p[i], p[i + 2]), k = 1 + .06 * S(a * 3 + 1) + .035 * S(a * 7); p[i] *= k; p[i + 2] *= k; p[i + 1] += .010 * S(a * 2 + .6) - .020 * Math.max(0, C(a)); } for (const [x, d] of [[.028, .30], [-.012, .24]]) { const n = 7, f = k => [x + .006 * S(k * 1.3), -.030 - d * k / n, .118 + .030 * S(k / n * 2.4)]; for (let k = 0; k < n; k++) { const a = f(k), b = f(k + 1), z = .012; scarf.quad([b[0] - .040, b[1], b[2]], [b[0] + .040, b[1], b[2]], [a[0] + .036, a[1], a[2]], [a[0] - .036, a[1], a[2]]); scarf.quad([b[0] + .040, b[1], b[2] - z], [b[0] - .040, b[1], b[2] - z], [a[0] - .036, a[1], a[2] - z], [a[0] + .036, a[1], a[2] - z]); } } }
  KIT = { cap: sculpt('k_cap'), hat: sculpt(W.season === 'winter' ? 'k_pom' : 'k_knit'), bag: sculpt('k_bag'), tote: sculpt('k_tote') }; for (const [k, g] of Object.entries({ umb, visor, bucket, helmet: hard, flat, mask, glass, phone, screen, cane, poly, scarf })) KIT[k] = g.build(); return KIT; }
export const HEADGEAR = new Set(['cap', 'hat', 'visor', 'bucket', 'helmet', 'flat']);
/* how each thing is finished: 0 cloth 3 knit 6 hard and smooth 7 plastic film */
const FIN = { hat: 3, scarf: 3, helmet: 6, glass: 6, phone: 6, cane: 6, poly: 7 };
export function kitMat(k, c) { if (k === 'screen') return std({ color: 0x0b0d10, emissive: 0x9fc4ff, emissiveIntensity: 1, roughness: .15 }, { key: 'kitscreen', snow: false, color: 'totalEmissiveRadiance*=.10+uNight*.55;' }); const f = FIN[k] || 0; return std({ color: c, roughness: f === 6 ? .32 : f === 7 ? .30 : .88, side: k === 'umb' || k === 'mask' || k === 'visor' || k === 'bucket' ? THREE.DoubleSide : THREE.FrontSide }, { key: 'kit' + f, snow: false, vhead: 'varying vec3 vKo;', vert: 'vKo=position;', head: 'varying vec3 vKo;', color: `if(length(vViewPosition)<.80) discard; { vec3 p=vKo; float px=length(fwidth(vWP)); diffuseColor.rgb*=1.+(texture2D(uNoise,p.xy*.9+p.zy*.37).r-.5)*.16+(texture2D(uNoise,(p.xy+p.zz*.71)*7.3).g-.5)*.12*smoothstep(.008,.002,px); ${f === 3 ? 'diffuseColor.rgb*=1.+sin(atan(p.x,p.z)*140.)*smoothstep(.0045,.0012,px)*.10;' : ''} ${f === 7 ? 'float cr=texture2D(uNoise,p.xy*vec2(9.,3.)).r; vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),r1=cross(b,normal),r2=cross(normal,a); float d=dot(a,r1); normal=normalize(abs(d)*normal-sign(d)*(dFdx(cr)*r1+dFdy(cr)*r2)*.012);' : ''} }` }); }

// ---------------------------------------------------------------- lending figures to a baked picture (shop rooms): no town lights, no weather, just what each surface is
const FV = head => `#include <common>
#include <skinning_pars_vertex>
${head ? 'attribute vec4 aNa;' : 'attribute vec2 aUv,aRA;'} varying vec2 vH; varying float vG,vA,vZ; varying vec3 vN; uniform float uFlat; void main(){ ${head ? 'vH=uv; vG=9.; vA=max(aNa.w,0.);' : 'vH=aUv; vG=aRA.x; vA=aRA.y/255.;'}
#include <skinbase_vertex>
#include <beginnormal_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
 vec4 w=modelMatrix*vec4(transformed,1.); vN=normalize(mat3(modelMatrix)*objectNormal); vZ=-w.z; gl_Position=projectionMatrix*viewMatrix*w; if(uFlat>.5) gl_Position=vec4(vH*2.-1.,0.,1.); }`;
const FF = `uniform sampler2D tC; uniform vec3 uP[7]; uniform float uQ,uSc,uDoll,uOut,uBald,uFlat; varying vec2 vH; varying float vG,vA,vZ; varying vec3 vN; void main(){ float g=floor(vG+.5); vec4 t=texture2D(tC,vH); vec3 c=t.rgb; float L=dot(c,vec3(.3,.59,.11));
 if(g>8.5){ if(t.a<.42||uDoll>.5) discard; c=uP[4]*(.30+1.05*t.r); } else if(g>5.5){ if(uDoll>.5) c=vec3(.5); } else if(g>3.5&&g<4.5){ if(t.a<.35||uDoll>.5) discard; c=uP[4]*.9; } else if(g>2.5&&g<3.5){ c=uDoll>.5?vec3(.62,.60,.57):mix(c/vec3(.57,.345,.24)*uP[3],uP[4]*.8,clamp((1.-t.a)*2.,0.,1.)*(1.-uBald)); } else { vec3 m=g<.5?uP[0]:g<1.5?uP[1]:g<2.5?uP[2]:uP[6]; float k1=clamp(t.a*2.-1.,0.,1.),k0=clamp(1.-t.a*2.,0.,1.); c=c*(1.-k1-k0)+L*4.67*(m*k1+uP[5]*k0); }
 c*=mix(.5,1.,vA); if(uFlat>.5){ gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.); return; } vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; if(uOut>.5){ float l=.42+.58*max(dot(n,normalize(vec3(.15,.85,.6))),0.)+.18*max(n.z,0.); gl_FragColor=vec4(sqrt(clamp(c*l*.5,0.,1.)),1.); } else gl_FragColor=uQ<.5?vec4(c,clamp(vZ/uSc,0.,1.)):vec4(n*.5+.5,0.); }`;
const SMALL = {}; /** half-size colour of one outfit or head, kept only while pictures are baked */
export const smallTex = n => SMALL[n] || (SMALL[n] = { value: GREY, job: null });
export const loadSmall = L => Promise.all(L.map(n => { const u = smallTex(n); return u.job = u.job || pic(n + '_c', 1, n[0] === 'h' ? 256 : 512).then(t => u.value = t).catch(e => console.warn('figure', n, e)); }));
export const dropSmall = () => { for (const k in SMALL) { const t = SMALL[k].value; if (t !== GREY) { t.dispose(); t.image && t.image.close && t.image.close(); } delete SMALL[k]; } };
/* uFlat 1 lays the clothes out flat in their own pattern (for the dummies in shop windows) */
export const flatMat = (tC, u, hair) => new THREE.ShaderMaterial({ vertexShader: FV(hair), fragmentShader: FF, side: THREE.DoubleSide, uniforms: { ...u, tC } });
