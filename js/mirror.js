// mirror.js — what glass and paint actually see: the street around the player drawn into a cube a face at a time, used in place of an invented skyline
import { THREE, G, V3 } from './core.js';
import { oneDepth } from './mem.js';
import { heightAt } from './world.js';

export const MIR = { uMir: { value: null }, uMirP: { value: new THREE.Vector4(0, -900, 0, 0) } };
/** GLSL: rgb what is seen along R from P, a how much of it is town rather than sky (0 where the cube has nothing to say) */
export const MIRROR = `uniform samplerCube uMir; uniform vec4 uMirP;
vec4 mirror(vec3 P,vec3 R,float rough) {
  if(uMirP.w<.01) return vec4(0.);
  vec3 o=P-uMirP.xyz;
  float l=length(o),k=uMirP.w*(1.-smoothstep(30.,52.,l));
  if(k<.01) return vec4(0.);
  // Approximate the block around the moving probe by a box, with its floor
  // just below street level. Fade into the far field at its boundary.
  vec3 hi=vec3(13.,16.,13.),lo=vec3(-13.,-3.2,-13.);
  vec3 side=mix(vec3(-1.),vec3(1.),step(vec3(0.),R));
  vec3 farT=(mix(lo,hi,step(vec3(0.),R))-o)*side/max(abs(R),vec3(.0001));
  float exitDist=min(farT.x,min(farT.y,farT.z));
  vec3 ratio=max(o/hi,o/lo);
  float inside=1.-smoothstep(.48,.97,max(ratio.x,max(ratio.y,ratio.z)));
  vec3 approx=normalize(R*13.+o*min(1.,7./max(l,.01)));
  vec3 d=mix(approx,normalize(o+R*max(exitDist,.01)+vec3(1.e-5)),inside);
  vec4 s=textureLod(uMir,d,rough*(6.0+1.5*(1.-rough)));
  return vec4(min(s.rgb/max(s.a,.02),vec3(mix(5.,2.4,uNight))),sat(s.a)*k);
}`;
/** options for std() materials that lie in the rain: once wet they show the street upside down, blurred by their grain */
export const WET = head => ({ uniforms: MIR, head: head + '\n' + MIRROR, patch: s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n if(uWet>.05&&material.roughness<.55){ vec4 mr=mirror(vWP,wNorm(reflect(-geometryViewDir,geometryNormal)),material.roughness); radiance=mix(radiance,mr.rgb,mr.a*smoothstep(.55,.35,material.roughness)); }'); } });
const NONE = new THREE.CubeTexture([0, 0, 0, 0, 0, 0].map(() => { const c = document.createElement('canvas'); c.width = c.height = 1; return c; })); NONE.needsUpdate = true; MIR.uMir.value = NONE;

export class Mirror {
  constructor(r, scene, sky, q) { this.r = r; this.scene = scene; this.sky = sky; this.at = new V3(0, -900, 0); this.next = new V3(); this.f = 9; this.age = 99; this.set(q); }
  set(q) { this.n = q.mir || 0; for (const c of this.C || []) c.rt.dispose(); this.C = null; MIR.uMir.value = NONE; MIR.uMirP.value.w = 0; this.f = 9; this.age = 99; if (!this.n) return;
    const mk = () => { const rt = new THREE.WebGLCubeRenderTarget(this.n, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.35, 240, rt); cc.coordinateSystem = this.r.coordinateSystem; cc.updateCoordinateSystem(); return { rt, cc }; }; this.C = [mk(), mk()]; oneDepth(this.r, this.C.map(c => c.rt)); this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.cl = new THREE.Color(); }
  /** call before the frame's own culling: parts = things with update(camera, frustum); hide = what must not see itself */
  update(p, dt, parts, hide, all = false) { if (!this.C) return; const lit = Math.round(this.sky.hour * 4) + this.sky.season + Math.round(G.uWet.value * 4) + Math.round(G.uSnow.value * 4); this.age += dt; const far = p.distanceToSquared(this.at); if (this.f > 5) { if (!all && far < 2.2 && this.age < 1.6 && lit === this.lit) return; this.f = 0; this.lit = lit; this.next.copy(p); this.next.y = Math.max(p.y, heightAt(p.x, p.z) + 1.1); if (far > 900) MIR.uMirP.value.w = 0; }
    const r = this.r, B = this.C[1], sc = this.scene, vis = hide.filter(o => o && o.visible), old = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate, su = this.sky.sun.shadow.needsUpdate, bg = sc.background, a0 = r.getClearAlpha(), was = MIR.uMir.value, lb = G.uLB.value; r.getClearColor(this.cl); for (const o of vis) o.visible = false; sc.background = null; r.setClearColor(0, 0); r.autoClear = true; if (!all) { r.shadowMap.autoUpdate = false; this.sky.sun.shadow.needsUpdate = false; } G.uLB.value = 0; const w0 = MIR.uMirP.value.w; if (all) MIR.uMirP.value.w = 0;
    B.cc.position.copy(this.next); B.cc.updateMatrixWorld(true);
    do { const c = B.cc.children[this.f]; c.updateMatrixWorld(true); c.matrixWorldInverse.copy(c.matrixWorld).invert(); this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); const v = { position: B.cc.position, quaternion: c.quaternion, matrixWorld: c.matrixWorld, matrixWorldInverse: c.matrixWorldInverse, projectionMatrix: c.projectionMatrix, fov: 90 }; for (const q of parts) q.update(v, this.fr); B.rt.texture.generateMipmaps = this.f === 5; r.setRenderTarget(B.rt, this.f); r.clear(); r.render(sc, c); this.f++; if (all) r.getContext().finish(); } while (all && this.f < 6);
    r.setRenderTarget(old); r.autoClear = ac; r.shadowMap.autoUpdate = sh; this.sky.sun.shadow.needsUpdate = su; sc.background = bg; r.setClearColor(this.cl, a0); for (const o of vis) o.visible = true; MIR.uMir.value = was; MIR.uMirP.value.w = w0; G.uLB.value = lb;
    if (this.f > 5) { this.C.reverse(); this.at.copy(this.next); this.age = 0; MIR.uMir.value = B.rt.texture; MIR.uMirP.value.set(this.at.x, this.at.y, this.at.z, 1); } }
}
