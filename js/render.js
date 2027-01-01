import { fallback } from './backend.js';
import { HDRDisplay, hdrShader } from './hdr.js';
import { reflections } from './reflections.js';
// render.js — renderer, post-processing, building shadow cascade, quality presets
import { THREE, G, V3, SHADE } from './core.js';
import { pixelRatio } from './mobile.js';
import { shaftShader, lensShader, WetLens } from './optics.js';
import { depthOnly } from './mem.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const PRESETS = {
  mobile: { name: '모바일', pixels: 500000, taa: false, mir: 0, det: 512, sky: 3,
    px: 1.1, msaa: 0, ao: false, bloom: false, sh: 1024, shR: 48, pen: 0,
    sdf: 2.0, trees: .42, near: 36, far: 1024, cars: 12, peds: 7 },
  low: { name: '낮음', taa: false, mir: 0, det: 512, sky: 3, px: 1, msaa: 0, ao: false, bloom: false, sh: 1536, shR: 60, pen: 0, sdf: 2.0, trees: .55, near: 45, far: 1024, cars: 18, peds: 10 },
  mid: { name: '중간', taa: true, mir: 128, det: 1024, sky: 2, px: 1.25, msaa: 4, contact: true, ao: false, bloom: true, sh: 2048, shR: 80, pen: 6, sdf: 1.6, trees: .8, near: 58, far: 2048, cars: 32, peds: 20 },
  high: { name: '높음', taa: true, mir: 384, det: 1024, sky: 2, px: 1.5, msaa: 4, ao: true, bloom: true, sh: 4096, shR: 95, pen: 12, sdf: 1.4, trees: 1, near: 78, far: 2048, cars: 42, peds: 38 },
};
export class Render {
  constructor(canvas, q, backend) {
    this.backendMode=backend?.backendMode;
    this.backendStatus=backend?.backendStatus;
    if(backend?.gpu){
      this.gpu=this.r=backend.gpu;
      this.gpu.app=this;
      this.gpu.domElement=canvas;
      this.scene=new THREE.Scene();
      this.scene.fog=new THREE.FogExp2(0x9fb0c0,.0001);
      this.cam=new THREE.PerspectiveCamera(60,1,.3,16000);
      this.cam.layers.enable(5);
      this.final={uniforms:{uSunS:{value:new V3()}}};
      for(const name of ['uFade','uFocus','uHurt','uSpeed','uWarm'])this.final.uniforms[name]={value:0};
      this.lens=new WetLens();
      this.glass=true;
      this.setQuality(q);
      return;
    }
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!self.__TEST }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.info.autoReset = false; { const sm = r.shadowMap, f = sm.render; sm.render = (l, sc, c) => { if (sm.autoUpdate || sm.needsUpdate) { SHADE.show(true); f.call(sm, l, sc, c); SHADE.show(false); } }; }
    const gl=r.getContext(), debug=gl.getExtension('WEBGL_debug_renderer_info');
    this.software=/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(
      gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x9fb0c0, .0001); this.cam = new THREE.PerspectiveCamera(60, 1, .3, 16000); this.cam.layers.enable(5); this.q = q; this.farAt = new V3(1e9, 0, 0);
    this.final = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: {
      uHeadroom:{value:1}, uFilm:{value:0}, uClock:{value:0}, uFocus:{value:0}, uAperture:{value:0},
      uViewRays:{value:new THREE.Matrix3()}, uEye:{value:this.cam.position},
      uAir:{value:0},uLite:{value:0},uSpot:G.uSpot,
      uHdP:G.uHdP,uHdD:G.uHdD,uHdS:G.uHdS,uHdRange:G.uHdRange,
      tDiffuse: { value: null }, tE: { value: null }, tAO: { value: null }, uAO: { value: 0 }, tD: { value: null }, uNF: { value: new THREE.Vector2(.3, 16000) }, uExp: { value: 1 }, uNt: G.uNight, uSnow: G.uSnow, uWet: G.uWet, uRays: {value:0}, uSh: { value: .14 }, uFx: { value: 0 }, uSat: { value: 1.22 }, uT: { value: 0 }, uVig: { value: .055 }, uHurt: { value: 0 }, uFade: { value: 0 }, uWarm: { value: 0 }, uSpeed: { value: 0 }, uReproject:{value:new THREE.Matrix4()}, uShutter:{value:0}, uHaze:{value:0}, uSunS: { value: new V3() }, uRes: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse,tAO,tD,tE; uniform vec2 uNF; uniform mat4 uReproject; uniform float uShutter,uHaze; uniform float uAO; uniform float uSnow,uWet,uRays,uNt,uSh,uFx,uExp,uSat,uT,uVig,uHurt,uFade,uWarm,uSpeed; uniform vec2 uRes; uniform vec3 uSunS;
      ${hdrShader}
      ${shaftShader}
      ${lensShader}
      /* the curve of a camera at its standard setting: sunlit mid grey lands on 121, open shade two stops down on 52, a lane three and a half stops down on 24; white rolls off over the last two stops. Part of it follows luminance, so that a blue sky stays blue */
      vec3 film(vec3 x){ const vec3 W=vec3(.2126,.7152,.0722); vec3 v=max(x,0.)/.1345, p=pow(v,vec3(1.35)), a=1.105*p/(p+4.86); float l=dot(v,W), q=pow(l,1.35), f=1.105*q/(q+4.86); vec3 b=v*(f/max(l,1e-5)); float m=max(b.r,max(b.g,b.b)); if(m>1.) b=f<1.?mix(vec3(f),b,(1.-f)/(m-f)):vec3(f); vec3 c=max(mix(b,a,.66),0.); return mix(c,.85+.15*(1.-exp(-(c-.85)/.15)),step(.85,c)); }
      vec3 oetf(vec3 c){ return mix(12.92*c,1.055*pow(max(c,1e-6),vec3(1./2.4))-.055,step(.0031308,c)); }
      void main(){ vec2 d=vUv-.5; vec3 c; vec3 halo=vec3(0.); if(uShutter>0. && uSpeed>.01){
        // Previous screen footprint of this world point. Reject foreground
        // taps at silhouettes, and preserve distant signs and the dashboard.
        float z=texture2D(tD,vUv).r;
        vec4 old=uReproject*vec4(vUv*2.-1.,z*2.-1.,1.);
        vec2 velocity=(old.xy/max(old.w,.001)*.5+.5-vUv)*uRes;
        float range=uNF.x/max(1.-z+uNF.x/uNF.y,.000001);
        float w=smoothstep(2.,5.,range)*(1.-smoothstep(28.,85.,range))*smoothstep(.07,.40,length(d));
        vec2 stepUV=velocity*(min(uShutter,5./max(.01,length(velocity)))*uSpeed*w)/uRes;
        c=texture2D(tDiffuse,vUv).rgb;
        if(dot(stepUV*uRes,stepUV*uRes)>.36){
          float weight=1.;
          for(int i=1;i<=4;i++){
            vec2 uv=clamp(vUv+stepUV*(float(i)*.25),.001,.999);
            float dz=abs(texture2D(tD,uv).r-z);
            float k=(1.-smoothstep(.025,.11,dz/max(1.-z,.00001)))*(1.-.12*float(i));
            c+=texture2D(tDiffuse,uv).rgb*k; weight+=k;
          }
          c/=weight;
        }
      } else if(uFx>1.5) { c=texture2D(tDiffuse,vUv).rgb; }
      else { c=texture2D(tDiffuse,vUv).rgb; vec2 p=1./uRes; vec3 n=texture2D(tDiffuse,vUv+vec2(0.,p.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,p.y)).rgb+texture2D(tDiffuse,vUv+vec2(p.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(p.x,0.)).rgb; vec3 s=c+(c-n*.25)*uSh; c=clamp(s,min(c,n*.25)*.6,max(c,n*.25)*1.5); }
        if(uFx>.5){ vec2 p=1./uRes; vec3 w=vec3(.3,.6,.1); vec3 a=texture2D(tDiffuse,vUv+vec2(-p.x,-p.y)*.75).rgb,b=texture2D(tDiffuse,vUv+vec2(p.x,-p.y)*.75).rgb,e=texture2D(tDiffuse,vUv+vec2(-p.x,p.y)*.75).rgb,f=texture2D(tDiffuse,vUv+p*.75).rgb; 
          // The non-bloom presets reuse FXAA samples. Bound the contribution
          // from a single hot pixel without allocating a blur pyramid.
          if(uRays<.5) {
            vec3 avg=min((a+b+e+f)*.25,vec3(5.));
            float bright=dot(avg,w);
            float knee=mix(1.05,.24,uNt);
            float excess=max(0.,bright-dot(c,w));
            halo=avg*smoothstep(knee,knee+.95,bright)
                    *min(1.,excess/(bright+.03))*(.026+.046*uNt);
          }
          // On phones reuse the diagonal footprint for sharpening.
          if(uFx>1.5){ vec3 avg=(a+b+e+f)*.25; c=clamp(c+(c-avg)*uSh,min(c,avg)*.6,max(c,avg)*1.5); }
          #define LM(q) (dot(q,w)/(1.+dot(q,w)))
          float la=LM(a),lb=LM(b),le=LM(e),lf=LM(f),lm=LM(c); float mn=min(lm,min(min(la,lb),min(le,lf))),mx=max(lm,max(max(la,lb),max(le,lf))); if(mx-mn>.02){ vec2 dr=vec2(-((la+lb)-(le+lf)),(la+le)-(lb+lf)); dr/=min(abs(dr.x),abs(dr.y))+max((la+lb+le+lf)*.03,.008); dr=clamp(dr,-6.,6.)*p; vec3 r1=.5*(texture2D(tDiffuse,vUv+dr*(1./3.-.5)).rgb+texture2D(tDiffuse,vUv+dr*(2./3.-.5)).rgb),r2=r1*.5+.25*(texture2D(tDiffuse,vUv-dr*.5).rgb+texture2D(tDiffuse,vUv+dr*.5).rgb); float l2=LM(r2); c=l2<mn||l2>mx?r1:r2; } }
        if(uAO>.5){ vec3 A=texture2D(tAO,vUv).rgb;
          float z=texture2D(tD,vUv).r;
          float viewZ=uNF.x/(1.-z*(1.-uNF.x/uNF.y));
          float dz=abs((A.g+A.b/255.)*260.-viewZ);
          A.r=mix(A.r,1.,smoothstep(.025+.012*viewZ,.09+.065*viewZ,dz)); float lum=dot(c*uExp*texture2D(tE,vec2(.5)).g,vec3(.33)); float ao=mix(1.,A.r,.92-.30*smoothstep(.35,1.3,lum)); c*=mix(vec3(ao),vec3(1.),vec3(.10,.06,.03)*(1.-ao)); }
        // Only the presets with a depth attachment can check sun visibility.
        float sunVisibility=1.;
        if(uRays>.5 && uSunS.z>.01){
          vec2 edge=abs(uSunS.xy-.5);
          if(max(edge.x,edge.y)<.50) {
            vec2 dx=vec2(2.5/uRes.x,0.);
            vec2 dy=vec2(0.,2.5/uRes.y);
            vec4 depths=vec4(texture2D(tD,uSunS.xy+dx).r,texture2D(tD,uSunS.xy-dx).r,
                             texture2D(tD,uSunS.xy+dy).r,texture2D(tD,uSunS.xy-dy).r);
            vec4 viewZ=uNF.x/(1.-depths*(1.-uNF.x/uNF.y));
            sunVisibility=dot(smoothstep(vec4(.75),vec4(.96),viewZ/uNF.y),vec4(.25));
          }
          // Optical path length to the first visible surface.
          float z=texture2D(tD,vUv).r;
          float dist=uNF.x/max(1.-z*(1.-uNF.x/uNF.y),.000001);
          float scatter=1.-exp(-min(220.,dist)*(.015+uHaze*.048));
          vec2 dv=(uSunS.xy-vUv)*vec2(.92)/18.; float jj=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); vec2 q=vUv+dv*jj; vec3 ac=vec3(0.); float ww=1.; for(int i=0;i<18;i++){ vec3 s=texture2D(tDiffuse,clamp(q,.001,.999)).rgb; float l=dot(s,vec3(.3,.6,.1)); ac+=min(s,vec3(3.5))*smoothstep(.55,1.9,l)*ww; ww*=.94; q+=dv; } vec2 sd=(uSunS.xy-vUv)*vec2(uRes.x/uRes.y,1.); c+=ac/18.*uSunS.z*.114*mix(.21,1.,sunVisibility)*scatter*exp(-dot(sd,sd)*1.6); } c=max(wetGlass(focusScene(vUv,c+halo)+beamMist(vUv)),0.)*uExp*texture2D(tE,vec2(.5)).g;
        // Apply white balance in scene-linear space, before highlight compression.
        const vec3 Y=vec3(.2126,.7152,.0722);
        float day=1.-uNt;
        float moisture=clamp(.75*uWet+.55*uSnow+.28*uHaze,0.,1.);
        vec3 balance=vec3(1.008,1.,.994)+uWarm*vec3(.049,.004,-.064);
        balance+=moisture*vec3(-.027,.003,.054);
        // A cooler ambient grade under a rain front. Keep lamp cores warm.
        float rainGrade=moisture*(1.-uSnow);
        float ambient=1.-smoothstep(.22,1.25,dot(c,Y));
        balance+=rainGrade*vec3(-.035,.007,.021);
        vec3 nightBalance=mix(vec3(1.),vec3(.92,1.01,1.12),ambient);
        vec3 litRGB=max(c*mix(nightBalance,balance,day),vec3(0.));
        c=film(litRGB);
        float l=dot(c,Y);
        // A luminance curve keeps hue stable. Leave room for bright cloud edges,
        // open the deepest shadows slightly and retain dark-adapted night vision.
        float middle=(1.-smoothstep(.45,.96,l));
        float shadow=1.-smoothstep(.04,.31,l);
        float contrast=day*(.75-.18*uHaze-.16*uSnow);
        c*=1.+(l-.39)*middle*contrast;
        c+=vec3(.0017,.0023,.0031)*shadow*day*smoothstep(0.,.009,l);
        c*=vec3(1.)+day*shadow*vec3(-.047,.002,.062)*(1.-.6*moisture);
        c+=vec3(.002,.004,.007)*uSnow*day*shadow*smoothstep(.004,.078,l);
        c+=vec3(.002,.003,.004)*uWet*shadow*smoothstep(.003,.05,l);
        // Prefer muted surfaces for saturation recovery; roll off near white.
        float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
        float sat=uSat*(1.-.075*moisture-.065*shadow
                       +.125*day*middle*(1.-smoothstep(.04,.35,chroma)));
        sat*=1.-.23*smoothstep(.72,1.,l);
        c=max(mix(vec3(dot(c,Y)),c,sat),0.);
        // A continuous shoulder in luminance preserves detail on bright
        // stone and cloud edges, without clipping individual colour channels.
        float yOut=dot(c,Y);
        float shoulder=max(yOut-.54,0.);
        c*=1.-.13*shoulder*(1.-.55*uNt);
        float coolToe=(1.-smoothstep(.02,.19,yOut))*smoothstep(0.,.012,yOut);
        c+=coolToe*vec3(.0013,.0023,.0042)*(.58*uNt+.35*rainGrade);
        // Keep low-sun glow behind the existing depth visibility test.
        float sunlit=uWarm*min(uSunS.z,1.)*sunVisibility;
        vec2 fromSun=(vUv-uSunS.xy)*vec2(uRes.x/uRes.y,1.);
        float radius2=dot(fromSun,fromSun);
        float flare=sunlit*exp(-radius2*5.)*smoothstep(.22,.84,l);
        c*=mix(vec3(1.),vec3(1.05,.89,.69),flare);
        c+=vec3(1.,.67,.35)*flare*(.11+.74*exp(-radius2*200.));
        if(uHeadroom>1.) c=extendLight(c,litRGB);
        float v=dot(d,d); c*=1.-v*uVig*1.7; c=mix(c,vec3(.45,.02,.01),uHurt*smoothstep(.05,.45,v));
        float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        if(uHeadroom>1.){
          gl_FragColor=packLight(clamp(c,0.,uHeadroom)*(1.-uFade),g);
          return;
        }
        c=oetf(clamp(c,0.,1.)); c+=(g-.5)*.005; gl_FragColor=vec4(c*(1.-uFade),1.); }` });
    this.lens=new WetLens();
    this.glass=true;
    this.rayScale=new THREE.Matrix3(); this.fr = 0; this.setQuality(q);
  }
  setQuality(q) {
    if(this.gpu){
      this.q=q;this.bloom=q.bloom;
      const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
      this.pr=pixelRatio(q,w,h,devicePixelRatio);
      this.gpu.setSize(Math.floor(w*this.pr),Math.floor(h*this.pr));
      this.cam.aspect=w/h;
      this.cam.updateProjectionMatrix();
      return;
    }
    // CPU rasterizers keep multisample, reflection and shadow buffers in system RAM.
    // Retain temporal AA, bloom and the selected scene density on these drivers.
    if (this.software && !q.pixels) {
      // Use incremental world loading and avoid a second copy in the GI worker.
      q.pixels=800000;
      q.msaa=0;
      q.mir=0;
      q.det=Math.min(q.det,512);
      q.sh=Math.min(q.sh,1536);
      q.far=Math.min(q.far,1024);
      q.pen=0;
      q.px=Math.min(q.px,1);
    }
    G.uFx.value=q.ao || q.bloom ? 1 : 0;
    this.final.uniforms.uRays.value=q.bloom && (q.ao || q.taa) ? 1 : 0;
    this.q = q; this.final.uniforms.uFx.value = q.msaa ? 0 : q.pixels ? 2 : 1; this.final.uniforms.uSh.value = q.msaa ? .34 : .16; const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), pr = pixelRatio(q,w,h,devicePixelRatio);
    if(this.rt && this.viewportQ===q && this.vw===w && this.vh===h && this.pr===pr) return;
    this.viewportQ=q; this.vw=w; this.vh=h; this.pr=pr;
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const W = Math.round(w * pr), H = Math.round(h * pr);
    for (const k of ['rt', 'aoA', 'aoB', 'hA', 'hB', 'giA', 'giB', 'cmp']) { this[k] && this[k].dispose(); this[k] = null; } this.fsq = this.fsq || new FullScreenQuad(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.final.uniforms.uRes.value.set(W, H);
    this.final.uniforms.tAO.value=null; this.final.uniforms.uAO.value=0;
    if (q.ao || q.contact) { const o = { type: THREE.UnsignedByteType, depthBuffer: false }; this.aoA = new THREE.WebGLRenderTarget(W >> 1, H >> 1, o); this.aoB = this.aoA.clone(); this.aoMat = this.aoMat || this.makeAO();
      this.aoMat.uniforms.uContact.value=!!q.contact;
      if (q.ao) { const h = { type: THREE.HalfFloatType, depthBuffer: false }; this.giA = new THREE.WebGLRenderTarget(W >> 1, H >> 1, h); this.giB = this.giA.clone(); this.cmp = new THREE.WebGLRenderTarget(W, H, h); this.giM = this.giM || this.makeGI(); this.giM.uniforms.uS.value.set(W >> 1, H >> 1); this.giBl.uniforms.uS.value.set(W >> 1, H >> 1); } this.aoMat.uniforms.uS.value.set(W >> 1, H >> 1); this.blurMat.uniforms.uS.value.set(W >> 1, H >> 1); }
    if (q.taa) { const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.hA = new THREE.WebGLRenderTarget(W, H, o); this.hB = this.hA.clone(); this.hN = 0; this.taaM = this.taaM || this.makeTAA(); this.taaM.uniforms.uS.value.set(W, H); this.final.uniforms.uSh.value = .80; }
    this.bloom && this.bloom.dispose(); this.bloom = q.bloom ? new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .25, .22, 1.6) : null; if (this.bloom) {
      // Bloom writes into the same target as the temporal history. Add its
      // RGB with Three's standard factors while retaining history depth.
      Object.assign(this.bloom.blendMaterial, {
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
      });
      this.bloom.highPassUniforms.smoothWidth.value=.52;
      this.bloom.setSize(W / 2, H / 2); { const B = this.bloom, KR = [5, 8, 12, 15, 18]; B.separableBlurMaterials.forEach((m, i) => { const n = B.getSeperableBlurMaterial(KR[i]), sg = KR[i] / 3.35, c = []; for (let k = 0; k < KR[i]; k++) c.push(.39894 * Math.exp(-.5 * k * k / (sg * sg)) / sg); n.uniforms.gaussianCoefficients.value = c; n.uniforms.invSize.value.copy(m.uniforms.invSize.value); m.dispose(); B.separableBlurMaterials[i] = n; }); } { const bf = this.bloom.compositeMaterial?.uniforms?.bloomFactors; if (bf) bf.value = [.82, .74, .54, .23, .054]; } const m = this.bloom.materialHighPassFilter; m.fragmentShader = m.fragmentShader.replace(/vec4 texel = texture2D\(\s*tDiffuse, vUv\s*\);/, '$& if(!(dot(abs(texel.rgb),vec3(1.))<6.e4)) texel=vec4(0.,0.,0.,1.); { float mx=max(texel.r,max(texel.g,texel.b)); texel.rgb*=min(1.,7./max(mx,1e-3)); }'); m.needsUpdate = true; if (!m.fragmentShader.includes('6.e4')) console.warn('bloom guard missing'); } if (this.farRT && this.farRT.width !== q.far) { this.farRT.dispose(); this.farRT = null; }
  }
  makeAO() { // contact shading reconstructed from depth alone, so displaced and instanced geometry are all treated alike
    const vs = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', H = `varying vec2 u; uniform sampler2D tD; uniform mat4 uPI; uniform vec2 uS; vec3 vp(vec2 q){ float d=texture2D(tD,q).r; vec4 p=uPI*vec4(vec3(q,d)*2.-1.,1.); return p.xyz/p.w; }`;
    this.blurMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tA: { value: null }, uS: { value: new THREE.Vector2() }, uD: { value: new THREE.Vector2() } }, vertexShader: vs, fragmentShader: `varying vec2 u; uniform sampler2D tA; uniform vec2 uS,uD; float dz(vec4 c){return c.g+c.b/255.;} void main(){ vec4 c=texture2D(tA,u); float z=dz(c),s=c.r*2.,w=2.; for(int i=1;i<4;i++) for(int k=-1;k<2;k+=2){ vec4 t=texture2D(tA,u+uD*float(i*k)*1.15/uS); float q=exp(-abs(dz(t)-z)*420./(z*4.+.02))*(1.-float(i)*.17); s+=t.r*q; w+=q; } gl_FragColor=vec4(s/w,c.g,c.b,1.); }` });
    return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, uPI: { value: new THREE.Matrix4() }, uS: { value: new THREE.Vector2() }, uK: { value: 1 }, uContact:{value:false}, uFrm: G.uFrm }, vertexShader: vs, fragmentShader: H + `uniform bool uContact; uniform float uK,uFrm; void main(){ float d0=texture2D(tD,u).r; if(d0>.99999){ gl_FragColor=vec4(1.); return; } vec2 F=uS*2.; vec2 u0=(floor(gl_FragCoord.xy)*2.+.5)/F; d0=texture2D(tD,u0).r; vec3 p=vp(u0); float z=-p.z; if(z>(uContact?65.:260.)){ gl_FragColor=vec4(1.,1.,0.,1.); return; } vec2 e=1./(uS*2.); vec3 r=vp(u0+vec2(e.x,0.))-p,l=p-vp(u0-vec2(e.x,0.)),t=vp(u0+vec2(0.,e.y))-p,b=p-vp(u0-vec2(0.,e.y)); vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t.z)<abs(b.z)?t:b; vec3 n=normalize(cross(dx,dy));
      vec2 fc=floor(gl_FragCoord.xy); float rot=fract(52.9829189*fract(dot(fc+(uContact?0.:uFrm)*5.588238,vec2(.06711056,.00583715))))*6.2832; float ao=0.,w=0.; for(int k=0;k<2;k++){
        if(k==1 && uContact) break;
        float R=k==0?(uContact?.82:.55):2.6; float pr=min(uK*R/z,k==0?.09:.16); for(int i=0;i<8;i++){ float a=rot+float(i)*2.39996+float(k)*1.1; float f=(float(i)+.5)/8.; vec2 o=vec2(cos(a),sin(a))*sqrt(f)*pr; o.y*=uS.x/uS.y; vec3 s=vp((floor((u0+o)*F)+.5)/F)-p; float L2=dot(s,s); float v=max(dot(s,n)-.014-z*.0016-z*.0022*(1.-abs(n.z)),0.)/(sqrt(L2)+.0004); ao+=v*(1.-smoothstep(R*R*.10,R*R*1.7,L2))*(k==0?1.25:1.20); w+=1.; } } ao=1.-ao/w*2.05; ao=mix(clamp(ao,0.,1.),1.,uContact?smoothstep(39.,64.,z):smoothstep(130.,250.,z)); float q=z/260.; gl_FragColor=vec4(ao,floor(q*255.)/255.,fract(q*255.),1.); }` });
  }
  /** light handed on between surfaces: what the last frame saw nearby is gathered as irradiance at three reaches, together with the shade of large occluders (decks, eaves, walls) */
  makeGI() {
    const vs = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
    this.giBl = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tG: { value: null }, tA: { value: null }, uS: { value: new THREE.Vector2() }, uD: { value: new THREE.Vector2() } }, vertexShader: vs, fragmentShader: `varying vec2 u; uniform sampler2D tG,tA; uniform vec2 uS,uD; float dz(vec2 q){ vec4 c=texture2D(tA,q); return c.g+c.b/255.; } void main(){ float z=dz(u); vec4 s=texture2D(tG,u)*2.; float w=2.; for(int i=1;i<5;i++) for(int k=-1;k<2;k+=2){ vec2 q=u+uD*float(i*k)*1.6/uS; float g=exp(-abs(dz(q)-z)*300./(z*4.+.02))*(1.-float(i)*.16); s+=texture2D(tG,q)*g; w+=g; } gl_FragColor=s/w; }` });
    this.cmpM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: {
      tDepth:{value:null}, projection:{value:new THREE.Matrix4()}, unproject:{value:new THREE.Matrix4()}, tC: { value: null }, tAO: { value: null }, tG: { value: null }, tE: { value: null }, uE: { value: 1 }, uNt: G.uNight, uGk: { value: 1 } }, vertexShader: vs, fragmentShader: `varying vec2 u; uniform sampler2D tC,tAO,tG,tE; uniform float uE,uGk,uNt;
      ${reflections}
      void main(){
        vec4 surface=texture2D(tC,u);
        vec3 c=max(surface.rgb,0.); if(!(dot(c,vec3(1.))<6.e4)) c=vec3(0.); vec3 A=texture2D(tAO,u).rgb;
        vec4 g=texture2D(tG,u);
        // Reject half-resolution occlusion and bounced light at depth breaks.
        float here=-viewPoint(u).z;
        float delta=abs(here-(A.g+A.b/255.)*260.);
        float valid=1.-smoothstep(.06+.02*here,.20+.065*here,delta);
        A.r=mix(1.,A.r,valid);
        g=mix(vec4(0.,0.,0.,1.),g,valid);
         float ex=uE*texture2D(tE,vec2(.5)).g, l=dot(c,vec3(.33)), sun=smoothstep(.35,1.3,l*ex); float ao=mix(1.,A.r,.88-.42*sun-.30*uNt)*mix(1.,g.a,(.34-.10*uNt)*(1.-sun*.85)); vec3 al=c/(max(max(c.r,max(c.g,c.b)),1e-4)); al=mix(vec3(dot(al,vec3(.33))),al,.85)*.34; float far=step(.999,A.g); vec3 o=c*mix(vec3(ao),vec3(1.),vec3(.10,.06,.03)*(1.-ao))+al*g.rgb*uGk*.7*mix(.75,1.,A.r); vec3 lit=localReflection(mix(o,c,far),clamp(surface.a-1.,0.,1.));
        gl_FragColor=vec4(lit,1.); }` });
    return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tD: { value: null }, tH: { value: null }, uPI: { value: new THREE.Matrix4() }, uS: { value: new THREE.Vector2() }, uK: { value: 1 }, uFrm: G.uFrm, uH: { value: 0 }, tNow:{value:null}, uOldClip:{value:new THREE.Matrix4()}, uHasOld:{value:false} }, vertexShader: vs, fragmentShader: `varying vec2 u; uniform sampler2D tD,tH,tNow;
      uniform mat4 uOldClip;
      uniform bool uHasOld;
      // Bounce light only from the same visible surface, never directly from
      // an unrelated pixel at last frame's screen coordinate.
      vec3 incident(vec3 sampleView, vec2 uv) {
        vec3 now=clamp(texture2D(tNow,uv).rgb,0.,1.5);
        if(!uHasOld) return now;
        vec4 prev=uOldClip*vec4(sampleView,1.);
        if(prev.w<=0.) return now;
        vec3 ndc=prev.xyz/prev.w;
        if(any(greaterThanEqual(abs(ndc),vec3(1.)))) return now;
        vec4 history=texture2D(tH,ndc.xy*.5+.5);
        float expected=.5-.5*ndc.z;
        float dz=abs(expected-history.a)/max(.00015,expected);
        float trust=1.-smoothstep(.014,.065,dz);
        vec3 old=clamp(history.rgb,0.,1.5);
        trust*=1.-smoothstep(.12,.64,length(now-old));
        return mix(now,old,.44*trust);
      }
      uniform mat4 uPI; uniform vec2 uS; uniform float uK,uFrm,uH; vec3 vp(vec2 q){ float d=texture2D(tD,q).r; vec4 p=uPI*vec4(vec3(q,d)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ float d0=texture2D(tD,u).r; if(d0>.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; } vec2 F=uS*2.,e=1./F; vec2 u0=(floor(gl_FragCoord.xy)*2.+.5)/F; vec3 p=vp(u0); float z=-p.z; if(z>240.){ gl_FragColor=vec4(0.,0.,0.,1.); return; } vec3 r=vp(u0+vec2(e.x,0.))-p,l=p-vp(u0-vec2(e.x,0.)),t=vp(u0+vec2(0.,e.y))-p,b=p-vp(u0-vec2(0.,e.y)); vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t.z)<abs(b.z)?t:b; vec3 n=normalize(cross(dx,dy));
        float rot=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy)+uFrm*3.171,vec2(.06711056,.00583715)))), rad=fract(rot*7.31+uFrm*.618); vec3 g=vec3(0.); float oc=0.,ow=0.; for(int k=0;k<3;k++){ float R=k==0?1.1:k==1?4.:12.; float pr=min(uK*R/z,k==0?.10:k==1?.22:.42); for(int i=0;i<7;i++){ float a=(rot+float(k)*.37)*6.2832+float(i)*2.39996, f=(float(i)+rad)/7.; vec2 o=vec2(cos(a),sin(a))*mix(f,sqrt(f),.5)*pr; o.y*=uS.x/uS.y; vec2 q=u0+o; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) continue; q=(floor(q*F)+.5)/F; vec3 s=vp(q)-p; float L2=dot(s,s)+1e-4, L=sqrt(L2); vec3 d=s/L; float c=dot(d,n)-.03-z*.0007; float fall=smoothstep(R*R*2.2,R*R*.2,L2); if(k>0){ oc+=max(c,0.)*fall; ow+=1.; } if(c>0.){ vec3 lt=incident(p+s,q); g+=lt*c*fall/(1.+L2*.05); } } }
        float far=smoothstep(150.,235.,z); g*=uH*3.1/21.; float A=1.-oc/max(ow,1.)*1.55; gl_FragColor=vec4(min(g,vec3(4.))*(1.-far),mix(clamp(A,0.,1.),1.,far)); }` }); }
  /** temporal supersampling: every frame looks through a slightly different spot of each pixel, and the past is carried along by reprojecting depth */
  makeTAA() { this.pVP = new THREE.Matrix4(); this.cVP = new THREE.Matrix4(); this.iVP = new THREE.Matrix4(); this.pCam = new V3(1e9, 0, 0); this.pQ = new THREE.Quaternion(); return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tC: { value: null }, tH: { value: null }, tD: { value: null }, uI: { value: this.iVP }, uP: { value: this.pVP }, uS: { value: new THREE.Vector2() }, uJ: { value: new THREE.Vector2() }, uB: { value: 1 }, uG: { value: 1.25 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 u; uniform sampler2D tC,tH,tD; uniform mat4 uI,uP; uniform vec2 uS,uJ; uniform float uB,uG;
      vec3 e(vec3 c){ c=max(min(c,vec3(200.)),0.); c/=1.+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
      vec3 d(vec3 y){ vec3 c=vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z); c=clamp(c,0.,.9999); return c/(1.-max(c.r,max(c.g,c.b))); }
      vec3 cat(vec2 q){ vec2 p=q*uS,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,o=w2/w; vec2 a=(c-1.)/uS,b=(c+o)/uS,g=(c+2.)/uS; vec4 r=vec4(texture2D(tH,vec2(b.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture2D(tH,vec2(a.x,b.y)).rgb,1.)*w0.x*w.y+vec4(texture2D(tH,b).rgb,1.)*w.x*w.y+vec4(texture2D(tH,vec2(g.x,b.y)).rgb,1.)*w3.x*w.y+vec4(texture2D(tH,vec2(b.x,g.y)).rgb,1.)*w.x*w3.y; return max(r.rgb/r.a,0.); }
      void main(){ vec2 p=1./uS; float z=1.; vec2 zo=vec2(0.); vec3 m=vec3(0.),s=vec3(0.),lo=vec3(9.),hi=vec3(-9.),c0=vec3(0.),acc=vec3(0.); float wa=0.; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 o=vec2(float(i),float(j)); vec3 q=e(texture2D(tC,u+o*p).rgb); if(i==0&&j==0) c0=q; m+=q; s+=q*q; lo=min(lo,q); hi=max(hi,q); vec2 r=o-uJ; float w=exp(-dot(r,r)*2.0); acc+=q*w; wa+=w; float k=texture2D(tD,u+o*p).r; if(k<z){ z=k; zo=o; } }
        vec3 cur=acc/wa; m/=9.; s=sqrt(max(s/9.-m*m,0.)); vec2 uz=u+zo*p; vec4 wp=uI*vec4(vec3(uz,z)*2.-1.,1.); wp/=wp.w; vec4 q=uP*wp; vec2 h=q.xy/q.w*.5+.5-zo*p; if(uB>.99||h.x<0.||h.y<0.||h.x>1.||h.y>1.||q.w<=0.){ gl_FragColor=vec4(d(cur),1.-z); return; }
        vec3 H=e(cat(h)),a=max(lo,m-s*uG),b=min(hi,m+s*uG); vec3 n=(a+b)*.5,x=(b-a)*.5+1e-4,v=H-n,k=abs(v/x); float t=max(k.x,max(k.y,k.z)); if(t>1.) H=n+v/t; float mv=length((h-u)*uS); float B=mix(uB,max(uB,.14),smoothstep(.3,6.,mv)); 
        // Retain reversed depth in the existing half-float history. Compare
        // in the previous projection, including the nearest sample offset.
        float oldDepth=texture2D(tH,h).a;
        float expected=max(0.,.5-.5*q.z/q.w);
        float delta=abs(oldDepth-expected)/max(.00015,expected);
        // Two moving surfaces may share the same depth. Reject stale colour
        // only if it disagrees with both the centre and the filtered sample.
        float mismatch=min(length(H-c0),length(H-cur));
        B=max(B,.94*smoothstep(.09,.29,mismatch));
        B=mix(B,1.,smoothstep(.034,.14,delta));
        gl_FragColor=vec4(d(mix(H,cur,B)),1.-z); }` }); }
  farShadow(sky, focus) { // second cascade: buildings only, 900 m across, redrawn when the player or the sun has moved enough
    const L = sky.lightDir; if (this.farRT && this.farAt.distanceTo(focus) < 55 && this.farL.distanceTo(L) < .02) return; const N = this.q.far, R = 460; if (!this.farRT) { this.farRT = new THREE.WebGLRenderTarget(N, N, { depthTexture: new THREE.DepthTexture(N, N, THREE.UnsignedShortType), format: THREE.RedFormat, type: THREE.UnsignedByteType }); this.farRT.depthTexture.minFilter = this.farRT.depthTexture.magFilter = THREE.NearestFilter; this.farCam = new THREE.OrthographicCamera(-R, R, R, -R, 1, 2400); this.farCam.layers.set(2); this.farMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.farMat.fog = false; G.uFarTex.value = this.farRT.depthTexture; depthOnly(this.r, this.farRT); this.farL = new V3(); }
    this.farAt.copy(focus); this.farL.copy(L); const c = this.farCam; c.position.copy(focus).addScaledVector(L, 1100); c.up.set(0, 1, 0); c.lookAt(focus); c.updateMatrixWorld(); c.updateProjectionMatrix(); const r = this.r, sc = this.scene, o = sc.overrideMaterial, bg = sc.background, sh = r.shadowMap.autoUpdate, e = sc.environment; sc.environment = null; r.shadowMap.autoUpdate = false; sc.overrideMaterial = this.farMat; G.uFarOn.value = 0; const p = r.getRenderTarget(); r.setRenderTarget(this.farRT); r.clear(); r.render(sc, c); r.setRenderTarget(p); sc.overrideMaterial = o; sc.background = bg; sc.environment = e; r.shadowMap.autoUpdate = sh; G.uFarOn.value = 1;
    G.uFarMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - .0016, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }
  /** the eye settles on what it looks at: a centre-weighted log average, smoothed over about a second, inside a narrow range */
  meter(dt, exp) { if (!this.exA) { const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.exA = new THREE.WebGLRenderTarget(1, 1, o); this.exB = this.exA.clone(); this.exN = 0; this.exM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tD: { value: null }, tP: { value: null }, k: { value: 1 }, e: { value: 1 }, n: { value: 0 } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `uniform sampler2D tD,tP; uniform float k,e,n; void main(){ float s=0.,w=0.; for(int j=0;j<9;j++) for(int i=0;i<12;i++){ vec2 u=(vec2(float(i),float(j))+.5+.31*vec2(mod(float(j),2.),mod(float(i),2.)))/vec2(12.4,9.4); vec2 d=u-vec2(.5,.42); float q=exp(-dot(d,d)*3.2)*mix(1.,.20,smoothstep(.56,.80,u.y)); vec3 c=texture2D(tD,u).rgb; c=dot(abs(c),vec3(1.))<6.e4?min(c,vec3(6.)):vec3(0.); s+=q*log2(max(dot(c,vec3(.25,.65,.10))*e,.004)); w+=q; } float pv=texture2D(tP,vec2(.5)).r; if(!(abs(pv)<99.)) pv=s/w; // Faster iris response on entering sunlight, slower in deep shade.
      float goal=s/w;
      float speed=mix(.60,1.85,smoothstep(-.18,.37,goal-pv));
      float l=mix(pv,goal,1.-pow(max(0.,1.-k),speed)); gl_FragColor=vec4(l,exp2(clamp((KEY-l)*.42,-.62,1.)*(1.-n)),0.,1.); }`.replace('KEY', '(-2.05)') }); } const u = this.exM.uniforms, t = this.exA; this.exA = this.exB; this.exB = t; u.tD.value = this.rt.texture; u.tP.value = this.exB.texture; u.k.value = this.exN++ < 3 ? 1 : 1 - Math.exp(-dt * 1.4); u.e.value = exp; u.n.value = G.uNight.value * .65; this.pass(this.exM, this.exA); this.final.uniforms.tE.value = this.exA.texture; }
  pass(mat, dst) { this.fsq.material = mat; this.r.setRenderTarget(dst); this.fsq.render(this.r); }
  startDisplay(media) {
    this.displayStarted=true;
    if(this.gpu){this.display=this.gpu.post;this.display.start(media);return;}
    this.display?.dispose();
    const display=this.display=new HDRDisplay(this.r.domElement,media);
    display.onStop=()=>{
      if(!this.r.getContext().isContextLost() && this.final.uniforms.tDiffuse.value)
        this.captureSDR();
    };
    return display.ready;
  }
  // PNG and JPEG exports must never read the packed transport surface.
  captureSDR() {
    if(this.gpu)return this.gpu.post.capture();
    const headroom=this.final.uniforms.uHeadroom;
    if(headroom.value>1.){
      headroom.value=1;
      this.pass(this.final,null);
    }
    return this.r.domElement;
  }
  present() {
    this.final.uniforms.uHeadroom.value=this.display?.peak ?? 1;
    this.pass(this.final,null);
    if(this.display?.active) this.display.present();
  }
  draw(dt, exp) {
    if (this.dry) return;
    if(this.gpu){
      try{this.gpu.draw(dt,exp);return;}catch(error){fallback(this,error);}
    }
    const u = this.final.uniforms, r = this.r; u.uExp.value = exp; { const n = G.uNight.value, y = G.uSunDir.value.y, low = 1 - Math.min(1, Math.max(0, (y - .06) / .30)); u.uSat.value = .995 - .018 * n - .025 * low * (1 - n) - .10 * G.uSnow.value * (1 - n); } u.uT.value = (u.uT.value + dt) % 10; r.info.reset(); const c = this.cam, W = this.rt.width, H = this.rt.height, T = this.q.taa; this.fr = (this.fr + 1) % 4096; let still = false;
    if (T) { c.clearViewOffset(); c.updateMatrixWorld(); this.cVP.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const dp = this.pCam.distanceTo(c.position), dq = 1 - Math.abs(this.pQ.dot(c.quaternion)); if (dp > 4 || dq > .02 || this.exN === 0) this.hN = 0; still = dp < 2e-4 && dq < 1e-8; if (!still && this.hN > 8) this.hN = 8; const hal = (i, b) => { let f = 1, v = 0; while (i > 0) { f /= b; v += f * (i % b); i = Math.floor(i / b); } return v; }, k = this.fr % 16 + 1, jx = hal(k, 2) - .5, jy = hal(k, 3) - .5; c.setViewOffset(W, H, jx, jy, W, H); this.taaM.uniforms.uJ.value.set(jx, -jy); this.iVP.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(); G.uFrm.value = this.fr % 32; G.uLB.value = -.75; } else G.uLB.value = 0;
    u.tD.value=this.rt.depthTexture;
    u.uNF.value.set(c.near,c.far);
    u.uHaze.value=Math.min(1,G.uWet.value*.3+G.uFogD.value.x*110);
    u.uFilm.value=this.lens.update(dt,G.uRain.value,this.glass);
    u.uClock.value=this.lens.clock;
    u.uAperture.value=H*.019*Math.min(3,60/c.fov);
    u.uAir.value=Math.min(1.25,Math.max(0,G.uFogD.value.x-.00013)*520+G.uRain.value*.62+G.uSnow.value*.07+.022);
    u.uLite.value=+(!!this.q.pixels || !T);
    if(G.uHdP.value.w>.001){
      if(!T) c.updateMatrixWorld();
      // Columns are the two half-extents of the near plane at 1 m, and forward.
      const m=c.projectionMatrix.elements;
      u.uViewRays.value.setFromMatrix4(c.matrixWorld).multiply(this.rayScale.set(1/m[0],0,0,0,1/m[5],0,0,0,-1));
    }
    u.uShutter.value=0;
    if (T && this.hN>0 && !still && u.uSpeed.value>.01 && dt>0 && dt<.08) {
      // Use the unjittered camera so stationary edges do not shimmer.
      u.uReproject.value.copy(this.cVP).invert().premultiply(this.pVP);
      u.uShutter.value=Math.min(.45,.007/dt);
    }
    r.setRenderTarget(this.rt); r.clear();
    G.uReflectPass.value=this.q.ao ? 1 : 0;
    try { r.render(this.scene, this.cam); }
    finally { G.uReflectPass.value=0; }
    let lit = this.rt; if (this.aoA) { const a = this.aoMat.uniforms, b = this.blurMat.uniforms; a.tD.value = this.rt.depthTexture; a.uPI.value.copy(this.cam.projectionMatrixInverse); a.uK.value = this.cam.projectionMatrix.elements[0] * .5; this.pass(this.aoMat, this.aoA); b.tA.value = this.aoA.texture; b.uD.value.set(1, 0); this.pass(this.blurMat, this.aoB); b.tA.value = this.aoB.texture; b.uD.value.set(0, 1); this.pass(this.blurMat, this.aoA); u.uAO.value = 0;
      if(this.q.contact){
        // Quarter pixel count, no irradiance buffers. Composite against the
        // current depth so the overlay cannot bleed across nearby silhouettes.
        u.tAO.value=this.aoA.texture;
        u.uAO.value=1;
      } else {
      const g = this.giM.uniforms, k = this.giBl.uniforms, m = this.cmpM.uniforms; g.tD.value = this.rt.depthTexture;
      g.tNow.value=this.rt.texture;
      g.uHasOld.value=!!(T && this.hN>0);
      if(T) g.uOldClip.value.multiplyMatrices(this.pVP,c.matrixWorld);
      g.tH.value=g.uHasOld.value?this.hA.texture:this.rt.texture; g.uH.value = 1; g.uPI.value.copy(a.uPI.value); g.uK.value = a.uK.value; this.pass(this.giM, this.giA); k.tA.value = this.aoA.texture; k.tG.value = this.giA.texture; k.uD.value.set(1, 0); this.pass(this.giBl, this.giB); k.tG.value = this.giB.texture; k.uD.value.set(0, 1); this.pass(this.giBl, this.giA);
      m.tDepth.value=this.rt.depthTexture;
      m.projection.value.copy(c.projectionMatrix);
      m.unproject.value.copy(c.projectionMatrixInverse);
      m.tC.value = this.rt.texture; m.tAO.value = this.aoA.texture; m.tG.value = this.giA.texture; m.tE.value = this.exA ? this.exA.texture : null; m.uE.value = exp; m.uGk.value = this.giK ?? 1; this.pass(this.cmpM, this.cmp); lit = this.cmp; } } else u.uAO.value = 0;
    let src = lit; if (T) { const t = this.hA; this.hA = this.hB; this.hB = t; const m = this.taaM.uniforms; m.tC.value = lit.texture; m.tD.value = this.rt.depthTexture; m.tH.value = this.hB.texture; this.hN++; m.uB.value = this.hN <= 1 ? 1 : still ? Math.max(1 / this.hN, .035) : Math.max(1 / this.hN, .085); m.uG.value = still ? 1.6 : 1.15; this.pass(this.taaM, this.hA); src = this.hA; this.pVP.copy(this.cVP); this.pCam.copy(c.position); this.pQ.copy(c.quaternion); c.clearViewOffset(); }
    this.meter(dt, exp); if (this.bloom) { const nn = G.uNight.value; this.bloom.strength = .165 + .205*nn + .087*u.uHaze.value; this.bloom.threshold = 1.48 - .64*nn; } if (this.bloom) this.bloom.render(r, null, src, dt, false); u.tDiffuse.value = src.texture; this.present();
  }
}
