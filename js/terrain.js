// terrain.js — ground: height field on the GPU, distance-field roads and rivers, surface shading, horizon mountains
import { MIR, MIRROR } from './mirror.js';
import { THREE, OCC, G, std, glc, clamp, lerp, sstep, hash2 } from './core.js';
import { W, heightAt, farHeight } from './world.js';

/** Draws every road, river, trail and building footprint as signed distance into one texture (R road, G water, B trail, A building). */
export function bakeSDF(renderer, mpp) {
  const w = Math.round((W.x1 - W.x0) / mpp), h = Math.round((W.z1 - W.z0) / mpp), rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const S = []; const add = (a, b, hw, k) => S.push(a[0], a[1], b[0], b[1], hw, k);
  for (const r of W.roads) for (let i = 1; i < r.p.length; i++) add(r.p[i - 1], r.p[i], r.w, r.trail || r.dirt ? 2 : 0); for (const a of [...W.aprons || [], ...W.lotA || []]) add([a[0], a[1]], [a[2], a[3]], a[4], 0);
  for (const v of W.rivers) for (let i = 1; i < v.q.length; i++) add(v.q[i - 1], v.q[i], v.hw, 1);
  for (const t of W.trails) for (let i = 1; i < t.p.length; i++) add(t.p[i - 1], t.p[i], .75, 2);
  for (const b of W.b) if (!b.retired) for (let i = 0; i < b.p.length; i++) add(b.p[i], b.p[(i + 1) % b.p.length], 0, 3);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(S), 6); g.setAttribute('ab', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('hk', new THREE.InterleavedBufferAttribute(ib, 2, 4)); g.instanceCount = S.length / 6;
  const opt = { blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, uniforms: G, side: THREE.DoubleSide };
  const m = new THREE.ShaderMaterial({ ...opt, vertexShader: `attribute vec4 ab; attribute vec2 hk; uniform vec4 uWorld; varying vec2 p; varying vec4 s; varying vec2 k; void main(){ vec2 d=ab.zw-ab.xy; float L=max(length(d),1e-3); d/=L; float R=hk.x+12.; vec2 c=(ab.xy+ab.zw)*.5; p=c+d*position.x*(L*.5+R)+vec2(-d.y,d.x)*position.y*R; s=ab; k=hk; gl_Position=vec4((p-uWorld.xy)/uWorld.zw*2.-1.,0.,1.); }`,
    fragmentShader: `varying vec2 p; varying vec4 s; varying vec2 k; void main(){ vec2 d=s.zw-s.xy; float t=clamp(dot(p-s.xy,d)/max(dot(d,d),1e-4),0.,1.); float q=length(p-s.xy-d*t)-k.x; vec4 o=vec4(90.); if(k.y<.5)o.r=q; else if(k.y<1.5)o.g=q; else if(k.y<2.5)o.b=q; else o.a=q; gl_FragColor=o; }` });
  const sc = new THREE.Scene(), cam = new THREE.Camera(), me = new THREE.Mesh(g, m); me.frustumCulled = false; sc.add(me);
  for (const p of W.ponds) { // ponds: exact polygon distance
    const n = p.length, xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.min(...xs) - 10, x1 = Math.max(...xs) + 10, z0 = Math.min(...zs) - 10, z1 = Math.max(...zs) + 10; const pm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...opt, uniforms: { ...G, P: { value: p.map(q => new THREE.Vector2(...q)) }, b: { value: new THREE.Vector4(x0, z0, x1, z1) } }, vertexShader: `uniform vec4 b,uWorld; varying vec2 p; void main(){ p=mix(b.xy,b.zw,position.xy*.5+.5); gl_Position=vec4((p-uWorld.xy)/uWorld.zw*2.-1.,0.,1.); }`, fragmentShader: `uniform vec2 P[${n}]; varying vec2 p; void main(){ float d=1e9; float s=1.; for(int i=0,j=${n - 1};i<${n};j=i++){ vec2 e=P[j]-P[i],w=p-P[i]; vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); d=min(d,dot(b,b)); bvec3 c=bvec3(p.y>=P[i].y,p.y<P[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s=-s; } gl_FragColor=vec4(90.,s*sqrt(d),90.,90.); }` })); pm.frustumCulled = false; sc.add(pm); }
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(90, 90, 90), 90); renderer.autoClear = true; renderer.clear(); renderer.autoClear = false; renderer.render(sc, cam); renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca); renderer.autoClear = ac; g.dispose(); return rt.texture;
}
/** land cover: R forest, G grass/field, B paved, A how built-up the block is */
function landTexture() {
  const L = W.land, w = L.w >> 1, h = L.h >> 1, d = new Uint8Array(w * h * 4), u = new Float32Array(w * h), sx = w / (W.x1 - W.x0), sz = h / (W.z1 - W.z0);
  for (const b of W.b) { if (b.retired) continue; const i = (b.cx - W.x0) * sx | 0, j = (b.cz - W.z0) * sz | 0, R = 9; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const a = i + x, c = j + y; if (a < 0 || c < 0 || a >= w || c >= h) continue; const q = 1 - Math.hypot(x, y) / (R + 1); if (q > 0) u[c * w + a] += q * q * .55; } }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; for (let c = 0; c < 3; c++) { const a = (j * 2 * L.w + i * 2) * 4 + c; d[k + c] = (L.d[a] + L.d[a + 4] + L.d[a + L.w * 4] + L.d[a + L.w * 4 + 4]) / 4; } d[k + 3] = clamp(u[j * w + i], 0, 1) * 255; }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; W.urban = { w, h, d }; return t;
}
export const urbanAt = (x, z) => { const U = W.urban, i = clamp((x - W.x0) / (W.x1 - W.x0) * U.w | 0, 0, U.w - 1), j = clamp((z - W.z0) / (W.z1 - W.z0) * U.h | 0, 0, U.h - 1); return U.d[(j * U.w + i) * 4 + 3] / 255; };
function heightTextures() {
  const { H, nx, nz, g } = W, ht = new THREE.DataTexture(H, nx, nz, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.needsUpdate = true;
  // Heightfields have an upward normal. Mobile only stores X/Z.
  const stride = W.lowq ? 2 : 4;
  const n = new Uint8Array(nx * nz * stride); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = H[j * nx + Math.max(0, i - 1)], b = H[j * nx + Math.min(nx - 1, i + 1)], c = H[Math.max(0, j - 1) * nx + i], e = H[Math.min(nz - 1, j + 1) * nx + i]; let x = (a - b) / (2 * g), z = (c - e) / (2 * g); const l = Math.sqrt(x*x+1+z*z), k = (j * nx + i) * stride; n[k] = (x / l * .5 + .5) * 255; n[k + (stride===2?1:2)] = (z / l * .5 + .5) * 255;
    if(stride===4){ n[k+1]=255/l; n[k+3]=255; } }
  const nt = new THREE.DataTexture(n, nx, nz, stride===2 ? THREE.RGFormat : THREE.RGBAFormat); nt.unpackAlignment=1; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true; return [ht, nt];
}
// forest colours shared by the ground, the far mountains and the trees, so nothing pops where one hands over to the next
export const FOREST = `
vec3 forestTint(float n,float m){ // n: species patches, m: small variation
  vec3 pine=mix(${glc('#183025')},${glc('#36513b')},m);
  vec3 sp=mix(${glc('#56702f')},${glc('#8fa04a')},m), su=mix(${glc('#273c22')},${glc('#465b33')},m), au=mix(mix(${glc('#6c4125')},${glc('#b78539')},m),mix(${glc('#733725')},${glc('#a95230')},m),smoothstep(.45,.7,n*.6+m*.4)), wi=mix(${glc('#4a3f36')},${glc('#6c5d50')},m);
  vec3 dec=sp*uSeason.x+su*uSeason.y+au*uSeason.z+wi*uSeason.w; return mix(pine,dec,smoothstep(.40,.50,n)); }`;
export class Terrain {
  restoreGL(renderer,q){
    const [ht,nt]=heightTextures();
    this.U.uH.value=ht;
    this.U.uNrm.value=this.nt=nt;
    this.U.uSdf.value=this.sdf=bakeSDF(renderer,q.sdf);
  }
  constructor(scene, renderer, q) {
    this.sdf = renderer.isNativeGPU?null:bakeSDF(renderer, q.sdf); const [ht, nt] = renderer.isNativeGPU?[null,null]:heightTextures(), land = landTexture(); this.land = land; this.nt = nt; G.uLandT.value = land;
    const U = { uH: { value: ht }, uNrm: { value: nt }, uSdf: { value: this.sdf }, uLand: { value: land }, uVeg: G.uVeg }; this.U = U;
    const mat = std({ color: 0xffffff, roughness: 1, metalness: 0 }, { uniforms: U, key: 'terrain', reflectivity: 'smoothstep(.20,.85,uWet)*(1.-smoothstep(.085,.39,material.roughness))', snow: false,
      vhead: `uniform sampler2D uH; attribute vec3 iOff; uniform vec4 uWorld; varying float vSk;`, 
      patch: s => { s.uniforms.uWorld = G.uWorld; Object.assign(s.uniforms, MIR); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n if(material.roughness<.5){ vec4 mr=mirror(vWP,wNorm(reflect(-geometryViewDir,geometryNormal)),material.roughness); radiance=mix(radiance,mr.rgb,mr.a*smoothstep(.5,.3,material.roughness)); }'); },
      vert: `ivec2 gi=ivec2(iOff.xy+position.xz); gi=clamp(gi,ivec2(0),ivec2(${W.nx - 1},${W.nz - 1})); float hh=texelFetch(uH,gi,0).r; transformed=vec3(uWorld.x+float(gi.x)*${W.g.toFixed(1)},hh-position.y*iOff.z,uWorld.y+float(gi.y)*${W.g.toFixed(1)});`,
      head: MIRROR + `
uniform sampler2D uNrm,uSdf,uLand,uVeg;` + FOREST + `
      vec2 brick(vec2 p,out float id,out float e){ p.x+=.5*step(1.,mod(p.y,2.)); vec2 i=floor(p),f=fract(p); id=h21(i); vec2 q=min(f,1.-f); e=min(q.x*2.,q.y); return i; }`,
      color: `{
      vec2 wp=vWP.xz; vec2 tu=(wp-uWorld.xy)/uWorld.zw; float dist=distance(vWP,cameraPosition); float near=1.-smoothstep(25.,70.,dist), mid=1.-smoothstep(90.,260.,dist);
      vec4 sd=texture2D(uSdf,tu); if(sd.g<0. && sd.r>0.35) discard;
      ${(nt ? nt.format===THREE.RGFormat : W.lowq) ?
        'vec2 slopeXZ=texture2D(uNrm,tu).rg*2.-1.; vec3 N=normalize(vec3(slopeXZ.x,sqrt(max(.0001,1.-dot(slopeXZ,slopeXZ))),slopeXZ.y));' :
        'vec3 N=normalize(texture2D(uNrm,tu).xyz*vec3(2.,1.,2.)-vec3(1.,0.,1.));'} 
      vec4 land=texture2D(uLand,tu);
      vec4 n1=texture2D(uNoise,wp*.0125), n2=texture2D(uNoise,wp*.11), n3=texture2D(uNoise,wp*.73), n0=texture2D(uNoise,wp*.0021);
      vec4 vg=texture2D(uVeg,tu); float spc=.45+(vg.r-.34)*.55+(n1.r-.5)*.22; float forest=land.r, grass=land.g, paved=land.b, urb=land.a;
      float slope=1.-N.y; float ro=.95; vec3 c; vec3 bump=vec3(0.);
      // --- wild ground, built from the baked relief
      vec2 rp=mat2(.8,.6,-.6,.8)*wp; vec4 dE=det(3.,wp/2.6),dE2=det(3.,rp/8.7); float eT=(.34+1.02*mix(dE.b,dE2.b,.35))*mix(.42,1.10,dE.a);
      vec3 soil=mix(${glc('#5b4936')},${glc('#8d785b')},n2.r*.5+n3.g*.2+dE.b*.3)*eT;
      vec4 dG=det(4.,wp/1.55),dG2=det(4.,rp/4.3); float gT=(.36+1.12*mix(dG.b,dG2.b,.4))*mix(.42,1.16,mix(dG.a,dG2.a,.4))*1.10;
      vec3 gSp=mix(${glc('#4b5a33')},${glc('#737b4c')},n2.r), gSu=mix(${glc('#37452a')},${glc('#56633c')},n2.r), gAu=mix(${glc('#5b5337')},${glc('#7f734d')},n2.r*.7+dG.b*.3), gWi=mix(${glc('#8d7e59')},${glc('#a4946c')},n2.r);
      vec3 gr=gSp*uSeason.x+gSu*uSeason.y+gAu*uSeason.z+gWi*uSeason.w; gr=mix(gr,gr*vec3(.72,.86,.60),smoothstep(.45,.7,n1.b)*.5*(uSeason.z+uSeason.x)); gr*=gT; float bare=smoothstep(.54,.74,n1.a+n2.b*.18+(.55-dG.a)*.22); bare=max(bare,smoothstep(.35,.85,vg.b+(n2.r-.5)*.5)*.8); gr=mix(gr,soil,bare*.85); bump+=mix(vec3(dG.x-.5,0.,dG.y-.5)*1.5,vec3(dE.x-.5,0.,dE.y-.5)*1.7,bare);
      vec4 dL=det(6.,wp/2.9),dL2=det(6.,rp/4.1); vec3 leafA=mix(mix(${glc('#5c3d22')},${glc('#8d6a3a')},dL.b),mix(${glc('#74492e')},${glc('#a88a52')},fract(dL.b*3.7)),step(.55,fract(dL.b*7.1))),leafB=mix(${glc('#4d3621')},${glc('#86683f')},dL2.b); vec3 lt=soil*.62; lt=mix(lt,leafB*.85,dL2.a*.92); lt=mix(lt,leafA,dL.a); { float lm=dot(lt,vec3(.4,.4,.2)); lt=mix(lt,vec3(.118,.074,.040)*(.75+.5*n2.r),mix(.42,.62,smoothstep(.002,.010,fwidth(wp.x)+fwidth(wp.y)))*uSeason.z); lt*=.86+.22*n3.r; } lt=mix(lt,mix(${glc('#5a4127')},${glc('#8a6536')},n2.r*.6+n3.a*.4)*.80,smoothstep(18.,60.,dist)*.85); lt=mix(lt,lt*vec3(.80,.72,.66),uSeason.w);
      vec3 litter=mix(lt,mix(soil*.7,gr*.8,.55),.55*(uSeason.x+uSeason.y)); vec3 canopy=forestTint(spc,n2.r)*mix(.62,1.12,n2.g*.4+n1.a*.6);
      float fw_=smoothstep(.3,.6,forest+(n3.r-.5)*.25); bump=mix(bump,vec3(dL.x-.5,0.,dL.y-.5)*1.6*dL.a+vec3(dL2.x-.5,0.,dL2.y-.5)*1.1,fw_);
      vec3 ff=mix(canopy*.74,litter,1.-smoothstep(110.,300.,dist)); 
      // crop rows on the open slopes
      float field=smoothstep(.35,.7,grass+(1.-urb)*.55-forest)*(1.-paved)*smoothstep(82.,100.,vWP.y); float rw=n0.a*6.28; vec2 rd=vec2(cos(floor(rw*2.)*.8),sin(floor(rw*2.)*.8)); float rows=mix(.5,sin(dot(wp,rd)*5.2)*.5+.5,smoothstep(.55,.18,fwidth(dot(wp,rd)))); vec3 crop=mix(soil*.9,gr,smoothstep(.25,.75,rows+n3.r*.3)); c=mix(gr,crop,field*mid*smoothstep(.52,.60,n0.g+n0.r*.2)*.85);
      c=mix(c,ff,fw_); float rk=smoothstep(.30,.48,slope+(n2.a-.5)*.2)*(1.-forest*.45); if(rk>.01){ vec2 sd2=normalize(N.xz+1e-4); vec2 ar=pow(abs(sd2),vec2(4.)); ar=vec2(step(.5+(n3.r-.5)*.25,ar.x/(ar.x+ar.y)),0.); ar.y=1.-ar.x; vec2 rux=vec2(wp.y,vWP.y*1.15),ruz=vec2(wp.x,vWP.y*1.15); vec4 dR=det(5.,rux/5.2)*ar.x+det(5.,ruz/5.2)*ar.y,dR2=det(5.,rux/14.)*ar.x+det(5.,ruz/14.)*ar.y; vec3 rock=mix(${glc('#5b564e')},${glc('#9a9184')},dR.b*.55+dR2.b*.35+n2.a*.1)*mix(.35,1.1,dR.a); rock=mix(rock,gr*.7,smoothstep(.5,.75,n2.g*.6+n3.a*.4)*.5); c=mix(c,rock,rk); bump=mix(bump,vec3(-sd2.y,0.,sd2.x)*(dR.x-.5)*2.2+vec3(sd2.x,0.,sd2.y)*(dR.y-.5)*2.2,rk); }
      // --- cut and fill between house plots is held by battered stone walls
      float rwall=smoothstep(.10,.30,urb+paved*.6)*smoothstep(.27,.36,slope)*(1.-smoothstep(.5,.8,forest)); float cope_=0.; { float q_=rwall+(n2.r-.5)*.10,a_=max(fwidth(q_),.02); rwall=smoothstep(.46-a_,.46+a_,q_); cope_=rwall*(1.-smoothstep(.62-a_,.62+a_,q_)); } if(rwall>.01){ vec2 hd2=normalize(N.xz+1e-4); vec2 aw=pow(abs(hd2),vec2(5.)); aw/=aw.x+aw.y; float pk=step(.5,aw.x); vec2 wb; vec3 sw=gyeon(vec2(mix(wp.x,wp.y,pk),vWP.y*1.12),max(fwidth(wp.x),fwidth(vWP.y)),wb); sw=mix(sw,vec3(.27,.262,.245)*(.7+.5*n2.a),cope_*.85); c=mix(c,sw,rwall); bump=mix(bump,vec3(-hd2.y,0.,hd2.x)*wb.x*mix(-1.,1.,step(0.,mix(-hd2.y,hd2.x,pk)))+vec3(0.,wb.y,0.),rwall*.9); }
      // --- built-up ground: every yard and alley is its own patch of concrete, blockwork, old asphalt or packed gravel
      /* the land map is a coarse grid: averaged over 9 m its steps do not show as scallops along a lawn */ vec4 lS=land; if(dist<170.){ vec2 o_=vec2(4.5)/uWorld.zw; lS=land*.2+.13*(texture2D(uLand,tu+vec2(o_.x,0.))+texture2D(uLand,tu-vec2(o_.x,0.))+texture2D(uLand,tu+vec2(0.,o_.y))+texture2D(uLand,tu-vec2(0.,o_.y)))+.07*(texture2D(uLand,tu+o_)+texture2D(uLand,tu-o_)+texture2D(uLand,tu+vec2(o_.x,-o_.y))+texture2D(uLand,tu+vec2(-o_.x,o_.y))); }
      float slab=smoothstep(.13,.34,urb+lS.b*.8+(n2.r-.5)*.09)*(1.-smoothstep(.35,.6,forest))*(1.-smoothstep(mix(.022,.055,smoothstep(.3,.6,paved)),mix(.062,.105,smoothstep(.3,.6,paved)),slope)); { float open=sd.a+(n2.r-.5)*.8+(n3.r-.5)*.5; float rdg=sd.r+(n2.g-.5)*.4+(n3.r-.5)*.35; slab*=max(smoothstep(.40,.60,lS.b+(n2.r-.5)*.05),1.-smoothstep(2.9,3.5,open)*smoothstep(1.3,1.8,rdg)*(1.-smoothstep(.27,.40,urb+(n1.r-.5)*.08))); } float stp=1.-smoothstep(9.6,10.2,length(wp-vec2(14.,-1292.))), ter=1.-smoothstep(43.,43.4,length(wp-vec2(92.,-1312.))+(n3.r-.5)*.5); float apr=1.-smoothstep(17.,20.,length((wp-vec2(520.,-803.))*vec2(1.,1.35))+(n2.r-.5)*3.); { float gn=lS.g*(1.-lS.b)+(n2.r-.5)*.06+(n3.r-.5)*.08+(n3.g-.5)*.06; slab*=1.-smoothstep(.53,.65,gn); } slab=max(slab,max(stp*(1.-smoothstep(.22,.36,slope)),max(ter,apr)*(1.-smoothstep(.10,.2,slope)))); float slabE=0.; { float fn=(texture2D(uNoise,wp*2.9).r-.5)*.40+(n3.g-.5)*.26+(n2.g-.5)*.08; float ew=mix(.035,.16,smoothstep(12.,90.,dist)); float s0=slab+fn*(1.-abs(slab*2.-1.)); slabE=(1.-smoothstep(.0,.16,abs(s0-.47)))*near; slab=smoothstep(.5-ew,.5+ew,s0); }
      vec3 con=vec3(.2); float seam=1.-smoothstep(14.,34.,dist); if(slab>.01){ vec2 vq=wp/12.5; vec2 vi=floor(vq),vf=fract(vq); float d1=9.,d2=9.; vec2 id=vec2(0.); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 o=vec2(float(x),float(y)); vec2 r=o+.12+.76*h22(vi+o)-vf; float d=max(abs(r.x),abs(r.y))*.6+length(r)*.4; if(d<d1){d2=d1;d1=d;id=vi+o;} else if(d<d2) d2=d; } float ed=(d2-d1)*12.5; vec3 h3=vec3(h21(id),h21(id+17.3),h21(id+41.7)); float ra=floor(h3.y*6.)*.32; vec2 lp=mat2(cos(ra),-sin(ra),sin(ra),cos(ra))*wp; vec2 gx=dFdx(wp),gy=dFdy(wp); float px=max(length(gx),length(gy)); 
        vec4 dC=detG(1.,lp/3.3+h3.xy,gx/3.3,gy/3.3); vec3 cc=mix(${glc('#858178')},${glc('#aaa498')},h3.z*.5+n1.a*.2+dC.b*.3)*(.62+.62*dC.b)*mix(.45,1.05,dC.a); vec2 jq=abs(fract(lp/2.8)-.5)*2.8; float jt=smoothstep(1.4-.012-px,1.4-.004,max(jq.x,jq.y)); cc*=1.-jt*.34*near;  
        vec4 dA=detG(2.,lp/1.15,gx/1.15,gy/1.15); vec3 oa=mix(${glc('#5e5c56')},${glc('#7a776f')},n2.r)*(.52+1.02*dA.b)*mix(.42,1.08,dA.a); 
        vec2 bq=lp/vec2(.22,.11); bq.x+=.5*step(1.,mod(bq.y,2.)); vec2 be=min(fract(bq),1.-fract(bq)); float bm=1.-min(smoothstep(.02,.07,be.x),smoothstep(.04,.14,be.y)); float bh=h21(floor(bq)); vec3 bk=mix(h3.z<.5?${glc('#8d8a86')}:${glc('#8f6a5c')},h3.z<.5?${glc('#a5a29c')}:${glc('#a4877a')},mix(.5,bh,smoothstep(.06,.015,px)))*(1.-bm*.45*smoothstep(.05,.012,px))*(.66+.62*dC.b); 
        vec4 dV=detG(3.,lp/1.5,gx/1.5,gy/1.5); vec3 gv=mix(${glc('#746a59')},${glc('#a09682')},n3.g*.4+n2.a*.3+dV.b*.3)*(.36+1.05*dV.b)*mix(.38,1.08,dV.a); 
        con=h3.x<.50?mix(cc,oa*1.15,.35):h3.x<.88?oa:h3.x<.92?bk:gv; { float cl=dot(con,vec3(.33)); con=mix(con,vec3(.188,.183,.172)*(cl/.2*.45+.55),.62); } con=mix(con*mix(1.,.80,seam),con,smoothstep(.0,.10+px,ed)); { float rg_=(dC.b-.5)*.34+(n3.r-.5)*.30+(n3.b-.5)*.10; con*=mix(1.,.84,smoothstep(.0,.055,n2.a*.6+n1.b*.4-.615+rg_*.30)); con*=mix(1.,1.09,smoothstep(.0,.05,n1.a*.55+n2.g*.45-.60+rg_*.26)); } float weed=smoothstep(.30,.0,ed)*smoothstep(.45,.7,n2.r)+smoothstep(.66,.74,n2.a*.7+n3.r*.3)*step(.80,h3.x)*1.2; con=mix(con,gr*.85,clamp(weed,0.,1.)*.75*(1.-paved)*(1.-uSeason.w*.4)); { vec2 oc=wp/2.7; vec2 oi=floor(oc),of_=fract(oc)-.5; float oh=h21(oi+91.); float od=length((of_-(vec2(h21(oi+3.),h21(oi+7.))-.5)*.6)*vec2(1.,.6+.8*oh))*2.7+(n3.r-.5)*.30+(texture2D(uNoise,wp*5.3).r-.5)*.16+(dC.b-.5)*.10; float osp=smoothstep(.045,.0,od-.05-.13*fract(oh*9.)); con*=1.-(.30*osp+.10*smoothstep(.16,.0,od-.05-.13*fract(oh*9.)))*step(.80,oh)*mix(near,1.,.3); vec2 pc=wp/7.3+3.; vec2 pi_=floor(pc),pf=fract(pc)-.5; float ph_=h21(pi_+47.); vec2 pw_=vec2(.10+.22*fract(ph_*7.),.08+.16*fract(ph_*13.)); vec2 pd=abs(pf-(vec2(fract(ph_*31.),fract(ph_*57.))-.5)*.35)-pw_; float pe=max(pd.x,pd.y)*7.3; con=mix(con,oa*mix(.72,1.15,fract(ph_*3.)),step(.62,ph_)*smoothstep(.02,-.02,pe)*near); con*=1.-.45*step(.62,ph_)*smoothstep(.035+px,.01,abs(pe))*near; float ck=abs(texture2D(uNoise,wp*.052+.3).r-.5)+abs(texture2D(uNoise,wp*.21).g-.5)*.10; con*=1.-.5*smoothstep(.0045+px*.05,.001,ck)*near; } if(stp>.01){ vec2 gq=wp/vec2(.4,.2); gq.x+=.5*step(1.,mod(gq.y,2.)); vec2 ge=min(fract(gq),1.-fract(gq))*vec2(.4,.2); float gm=1.-smoothstep(.003,.009+px,min(ge.x,ge.y)); vec2 g2=floor((floor(gq)-vec2(.5*step(1.,mod(gq.y,2.)),0.)+.5)*vec2(.4,.2)/4.8); vec3 gc=mix(${glc('#8c8983')},${glc('#aca89f')},h21(floor(gq)))*(.62+.62*dC.b)*(1.-gm*.5*smoothstep(.05,.012,px)); gc=mix(gc,gc*${glc('#a08a82')}*2.2,step(.5,mod(g2.x+g2.y,2.))*.55); con=mix(con,gc,stp); } con=mix(con,oa*.8,ter*(1.-stp)); vec4 dq=h3.x<.44?dC*.55+.225:h3.x<.66?dA:h3.x<.80?dC*.4+.3:dV; vec2 bn=(dq.xy-.5)*1.5; bn=vec2(dot(bn,vec2(cos(ra),sin(ra))),dot(bn,vec2(-sin(ra),cos(ra)))); bump=mix(bump,vec3(bn.x,0.,bn.y),slab); }
      { float sa=smoothstep(.25,.7,vg.g+(n2.r-.5)*.35)*(1.-stp); vec4 dS=det(3.,wp/3.1); con=mix(con,mix(${glc('#a48a64')},${glc('#c9b48c')},n2.r*.5+dS.b*.4)*(.62+.5*dS.b),sa*.9); slab=max(slab,sa*(1.-paved*.0)*(1.-smoothstep(.35,.6,forest))*(1.-smoothstep(.03,.08,slope))); }
      // steep cuts between house plots are held by dressed-stone walls
      float wl=smoothstep(.27,.35,slope)*smoothstep(.16,.34,urb)*(1.-forest)*(1.-rk); float cop2=0.; { float q_=wl+(n2.r-.5)*.10,a_=max(fwidth(q_),.02); wl=smoothstep(.46-a_,.46+a_,q_); cop2=wl*(1.-smoothstep(.62-a_,.62+a_,q_)); } if(wl>.01){ vec2 sd2=normalize(N.xz+1e-4); float pk=step(abs(sd2.y),abs(sd2.x)); vec2 wb; vec3 sw=gyeon(vec2(mix(wp.x,wp.y,pk),vWP.y*1.15),max(fwidth(wp.x)+fwidth(wp.y),fwidth(vWP.y)),wb); sw=mix(sw,vec3(.27,.262,.245)*(.7+.5*n2.a),cop2*.85); c=mix(c,sw,wl); slab*=1.-wl; bump=mix(bump,vec3(-sd2.y,0.,sd2.x)*wb.x*mix(-1.,1.,step(0.,mix(-sd2.y,sd2.x,pk)))+vec3(0.,wb.y,0.),wl); }
      c=mix(c,con,slab); { float eb=slabE*smoothstep(.25,.65,dE.b*.55+n3.r*.45+slabE*.2); c=mix(c,mix(soil*.85,gr*.8,smoothstep(.5,.75,n2.a)*.4),eb*.72*(1.-uSeason.w*.3)); c*=1.-slabE*.12; } ro=mix(ro,.88,slab);
      if(paved>.5&&urb<.5) c=mix(c,mix(${glc('#5c5a58')},${glc('#6c6a66')},n2.r)*(.85+.3*n3.r),smoothstep(.5,.8,paved)*.7);
      bump*=1.-.8*max(stp,ter);
      // --- trails
      float tr=smoothstep(.25,-.25,sd.b+(n3.r-.5)*.7); c=mix(c,mix(${glc('#7d6a50')},${glc('#a18b69')},n3.g),tr*.9);
      // --- asphalt
      float rw2=fwidth(sd.r)+.012; float ragged=smoothstep(.30,.12,urb)*.5+.10; float road=smoothstep(rw2,-rw2,sd.r+(n3.r-.5)*.34*ragged+(n3.g-.5)*.12*ragged); 
      float polished=0., voids=0., sealed=0.;
      if(road>0.){ vec4 dA=det(2.,wp/1.2); float ag=dA.b; vec3 as=mix(${glc('#3b3b3b')},${glc('#53524f')},n1.r*.4+n2.a*.4+n0.a*.2); as*=(.54+1.12*dA.b)*mix(.56,1.08,dA.a)*1.22; float lnp=mod(-sd.r-.35,3.15); float trk=exp(-(((abs(lnp-1.55)-.80)/.28)*((abs(lnp-1.55)-.80)/.28))); float oil=exp(-(((lnp-1.55)/.30)*((lnp-1.55)/.30)))*smoothstep(.35,.7,n2.r); as*=1.+trk*.15*(.4+n2.a)-oil*.22*mid; as*=1.+(texture2D(uNoise,wp*5.3).r-.5)*.34*near; 
        // Cooler new binder, warm silty edges and lighter exposed aggregate.
        float loose=smoothstep(.46,.72,dA.b)*near*(1.-.65*trk);
        as*=mix(vec3(.86,.919,1.02),vec3(1.04,1.01,.94),n1.a);
        as=mix(as,as*vec3(1.14,1.10,1.05)+.007,loose*.62);
        // A second, rotated asphalt scan carries aggregate variation beyond the fine mip.
        vec4 binder=det(2.,rp/4.65+.17);
        float worn=smoothstep(.37,.68,n1.a*.46+n2.r*.54);
        as*=mix(1.,clamp(1.04+(binder.b-.5)*1.1,.64,1.43)*mix(.68,1.07,binder.a),mid);
        as=mix(as,as*vec3(1.18,1.15,1.09)+.004,worn*(1.-.48*trk));
         float dust=smoothstep(-1.1,-.05,sd.r+(n3.r-.5)*.5); as=mix(as,${glc('#857b6a')}*(.5+.9*dA.b),dust*.42); 
        { vec2 g=wp/9.; vec2 gi=floor(g); vec2 gf=(fract(g)-.5)*9.; float rn=h21(gi+3.1); float an=h21(gi+8.7)*3.14; vec2 cd=vec2(cos(an),sin(an)); float ln=dot(gf,cd),of=dot(gf,vec2(-cd.y,cd.x))+(n2.r-.5)*.9+(n3.r-.5)*.10; float w0=max(fwidth(of),.004); float ck=(1.-smoothstep(.006,.014+w0,abs(of)))*step(abs(ln),2.2+rn)*step(rn,.30)*near; as*=1.-ck*.45; float pt=step(.90,rn)*step(abs(ln),1.4)*step(abs(of),.8); as=mix(as,as*.72,pt*mid); } 
        if(dist<150.){ vec2 o_=1.6/uWorld.zw; vec2 gr=vec2(texture2D(uSdf,tu+vec2(o_.x,0.)).r-texture2D(uSdf,tu-vec2(o_.x,0.)).r,texture2D(uSdf,tu+vec2(0.,o_.y)).r-texture2D(uSdf,tu-vec2(0.,o_.y)).r); float gn=length(gr); if(gn>.6){ vec2 Nr=gr/gn,Tg=vec2(-Nr.y,Nr.x); float nw_=max(fwidth(wp.x)+fwidth(wp.y),.004);
          for(int k=0;k<2;k++){ vec2 g=wp/(k==0?11.:7.3)+float(k)*3.7,gi=floor(g),gf=(fract(g)-.5)*(k==0?11.:7.3); float rn=h21(gi+float(k)*9.1),r2=h21(gi+17.3); gf-=(vec2(h21(gi+2.2),h21(gi+4.4))-.5)*3.; float ln=dot(gf,Tg),of=dot(gf,Nr);
            if(k==0){ if(rn<.34){ vec2 hs=rn<.20?vec2(.8+1.7*r2,.45+.5*h21(gi+5.5)):vec2(.24+.12*r2,3.4); float e=max(abs(ln)-hs.x,abs(of)-hs.y)+(n3.r-.5)*.05; float in_=smoothstep(nw_,-nw_,e); vec3 pc=as*(r2<.6?.62+.2*n3.g:1.22); as=mix(as,pc,in_*mid); as*=1.-.42*(1.-smoothstep(.012,.03+nw_,abs(e)))*near; } }
            else if(rn<.30){ float me=(n2.r-.5)*1.5+(n3.r-.5)*.22; float w=.016+.02*n3.a; float a1=r2<.65?abs(of+me):abs(ln+me),b1=r2<.65?abs(ln):abs(of); float tar=(1.-smoothstep(w,w+.012+nw_,a1))*step(b1,2.9); as*=1.-tar*.58*mid; } }
          float gut=smoothstep(-.36,-.33,sd.r)*smoothstep(.10,.22,urb)*smoothstep(2.35,2.95,gn)*(1.-smoothstep(.2,.5,texture2D(uLampT,(wp-uLampB.xy)*uLampB.zw).b)); if(gut>.01){ float al=dot((fract(wp/8.)-.5)*8.,Tg); vec3 gc=mix(${glc('#77736b')},${glc('#97938a')},n3.g*.5+n2.r*.5)*(.72+.42*dA.b); gc*=1.-.5*(1.-smoothstep(.006,.014+nw_,abs(fract(al)-.5)))*near; gc*=1.-.35*smoothstep(.4,.75,n2.a*.6+n3.a*.4); as=mix(as,gc,gut*mid); as*=1.-.45*(1.-smoothstep(.012,.03+nw_,abs(sd.r+.345)))*mid*gut; } } }
        float edgeD=smoothstep(-.9,0.,sd.r); as=mix(as,as*1.25+.012,edgeD*.5); as=mix(as,as*.8,smoothstep(-.42,-.36,sd.r)*.7*mid);
        vec2 grain=(dA.xy-.5)*mix(1.25,.8,trk); float lane=smoothstep(.3,.7,texture2D(uLampT,(wp-uLampB.xy)*uLampB.zw).b); if(lane>.01){ vec4 dK=det(1.,wp/3.3),dK2=det(1.,rp/1.9); vec3 cl=mix(${glc('#837f76')},${glc('#a39d91')},n1.r*.45+dK.b*.35+n2.a*.2)*(.66+.50*dK.b+.16*dK2.b)*mix(.62,1.05,dK.a*.6+dK2.a*.4)*1.22; float st1=smoothstep(.48,.72,n2.a*.55+n1.b*.45); cl*=1.-st1*.30; cl*=1.-smoothstep(-.7,-.02,sd.r+(n3.r-.5)*.4)*.26; vec2 g=wp/6.3; vec2 gi=floor(g); vec2 gf=(fract(g)-.5)*6.3; float rn=h21(gi+5.3),an=h21(gi+2.9)*3.14; vec2 cd=vec2(cos(an),sin(an)); float ln=dot(gf,cd),of=dot(gf,vec2(-cd.y,cd.x))+(n2.r-.5)*.7+(n3.r-.5)*.12; float w0=max(fwidth(of),.004); cl*=1.-(1.-smoothstep(.004,.012+w0,abs(of)))*step(abs(ln),2.6)*step(rn,.62)*near*.5; cl=mix(cl,as*1.05,step(.84,rn)*step(abs(ln),1.2)*step(abs(of),.75)*mid*.85); // Use the two concrete scans for both colour and relief. Undo the
        // secondary UV rotation when combining their surface gradients.
        vec2 aggregate=(dK.xy-.5)+mat2(.8,-.6,.6,.8)*(dK2.xy-.5)*.48;
        grain=mix(grain,aggregate*.90,lane);
        float grime=smoothstep(.43,.72,.36*dK.a+.34*n2.r+.30*n1.g);
        float rim=smoothstep(-.85,.0,sd.r+.28*(dK.b-.5));
        cl*=mix(vec3(1.),vec3(.74,.71,.66),grime*(.50+.50*rim));
        cl*=mix(1.,clamp(.80+.40*dK2.b,.78,1.2),near);
        as=mix(as,cl,lane); trk*=1.-lane; }
        // Broken sealant and repairs along the shoulder. Use the road
        // distance field so bends and sloping streets share the same edge.
        float seamDist=abs(sd.r+.49+.16*(n2.r-.5)+.051*(n3.b-.5));
        float seal=(1.-smoothstep(.006,.022+rw2,seamDist))*near;
        as*=1.-.42*seal*smoothstep(.36,.54,n1.g);
        polished=trk*road*mid;
        voids=clamp(1.-.65*dA.a-.35*binder.a,0.,1.)*road;
        sealed=seal*road;
        // Rotate the coarse normal back from the second scan's UV frame.
        // Keep tyre-polished patches smoother than the aggregate at the edge.
        vec2 coarse=mat2(.8,-.6,.6,.8)*(binder.xy-.5);
        grain=grain*(.54+.46*near)+coarse*mid*(1.-lane)*(.64-.34*polished);
        grain*=1.-.37*sealed;
        c=mix(c,as,road);
        ro=mix(ro,clamp(.89-.17*polished-.085*dA.b+.14*voids-.21*sealed+.10*(.5-binder.b)*mid,.43,.99),road); bump=mix(bump,vec3(grain.x,0.,grain.y),road);
        float lf=dL.a*smoothstep(.70,.92,n2.a*.50+n1.r*.18+smoothstep(-.75,-.05,sd.r)*.36)*uSeason.z*mid; c=mix(c,leafA*.72,lf*road*.8); }
      { float lf=dL.a*smoothstep(.64,.84,n2.a*.52+n1.r*.28+smoothstep(1.4,.1,sd.a)*.20)*uSeason.z*mid*slab*.9; c=mix(c,leafA*.95,lf); bump=mix(bump,vec3(dL.x-.5,0.,dL.y-.5)*1.4,lf); }
      // --- contact shade where walls and kerbs meet the ground
      // Soft contact falloff around foundations, including narrow alleys.
      float foot=1.-smoothstep(.15,1.38,sd.a);
      float shadeWall=1.-smoothstep(.25,3.8,sd.a);
      c*=1.-(.31*foot+.19*shadeWall)*(1.-road*.25); 
      { float mc=texture2D(uNoise,wp*.0163+.37).r*.55+texture2D(uNoise,wp*.047).a*.45; vec4 dG=det(1.,wp/1.37); float g5=texture2D(uNoise,wp*5.3).a; float rag=(dG.b-.5)*.42+(n3.r-.5)*.34+(n3.b-.5)*.16+(g5-.5)*.14*near; float hs=smoothstep(.0,.05,.335-(n2.g+.22*n1.b)+rag*.22); float hard=max(road*.8,slab)*(1.-stp); c*=mix(1.,mix(.87,1.10,smoothstep(.36,.64,mc))*(1.-.12*hs*mid)*mix(1.,.72+.56*dG.b,near),hard); float gq_=mix(texture2D(uNoise,wp*.63).r,texture2D(uNoise,wp*.31+.2).r,smoothstep(.35,.65,n1.b))*.6+n1.a*.4+rag*.22; float gp=(smoothstep(.605,.645,gq_)*.62+smoothstep(.55,.64,gq_)*.38)*mid*(1.-road*.86); c=mix(c,c*vec3(.66,.645,.62),gp*.75*hard); float gr_=smoothstep(.62,.80,h21(floor(wp*38.)))*smoothstep(.56,.62,n2.r*.55+n3.a*.45+rag*.2)*near*smoothstep(.030,.008,fwidth(wp.x)+fwidth(wp.y)); c=mix(c,mix(vec3(.10,.095,.085),vec3(.36,.34,.30),h21(floor(wp*38.)+3.)),gr_*.42*hard*(1.-road*.7)); float gt=smoothstep(.9,.0,sd.a+(n3.r-.5)*.9)*slab*(1.-stp); c=mix(c,vec3(.115,.098,.072)*(.7+.7*n3.g),gt*.42*near); float kg=smoothstep(-1.15,-.30,sd.r+(n3.r-.5)*.5+(n2.r-.5)*.5)*road*urb; c=mix(c,vec3(.17,.155,.13)*(.6+.8*dG.b),kg*.30*mid); }
      // --- weather
      float cover=0.;
      float snowy=uSnow; if(snowy>.01){ float sn=n2.r*.5+n3.r*.3+n1.a*.3; float cov=smoothstep(0.,.45,snowy*1.45-sn*.55+.05)*smoothstep(.30,.62,N.y+(n3.r-.5)*.12); float onRoad=road*(1.-smoothstep(.75,1.,snowy)*.72); 
        // Cleared tarmac with irregular plough banks along the kerb.
        // As the snow deepens, tyre tracks gradually fill in.
        float bank=.22+1.10*smoothstep(.29,.72,.59*n2.r+.41*n1.a);
        float drift=smoothstep(-bank,-.035,sd.r+.21*(n3.r-.5));
        float rsd=smoothstep(.59,.71,n1.a*.45+n2.r*.35+n3.r*.20);
        float settled=mix(.16,.79,smoothstep(.56,.95,snowy));
        cov*=1.-onRoad*(1.-max(drift*.92,rsd*settled));
        float rin=-sd.r-.55; float rl=abs(mod(rin,3.1)-1.55); float rut=smoothstep(.34,.10,abs(rl-.78)+(n3.r-.5)*.22)*step(0.,rin)*road; float slush=road*smoothstep(-.6,-1.1,sd.r)*(.30+.35*n2.g); cov*=1.-max(rut*.82,slush*.45); cov*=mix(1.,smoothstep(.1,1.2,sd.a),.6); cov*=1.-tr*.55; cov*=1.-.55*smoothstep(.49,.64,n1.a*.45+n2.r*.40+n0.g*.15)*smoothstep(.02,.09,slope)*(1.-slab)*(1.-road)*smoothstep(.95,.6,snowy); vec3 sc=vec3(.86,.89,.93)*(.88+.10*n3.g+.08*n2.r); sc=mix(sc,sc*vec3(.72,.70,.68),max(slush,rut)*.8); cover=cov; c=mix(c,sc,cov); ro=mix(ro,.72,cov); bump*=1.-cov*.6; if(cov>.4){ float gl=step(.9965,h21(floor(wp*55.)))*near; ro=mix(ro,.12,gl*.8);} }
      // Porous asphalt stays dark after rain. Water drains off slopes,
      // hangs around at kerbs and spreads across the compacted wheel paths.
      float wet=uWet*(1.-smoothstep(.3,.8,snowy)*.6)*(1.-.96*cover);
      float hard=max(road,slab*.77);
      float trough=1.-smoothstep(.08,.47,abs(sd.r+.27));
      float fill=.49*n1.a+.35*n2.r+.16*n3.g+wet*(.085+.062*slab)
               +.078*trough*road+.044*polished-.048*voids;
      float pud=smoothstep(.592,.704,fill)*wet*smoothstep(.987,.999,N.y)*hard;
      float film=clamp(wet*(.88+.18*n2.g+.14*polished-.18*voids),0.,1.);
      c*=1.-wet*mix(.42*(1.-forest*.3),.29+.28*voids,hard);
      float micro=clamp(.35+.11*n3.r+.14*voids-.10*polished-.09*sealed,.16,.60);
      ro=mix(ro,mix(ro*.55,micro,hard),film);
      ro=mix(ro,.047+.045*n2.b,pud);
      vec3 wn=normalize(N+bump*vec3(1.,0.,1.)*(1.-pud)*(1.-.24*film));
      if(uRain>.05 && pud>.08 && near>.01){
        vec2 rp=wp*2.6, cell=floor(rp);
        vec2 jitter=h22(cell);
        float t=fract(uTime*(1.1+.45*jitter.y)+jitter.x*7.);
        vec2 local=fract(rp)-.5-(jitter-.5)*.34;
        float rr=length(local);
        float wave=rr-(.04+.28*t);
        float ring=sin(wave*79.)*(1.-smoothstep(.006,.077,abs(wave)));
        float edge=max(abs(fract(rp).x-.5),abs(fract(rp).y-.5));
        wn.xz+=local/max(.01,rr)*ring*(1.-smoothstep(.35,.50,edge))*
               smoothstep(0.,.09,t)*(1.-t)*.115*near*pud*uRain;
        wn=normalize(wn);
      }
      diffuseColor.rgb=c; roughnessFactor=ro; normal=vNorm(wn); if(uNight>.02&&wet>.05&&road+slab>.1){ totalEmissiveRadiance+=wetGlow(vWP,normalize(wn+vec3(n3.r-.5,0.,n3.g-.5)*.10),n3.g,pud)*uNight*wet*mix(.6,1.3,n3.r)*max(road,slab*.8); } }` });
    this.mat = mat; this.lods = [1, 2, 4, 8].map(st => { // four grids with skirts
      const n = 32 / st, P = [], I = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i * st, 0, j * st); const at = (i, j) => j * (n + 1) + i; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) I.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
      const sk = (list, flip) => { let p = -1; for (const v of list) { const k = P.length / 3; P.push(P[v * 3], 1, P[v * 3 + 2]); if (p >= 0) { const a = p, b = v, c = k - 1, d = k; flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); } p = v; } };
      const seq = f => Array.from({ length: n + 1 }, (_, k) => f(k)); sk(seq(k => at(k, 0)), false); sk(seq(k => at(k, n)), true); sk(seq(k => at(0, k)), true); sk(seq(k => at(n, k)), false);
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I); const cap = Math.ceil((W.nx-1)/32)*Math.ceil((W.nz-1)/32), a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iOff', a); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 10; scene.add(m); return { m, a, st }; });
    this.chunks = []; for (let j = 0; j < W.nz - 1; j += 32) for (let i = 0; i < W.nx - 1; i += 32) { let lo = 1e9, hi = -1e9; for (let b = j; b <= Math.min(j + 32, W.nz - 1); b += 4) for (let a = i; a <= Math.min(i + 32, W.nx - 1); a += 4) { const h = W.H[b * W.nx + a]; lo = Math.min(lo, h); hi = Math.max(hi, h); } this.chunks.push({ i, j, hi, s: new THREE.Sphere(new THREE.Vector3(W.x0 + (i + 16) * W.g, (lo + hi) / 2, W.z0 + (j + 16) * W.g), W.g * 23 + (hi - lo) / 2) }); }
    this.buildFar(scene);
  }
  update(cam, fr) { const n = this.counts ||= new Uint32Array(4);
    n.fill(0);
    let dirty=0;
    for (const c of this.chunks) { if (!fr.intersectsSphere(c.s)) continue; const d = Math.max(0, c.s.center.distanceTo(cam.position) - 46), q = 16 * W.g; if (d > 200 && OCC.hidden && OCC.hidden(c.s.center.x - q, c.s.center.x + q, c.s.center.z - q, c.s.center.z + q, c.hi)) continue; const l = d < 210 ? 0 : d < 520 ? 1 : d < 1300 ? 2 : 3, L = this.lods[l], k = n[l]++ * 3;
      const data=L.a.array;
      if(data[k]!==c.i || data[k+1]!==c.j || data[k+2]===0) {
        data[k]=c.i; data[k+1]=c.j; data[k+2]=2+L.st*1.6;
        dirty |= 1<<l;
      }
    }
    for(let i=0;i<4;i++) {
      const L=this.lods[i];
      L.m.geometry.instanceCount=n[i];
      L.m.visible=n[i]>0;
      if(dirty & (1<<i)) {
        // Preserve a pending longer range if the previous pass was culled.
        const prior=L.a.updateRanges[0]?.count || 0;
        L.a.clearUpdateRanges();
        L.a.addUpdateRange(0,Math.max(prior,n[i]*3));
        L.a.needsUpdate=true;
      }
    }
  }
  buildFar(scene) { // ring of real mountains around the playable basin
    const s = 110, s2 = 50, R = 11500, R2 = 3800, P = [], I = [], cx = 0, cz = 0, nz_ = (x, z) => { const q = G.uNoise.value.image, N = q.width, o = c => { const u = (x * c - Math.floor(x * c)) * N, v = (z * c - Math.floor(z * c)) * N, i = u | 0, j = v | 0, a = u - i, b = v - j, g = (I, J) => q.data[((J % N) * N + I % N) * 4] / 255; return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b); }; return (1 - Math.abs(o(.00071) * 2 - 1)) * 1.3 + o(.00153) * .9 - 1.35; }; const f = (x, z) => { const ox = Math.max(W.x0 - x, 0, x - W.x1), oz = Math.max(W.z0 - z, 0, z - W.z1), o = Math.hypot(ox, oz); let h = farHeight(x, z); if (o < 420) { const e = heightAt(clamp(x, W.x0, W.x1), clamp(z, W.z0, W.z1)); h = lerp(e - (o < 1 ? 9 : 1.5), h, sstep(0, 420, o)); } else { const k = sstep(420, 1100, o), sl = Math.hypot(farHeight(x + 90, z) - farHeight(x - 90, z), farHeight(x, z + 90) - farHeight(x, z - 90)) / 180; h += nz_(x, z) * 34 * k * sstep(.12, .42, sl); } const r = Math.hypot(x, z); return h - sstep(R * .8, R * 1.3, r) * 160 - r * r / 12.74e6; };
    const xs = [], zs = []; const axis = (a, lo, hi) => { for (let v = -R; v < -R2 - 1; v += s) a.push(v); for (let v = -R2; v < R2 - 1; v += s2) a.push(v); for (let v = R2; v <= R + 1; v += s) a.push(v); for (const e of [lo, hi]) { let b = 0; a.forEach((v, i) => { if (Math.abs(v - e) < Math.abs(a[b] - e)) b = i; }); a[b] = e; } }; axis(xs, W.x0, W.x1); axis(zs, W.z0, W.z1); const n = xs.length, id = new Int32Array((n + 1) * (zs.length + 1)).fill(-1);
    const at = (i, j) => { const k = j * (n + 1) + i; if (id[k] < 0) { id[k] = P.length / 3; P.push(xs[i], f(xs[i], zs[j]), zs[j]); } return id[k]; };
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { if (xs[i] >= W.x0 - 1 && xs[i + 1] <= W.x1 + 1 && zs[j] >= W.z0 - 1 && zs[j + 1] <= W.z1 + 1) continue; if (Math.hypot(xs[i], zs[j]) > R * 1.35) continue; I.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)); }
    const hAt = (i, j) => P[at(i, j) * 3 + 1], ix = (a, v) => { let i = clamp(v < -R2 ? Math.floor((v + R) / s) : Math.floor((R - R2) / s + (v + R2) / s2), 0, a.length - 2); while (i > 0 && a[i] > v) i--; while (i < a.length - 2 && a[i + 1] < v) i++; return i; };
    const PN = P.length; W.farMesh = (x, z) => { const i = ix(xs, x), j = ix(zs, z), a = (x - xs[i]) / (xs[i + 1] - xs[i]), b = (z - zs[j]) / (zs[j + 1] - zs[j]); if (id[j * (n + 1) + i] < 0 || id[j * (n + 1) + i + 1] < 0 || id[(j + 1) * (n + 1) + i] < 0 || id[(j + 1) * (n + 1) + i + 1] < 0) return null; const h = hAt(i, j), h1 = hAt(i + 1, j), h2 = hAt(i, j + 1), h3 = hAt(i + 1, j + 1); return a + b < 1 ? h + (h1 - h) * a + (h2 - h) * b : h3 + (h2 - h3) * (1 - a) + (h1 - h3) * (1 - b); };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); { const T = new Float32Array(P.length / 3), M = new Map(); for (const o of W.outer || []) { const q = o[0], k = Math.floor(q[0] / 90) + ',' + Math.floor(q[1] / 90); M.set(k, (M.get(k) || 0) + 1); } for (let v = 0; v < T.length; v++) { const a = Math.floor(P[v * 3] / 90), b = Math.floor(P[v * 3 + 2] / 90); let s = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) s += (M.get((a + i) + ',' + (b + j)) || 0) * (i || j ? .5 : 1); T[v] = Math.min(1, s / 7); } g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); }
    { const L = new Float32Array(P.length / 3); for (let j = 1; j < zs.length - 1; j++) for (let i = 1; i < xs.length - 1; i++) { const k = id[j * (n + 1) + i]; if (k < 0) continue; const q = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([u, v]) => id[(j + v) * (n + 1) + i + u]); if (q.some(v => v < 0)) continue; L[k] = clamp((P[k * 3 + 1] - q.reduce((s, v) => s + P[v * 3 + 1], 0) / 4) / ((xs[i + 1] - xs[i - 1]) * .06), -1, 1); } g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 1)); } // ridges (+) and gullies (-)
    const CROWN = `/* tree crowns as seen from across a valley: x how high in its crown a point sits, yzw lean of the surface there; faded out once a crown is smaller than a pixel */
      vec4 crown(vec2 p,float cs,float px,out float id){ p/=cs; vec2 i0=floor(p),f0=fract(p); float d1=9.; vec2 of=vec2(0.),i1=vec2(0.); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 o=vec2(float(x),float(y)); vec2 r=o+h22(i0+o)-f0; float dd=length(r)/(.62+.62*h21(i0+o+3.)); if(dd<d1){ d1=dd; i1=i0+o; of=r; } } id=h21(i1+11.); float k=1.-smoothstep(.22,.60,px/cs); return vec4(mix(.55,smoothstep(.95,.10,d1),k),-of.x*k,0.,-of.y*k); }`;
    const far = shell => std({ roughness: 1, alphaToCoverage: false }, { key: shell ? 'farS' : 'far', snow: false, vhead: 'attribute float aT,aL; varying float vT,vL;', vert: 'vT=aT; vL=aL;' + (shell ? ' transformed.y+=7.5;' : ''), head: 'varying float vT,vL;' + FOREST + CROWN, color: `{ vec3 wn=wNorm(normal); float D=distance(vWP,cameraPosition), px=length(fwidth(vWP)); vec2 P=vWP.xz; vec4 a=texture2D(uNoise,P*.0021),b=texture2D(uNoise,P*.0125),c2=texture2D(uNoise,P*.05),w=texture2D(uNoise,P*.0061+.4); P+=(vec2(w.r,w.a)-.5)*60.; float steep=1.-smoothstep(.93,.99,wn.y);
      float i1,i2; vec4 k1=crown(P,10.,px,i1), k2=crown(mat2(.8,.6,-.6,.8)*P+7.,23.,px,i2);
      ${shell ? 'if(D>4600.||vT>.2||k1.x<.30+.35*h21(floor(P*.7))||steep<.05&&vWP.y<120.) discard;' : ''}
      /* foresters' blocks: pine and larch stand in compartments with fairly straight edges, broadleaf wood wanders in the gullies */
      vec2 bq=mat2(.94,.34,-.34,.94)*P/vec2(210.,150.); vec2 bi=floor(bq); float bh=h21(bi+5.); float nx=a.r*.50+b.r*.34+(bh-.5)*.26*step(.45,h21(bi+9.))+(i1-.5)*.10-vL*.05+.03;
      vec3 t=forestTint(nx,.18+.64*i1); t=mix(t,t*vec3(1.22,.88,.58),step(.70,i2)*uSeason.z*smoothstep(.42,.5,nx)*.8); t=mix(t,mix(${glc('#75603a')},${glc('#a78a55')},i1),uSeason.z*step(.62,bh)*smoothstep(.44,.50,nx)*.8);
      // Mix cool exposed stone into the steeper gullies, keeping the same snow mask.
      float bedrock=smoothstep(.27,.55,1.-wn.y+.19*(w.g-.5)+.12*(c2.r-.5));
      t=mix(t,mix(vec3(.072,.078,.085),vec3(.16,.148,.134),b.g),bedrock*.73);
      vec3 c=t*mix(.66,.54,uSeason.z)*mix(.30,1.26,k1.x)*mix(.58,1.28,k2.x)*(.80+.40*c2.g)*(1.+.42*vL)*(.76+.48*w.r);
      wn=normalize(wn+(k1.yzw*.95+k2.yzw*.42)*(.45+.55*steep)+vec3(b.r-.5,0.,b.a-.5)*.34+vec3(c2.r-.5,0.,c2.a-.5)*.30*(1.-smoothstep(6.,20.,px)));
      { float cl=smoothstep(.655,.675,a.a+(c2.r-.5)*.10)*(1.-steep); vec4 dF=det(4.,vWP.xz/9.); c=mix(c,mix(vec3(.10,.115,.05)*uSeason.y+vec3(.085,.11,.045)*uSeason.x+vec3(.155,.130,.075)*uSeason.z+vec3(.17,.145,.10)*uSeason.w,vec3(.12,.10,.07),b.g*.6)*(.7+.5*dF.b),cl*.85); }
      { float tn=smoothstep(.12,.55,vT+(c2.r-.5)*.35); c=mix(c,mix(vec3(.17,.165,.15),vec3(.15,.13,.07),smoothstep(.45,.6,b.g))*(.7+.6*c2.g),tn); wn=normalize(mix(wn,wNorm(normal),tn*.8)); }
      float sn=smoothstep(.05,.7,uSnow*1.2-c2.r*.35+(vWP.y-250.)*.0011*uSeason.w); float ever=1.-smoothstep(.40,.50,nx); c=mix(c,vec3(.72,.77,.85),sn*mix(mix(.40,.24,ever),mix(.72,.56,ever),k1.x*(1.-ever)*.7+c2.g*.5)*mix(1.,.58,(.55+.45*steep)*(1.-k1.x))*mix(.80,1.22,k2.x)); diffuseColor.rgb=c; normal=vNorm(wn); }` });
    const m = far(0), ms = far(1); this.far = new THREE.Mesh(g, m); this.far.frustumCulled = false; this.far.renderOrder = 11; scene.add(this.far);
    { const J = [], ok = k => Math.max(Math.abs(P[k * 3]), Math.abs(P[k * 3 + 2])) < R2 && Math.max(Math.max(W.x0 - P[k * 3], P[k * 3] - W.x1), Math.max(W.z0 - P[k * 3 + 2], P[k * 3 + 2] - W.z1)) > 500; for (let i = 0; i < I.length; i += 3) if (ok(I[i]) && ok(I[i + 1]) && ok(I[i + 2])) J.push(I[i], I[i + 1], I[i + 2]); const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(J); this.farS = new THREE.Mesh(q, ms); this.farS.frustumCulled = false; this.farS.renderOrder = 11; scene.add(this.farS); } // the tops of the crowns, which break up every skyline
  }
}
