// sky.js — atmosphere, clouds, sun and moon, haze, weather, mountain shadows
import { THREE, G, V3, clamp, lerp, sstep, std, fogPhase } from './core.js';
import { W, heightAt, farHeight, inside, groundAt, polyD, roadD, riverD, riverLevel } from './world.js';

import { Precipitation, RainImpacts, weatherBudget } from './weatherParticles.js';

const RE = 6371e3, RA = 6451e3, BR = [5.6e-6, 13.2e-6, 28e-6], HR = 8200, HM = 1200, OZ = [.65e-6, 1.88e-6, .085e-6];
const isect = (y, dy, r) => { const b = y * dy, c = y * y - r * r, d = b * b - c; return d < 0 ? -1 : -b + Math.sqrt(d); };
const tau = [0, 0, 0];
function optical(y0, mu, BM) { // optical depth to space from radius y0 along mu
  const L = isect(y0, mu, RA), n = 10; let r = 0, m = 0, o = 0, p = 0; for (let i = 0; i < n; i++) { const q = ((i + 1) / n) ** 2 * L, t = (p + q) / 2, dt = q - p; p = q; const h = Math.sqrt(y0 * y0 + t * t + 2 * y0 * t * mu) - RE; if (h < -400) return null; r += Math.exp(-Math.max(h, 0) / HR) * dt; m += Math.exp(-Math.max(h, 0) / HM) * dt; o += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * dt; }
  for (let k = 0; k < 3; k++) tau[k] = BR[k] * r + BM * 1.1 * m + OZ[k] * o; return tau;
}
const trans = [0, 0, 0];
export function sunTrans(mu, BM = 5e-6) { const t = optical(RE + 700, mu, BM); for (let k = 0; k < 3; k++) trans[k] = t ? Math.exp(-t[k]) : 0; return trans; }
// Scratch space for the synchronous CPU integration. No per-ray array allocation.
const rayleigh=[0,0,0], mie=[0,0,0];
function scatterRay(dy, sy, cosine, BM, out) { // single scattering
  const y0 = RE + 700; dy = Math.max(dy, .0); const L = isect(y0, dy, RA), n = 14, mu = clamp(cosine,-1,1), g = .78, pr = .0597 * (1 + mu * mu), pm = .1194 * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  let or = 0, om = 0, oo = 0, p = 0; const a=rayleigh.fill(0), b=mie.fill(0);
  for (let i = 0; i < n; i++) { const q = ((i + 1) / n) ** 2 * L, t = (p + q) / 2, dt = q - p; p = q; const r = Math.sqrt(y0 * y0 + t * t + 2 * y0 * t * dy), h = r - RE, er = Math.exp(-h / HR) * dt, em = Math.exp(-h / HM) * dt; or += er; om += em; oo += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * dt;
    const ms = clamp((y0 * sy + t * mu) / r, -1, 1), o = optical(r, ms, BM); if (!o) continue; for (let k = 0; k < 3; k++) { const T = Math.exp(-(BR[k] * or + BM * 1.1 * om + OZ[k] * oo + o[k])); a[k] += T * er; b[k] += T * em; } }
  for (let k = 0; k < 3; k++) out[k] = 21 * (a[k] * BR[k] * pr + b[k] * BM * pm); return out;
}

// A horizontal layer is mirror-symmetric about the solar azimuth.
// Sample 0..pi once and reconstruct the full world-aligned row for the GI worker.
const width=64, half=width/2;
const cosAz=Float64Array.from({length:half+1},(_,i)=>Math.cos(i*Math.PI/half));
const row=new Float64Array((half+1)*3), rgb=[0,0,0];
export function scatteringRow(y,sun,beta,out) {
  const radius=Math.sqrt(1-y*y), horizontal=Math.hypot(sun.x,sun.z);
  const offset=Math.atan2(sun.z,sun.x)*half/Math.PI;
  for(let i=0;i<=half;i++) {
    // Only the solar dot product and elevation enter the phase and optical depth.
    const mu=cosAz[i]*radius*horizontal+(y+.004)*sun.y;
    scatterRay(y+.004,sun.y,mu,beta,rgb);
    row.set(rgb,i*3);
  }
  for(let i=0;i<width;i++) {
    const angle=Math.abs(((i-offset+width+half)%width)-half);
    const left=Math.min(half-1,Math.floor(angle)), t=angle-left;
    for(let c=0;c<3;c++) {
      const k=left*3+c;
      out[i*3+c]=lerp(row[k],row[k+3],t);
    }
  }
}
const skyRow=new Float64Array(width*3);

// Use the visible surface, not the recessed riverbed used by foot physics.
const basinHeights=new WeakMap();
function rainSurface(x,z) {
  if(roadD(x,z)>0) {
    for(const p of W.ponds) {
      if(Math.abs(x-p[0][0])>60 || Math.abs(z-p[0][1])>60 || p.lv || polyD(p,x,z)>=0) continue;
      if(!basinHeights.has(p)) basinHeights.set(p,Math.min(...p.map(q=>heightAt(...q)))-.14);
      return basinHeights.get(p);
    }
    if(riverD(x,z)<0) {
      const seg=riverD.seg;
      return riverLevel(seg[5],seg[6],riverD.t);
    }
    for(const b of W.cellOf(W.bg,x,z)) if(polyD(b.p,x,z)<0) return NaN;
  }
  return groundAt(x,z);
}

export class Sky {
  constructor(scene, renderer, q = {}) {
    this.scene = scene; this.r = renderer; this.hour = 16.1; this.day = 0; this.speed = 1 / 60; // game hours per real second
    this.weather = 'clear'; this.w = { cloud: .32, fog: 0, rain: 0, snowfall: 0, snow: 0, wet: 0 }; this.season = 'autumn'; this.tw = { ...this.w };
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; scene.add(this.sun, this.sun.target);
    const c = this.sun.shadow.camera; c.near = 1; c.far = 700; this.sun.shadow.bias = -.00012; this.sun.shadow.normalBias = .045;
    this.hemi = new THREE.HemisphereLight(0x9db4d0, 0x5c5346, 0); scene.add(this.hemi);
    this.N = width; this.Mr = 32; this.lut = new Uint16Array(this.N * this.Mr * 4); this.lutTex = new THREE.DataTexture(this.lut, this.N, this.Mr, THREE.RGBAFormat, THREE.HalfFloatType); this.lutTex.wrapS = THREE.RepeatWrapping; this.lutTex.magFilter = this.lutTex.minFilter = THREE.LinearFilter;
    if(renderer.isNativeGPU) renderer.scattering=this.lutTex;
    this.U = { uSamples:{value:44}, uFrm: G.uFrm, uLut: { value: this.lutTex }, uCloud: G.uCloud, uDisk: { value: 1 }, uMoon: { value: new V3() }, uStars: { value: 0 }, uCloudCol: { value: new THREE.Color() }, uCloudSh: { value: new THREE.Color() }, uGroundC: { value: new THREE.Color(.1, .1, .1) } };
    const mk = env => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false, toneMapped: false, uniforms: { ...G, ...this.U, uDisk: { value: env ? 0 : 1 } },
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `precision highp float; varying vec3 vD; uniform sampler2D uLut,uNoise; uniform vec3 uSunDir,uMoon,uCloudCol,uCloudSh,uSunCol,uFogA,uFogB,uGroundC; uniform float uRain,uSamples,uCloud,uDisk,uStars,uTime,uNight,uFrm; uniform vec4 uFogD;
      float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec3 lut(vec3 d){ float u=atan(d.z,d.x)/6.2831853; float v=sqrt(clamp(d.y,0.,1.)); return texture2D(uLut,vec2(u+.5/64.,(v*31.+.5)/32.)).rgb; }
      vec2 sn(vec2 p){ p=p*512.+.5; vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return (i+f-.5)/512.; }
      float cum(vec2 p,float h){ // cumulus density: broad cells carved by detail, flat bases, rounded tops
        // Shear faster storm tops across the low cloud base.
        vec2 wind=vec2(.0022,.0010)+uRain*(vec2(.004,.002)+vec2(.007,-.002)*h);
        vec2 q=p+wind*uTime+cameraPosition.xz*uDisk/1150.*1.17; float b=texture2D(uNoise,sn(q*.10)).r; float m=texture2D(uNoise,sn(q*.31+.3)).a; float d=texture2D(uNoise,q*1.15).g;
        float c=b*.66+m*.34; float cov=1.-uCloud; float prof=smoothstep(0.,.10,h)*pow(max(1.-h,0.),.55);
        float e=texture2D(uNoise,q*3.1+.17).a; return clamp((c-(cov*.62+.20)-(1.-prof)*.34-d*.085*(.4+h)-(e-.4)*.055)*5.2,0.,1.); }
      ${fogPhase}
      void main(){ vec3 d=normalize(vD); vec3 c=lut(d); { float l0=dot(c,vec3(.22,.62,.16)); c=max(mix(vec3(l0),c,1.+.12*(1.-uNight)*(1.-uCloud*.8)*smoothstep(.0,.35,d.y)),0.); /* the town lights the haze above it, and the underside of cloud */ c+=uNight*mix(vec3(.0105,.0086,.0068)*exp(-max(d.y,0.)*5.5),vec3(.020,.0165,.0130)*(.55+.45*exp(-max(d.y,0.)*2.)),smoothstep(.5,.95,uCloud)); }
        float mu=clamp(dot(d,uSunDir),0.,1.);
        if(uDisk>.5){ float s=smoothstep(.999976,.999988,dot(d,uSunDir)); c+=uSunCol*s*55.*smoothstep(-.02,.01,d.y); c+=uSunCol*(pow(mu,900.)*1.1+pow(mu,90.)*.10);
          float mm=dot(d,uMoon); vec3 mc=vec3(.9,.93,1.)*smoothstep(.99985,.99990,mm)*(.65+.5*texture2D(uNoise,d.xy*22.).r)*uStars*2.2; c+=mc+vec3(.25,.3,.4)*pow(max(mm,0.),500.)*.25*uStars;
          if(uStars>.02&&d.y>0.){ vec3 a=abs(d); vec2 g=(a.y>a.x&&a.y>a.z)?d.xz/a.y:(a.x>a.z?d.yz/a.x+3.:d.xy/a.z+7.); vec2 id=floor(g*150.),f=fract(g*150.)-.5; float r=h21(id); vec2 o=(vec2(h21(id+7.),h21(id+13.))-.5)*.6; float mg_=fract(r*913.); float st=step(.984,r)*smoothstep(.10+.05*mg_,.0,length(f-o))*(.10+2.4*mg_*mg_*mg_*mg_*mg_*mg_); st*=.75+.25*sin(uTime*3.+r*900.);
            float mw=((texture2D(uNoise,vec2(d.x*.7+d.z*.25,d.y*.9)*.6).r)*(texture2D(uNoise,vec2(d.x*.7+d.z*.25,d.y*.9)*.6).r))*exp(-(((d.x*.62+d.z*.55-.18+d.y*.3)*2.6)*((d.x*.62+d.z*.55-.18+d.y*.3)*2.6))); c+=uStars*smoothstep(.02,.25,d.y)*(mix(vec3(1.,.86,.70),vec3(.80,.90,1.),fract(r*377.))*st*1.5+vec3(.055,.06,.085)*mw); } }
        if(d.y>.012){ // cirrus veil
          vec2 p=d.xz/(d.y+.10); float ci=texture2D(uNoise,p*vec2(.055,.21)+vec2(uTime*.00025,0.)).a*texture2D(uNoise,p*.045+.4).r; ci=smoothstep(.20,.60,ci)*(.25+uCloud*.45)*smoothstep(.01,.22,d.y); c=mix(c,uCloudCol*(.72+.7*pow(mu,5.)),ci*.55);
          // cumulus slab, marched front to back
          float a=0.; vec3 cc=vec3(0.); float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy)+step(30.,uSamples)*uFrm*5.588238,vec2(.06711056,.00583715))))*.44+.28; vec2 L=normalize(uSunDir.xz+1e-4)*(.35-.25*clamp(uSunDir.y,0.,1.));
          float stride=1./uSamples;
          float forward=pow(mu,10.)*1.6;
          for(int i=0;i<44;i++){
            if(float(i)>=uSamples) break;
            float h=(float(i)+j)*stride; vec2 q=d.xz/(d.y+.028)*(1.+h*.42)*1.05; float de=cum(q,h); if(de>.003){ float sh=cum(q+L*.55,min(h+.18,1.))*.62+cum(q+L*1.3,min(h+.3,1.))*.38; float lit=exp(-sh*2.4)*mix(.55,1.,h); float edge=forward*(1.-de); vec3 k=uCloudSh*mix(.75,1.15,h)+uCloudCol*(lit+edge); float al=1.-exp(-de*(.23*44.)*stride); cc+=(1.-a)*al*k; a+=(1.-a)*al; } if(a>.97)break; }
          float hz=smoothstep(.012,.16,d.y); c=mix(c,cc/max(a,1e-3),a*hz*(1.-.7*uNight*(1.-uCloud))); }
        // haze sits on the horizon with the same colours the ground haze uses
        vec3 hc=mix(uFogA,uFogB,fogPhase(mu)); float hf=exp(-max(d.y,0.)*mix(15.,2.2,clamp(uFogD.x*900.,0.,1.)));
        c=mix(c,hc,hf*clamp(.51+uFogD.x*580.,0.,1.)); if(d.y<0.) c=mix(hc,uGroundC,uDisk>.5?0.:smoothstep(0.,-.12,d.y));
        // Moving rain band below the cloud volume. Two noise reads per
        // sky pixel during rain, independent of the ray-march sample count.
        if(uRain>.01 && d.y>.0) {
          vec2 base=d.xz/(.18+d.y)+cameraPosition.xz*uDisk*.0017;
          vec2 q=base*vec2(.084,.12)+uTime*vec2(.0016,.00062);
          vec4 bank=texture2D(uNoise,sn(q));
          vec4 scud=texture2D(uNoise,sn(q*2.35-uTime*vec2(.0011,.0017)+bank.ra*.033));
          float mass=smoothstep(.24,.74,.65*bank.r+.35*scud.a);
          float rim=smoothstep(.07,.37,d.y+.13*(scud.r-.45));
          float shade=mix(.84,.29,mass)*mix(1.,.70,rim);
          vec3 wetSky=c*vec3(.73,.85,1.)*shade;
          wetSky+=uCloudCol*.18*(1.-mass)*smoothstep(.28,.75,scud.g);
          float veil=smoothstep(.012,.23,d.y)*smoothstep(.08,.94,uRain);
          c=mix(c,wetSky,veil);
        }
        gl_FragColor=vec4(c,1.); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mk(false)); this.dome.frustumCulled = false; this.dome.renderOrder = 900; scene.add(this.dome);
    this.envScene = new THREE.Scene(); const ed = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mk(true)); ed.material.vertexShader = `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`; this.envScene.add(ed);
    this.pmrem = renderer.isNativeGPU ? null : new THREE.PMREMGenerator(renderer); this.envAge = 1e9; this.lastSun = new V3(); this.exposure = 1; if(this.pmrem)this.initTerrainShadow(); this.precip=new Precipitation(); this.impacts=new RainImpacts(); scene.add(this.precip,this.impacts); this.setBudget(q);
  }
  setSeason(s) { this.season = W.season = s; const i = ['spring', 'summer', 'autumn', 'winter'].indexOf(s); G.uSeason.value.set(+(i === 0), +(i === 1), +(i === 2), +(i === 3)); this.setWeather(this.weather, true); this.force = 1; }
  setWeather(w, keep) { this.weather = w; const win = this.season === 'winter'; this.tw = { clear: { cloud: .30, fog: 0, rain: 0, snowfall: 0, snow: win ? .52 : 0, wet: win ? .1 : 0 }, cloudy: { cloud: .86, fog: .12, rain: 0, snowfall: 0, snow: win ? .52 : 0, wet: .1 }, rain: { cloud: 1, fog: .35, rain: 1, snowfall: 0, snow: 0, wet: 1 }, snow: { cloud: .95, fog: .5, rain: 0, snowfall: 1, snow: 1, wet: .15 }, fog: { cloud: .6, fog: 1, rain: 0, snowfall: 0, snow: win ? .5 : 0, wet: .35 } }[w]; if (this.first === undefined) { this.first = 1; Object.assign(this.w, this.tw); } }
  initTerrainShadow() { // coarse height field reaching past the playable area
    const s = 32, m = 3400, nx = Math.ceil((W.x1 - W.x0 + 2 * m) / s), nz = Math.ceil((W.z1 - W.z0 + 2 * m) / s), h = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = W.x0 - m + i * s, z = W.z0 - m + j * s; h[j * nx + i] = inside(x, z) ? heightAt(x, z) : farHeight(x, z); }
    this.cg = { s, m, nx, nz, h }; const w = Math.round((W.x1 - W.x0) / 18), k = Math.round((W.z1 - W.z0) / 18); this.ts = { w, h: k, cur: new Uint16Array(w * k), row: k, L: new V3() }; const t = new THREE.DataTexture(this.ts.cur, w, k, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.ts.tex = t; G.uTerSh.value = t;
  }
  stepTerrainShadow(rows) {
    const T = this.ts, C = this.cg; if (T.row >= T.h) { if (T.L.distanceTo(this.lightDir) < .012 && !this.force) return; T.L.copy(this.lightDir); T.row = 0; T.nxt = T.nxt || new Uint16Array(T.w * T.h); }
    const L = T.L, hl = Math.hypot(L.x, L.z) || 1e-3, tx = L.x / hl, tz = L.z / hl, slope = L.y / hl, end = Math.min(T.h, T.row + rows);
    for (; T.row < end; T.row++) for (let i = 0; i < T.w; i++) { const x = W.x0 + (i + .5) / T.w * (W.x1 - W.x0), z = W.z0 + (T.row + .5) / T.h * (W.z1 - W.z0); let mx = -30; for (let t = 55, k = 0; k < 40 && t < 5200; k++, t *= 1.13) { const u = (x + tx * t - W.x0 + C.m) / C.s, v = (z + tz * t - W.z0 + C.m) / C.s; if (u < 0 || v < 0 || u >= C.nx - 1 || v >= C.nz - 1) break; const a = u | 0, b = v | 0, q = b * C.nx + a, fu = u - a, fv = v - b, h = (C.h[q] * (1 - fu) + C.h[q + 1] * fu) * (1 - fv) + (C.h[q + C.nx] * (1 - fu) + C.h[q + C.nx + 1] * fu) * fv - t * slope; if (h > mx) mx = h; } T.nxt[T.row * T.w + i] = THREE.DataUtils.toHalfFloat((mx + 20) / 700); }
    if (T.row >= T.h) { T.cur.set(T.nxt); T.tex.needsUpdate = true; }
  }
  setBudget(q) {
    this.budget=weatherBudget(q);
    this.U.uSamples.value=this.budget.cloud;
  }
  dirs() { // Taebaek: 37.17 N; solar declination and true noon for 7 April, 5 July, 18 October and 23 December
    const dec = { spring: .1204, summer: .3977, autumn: -.17, winter: -.4090 }[this.season], lat = .6487, noon = { spring: 12.437, summer: 12.476, autumn: 12.15, winter: 12.38 }[this.season], H = (this.hour - noon) / 24 * Math.PI * 2; // clock time at 128.99 E on the 135 E meridian, with the equation of time
    const sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H), e = -Math.cos(dec) * Math.sin(H), n = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H); return new V3(e, sy, -n).normalize();
  }
  update(dt, cam, focus) {
    this.hour += dt * this.speed; if (this.hour >= 24) { this.hour -= 24; this.day++; }
    const w = this.w, k = 1 - Math.exp(-dt * .22); for (const q in w) w[q] = lerp(w[q], this.tw[q], q === 'snow' ? k * .55 : k); if (this.force) Object.assign(w, this.tw);
    const S = this.dirs(), night = sstep(.06, -.10, S.y); this.night = night; const M = this.moon = new V3(-S.x * .8, Math.max(.35, -S.y * .8 + .25), -S.z * .9 + .2).normalize();
    this.lightDir = this.lightDir || new V3(); const useMoon = S.y < -.045; this.lightDir.copy(useMoon ? M : S); if (!useMoon && S.y < .02) this.lightDir.y = .02; this.lightDir.normalize();
    const oc = sstep(.55, 1, w.cloud), T = sunTrans(Math.max(S.y, -.02), 5e-6), fade = sstep(-.014, .06, S.y), sc = this.sun.color, dim = (1 - oc * .93) * (1 - w.fog * .45);
    if (useMoon) { sc.setRGB(.55, .68, 1); this.sun.intensity = .21 * sstep(-.045, -.12, S.y) * (1 - oc * .8); } else { const m = Math.max(T[0], T[1], T[2], .02); { const r1 = T[0] / m, g1 = T[1] / m, b1 = T[2] / m, lo = sstep(.16, -.02, S.y); sc.setRGB(r1, lerp(g1, Math.max(g1, .50), lo), lerp(b1, Math.max(b1, .30), lo)); } this.sun.intensity = 4.5 * Math.pow(m, .8) * fade * dim; }
    G.uSunDir.value.copy(useMoon ? M : S); G.uSunCol.value.copy(sc).multiplyScalar(this.sun.intensity * .22); G.uNight.value = night; G.uSnow.value = w.snow; G.uWet.value = w.wet; G.uRain.value = w.rain; G.uTime.value += dt; G.uWind.value = .35 + w.rain * .6 + w.snowfall * .2;
    G.uClr.value = (1 - oc) * (1 - w.fog * .8); G.uTwi.value = (1 - oc) * Math.exp(-(((S.y + .02) / .065) ** 2));
    // Anchor light scattering to the weather at the start of each table.
    this.envAge+=dt;
    const haze=w.cloud+3*w.fog+.5*w.rain+.32*w.snowfall;
    const aerosol=(4.1+2.2*w.fog+1.6*w.rain+1.2*w.snowfall)*1e-6;
    const moved=this.lastSun.distanceToSquared(S)>.006**2 ||
      Math.abs((this.lc??9)-haze)>.02 || Math.abs((this.lastSnow??9)-w.snow)>.03;
    if(this.force && this.lj) this.lj=null;
    if(!this.lj && (moved || (this.force && !this.forcedLastFrame))) {
      this.lc=haze;
      this.lastSnow=w.snow;
      this.lastSun.copy(S);
      const Sq=S.clone();
      Sq.y=Math.max(Sq.y,-.16);
      this.lj={j:0,Sc:Sq,S:S.clone(),oc,night,A:[0,0,0],z:[0,0,0],aerosol,snow:w.snow};
    }
    this.forcedLastFrame=!!this.force;
    if (this.lj) { const J = this.lj, o = [0, 0, 0], L = this.lut, hf = THREE.DataUtils.toHalfFloat, N = this.N, R = this.Mr, BM = J.aerosol, nb = [.0052, .0088, .020]; const { A, z, Sc } = J, B = [0, 0, 0];
      const oc = J.oc, night = J.night, S = J.S;
      const jn=this.force?R:Math.min(R,J.j+2);
      for(let j=J.j;j<jn;j++) {
        const v=j/(R-1), y=v*v;
        scatteringRow(y,Sc,BM,skyRow);
        for(let i=0;i<N;i++) {
          const a=i/N*Math.PI*2;
          o[0]=skyRow[i*3]; o[1]=skyRow[i*3+1]; o[2]=skyRow[i*3+2];
          { const q = 1 - sstep(.02, .36, y), up = sstep(.02, .45, Sc.y), cz = Math.max(0, (Math.cos(a) * Sc.x + Math.sin(a) * Sc.z) / (Math.hypot(Sc.x, Sc.z) || 1)), k = q * .50 * (1 - (1 - up) * .75 * cz * cz * cz), m = (o[0] * .21 + o[1] * .72 + o[2] * .07), b = q * (.25 + .40 * up); o[0] = lerp(o[0], m * .84, b) * (1 - k); o[1] = lerp(o[1], m, b) * (1 - k); o[2] = lerp(o[2], m * 1.17, b) * (1 - k); const tw = sstep(.14, -.02, S.y) * (.40 + .48 * sstep(0, .45, y)) * (1 - .85 * cz * cz * cz * (1 - y)), l2 = o[0] * .21 + o[1] * .72 + o[2] * .07; o[0] = lerp(o[0], l2 * .80, tw); o[1] = lerp(o[1], l2 * .98, tw); o[2] = lerp(o[2], l2 * 1.55, tw); } const lum = o[0] * .25 + o[1] * .6 + o[2] * .15; for (let c = 0; c < 3; c++) { let q = lerp(o[c], lum * [.94, 1, 1.07][c] * (.62 + .25 * v), oc * .92); q += lerp(nb[c], [.0150, .0140, .0145][c], oc) * (1.15 - v * .6) * (night * .9 + .1) * (1 + 1.5 * J.snow); if (j < 4) A[c] += q / (4 * N); if (j > 12) z[c] += q / ((R - 13) * N); L[(j * N + i) * 4 + c] = hf(q); } L[(j * N + i) * 4 + 3] = hf(1); } }
      J.j = jn; if (jn >= R) { this.lj = null; this.lutTex.needsUpdate = true; const hl = Math.hypot(S.x, S.z) || 1; scatterRay(.07,Sc.y,.995*hl+.07*Sc.y,BM,B); for (let c = 0; c < 3; c++) B[c] = lerp(B[c] * .42, A[c] * 1.1, Math.max(oc, night * .8)); const f = w.fog; const la = A[0] * .3 + A[1] * .6 + A[2] * .1;
      this.fA = this.fA || new THREE.Color(); this.fB = this.fB || new THREE.Color(); this.fA.setRGB(lerp(A[0] * .86, la * .97, Math.max(f * .7, oc * .92)), lerp(A[1] * .90, la, Math.max(f * .7, oc * .92)), lerp(A[2] * 1.0, la * 1.04, Math.max(f * .7, oc * .92))); this.fB.setRGB(B[0], B[1], B[2]); this.zen = z;
      const cl = this.U.uCloudCol.value, cs = this.U.uCloudSh.value, si = useMoon ? .05 : this.sun.intensity / Math.max(dim, .05) * .27; cl.setRGB(sc.r * si, sc.g * si, sc.b * si).multiplyScalar(1 - oc * .72); cs.setRGB(lerp(z[0], la, .45) * .95, lerp(z[1], la, .45) * .98, lerp(z[2], la, .45)).multiplyScalar(1 - oc * .25); this.U.uGroundC.value.setRGB(A[0] * .30 + sc.r * this.sun.intensity * .008, A[1] * .29 + sc.g * this.sun.intensity * .0075, A[2] * .27 + sc.b * this.sun.intensity * .0065); this.envDirty = true; } }
    const mist = this.mist = Math.exp(-(((this.hour - 7.5) / 1.0) ** 2)) * (1 - w.fog) * (1 - w.rain) * { autumn: 1, spring: .8, summer: .7, winter: .45 }[this.season];
    { const k = this.force ? 1 : 1 - Math.exp(-dt * 1.5), mi = mist, tA = this.tA || (this.tA = new THREE.Color()), tB = this.tB || (this.tB = new THREE.Color()); tA.copy(this.fA); tB.copy(this.fB); if (mi > .01) { const l = tA.r * .3 + tA.g * .55 + tA.b * .15, m = mi * .86; tA.setRGB(lerp(tA.r, l * 1.02, m), lerp(tA.g, l * 1.10, m), lerp(tA.b, l * 1.26, m)); const l2 = tB.r * .3 + tB.g * .55 + tB.b * .15; tB.setRGB(lerp(tB.r, l2 * 1.35, m * .6), lerp(tB.g, l2 * 1.0, m * .6), lerp(tB.b, l2 * .78, m * .6)); } G.uFogA.value.lerp(tA, k); G.uFogB.value.lerp(tB, k); }
    G.uFogD.value.set(.000105 + w.cloud * .000048 + w.fog * w.fog * .002 + w.rain * .00048 + w.snowfall * .0014 + mist * .00052, lerp(lerp(.00135, .005, w.fog), .008, mist), lerp(60, 34, mist), this.shR || 85);
    this.U.uCloud.value = w.cloud; this.U.uMoon.value.copy(M); this.U.uStars.value = .20 * sstep(.72, 1, night) * (1 - sstep(.4, .9, w.cloud)) * (1 - w.fog);
    if (this.pmrem && this.envDirty && (this.envAge > 6 || this.force)) { this.envAge = 0; this.envDirty = false; const rt = this.pmrem.fromScene(this.envScene, 0, .1, 100); this.scene.environment = rt.texture; this.envRT && this.envRT.dispose(); this.envRT = rt; }
    this.scene.environmentIntensity = lerp(1, 1.7, night); this.exposure = lerp(lerp(.92, 1.55, oc), 1.42, night) * lerp(1, 1.6, sstep(.35, .02, S.y) * (1 - night) * (1 - oc * .6)) * (1 + .80 * G.uTwi.value);
    // near shadow follows the player in texel steps so edges do not crawl
    const sh = this.sun.shadow, R = this.shR || 85, tex = 2 * R / sh.mapSize.x, L = this.shL || (this.shL = this.lightDir.clone()); if (L.angleTo(this.lightDir) > .0044 || this.force) L.copy(this.lightDir); if (sh.camera.right !== R) { sh.camera.left = sh.camera.bottom = -R; sh.camera.right = sh.camera.top = R; sh.camera.updateProjectionMatrix(); }
    const z = L, x = new V3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), an = this.shA && Math.hypot(this.shA.x - focus.x, this.shA.z - focus.z) < 160 ? this.shA : this.shA = new V3(Math.round(focus.x), Math.round(focus.y), Math.round(focus.z)), f = focus.clone().sub(an), a = Math.round(f.dot(x) / tex) * tex, b = Math.round(f.dot(y) / tex) * tex, c = Math.round(f.dot(z) / 4) * 4, p = x.multiplyScalar(a).add(y.multiplyScalar(b)).addScaledVector(z, c).add(an); this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(L, 330); this.sun.target.updateMatrixWorld();
    G.uPen.value.set(.62 / (2 * R), .00466 * (sh.camera.far - sh.camera.near) / (2 * R), this.pen ?? 10, 5.5 * 2 * R / (sh.camera.far - sh.camera.near));
    sh.autoUpdate = false; this.fc = (this.fc | 0) + 1; if (this.force || this.fc & 1 || !sh.map) sh.needsUpdate = true;
    if(!this.ts){this.force=Math.max(0,this.force-1);return;}
    if (this.force) { this.ts.row = this.ts.h; this.stepTerrainShadow(1e4); this.force = Math.max(0, this.force - 1); } else this.stepTerrainShadow(9);
    this.precip.update(w,this.budget.drops);
    this.impacts.update(cam.position,w,this.budget.drops,rainSurface);
    this.dome.position.copy(cam.position);
  }
}
