// air.js — things that move in the air: drifting leaves and petals, chimney smoke, circling birds, shafts of light
import { THREE, G, V3, clamp, sstep, hash2, lerp } from './core.js';
import { W, heightAt, landAt } from './world.js';
const FOGV = 'float fg=1.-exp(-uFogD.x*distance(p,cameraPosition)*1.1);';
export class Air {
  constructor(scene, q) {
    this.scene = scene; this.t = 0; this.uA = { value: 0 }; this.uS = { value: 0 }; this.uB = { value: 0 }; this.sun = new V3(); this.dir = new V3();
    const rnd = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
    { // leaves tumbling through a box around the viewer
      const n = 672, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const o = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) o[i] = rnd(i); g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
      this.leaves = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...G, uA: this.uA, uCount:{value:n} }, vertexShader: `attribute vec4 o; uniform float uTime,uA,uWind; uniform float uCount; uniform vec3 uSunDir; uniform vec4 uSeason,uFogD; varying vec2 u; varying vec3 vC; varying float vA,vL,vF;
        mat3 rot(vec3 a,float t){ a=normalize(a); float c=cos(t),s=sin(t); return mat3(c+a.x*a.x*(1.-c),a.y*a.x*(1.-c)+a.z*s,a.z*a.x*(1.-c)-a.y*s,a.x*a.y*(1.-c)-a.z*s,c+a.y*a.y*(1.-c),a.z*a.y*(1.-c)+a.x*s,a.x*a.z*(1.-c)+a.y*s,a.y*a.z*(1.-c)-a.x*s,c+a.z*a.z*(1.-c)); }
        void main(){ vec3 B=vec3(34.,13.,34.); float sp=.55+.55*o.w; vec3 p=o.xyz*B+vec3(uTime*(.55+.5*o.x),-sp*uTime,uTime*.28*(o.z-.3)); p.xz+=vec2(sin(uTime*.9+o.w*40.),cos(uTime*.7+o.y*31.))*.8; p.xz+=vec2(1.,.38)*sin(uTime*1.14+o.y*5.)*uWind*.75; p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition; float t=uTime*(1.6+2.4*o.y)+o.z*20.; mat3 R=rot(vec3(o.x-.5,.4,o.z-.5),t); float s=mix(.075,.032,step(.5,uSeason.x))*(.7+.6*o.w); vec3 q=p+R*(position*vec3(s,s*1.25,s)); vec3 nn=R*vec3(0.,0.,1.); vL=.36+.64*abs(dot(nn,uSunDir)); u=position.xy*2.; vC=uSeason.x>.5?mix(vec3(.93,.70,.76),vec3(.97,.88,.90),o.w):o.w<.4?vec3(.55,.33,.07):o.w<.75?vec3(.48,.17,.05):vec3(.40,.25,.10); vec4 m=viewMatrix*vec4(q,1.); float f=.5; vF=1.-exp(-uFogD.x*length(m.xyz)); vA=smoothstep(.0,.055,uA-float(gl_InstanceID)/uCount)*(1.-smoothstep(5.9,6.5,abs(p.y-cameraPosition.y)))*smoothstep(.6,1.6,-m.z)*(1.-smoothstep(11.,17.,length(m.xyz))); gl_Position=projectionMatrix*m; if(vA<=0.) gl_Position=vec4(2.,2.,2.,1.); }`, fragmentShader: 'varying vec2 u; varying vec3 vC; varying float vA,vL,vF; uniform vec3 uFogA,uSunCol; void main(){ float k=abs(u.x)/(.02+sqrt(max(0.,1.-u.y*u.y))*(.62+.25*u.y)); if(k>1.) discard; float rib=abs(fract((u.y-abs(u.x)*.72)*4.)-.5); float vein=1.-smoothstep(.01,.08,min(abs(u.x),rib)); vec3 c=vC*(uFogA*.95+uSunCol*.55*vL)*(1.-.18*vein-.13*k*k); gl_FragColor=vec4(mix(c,uFogA,vF),vA); }' })); this.leaves.frustumCulled = false; this.leaves.renderOrder = 940; scene.add(this.leaves);
    }
    { // smoke from the stove pipes of low houses
      this.src = W.b.filter(b => b.t === 0 && !b.custom && b.s !== 'shed' && hash2(b.i, 77) < .13).map(b => [b.cx + (hash2(b.i, 3) - .5) * 2, (b.top || b.y + b.h) + .35, b.cz + (hash2(b.i, 4) - .5) * 2, hash2(b.i, 5)]); const N = this.nS = 26, K = 10, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.sA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4),4,false,K).setUsage(THREE.DynamicDrawUsage); const kk = new Float32Array(N * K); for (let i = 0; i < N * K; i++) kk[i] = (i % K) / K; g.setAttribute('s', this.sA); g.setAttribute('k', new THREE.InstancedBufferAttribute(kk, 1)); g.instanceCount = N * K; this.K = K;
      this.nearest=new Array(N);
      this.dist2=new Float64Array(N);
      this.smokeAt=new V3(Infinity,Infinity,Infinity);
      this.smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...G, uS: this.uS }, vertexShader: `attribute vec4 s; attribute float k; uniform float uTime,uS; uniform vec4 uFogD; varying vec2 u; varying float vA,vR,vF; void main(){ float ag=fract(uTime*(.075+.02*s.w)+k+s.w); vec3 p=s.xyz+vec3(ag*ag*5.5+sin(uTime*.6+s.w*30.+ag*4.)*.5*ag,ag*6.4+.1,ag*ag*2.2+cos(uTime*.5+s.w*17.+ag*5.)*.5*ag); vec3 r=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])),up=normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])); float sz=.30+ag*2.6; vec3 q=p+(r*position.x+up*position.y)*sz; u=position.xy*2.; vR=s.w*7.+k*3.; ${FOGV} vF=fg; vA=uS*smoothstep(0.,.08,ag)*pow(max(1.-ag,0.),1.5)*.60*(1.-smoothstep(170.,260.,distance(p,cameraPosition))); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); if(vA<.002) gl_Position=vec4(2.,2.,2.,1.); }`, fragmentShader: 'varying vec2 u; varying float vA,vR,vF; uniform sampler2D uNoise; uniform vec3 uFogA,uSunCol; uniform float uTime; void main(){ float r=length(u); float n=texture2D(uNoise,u*.11+vR+vec2(0.,-uTime*.012)).a*.65+texture2D(uNoise,u*.29+vR*1.7).r*.35; float a=smoothstep(1.,.15,r+(n-.5)*.9)*vA; if(a<.004) discard; vec3 c=uFogA*1.05+uSunCol*.30; gl_FragColor=vec4(mix(c,uFogA,vF),a); }' })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 930; scene.add(this.smoke);
    }
    { // three loose flocks over the town
      const F = [], P = W.poi.find(p => p[0] === 'pond'), S = W.poi.find(p => p[0] === 'station'); const C = [[P[2], P[3], 46], [S[2] + 120, S[3] + 60, 58], [P[2] - 260, P[3] + 520, 64]]; const n = 27, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .16, 0, 0, -.16, .30, 0, -.02, .30, 0, -.02, 0, 0, -.16, .52, 0, -.13, 0, 0, .16, -.30, 0, -.02, 0, 0, -.16, -.30, 0, -.02, -.52, 0, -.13, 0, 0, -.16, -.035, 0, .22, .035, 0, .22, 0, 0, -.30], 3)); for (let i = 0; i < n; i++) { const c = C[i % 3]; F.push(c[0], heightAt(c[0], c[1]) + c[2] + rnd(i) * 9, c[1], i % 3 + rnd(i + 90) * .98); } g.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(F), 4)); g.instanceCount = n;
      this.birds = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { ...G, uB: this.uB }, vertexShader: `attribute vec4 s; uniform float uTime; uniform vec4 uFogD; varying float vF; void main(){ float f=floor(s.w),h=fract(s.w); float dir=f==1.?-1.:1.; float R=46.+f*22.+h*20.; float a=dir*uTime*(.115-.018*f)+h*1.25+f*2.; a+=.22*sin(uTime*.21+h*9.); vec3 c=s.xyz+vec3(cos(a)*R,sin(uTime*.4+h*20.)*3.,sin(a)*R*.72); vec3 fw=normalize(vec3(-sin(a),0.,cos(a)*.72))*dir,rt=vec3(fw.z,0.,-fw.x); float gl=smoothstep(.1,.6,sin(uTime*.55+h*30.)); float fl=sin(uTime*(8.5+h*3.)+h*50.)*(1.-gl*.9)+.18*gl; vec3 q=position; q.y+=abs(q.x)*fl*.95-step(.4,abs(q.x))*fl*.12; vec3 p=c+(rt*q.x+vec3(0.,1.,0.)*q.y+fw*q.z)*1.25; ${FOGV} vF=fg; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: 'varying float vF; uniform vec3 uFogA; uniform float uB; void main(){ gl_FragColor=vec4(mix(vec3(.018,.018,.022)+uFogA*.03,uFogA,vF),uB); }' })); this.birds.frustumCulled = false; this.birds.renderOrder = 920; scene.add(this.birds);
    }
  }
  refreshSmoke(p,limit) {
    // Keep only the nearest active chimneys without sorting the entire city.
    this.smokeAt.copy(p);
    this.stackLimit=limit;
    let count=0;
    for(const s of this.src) {
      const d=(s[0]-p.x)**2+(s[2]-p.z)**2;
      if(d>=260*260 || (count===limit && d>=this.dist2[limit-1])) continue;
      let i=Math.min(count,limit-1);
      while(i>0 && this.dist2[i-1]>d) {
        this.nearest[i]=this.nearest[i-1];
        this.dist2[i]=this.dist2[i-1];
        i--;
      }
      this.nearest[i]=s;
      this.dist2[i]=d;
      if(count<limit) count++;
    }
    for(let i=0;i<count;i++) this.sA.setXYZW(i,...this.nearest[i]);
    if(count) this.sA.needsUpdate=true;
    this.smoke.geometry.instanceCount=count*this.K;
  }
  update(dt, cam, sky, R) {
    const w = sky.w, se = sky.season, p = cam.position, hr = sky.hour, dry = 1 - Math.max(w.rain, w.snowfall); this.t -= dt; const near = p.y - heightAt(p.x, p.z) < 45;
    if (this.t < 0 || sky.force) { this.t = .5; let f = 0; for (const [a, b] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) f = Math.max(f, landAt(p.x + a, p.z + b)[0]); this.fo = f; this.uS.value = { winter: 1, autumn: .72, spring: .45, summer: 0 }[se] * (.45 + .55 * Math.max(sstep(10.5, 6.5, hr), sstep(16, 18.5, hr))) * (1 - w.rain * .6) * (1 - sky.night * .55);
    }
    const {stacks,leaves}=sky.budget;
    if(this.uS.value>.02 && (this.stackLimit!==stacks || this.smokeAt.distanceToSquared(p)>36))
      this.refreshSmoke(p,stacks);
    this.smoke.visible=this.uS.value>.02 && this.smoke.geometry.instanceCount>0;
    this.uA.value=near && (se==='autumn'||se==='spring') ? dry*(.20+.8*(this.fo||0)) : 0;
    this.leaves.material.uniforms.uCount.value=leaves;
    this.leaves.geometry.instanceCount=Math.ceil(leaves*this.uA.value);
    this.leaves.visible=this.uA.value>.02;
    this.uB.value = dry * (1 - sky.night) * (1 - w.fog); this.birds.visible = this.uB.value > .05;
    // light shafts: how strong, and where the sun sits on screen
    const u = R.final.uniforms.uSunS.value, S = G.uSunDir.value, v = this.sun.copy(S).multiplyScalar(1000).add(p).project(cam), front = this.sun.z < 1 && S.dot(cam.getWorldDirection(this.dir)) > .1, oc = sstep(.5, .95, w.cloud), k = (1 - oc) * (1 - sky.night) * (.35 + .65 * sstep(.55, .12, S.y) + (sky.mist || 0) * .8) * (1 - w.fog * .5); u.set(v.x * .5 + .5, v.y * .5 + .5, front ? k * (R.bloom ? 1 : .45) * sstep(1.9, 1, Math.max(Math.abs(v.x), Math.abs(v.y))) : 0);
  }
}
