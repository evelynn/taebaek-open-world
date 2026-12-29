// shopfront.js — within some forty-five metres the shops behind the glass are real: counters, shelves, garment rails, shoe steps and mannequins as light
// geometry, one drawing per trade. The wall itself is a closed face, so every piece is given the depth of the pane it is seen through and is cut to the
// opening and its mullions; the pane's own shine and the town's light on it stay the same as on the painted rooms further off.
import { THREE, std, clamp, TAU } from './core.js';
import { bodyGeo, headGeo } from './people_wear.js';
import { W } from './world.js';
import { MIR, MIRROR } from './mirror.js';
import { h11, f32 } from './trim.js';
import { RMU, GLASSY, OPEN, DEF, NAMES } from './rooms.js';

export const REAL = 45;

// The façade shader reads this choice from uTen. Repeating the hash in
// GLSL could pick another bay due to differences in float rounding.
export function shopDoor(seed, first, count, width) {
  const us = f32(f32(f32(seed) * 61) + f32(first * 1.37));
  const bay = Math.min(count - 1, Math.floor(h11(f32(us * 5.1)) * count));
  const code = count > 1 || width < 1.8 ? 127 : Math.round(h11(f32(us * 7.7)) * 254);
  const jitter = (code / 254 - .5) * (width - 1.5);
  return { bay, code, offset: (bay + .5 - count / 2) * width + jitter };
}
const VH = `attribute vec4 aT,iO,iA,iB,iC,iD,aK; flat varying vec4 vA_,vB_,vC_,vO_; flat varying vec3 vCam; varying vec3 vP,vN_; varying vec4 vT_; varying vec4 vK_; uniform float uNight,uFrR;
float hv1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}`;
/* iO: middle of the pane on the floor, and which way it looks; iA: half width, where the baked room starts, bays, bay width; iB: kick board, door middle, transom, head; iC: number, opening hours, flags, door bay left edge; iD: where a mannequin stands, how it is turned, its colours */
const VV = `{ float sn=sin(iO.w),cs=cos(iO.w); vec3 cw=cameraPosition-iO.xyz; vCam=vec3(cw.x*cs-cw.z*sn,cw.y,cw.x*sn+cw.z*cs); vO_=iO; vA_=iA; vB_=iB; vC_=iC; float open=step(max(uNight*.34,.12),iC.y); bool off=length(cw.xz)>=uFrR||vCam.z<.05||(open<.5&&iC.z<.5);
 vec3 p=position; vN_=normal; vT_=aT; vK_=vec4(aK.rgb*aK.rgb,aK.a); if(iD.w>0.){ float a=sin(iD.z),b=cos(iD.z); p=vec3(p.x*b+p.z*a+iD.x,p.y+.12,p.z*b-p.x*a-iD.y); vN_=vec3(normal.x*b+normal.z*a,normal.y,normal.z*b-normal.x*a); vK_.rgb*=vec3(.72+.5*fract(iD.w*7.1),.72+.46*fract(iD.w*13.7),.72+.5*fract(iD.w*23.3)); } p.x-=iA.y;
 if(aT.z>.4&&aT.z<.6){ float sl=floor(aK.g*4.+.5),hs=hv1(iC.x*3.1+sl*7.7+floor(iA.y/6.+.5)*3.9); if(open<.5||hs>aK.b||abs(p.x)>iA.x-.2) off=true; vec2 d=normalize(vCam.xz-vec2(p.x,p.z)); p.x+=(fract(hs*13.)-.5)*.35; vec2 rt=vec2(d.y,-d.x); float u=(aT.x-.5)*.96; p.x+=rt.x*u+.012*sin(uTime*.7+hs*40.)*aT.y; p.z+=rt.y*u; p.y+=aT.y*1.92; float tl=floor(aK.r*16.+.5)+floor(fract(hs*37.)*4.); vT_.xy=vec2((mod(tl,8.)+.02+aT.x*.96)/8.,(1.-floor(tl/8.)+aT.y)*.5); vN_=vec3(0.,.2,.98); vK_=vec4(1.); }
 vP=p; transformed=off?vec3(0.,-9999.,0.):iO.xyz+vec3(p.x*cs+p.z*sn,p.y,-p.x*sn+p.z*cs); }`;
const FH = `flat varying vec4 vA_,vB_,vC_,vO_; flat varying vec3 vCam; varying vec3 vP,vN_; varying vec4 vT_; varying vec4 vK_; uniform sampler2D uSh,uDo; uniform vec3 uLt; uniform float uLs; uniform mat4 projectionMatrix; uniform highp sampler2DArray uRoom; uniform vec4 uRmL; vec3 gWP;
#define vWP gWP
/* the lamps of the baked rooms, without their shadows: those are in vK_.a */
vec3 lampAt(vec3 P,vec3 N){ vec3 o=P+N*.02; float E=0.; for(int i=0;i<6;i++){ vec3 L=vec3(floor(P.x/2.+.5)*2.+(i==0?-2.:i==1?0.:i==2?2.:i==3?-1.:i==4?1.:0.),3.08,i<3?1.1:i<5?2.6:.2); vec3 d=L-o; float l2=dot(d,d); d/=sqrt(l2); E+=(max(dot(N,d),0.)*.9+.1*max(N.y,0.)+.05)*(.35+.65*max(d.y,0.))*2.15/(l2+.9); } return E*uLt*.92; }`;
const FC = `{ float s=max(-vP.z,.0),cz=vCam.z; float t=cz/(cz+s); vec2 g=vCam.xy+(vP.xy-vCam.xy)*t; float hx=vA_.x,b=vA_.w,uc=vA_.z,yt=vB_.w; float pf=max(length(fwidth(g)),.0004)*.35; bool bare=vC_.z>1.5;
 float e=min(uc*b*.5-.10-abs(g.x),yt-g.y); if(e<(bare?.055:.030)+pf||abs(vP.x)>hx) discard; float u=g.x+uc*b*.5; if(!bare){ float dx=abs(g.x-vB_.y); bool dr=dx<.47; if(yt-g.y<.05+pf||g.y<(dr?.16:vB_.x)+pf||abs(dx-.47)<.030+pf||abs(g.y-(dr?2.12:vB_.z))<.032+pf) discard; if(uc>1.5&&abs(fract(u/b+.5)-.5)*b<.030+pf&&abs(g.x)<uc*b*.5-.3) discard; if(b>2.4&&abs(fract(u/b)-.5)*b<.024+pf&&!(u>vC_.w&&u<vC_.w+b)) discard; if(dr&&abs(dx-.34)<.013&&abs(g.y-1.08)<.34) discard; } else if(g.y<.075) discard;
 float open=step(max(uNight*.34,.12),vC_.y); float md=vT_.z; vec4 al=vec4(vK_.rgb,1.); vec3 N=normalize(vN_); if(md>.9){ al=texture2D(uSh,vT_.xy); if(al.a<.5) discard; al.rgb*=vK_.rgb/max(al.a,.6); } else if(md>.6){ al=texture2D(uDo,vT_.xy); al.rgb=mix(al.rgb*al.rgb*vK_.rgb,vec3(.60,.57,.53),smoothstep(.4,.6,vT_.w)); }
 vec3 V=vec3(vCam.x-vP.x,vCam.y-vP.y,cz+s); if(dot(N,V)<0.) N=-N; vec3 c; float em=md>.6&&md<.9?0.:vT_.w*8.;
 if(md>.4&&md<.6){ vec4 f=texture(uRoom,vec3(vT_.xy,uRmL.z)); if(f.a<.5) discard; c=f.rgb*f.rgb/max(f.a*f.a,.2)*2.*uLt*uLs*.85; }
 else { vec3 P=vec3(vP.x,vP.y,s),M=vec3(N.x,N.y,-N.z); c=al.rgb*(lampAt(P,M)+uLt*(.13+.14*max(M.y,0.)+.07*max(-M.z,0.))+vec3(.85,.95,1.05)*max(-M.z,0.)*exp(-s*.42)*.30)*vK_.a*uLs; c=mix(c,al.rgb*em*uLs*1.1,clamp(em,0.,1.)); }
 c*=.80+.20*exp(-s*.35); if(open<.5) c*=vec3(.72,.80,.95)*mix(.80,.13,smoothstep(.02,.8,s));
 vec3 nw=vec3(sin(vO_.w),0.,cos(vO_.w)); normal=vNorm(nw); metalnessFactor=0.;
 if(bare){ diffuseColor.rgb=c*mix(.50,.16,uNight)*(.5+.5*smoothstep(2.8,.2,g.y)); roughnessFactor=.85; totalEmissiveRadiance+=c*mix(.17,.39,uNight); }
 else { c=pow(c*1.05,vec3(1.22)); diffuseColor.rgb=c*mix(.12,.05,uNight)*(.6+.4*smoothstep(2.8,.4,g.y)); roughnessFactor=.05; gSpec=.065*(1.-.7*uNight); totalEmissiveRadiance+=c*mix(.15,open>.5?.52:0.,uNight); }
 diffuseColor.a=1.; }`;
/** the world point on the pane, and a depth a finger's breadth before it: nearer pieces keep in front of farther ones */
// Compute depth from the interpolated eye distance along the same ray.
// Reprojecting world coordinates near z = -1400 lost the small separations
// between the glass, shelves and merchandise when the camera moved.
const FM0 = `{
  float s_=max(-vP.z,0.), t_=vCam.z/(vCam.z+s_), sn_=sin(vO_.w), cs_=cos(vO_.w);
  vec3 q=vCam+(vP-vCam)*t_;
  float rr=length(q-vCam), h_=min(.0012+rr*.0008+.033*(1.-s_/4.2),vCam.z*.5);
  gWP=vO_.xyz+vec3(q.x*cs_+q.z*sn_,q.y,-q.x*sn_+q.z*cs_);
  float invZ=gl_FragCoord.w*(vCam.z+s_)/(vCam.z-h_);
  gl_FragDepth=clamp((1.-projectionMatrix[2][2])*.5+projectionMatrix[3][2]*.5*invZ,0.,1.);
}`;

/** how much open air there is round every corner of a room: the pieces are thrown into a grid of ten-centimetre cells and a few feelers sent out from each point */
function airy(P, N, X) { const nx = 62, ny = 33, nz = 42, G = new Uint8Array(nx * ny * nz), at = (x, y, z) => { const i = Math.floor((x + 3.1) * 10), j = Math.floor(y * 10), k = Math.floor(z * 10); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i; };
  for (let t = 0; t < X.length; t += 3) { const a = X[t] * 3, b = X[t + 1] * 3, c = X[t + 2] * 3, L = Math.max(Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2])), n = Math.min(64, Math.ceil(L / .08)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, q = at(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, -(P[a + 2] * w + P[b + 2] * u + P[c + 2] * v)); if (q >= 0) G[q] = 1; } }
  const n = P.length / 3, o = new Float32Array(n), F = [[0, 1, 0], [.8, .6, 0], [-.8, .6, 0], [0, .6, -.8], [.5, .4, -.77], [-.5, .4, -.77], [0, .5, .85]]; for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = -P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = -N[i * 3 + 2]; let s = 0, w = 0; for (const [p, q, r] of F) { const d = p * a + q * b + r * c, k = .25 + Math.max(0, d); w += k; let f = 1; for (let e = 2; e < 9; e++) { const g = at(x + a * .07 + p * e * .1, y + b * .07 + q * e * .1, z + c * .07 + r * e * .1); if (g >= 0 && G[g]) { f = e / 11; break; } } s += k * f; } o[i] = clamp(.16 + .92 * s / w, 0, 1); } return o; }
export class Fronts {
  constructor(scene, patch) { this.scene = scene; this.patch = patch; this.R = new Map(); this.U = []; this.uS = { value: null }; this.uD = { value: null }; this.at = [1e9, 1e9]; W.fronts = this; this.fr2 = new THREE.Sphere(); }
  /** the units behind one street wall, as the register shared them out */
  unit(b, x, z, N, y, seed, c0, uc, bw, rm, tk, door) { const us = f32(f32(f32(seed) * 61) + f32(c0 * 1.37)), H = k => h11(f32(us * k)), yt = .13 + 2 * Math.min(1.32, (b.g0 - .78) * .5 - .065), glassy = GLASSY.has(rm) && !(h11(f32(us + .7)) < .22), bare = OPEN.has(rm), { bay: db, offset: dcx } = door, kh = H(2.3), wd = uc * bw - .12, off = (H(9.1) - .5) * Math.max(0, 5.8 - wd); if (yt < 1.6 || wd < .8 || (!glassy && !bare || bare) && tk <= .12) return; // never opens
    for (let k = Math.ceil((-wd / 2 + off - 3) / 6 - .999); k * 6 - 3 < wd / 2 + off; k++) { if (k * 6 + 3 <= -wd / 2 + off) continue; this.U.push({ rm, x, y, z, O: [x, y, z, Math.atan2(N[0], N[1])], A: [wd / 2, off - k * 6, uc, bw], B: [kh < .34 ? .09 : kh < .72 ? .36 + .18 * H(9) : .17, dcx, Math.min(2.34, yt - .22), yt], C: [us % 997, tk, bare ? 2 : glassy ? 1 : 0, db * bw] }); } }
  /** what a baked room was furnished with */
  take(k, d, K) { let e = this.R.get(k); if (!e) this.R.set(k, e = { P: [], N: [], C: [], T: [], X: [], men: [] }); const g = K.g, i0 = e.P.length / 3, add = (a, b) => { for (const v of b) a.push(v); }; add(e.P, g.d.position); add(e.N, g.d.normal); add(e.C, g.d.color); add(e.T, g.d.aT); for (const v of g.i) e.X.push(v + i0); e.men.push(...K.men); }
  /** mannequins: the posed body as plain triangles; its clothes are laid out flat once, in their own pattern, with a margin round every piece */
  dolls(r, figure, uni, sc) { const L = [{ v: 'f2', top: '#8f4a38', bot: '#4a4f38' }, { v: 'f1', top: '#b9a06a', bot: '#2f3a4a' }, { v: 'f5', top: '#c9bfae' }, { v: 'm3', top: '#3a5f86' }], w = 512, rt = this.dt = new THREE.WebGLRenderTarget(w * 4, w, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace }); rt.texture.anisotropy = 4; this.D = []; r.setRenderTarget(rt); r.setClearColor(0x808080, 1); r.clear(true, true, true); const V = new THREE.Vector3(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 9), off = []; for (const d of [6, 4, 2, 1]) for (let k = 0; k < 8; k++) off.push([Math.round(Math.cos(k * TAU / 8) * d), Math.round(Math.sin(k * TAU / 8) * d)]); off.push([0, 0]);
    L.forEach((o, i) => { const e = figure({ ...o, f: o.v[0] === 'f', old: false }, 0, 0); if (!e) return; e.uniforms.uDoll.value = 1; e.uniforms.uOut.value = 0; uni.uQ.value = 0; e.o.position.set(0, 0, 0); e.o.updateMatrixWorld(true); const b = e.b;
      e.uniforms.uFlat.value = 1; b.hd.visible = b.hr.visible = false; rt.scissorTest = true; rt.scissor.set(i * w, 0, w, w); for (const [x, y] of off) { rt.viewport.set(i * w + x, y, w, w); r.setRenderTarget(rt); r.render(sc, cam); } b.hd.visible = b.hr.visible = true; e.uniforms.uFlat.value = 0;
      // the four levels of a body share their corners: the second for a doll at arm's length, the third for one down the street
      const P = [], U = [], S = [], X = [[], []]; for (const [m, at] of [[b.m, l => bodyGeo('o', b.gv, l)], [b.hd, l => headGeo(b.gh, l, b.of, b.hk)]]) { const A = m.geometry.attributes, n = A.position.count, i0 = P.length / 3, hd = m === b.hd; for (let k = 0; k < n; k++) { m.getVertexPosition(k, V); V.applyMatrix4(m.matrixWorld); P.push(V.x, V.y, V.z); U.push(A.aUv.getX(k), A.aUv.getY(k)); const g = A.aRA.getX(k); S.push(hd ? g === 4 ? 2 : 1 : g === 3 ? 1 : 0); } [hd ? 2 : 1, 2].forEach((l, q) => { const ix = at(l).index; for (let k = 0; k < ix.count; k++) X[q].push(ix.getX(k) + i0); }); } e.o.visible = false; this.D[i] = { P, U, S, X, i }; });
    rt.scissorTest = false; rt.viewport.set(0, 0, w * 4, w); this.uD.value = rt.texture; }
  /** weld a doll at e metres and smooth it; corners stay apart only where the pattern has a seam */
  doll({ P, U, S, X, i }, lv, e) { X = X[lv]; const M = new Map(), rep = new Int32Array(P.length / 3).fill(-1), Q = [], up = Int32Array.from({ length: P.length / 3 }, (_, k) => k), root = k => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; }; for (let t = 0; t < X.length; t += 3) { const a = root(X[t]); up[root(X[t + 1])] = a; up[root(X[t + 2])] = root(a); }
    for (const v of X) { if (rep[v] >= 0) continue; const k = v * 3, s = Math.round(P[k] / e) + ',' + Math.round(P[k + 1] / e) + ',' + Math.round(P[k + 2] / e); let q = M.get(s); if (q === undefined) { M.set(s, q = Q.length); Q.push([0, 0, 0, 0]); } const a = Q[q]; a[0] += P[k]; a[1] += P[k + 1]; a[2] += P[k + 2]; a[3]++; rep[v] = q; }
    const p = Q.map(a => [a[0] / a[3], a[1] / a[3], a[2] / a[3]]), n = p.map(() => [0, 0, 0]), o = { P: [], N: [], C: [], T: [], X: [], A: [] }, C = new Map(), F = new Set(), put = v => { const q = rep[v], s = root(v) * 65536 + q; let c = C.get(s); if (!c) { C.set(s, c = { i: C.size, q, u: 0, v: 0, s: 0, n: 0, l: new Set() }); } if (!c.l.has(v)) { c.l.add(v); c.u += U[v * 2]; c.v += U[v * 2 + 1]; c.s += S[v] ? 1 : 0; c.n++; } return c.i; };
    for (let t = 0; t < X.length; t += 3) { if (S[X[t]] === 2) continue; const a = rep[X[t]], b = rep[X[t + 1]], c = rep[X[t + 2]]; if (a === b || b === c || a === c) continue; const m = Math.min(a, b, c), f = (m === a ? [a, b, c] : m === b ? [b, c, a] : [c, a, b]).join(); if (F.has(f)) continue; F.add(f); o.X.push(put(X[t]), put(X[t + 1]), put(X[t + 2])); const u = p[a], v = p[b], w = p[c], x = [v[0] - u[0], v[1] - u[1], v[2] - u[2]], y = [w[0] - u[0], w[1] - u[1], w[2] - u[2]], z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; for (const j of [a, b, c]) for (let k = 0; k < 3; k++) n[j][k] += z[k]; }
    for (const c of C.values()) { const a = p[c.q], l = Math.hypot(...n[c.q]) || 1; o.P.push(...a); o.N.push(...n[c.q].map(v => v / l)); o.C.push(1, 1, 1); o.T.push((i + clamp(c.u / c.n, .002, .998)) / 4, clamp(c.v / c.n, .002, .998), .75, c.s / c.n * 8); o.A.push(.72 + .28 * clamp(a[1] / 1.1)); } return o; }
  geo(o, A) { const n = o.P.length / 3, g = new THREE.InstancedBufferGeometry(), no = new Int8Array(n * 4), k4 = new Uint8Array(n * 4), t = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { no[i * 4 + k] = Math.round(clamp(o.N[i * 3 + k], -1, 1) * 127); k4[i * 4 + k] = Math.round(Math.sqrt(clamp(o.C[i * 3 + k])) * 255); } k4[i * 4 + 3] = Math.round(clamp(A[i]) * 255); if (o.T[i * 4 + 2] > .4 && o.T[i * 4 + 2] < .6) for (let k = 0; k < 3; k++) k4[i * 4 + k] = Math.round(clamp(o.C[i * 3 + k]) * 255); for (let k = 0; k < 3; k++) t[i * 4 + k] = Math.round(o.T[i * 4 + k] * 65535); t[i * 4 + 3] = Math.round(clamp(o.T[i * 4 + 3] / 8) * 65535); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(k4, 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(t, 4, true)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(o.X) : new Uint16Array(o.X), 1)); return g; }
  mesh(g, cap, lt) { for (const k of ['iO', 'iA', 'iB', 'iC', 'iD']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); const m = std({ color: 0xffffff, roughness: .05, side: THREE.DoubleSide }, { key: 'shopfit', snow: false, uniforms: { ...RMU, ...MIR, uSh: this.uS, uDo: this.uD, uLt: { value: new THREE.Vector3(lt[0], lt[1], lt[2]) }, uLs: { value: lt[3] } }, vhead: VH, vert: VV, head: MIRROR + '\n' + FH, color: FC, patch: s => { this.patch(s); s.fragmentShader = s.fragmentShader.replace('#include <logdepthbuf_fragment>', FM0 + '\n#include <logdepthbuf_fragment>'); } }); const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.castShadow = false; M.receiveShadow = true; M.visible = false; M.matrixAutoUpdate = false; M.name = 'shopfit'; this.scene.add(M); return M; }
  /** after the bake: one drawing for every trade that is on a street, and the mannequins in two weights */
  build(sheet, all) { this.uS.value = sheet; const by = new Map(); for (const u of this.U) { const k = NAMES[u.rm]; let a = by.get(k); if (!a) by.set(k, a = []); a.push(u); } this.M = []; const Q = [...by.keys()].filter(k => this.R.has(k)), men = [], step = () => { do { const k = Q.shift(); if (!k) break; const e = this.R.get(k), L = by.get(k), lt = DEF[k].lt, A = airy(e.P, e.N, e.X);
        // whoever is in stands as a card that turns to the eye
        DEF[k].P.forEach(([x, z, s], j) => { const n0 = e.P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { e.P.push(x, 0, -z); e.N.push(0, 0, 1); e.C.push({ w: 0, c: 4, s: 8 }[s] / 16, j / 4, s === 'w' ? .8 : .62); e.T.push(u, v, .5, 0); } e.X.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3); }); const AA = new Float32Array(e.P.length / 3).fill(1); AA.set(A);
        this.M.push({ L, m: [this.mesh(this.geo(e, AA), Math.min(L.length, 40), lt)] }); this.tri = (this.tri || 0) + e.X.length / 3; (this.per = this.per || {})[k] = e.X.length / 3; for (const u of L) for (const q of e.men) if (Math.abs(q.x - u.A[1]) < u.A[0] + .1) men.push([u, q]); this.R.delete(k); } while (all && Q.length); if (Q.length) return setTimeout(step, 40);
      const lt=DEF.cloth.lt, dolls=(this.D||[]).filter(Boolean);
      const addDoll=d=>{ const L = men.filter(([u, q], i) => Math.floor(h11(f32(u.C[0] * 1.7 + q.x * 3.1 + i % 3)) * 3.999) === d.i).map(([u, q]) => ({ ...u, doll: [q.x, q.z, q.yaw, .05 + h11(f32(u.C[0] * 2.3 + q.x)) * .9] })); if (!L.length) return; const a = this.doll(d, 0, .012), b = this.doll(d, 1, .012); this.per['doll' + d.i] = [a.X.length / 3, b.X.length / 3]; this.M.push({ L, d: 1, m: [this.mesh(this.geo(a, a.A), Math.min(L.length, 40), lt), this.mesh(this.geo(b, b.A), Math.min(L.length, 80), lt)] });
      };
      const finish=()=>{
        while(dolls.length) {
          addDoll(dolls.shift());
          if(!all && dolls.length) return setTimeout(finish,40);
        }
        this.D=null;
        this.at[0]=1e9;
        this.on=1;
        if(all) RMU.uFrR.value=REAL;
        else {
          W.warm && W.warm();
          setTimeout(()=>{ RMU.uFrR.value=REAL; },900);
        }
      };
      if(all) finish();
      else setTimeout(finish,40);
    };
    step();
  }
  finish() { }
  update(cam, fr) { if (!this.on) return; const px = cam.position.x, pz = cam.position.z, S = this.fr2; if (Math.hypot(px - this.at[0], pz - this.at[1]) > 1.5) { this.at = [px, pz]; for (const e of this.M) e.N = e.L.filter(u => Math.hypot(u.x - px, u.z - pz) < REAL + 5); }
    for (const e of this.M) { const n = e.m.map(() => 0), C = e.m.map(m => m.geometry.attributes); for (const u of e.N) { if ((px - u.x) * Math.sin(u.O[3]) + (pz - u.z) * Math.cos(u.O[3]) < .05) continue; S.center.set(u.x - Math.sin(u.O[3]) * 2, u.y + 1.6, u.z - Math.cos(u.O[3]) * 2); S.radius = Math.min(u.A[0], 3.2) + 2.4 + (u.A[0] > 3.2 ? u.A[0] : 0); if (fr && !fr.intersectsSphere(S)) continue; const near = e.m.length < 2 || Math.hypot(u.x - px, u.z - pz) < 13 ? 0 : 1, i = n[near], a = C[near]; if (i >= a.iO.count) continue; a.iO.array.set(u.O, i * 4); a.iA.array.set(u.A, i * 4); a.iB.array.set(u.B, i * 4); a.iC.array.set(u.C, i * 4); if (u.doll) a.iD.array.set(u.doll, i * 4); n[near]++; }
      e.m.forEach((m, k) => { const g = m.geometry; m.visible = n[k] > 0; g.instanceCount = n[k]; if (n[k]) for (const q of ['iO', 'iA', 'iB', 'iC', 'iD']) { const a = g.attributes[q]; a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * 4); a.needsUpdate = true; } }); } }
}
