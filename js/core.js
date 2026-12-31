// core.js — shared uniforms, shader chunks, material factory, noise textures, small maths
import * as THREE from 'three';
import { thin, share, broad } from './lod.js';
export { THREE };
export const V3 = THREE.Vector3;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
import { rng } from './random.js';
export { rng };
export const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const col = h => new THREE.Color(h);
export const glc = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };

// Everything every shader wants to know about the world right now.
export const G = {
  uDet: { value: null }, uSky: { value: null }, uSkyB: { value: new THREE.Vector4() }, uLandT: { value: null }, uVeg: { value: null }, uFx: { value: 1 }, uClr: { value: 1 }, uTwi: { value: 0 },
  uLampT: { value: null }, uLampB: { value: new THREE.Vector4(0, 0, 1, 1) },
  uHdP: { value: new THREE.Vector4(0,0,0,0) }, uHdD: { value: new V3(0, 0, 1) }, uHdS: { value: new V3(1, 0, 0) }, uLan: { value: new THREE.Vector4(0,0,0,0) },
  uHdRange: { value: new V3(46,46,46) },
  uCarP: { value: Array.from({length:4},()=>new THREE.Vector4(0,0,0,0)) },
  uCarD: { value: Array.from({length:4},()=>new V3()) },
  uCarRange: { value: Array.from({length:4},()=>new V3(46,46,46)) },
  uReflectPass: { value: 0 }, uGi: { value: null }, uGiO: { value: new THREE.Vector4() }, uFrm: { value: 0 }, uLB: { value: 0 }, uTime: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 },
  uSunDir: { value: new V3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogA: { value: new THREE.Color(.6, .7, .8) }, uFogB: { value: new THREE.Color(1, .8, .6) }, uFogD: { value: new THREE.Vector4(.00022, .0016, 0, 1) },
  uSeason: { value: new THREE.Vector4(0, 1, 0, 0) }, // spring, summer, autumn, winter weights
  uShD: { value: null }, uNoise: { value: null }, uFarTex: { value: null }, uFarMat: { value: new THREE.Matrix4() }, uFarOn: { value: 0 },
  uTerSh: { value: null }, uCloud: { value: .3 }, uPen: { value: new THREE.Vector4(0, 0, 0, 0) }, uWorld: { value: new THREE.Vector4() }, uWind: { value: .4 }, uCamR: { value: new V3() },
};

// ---- global chunk surgery (runs once, before any material compiles)
const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = `varying vec3 vWP;`;
SC.fog_vertex = `vWP = (inverse(viewMatrix) * mvPosition).xyz;`;
// Normalized forward phase for both the horizon and aerial perspective.
// The broad lobe accounts for diffuse skylight around the solar direction.
export const fogPhase = `
float fogPhase(float mu){
  float u=clamp(mu,0.,1.);
  float g=inversesqrt(1.+19.*(1.-u));
  return .35*u*u*u*u + .65*u*g*g*g;
}`;
SC.fog_pars_fragment = `${fogPhase}
${self.__NAN ? '#define NANC vec3(30.,0.,30.)' : '#define NANC vec3(.02)'}
varying vec3 vWP;
uniform vec3 uFogA,uFogB,uSunDir,uSunCol; uniform vec4 uFogD; uniform float uNight;
vec3 aerial(vec3 c, vec3 wp){
  vec3 v=wp-cameraPosition; float L=length(v); vec3 d=v/max(L,1e-3);
  float k=uFogD.y; float hy=d.y*L*k; float h0=exp(-max(cameraPosition.y-uFogD.z,-40.)*k);
  float od=uFogD.x*L*h0*(abs(hy)>1e-3?(1.-exp(-hy))/hy:1.);
  // Second low layer over the valley. Integrate density along the ray so a
  // hillside remains distinct from a nearby street at the same elevation.
  float air=smoothstep(.000085,.0015,uFogD.x);
  float base=clamp((cameraPosition.y-uFogD.z)*.010,-.8,7.);
  float endHeight=clamp((wp.y-uFogD.z)*.010,-.8,7.);
  float rise=endHeight-base;
  float column=abs(rise)<.003 ? exp(-base) : (exp(-base)-exp(-endHeight))/rise;
  float bank=(.000026+.000075*air)*L*column*smoothstep(45.,440.,L);
  // Integrate extinction before the exponential. Water droplets scatter
  // more neutrally than dry air. Thin out the valley layer above the ridges.
  float clear=(1.-air)*(1.-uNight);
  float high=smoothstep(.12,1.65,endHeight);
  vec3 extinction=mix(vec3(.68,1.,1.50),vec3(.96,1.,1.045),air);
  vec3 depth=od*extinction*(1.-clear*(.16+.17*high))
            +bank*vec3(.88,1.,1.12)*(1.-.45*high);
  // Let the first few metres stay legible in rain. The long path through
  // a valley acquires a low cool layer, tapering off over high viewpoints.
  float distanceMix=smoothstep(115.,1750.,L);
  float lowPath=clamp(column,0.,1.);
  float nearClear=mix(.8,1.,smoothstep(4.,72.,L));
  float mist=distanceMix*(.026+.087*lowPath)*(.78+air*.84)*(1.-.64*uNight);
  depth=depth*nearClear+mist*vec3(.75,.95,1.16);
  vec3 T=exp(-depth);
  float mu=clamp(dot(d,uSunDir),0.,1.);
  vec3 S=mix(uFogA,uFogB,fogPhase(mu));
  S*=mix(vec3(1.),vec3(.86,.941,1.04),clear*(1.-mu*mu));
  S*=mix(vec3(1.),vec3(.86,.943,1.035),distanceMix*(1.-mu)*clear);
  return c*T+S*(1.-T);
}`;
SC.fog_fragment = `gl_FragColor.rgb = aerial(gl_FragColor.rgb, vWP);
 if(any(isnan(gl_FragColor.rgb))||any(isinf(gl_FragColor.rgb))) gl_FragColor.rgb=NANC; { float pk=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)); if(pk>5.) gl_FragColor.rgb*=(5.+7.*(1.-exp((5.-pk)/22.)))/pk; }`;
SC.lights_fragment_begin = SC.lights_fragment_begin.replace(
  /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*;/,
  m => m + `\n#ifdef SUNVIS\n directLight.color *= sunVis(vWP, directLight.direction);\n#endif\n`);

// the lamps nearest to the player are point lights; their heads throw nothing upwards
SC.lights_pars_begin = SC.lights_pars_begin.replace(/(light\.color \*= getDistanceAttenuation\( lightDistance, pointLight\.distance, pointLight\.decay \);)/, '$1 light.color *= .02 + .98 * smoothstep( .0, .30, dot( light.direction, vec3( viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2] ) ) );'); if (!SC.lights_pars_begin.includes('.02 + .98')) console.warn('lamp cut-off missing');
SC.lights_physical_fragment = SC.lights_physical_fragment.replace(/material\.specularColor = mix\( vec3\( 0\.04 \)/, '#ifdef SUNVIS\n material.specularColor = mix( vec3( 0.04 + gSpec )').replace(/(mix\( vec3\( 0\.04 \+ gSpec \)[^;]*;)/, '$1\n#else\n material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );\n#endif');
// The sun is a disc half a degree wide, so a shadow is crisp where it touches and soft far from what casts it.
// uPen: x widest blur in map units, y map units of blur per unit of light-space depth, z taps (0 = plain filter)
{ const s = SC.shadowmap_pars_fragment, i = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'); if (i > 0) { const a = s.indexOf('vec2 texelSize', i), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a); SC.shadowmap_pars_fragment = s.slice(0, a) + `if(uPen.z>.5){ vec2 tx=1./shadowMapSize; vec3 qx=dFdx(shadowCoord.xyz),qy=dFdy(shadowCoord.xyz); float dt_=qx.x*qy.y-qx.y*qy.x; vec2 gr=abs(dt_)>1e-14?vec2(qy.y*qx.z-qx.y*qy.z,qx.x*qy.z-qy.x*qx.z)/dt_:vec2(0.); float gln=length(gr),glm=uPen.w; if(gln>glm) gr*=glm/gln;
        float ph=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy)+uFrm*5.588238,vec2(.06711056,.00583715))))*6.2831853; float bs=0.,bn=0.;
        for(int i=0;i<8;i++){ float a=ph+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/8.)*uPen.x; float d=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+o)); if(d<shadowCoord.z+min(dot(o,gr),0.)-.00012){ bs+=d; bn+=1.; } }
        float pen=bn>.5?clamp((shadowCoord.z-bs/bn)*uPen.y,tx.x*1.1,uPen.x):tx.x*1.1; float sm=0.;
        for(int i=0;i<16;i++){ if(float(i)>=uPen.z) break; float a=ph+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/uPen.z)*pen; vec2 u=(shadowCoord.xy+o)*shadowMapSize-.5; vec2 f=fract(u); vec2 c=(floor(u)+.5)*tx; float z=shadowCoord.z+min(dot(o,gr),0.)*1.05;
          sm+=mix(mix(texture2DCompare(shadowMap,c,z),texture2DCompare(shadowMap,c+vec2(tx.x,0.),z),f.x),mix(texture2DCompare(shadowMap,c+vec2(0.,tx.y),z),texture2DCompare(shadowMap,c+tx,z),f.x),f.y); }
        shadow=sm/uPen.z; } else { ` + s.slice(a, b) + '}\n\t\t' + s.slice(b); SC.shadowmap_pars_fragment = SC.shadowmap_pars_fragment.replace('float getShadow(', '\n#ifndef UFRM\n#define UFRM\nuniform float uFrm;\n#endif\nuniform vec4 uPen;\n\tfloat getShadow('); } }

// the near shadow is a plain depth texture (mem.js: sunMap), not three's packed colour map
SC.shadowmap_pars_fragment = SC.shadowmap_pars_fragment.replace(/unpackRGBAToDepth\(\s*(texture2D\([^;]*?\))\s*\)/g, '$1.r').replace('float getShadow(', '\nuniform sampler2D uShD;\n\tfloat getShadow('); SC.lights_fragment_begin = SC.lights_fragment_begin.replace(/directionalShadowMap\[\s*i\s*\]/, 'uShD');
// colours packed by mem.js: four bytes, square-rooted to keep the dark ones apart
SC.color_vertex = SC.color_vertex.replace('vColor *= color;', '#ifdef USE_COLOR_ALPHA\n vColor.rgb *= color.rgb*color.rgb;\n#else\n vColor *= color;\n#endif');

const HEAD = `
#define SUNVIS
float gSpec=0.; /* extra mirror strength at normal incidence: double-faced window glass sets it */
#ifndef UFRM
#define UFRM
uniform float uFrm;
#endif
uniform float uTime,uSnow,uWet,uRain,uFarOn; uniform sampler2D uNoise,uFarTex,uTerSh,uLampT,uSky; uniform highp sampler2DArray uDet; uniform vec4 uSkyB; uniform float uFx,uClr,uTwi,uCloud; uniform mat4 uFarMat; uniform vec4 uSeason,uWorld,uLampB,uHdP,uLan; uniform vec3 uHdD,uHdS;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float sat(float x){return clamp(x,0.,1.);}
float aa(float d,float w){return smoothstep(-w,w,d);}
/* the cumulus drawn in the sky throws its shadow on the ground beneath it */
float cloudSh(vec3 p,vec3 ld){ if(uFx<.5||uClr<.05||uNight>.5) return 1.; vec2 q=(p.xz/1150.+ld.xz/max(ld.y,.14))*1.17+vec2(uTime*.0022,uTime*.0010); float c=texture2D(uNoise,q*.10).r*.66+texture2D(uNoise,q*.31+.3).a*.34-texture2D(uNoise,q*1.15).g*.055; float d=(c-((1.-uCloud)*.62+.20))*5.2; return 1.-.82*smoothstep(.02,.55,d)*uClr*smoothstep(.02,.12,ld.y); }
float farTap(vec3 p){return step(p.z,texture2D(uFarTex,p.xy).r);}
float sunVis(vec3 wp, vec3 ld){
  vec2 tu=(wp.xz-uWorld.xy)/uWorld.zw; float hs=0.; vec4 ts=texture2D(uTerSh,tu);
  float v=smoothstep(-6.,10.,wp.y-(ts.r*700.-20.))*cloudSh(wp,ld);
  if(uFarOn>.5){ vec3 p=(uFarMat*vec4(wp,1.)).xyz; vec2 e=abs(p.xy-.5);
    if(max(e.x,e.y)<.495){ float s=0.; vec2 r=(h22(gl_FragCoord.xy)-.5)*.0009;
      s=farTap(p+vec3(.0004,.0002,0)+vec3(r,0))+farTap(p+vec3(-.0004,.0003,0)+vec3(r,0))+farTap(p+vec3(.0002,-.0004,0)+vec3(r,0))+farTap(p+vec3(-.0002,-.0002,0)+vec3(r,0));
      float nr=smoothstep(uFogD.w*.70,uFogD.w*.98,distance(wp.xz,cameraPosition.xz)); v*=mix(1.,s*.25,nr*smoothstep(.495,.46,max(e.x,e.y))); } }
  return v;
}
uniform float uLB;
vec4 det(float l,vec2 p){ return texture(uDet,vec3(p,l),uLB); }
// the same surface is never one tone: broad staining, hand-sized blotches and fine grit, in colour and in polish
void breakup(inout vec3 c,inout float ro,vec3 wn){ if(ro<.34) return; float v=1.-abs(wn.y); vec2 q=mix(vWP.xz,vec2(vWP.x+vWP.z,vWP.y*.42),step(.5,v)); float px=length(fwidth(vWP)); float a=texture2D(uNoise,q*.093+.31).r,b=texture2D(uNoise,q*.41+.7).g,d=texture2D(uNoise,q*3.3).b; float nb=smoothstep(1.2,.2,px),nd=smoothstep(.08,.015,px); float k=(a-.5)*.26+(b-.5)*.24*nb+(d-.5)*.20*nd; c*=1.+k; c=mix(c,c*vec3(1.05,1.,.92),sat((b-.52)*2.2)*.5); ro=clamp(ro+(b-.5)*.30*nb+(d-.5)*.18*nd,.04,1.); }
vec4 detG(float l,vec2 p,vec2 dx,vec2 dy){ return textureGrad(uDet,vec3(p,l),dx,dy); }
/* how much sky a point on a surface can see, given the houses and slopes around it */
#define GI_GAIN 1.32
uniform highp sampler3D uGi; uniform vec4 uGiO;
// radiance arriving from the half-space around n, averaged with the cosine: traced probes, 72 x 72 columns and 8 heights above ground, one block per colour
vec3 giAt(vec3 p,vec3 n,float gy,out float k){ vec3 q=p+n*vec3(1.05,.35,1.05); vec2 u=(q.xz-uGiO.xy)*uGiO.z; vec2 e=abs(u-.5); k=uGiO.w*(1.-smoothstep(.40,.485,max(e.x,e.y))); if(k<=0.) return vec3(0.); float w=(clamp(log(max(q.y-gy,.3)/.6)*1.78692,0.,7.)+.5)/24.; vec4 a=texture(uGi,vec3(u,w)),b=texture(uGi,vec3(u,w+.33333333)),c=texture(uGi,vec3(u,w+.66666667)); vec4 s=vec4(1.,n*.6667); vec3 l0=vec3(a.x,b.x,c.x); return max(vec3(dot(a,s),dot(b,s),dot(c,s)),l0*.12); }
vec4 skyAt(vec3 p,vec3 n){ vec4 k=texture2D(uSky,(p.xz+n.xz*2.3-uSkyB.xy)*uSkyB.zw); float y=p.y-k.a; float v=y<5.?mix(k.r,k.g,sat((y-.4)/4.6)):y<12.?mix(k.g,k.b,(y-5.)/7.):mix(k.b,1.,sat((y-12.)/14.)); vec2 e=abs((p.xz-uSkyB.xy)*uSkyB.zw-.5); return vec4(mix(v,1.,smoothstep(.485,.5,max(e.x,e.y))),k.a,y,0.); }
/* light the sunny ground throws back up at walls and eaves */
vec3 bounce(vec3 p,vec3 n,float gy){ float k=(1.-n.y)*.5; if(k<.04||uNight>.9) return vec3(0.); float s=0.; if(uFarOn>.5&&uFx>.5){ vec2 d=n.xz/(length(n.xz)+1e-3); for(int i=0;i<3;i++){ vec3 q=(uFarMat*vec4(p.x+d.x*(1.6+3.2*float(i)),gy+.5,p.z+d.y*(1.6+3.2*float(i)),1.)).xyz; s+=farTap(q+vec3(0.,0.,-.0006)); } s/=3.; } else s=.55; vec2 tu=(p.xz-uWorld.xy)/uWorld.zw; s*=smoothstep(-6.,10.,gy-(texture2D(uTerSh,tu).r*700.-20.)); s*=cloudSh(p,uSunDir); return uSunCol*max(uSunDir.y,0.)*s*k*vec3(1.08,1.,.90)*mix(1.,3.2,uSnow); }
/* light passed from the sunlit side of a street to the shaded side: more of it the more the walls close in */
vec3 wallBounce(vec3 p,vec3 n,float open){ if(uNight>.9||uSunDir.y<0.) return vec3(0.); float sh=length(uSunDir.xz); vec2 L=uSunDir.xz/(sh+1e-3); vec2 tu=(p.xz-uWorld.xy)/uWorld.zw; float v=smoothstep(-6.,10.,p.y+3.-(texture2D(uTerSh,tu).r*700.-20.)); return uSunCol*(1.-open)*sh*v*(1.05*max(-dot(n.xz,L),0.)+.34*sat(n.y)+.22)*vec3(1.06,1.,.90); }
/* street lamps and shop fronts, baked for the whole town: r lamp, g shop glow, a height they hang at */
/* the player's own headlamps, with a dipped cut-off, and a hand lantern */
uniform vec3 uHdRange,uCarRange[4],uCarD[4];
uniform vec4 uCarP[4];
float beamMask(vec3 v, vec3 dir, vec3 extent) {
  float f = dot(dir,v);
  float side = dot(v.xz,vec2(dir.z,-dir.x))/max(.1,f);
  float reach = mix(extent.y,side<0.?extent.x:extent.z,smoothstep(0.,.25,abs(side)));
  return (1.-smoothstep(reach,reach+1.2,f))*(1.-smoothstep(32.,46.,f));
}
float lowBeam(vec3 v,vec3 n,vec3 dir,vec3 right) {
  float r2 = dot(v,v);
  vec3 ray = v*inversesqrt(max(.001,r2));
  float incidence = max(0.,dot(n,-ray));
  float x = dot(ray,right), y = ray.y-dir.y;
  // Low beams spread across the near lane with a soft cutoff above the horizon.
  float cutoff=1.-smoothstep(-.014,.025,y);
  float hotspot=exp(-x*x*30.-(y+.031)*(y+.031)*72.);
  float beam=(.76*exp(-x*x*7.8)+.45*hotspot)*(.014+.986*cutoff)*exp(-max(-y,0.)*2.9);
  return beam * incidence * 470. / (r2+9.);
}
float headlights(vec3 p,vec3 n,vec4 source,vec3 dir,vec3 extent) {
  vec3 v=p-source.xyz;
  float f=dot(v,dir);
  if(source.w<.001 || f<=0. || f>46. || dot(v,v)>f*f*1.6+6.) return 0.;
  vec3 right=vec3(dir.z,0.,-dir.x);
  float pair=lowBeam(v-right*.64,n,dir,right)+lowBeam(v+right*.64,n,dir,right);
  return pair*source.w*beamMask(v,dir,extent)*smoothstep(0.,1.1,f);
}
vec3 ownLight(vec3 p,vec3 n){
  float power=0.;
  if(uHdP.w>.01){
    if(dot(uHdS,uHdS)<.01){
      vec3 v=p-uHdP.xyz;
      float r2=max(.001,dot(v,v));
      vec3 ray=v*inversesqrt(r2);
      power=uHdP.w*max(0.,dot(n,-ray))*smoothstep(.86,.987,dot(ray,uHdD))
            *beamMask(v,uHdD,uHdRange)*240./(r2+2.);
    }else power=headlights(p,n,uHdP,uHdD,uHdRange);
  }
  for(int i=0;i<4;i++) if(uCarP[i].w>.001)
    power+=headlights(p,n,uCarP[i],uCarD[i],uCarRange[i]);
  vec3 o=vec3(1.,.946,.84)*power;
  return o;
}
// Finite warm emitter carried by the player or anchored to the nearest lamp.
// Area falloff keeps the ground below the handle from clipping.
vec3 lanternIrradiance(vec3 p,vec3 n,out float gloss,float rough) {
  vec3 delta=uLan.xyz-p;
  float d2=dot(delta,delta);
  gloss=0.;
  if(d2>=121.) return vec3(0.);
  vec3 l=delta*inversesqrt(max(.0001,d2));
  float facing=sat(dot(n,l));
  float bounce=(1.-abs(n.y))*.13*sat(.6+l.y);
  float energy=uLan.w*(1.-smoothstep(32.,121.,d2))*mix(.32,1.,uNight);
  float flicker=.975+.016*sin(uTime*4.7)+.009*sin(uTime*7.3);
  vec3 tint=mix(vec3(1.,.64,.32),vec3(1.,.43,.155),smoothstep(.3,28.,d2));
  if(facing>0. && rough<.68) {
    vec3 eye=cameraPosition-p;
    vec3 halfDir=l+eye*inversesqrt(max(.001,dot(eye,eye)));
    float nh=sat(dot(n,halfDir)*inversesqrt(max(.001,dot(halfDir,halfDir))));
    gloss=pow(nh,mix(80.,9.,rough))*(1.-rough)*.17;
  }
  return tint*energy*flicker*(4.35*facing/(d2+.82)+bounce/(d2+1.6));
}
vec3 townLight(vec3 p,vec3 n){ vec2 q=(p.xz+n.xz*2.2-uLampB.xy)*uLampB.zw; vec4 t=texture2D(uLampT,q); vec3 bo=vec3(0.); if(n.y<.6&&n.y>-.9){ /* the lit road throws a tenth of its light back at the fronts beside it */ vec2 nh=n.xz/(length(n.xz)+1e-3); vec4 b1=texture2D(uLampT,q+nh*uLampB.zw*4.5),b2=texture2D(uLampT,q+nh*uLampB.zw*10.); vec4 b0=b1*.55+b2*.45; float bw=b0.r+b0.g; if(bw>.002) bo=(vec3(1.,.76,.52)*b0.r+vec3(.89,.945,1.)*b0.g)*.13*exp(-max(p.y-b0.a/bw+4.,0.)/7.); } float w=t.r+t.g; if(w<.002) return bo; float hy=t.a/w,dy=hy-p.y; float side=1.-abs(n.y); if(side>.35){ vec2 e=uLampB.zw*3.2; vec2 g=vec2(dot(texture2D(uLampT,q+vec2(e.x,0.)).rg-texture2D(uLampT,q-vec2(e.x,0.)).rg,vec2(1.)),dot(texture2D(uLampT,q+vec2(0.,e.y)).rg-texture2D(uLampT,q-vec2(0.,e.y)).rg,vec2(1.))); float s=length(g)/w; vec2 d=g/(length(g)+1e-4); side=mix(1.,mix(1.,clamp(.55+.80*dot(n.xz,d),.18,1.25),smoothstep(.05,.45,s)),smoothstep(.35,.8,side)); } else side=1.;
  float far=1.-smoothstep(10.,18.,dy); float cut=smoothstep(-.15,1.9,dy)*mix(.55,1.,smoothstep(.5,4.,dy)), up=exp(-max(-dy,0.)/7.)*.045+.11*exp(-dy*dy*.6); float vl=mix(cut,1.,sat(n.y)*smoothstep(-.35,.35,dy))+up, vs=mix(smoothstep(-1.4,1.,dy),1.,sat(n.y)*smoothstep(-.6,0.,dy))+.10*exp(-max(-dy,0.)/3.); float nf=mix(.46,1.,sat(n.y))*(1.-.80*sat(-n.y))*side;
  return (mix(vec3(1.,.71,.43),vec3(1.,.566,.28),smoothstep(.5,10.,dy))*t.r*vl+vec3(.87,.934,1.)*t.g*vs)*nf*far+bo; }
/* wet ground at night hands the lamps on as long streaks towards the eye */
vec3 wetGlow(vec3 p,vec3 wn,float wob,float smooth_){ vec3 vd=normalize(p-cameraPosition); vec3 rr=reflect(vd,wn); vec2 hd=normalize(rr.xz+1e-4); float el=max(rr.y,.03); vec3 gl=vec3(0.); for(int i=0;i<10;i++){ float fi=float(i)+wob*.9,d=1.2+fi*(1.6+.56*fi); vec4 L=texture2D(uLampT,(p.xz+hd*d-uLampB.xy)*uLampB.zw); float w=L.r+L.g; if(w<.002) continue; float h=L.a/w-p.y; if(h<=0.) continue; float z=(d*el-h)/(h*.34+.4); vec3 lc=vec3(1.,.687,.39)*L.r+vec3(1.,.92,.82)*L.g; gl+=lc*lc*exp(-z*z)*.24; } gl/=1.+dot(gl,vec3(.3,.6,.1))*.45; return gl*(.04+.96*pow(1.-sat(dot(-vd,wn)),4.))*mix(.25,1.1,smooth_); }
// 견치석: squared stones set on the diagonal, mortared, as on Korean road cuts and river banks. p in metres along the wall and up; b returns relief in wall space
vec3 gyeon(vec2 p,float px,out vec2 b){ vec2 r=vec2(p.x+p.y,p.y-p.x)*.7071/.36; vec2 id=floor(r),f=fract(r)-.5; vec3 h=vec3(h21(id+3.1),h21(id+17.3),h21(id+41.7)); vec4 w=texture2D(uNoise,p*1.3),lo=texture2D(uNoise,p*vec2(.055,.10)); f+=(h.xy-.5)*.045; vec2 e=abs(f); float d=max(e.x,e.y)+min(e.x,e.y)*.10+(w.r-.5)*.05; float nd=smoothstep(.13,.02,px); float j=smoothstep(.445,.500,d);
 vec4 t=det(5.,(p+h.xy*7.)/1.9),t2=det(1.,p/1.1); vec3 c=mix(vec3(.150,.140,.120),vec3(.355,.330,.285),h.z*.62+t.b*.38)*(.62+.70*t.b)*mix(.70,1.05,t.a); c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(.98,1.,1.),step(.72,h.x)*.55); { float px_=p.x/9.6,pn=floor(px_); vec4 l1=texture2D(uNoise,p*vec2(.023,.041)+pn*.137),l2=texture2D(uNoise,p*vec2(.19,.31)); c*=mix(.80,1.16,h21(vec2(pn,3.)))*mix(.74,1.20,smoothstep(.30,.70,l1.r*.6+l2.a*.4)); c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.03,1.,.94),.45*l1.g); float top_=smoothstep(.52,.72,texture2D(uNoise,vec2(p.x*.31,p.y*.018+pn)).a*.6+l1.a*.4); c*=1.-.28*top_; c*=1.-.45*(1.-smoothstep(.010,.022+px,abs(fract(px_)-.5)*9.6))*smoothstep(.2,.03,px); } vec3 mo=vec3(.235,.225,.20)*(.55+.6*t2.b); c=mix(c,mix(mo,mo*.42,smoothstep(.49,.56,d)),j*mix(.30,1.,nd));
 float wet=smoothstep(.50,.78,texture2D(uNoise,vec2(p.x*.55,p.y*.035)).a*.7+lo.r*.35); c*=mix(vec3(1.),vec3(.50,.50,.46),wet*.75); float ms=smoothstep(.56,.80,lo.g*.55+w.g*.25+j*.16+wet*.14)*(1.-uSeason.w*.7); c=mix(c,vec3(.065,.085,.035)*(.6+1.*w.b),ms*.62*mix(.5,1.,j));
 vec2 bv=sign(f)*smoothstep(vec2(.27),vec2(.49),e)*nd; b=vec2(bv.x-bv.y,bv.x+bv.y)*.62+(t.xy-.5)*1.15*nd; vec2 wh=(fract(p/vec2(2.4,1.5))-.5)*vec2(2.4,1.5); float hole=smoothstep(.050,.038,length(wh)); c=mix(c,vec3(.012),hole*nd); return c; }
vec3 wNorm(vec3 n){return normalize((vec4(n,0.)*viewMatrix).xyz);}
vec3 vNorm(vec3 n){return normalize((viewMatrix*vec4(n,0.)).xyz);}
void addSnow(inout vec3 dc,inout float ro,vec3 wn,vec3 wp,float amt){
  float n=texture2D(uNoise,wp.xz*.09).r*.6+texture2D(uNoise,wp.xz*.5+wp.y*.13).g*.4;
  float s=smoothstep(.52,.86,wn.y+(n-.5)*.55)*smoothstep(0.,.35,amt*1.35-n*.35);
  dc=mix(dc,vec3(.83,.87,.93),s*min(1.,amt*2.)); ro=mix(ro,.78,s);
}
`;
let nMat = 0;
/** Physically based material wired into the world's weather, haze and shadows.
 *  o.vert / o.frag: extra GLSL; o.color: runs once normals exist and may edit diffuseColor, roughnessFactor, normal, totalEmissiveRadiance. */
export function std(p = {}, o = {}) {
  const M = o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M(p); const key = o.key || 'std' + (o.color || o.vert ? nMat++ : '') + (o.snow === false ? 'n' : 's'); if (/transformed|gl_Position/.test(o.vert || '')) m.userData.moves = 1; m.userData.uv = /\b(uv|MAP_UV)\b/.test([o.vert, o.vhead, o.vnorm, o.patch].join()) ? 1 : 0; m.userData.col = /\bcolor\b/.test([o.vert, o.vhead].join()) ? 1 : 0;
  if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; // flat things: three would draw each one twice and look its program up again both times
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\n#define VSH\nuniform float uTime,uWind;uniform vec4 uSeason;\n' + (o.vhead || ''));
    if (o.vert) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vert);
    if (o.vnorm) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vnorm);
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + HEAD + (o.head || ''));
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.color || '') +
      (o.snow === false ? '' : `{vec3 wn_=wNorm(normal); ${o.grime === false ? '' : 'breakup(diffuseColor.rgb,roughnessFactor,wn_);'} if(uSnow>.01) addSnow(diffuseColor.rgb,roughnessFactor,wn_,vWP,uSnow); float up_=sat(wn_.y); diffuseColor.rgb*=1.-uWet*.32*up_; roughnessFactor=mix(roughnessFactor,roughnessFactor*.45,uWet*up_);}`));
    if (o.lit !== false) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 wn=wNorm(normal); vec4 sk=skyAt(vWP,wn); float ov=mix(mix(.07,.16,uNight),1.,sk.x); reflectedLight.indirectDiffuse*=ov*mix(mix(vec3(1.),mix(vec3(.62,.58,.54),vec3(1.32,1.05,.80),sat(wn.y)),uClr),vec3(1.),uNight); { float il0=dot(reflectedLight.indirectDiffuse/max(material.diffuseColor,vec3(.02)),vec3(.32,.52,.16)); float cb=.66*uClr*(1.-uNight)*(1.-uTwi); reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,material.diffuseColor*il0*vec3(1.01,1.,1.03),cb); float sl=dot(reflectedLight.indirectSpecular,vec3(.3,.55,.15)); reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,vec3(sl)*vec3(.99,1.,1.04),cb*.85*smoothstep(.25,.6,material.roughness)); } { float il=dot(reflectedLight.indirectDiffuse/max(material.diffuseColor,vec3(.02)),vec3(.35,.5,.15)); reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,material.diffuseColor*il*vec3(.94,.98,1.34),uTwi*.86); } reflectedLight.indirectSpecular*=mix(.30,1.,sk.x); reflectedLight.indirectDiffuse+=BRDF_Lambert(material.diffuseColor)*(bounce(vWP,wn,sk.y)+wallBounce(vWP,wn,sk.x)); { float gk; vec3 gi_=giAt(vWP,wn,sk.y,gk); gi_=mix(gi_,vec3(dot(gi_,vec3(.3,.55,.15)))*vec3(1.),.06)*(1.+.42*uSnow); gk*=1.-smoothstep(.0,.35,uNight); if(gk>0.){ reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,material.diffuseColor*gi_*GI_GAIN,gk); float glm_=dot(gi_,vec3(.3,.55,.15)); float g0_=max(texture(uGi,vec3((vWP.xz-uGiO.xy)*uGiO.z,15.5/24.)).x,1e-3); reflectedLight.indirectSpecular*=mix(1.,clamp(glm_/g0_*1.5+.12,.10,1.15),gk*smoothstep(.12,.5,material.roughness)); } } reflectedLight.indirectDiffuse*=1.+1.5*uTwi; if(uNight>.02) reflectedLight.indirectDiffuse+=BRDF_Lambert(material.diffuseColor)*(townLight(vWP,wn)*2.3*min(1.,uNight*2.4)+ownLight(vWP,wn)*uNight); if(uLan.w>.01){ float highlight; vec3 lightAt=lanternIrradiance(vWP,wn,highlight,material.roughness); reflectedLight.indirectDiffuse+=BRDF_Lambert(material.diffuseColor)*lightAt; reflectedLight.indirectSpecular+=lightAt*highlight; }' + (key === 'terrain' ? '' : ' if(uNight>.02&&uWet>.05&&wn.y>.8&&sk.x>.12){ vec4 wq=texture2D(uNoise,vWP.xz*.73); reflectedLight.indirectSpecular+=wetGlow(vWP,normalize(wn+vec3(wq.r-.5,0.,wq.g-.5)*.09),wq.g,smoothstep(.7,.2,material.roughness))*uNight*uWet*mix(.5,1.3,wq.a); }') + ' }');
    if (o.post) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', o.post + '\n#include <opaque_fragment>');
    o.patch && o.patch(s);
    if (o.reflectivity) {
      // Only main-view opaque HDR fragments use spare alpha for the reflection
      // mask. The mirror camera still requires coverage, and TAA stores depth.
      s.fragmentShader='uniform float uReflectPass;\n'+s.fragmentShader;
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if(uReflectPass>.5) gl_FragColor.a=1.+clamp(${o.reflectivity},0.,1.);
      `);
      // Account for the subpixel variance of perturbed shading normals.
      s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        vec3 dnX=dFdx(normal),dnY=dFdy(normal);
        float slopeVar=min(.055,.105*(dot(dnX,dnX)+dot(dnY,dnY)));
        material.roughness=min(1.,sqrt(material.roughness*material.roughness+slopeVar));
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness=min(1.,sqrt(material.clearcoatRoughness*material.clearcoatRoughness+slopeVar));
        #endif
      `);
    }
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// ---- tileable noise
function perlinTile(N, cells, seed) {
  const r = rng(seed), gx = new Float32Array(cells * cells), gy = new Float32Array(cells * cells);
  for (let i = 0; i < gx.length; i++) { const a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const out = new Float32Array(N * N), f = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let y = 0; y < N; y++) { const fy = y / N * cells, y0 = fy | 0, ty = fy - y0, y1 = (y0 + 1) % cells, vy = f(ty);
    for (let x = 0; x < N; x++) { const fx = x / N * cells, x0 = fx | 0, tx = fx - x0, x1 = (x0 + 1) % cells, vx = f(tx);
      const d = (X, Y, a, b) => gx[Y * cells + X] * a + gy[Y * cells + X] * b;
      const a = d(x0, y0, tx, ty), b = d(x1, y0, tx - 1, ty), c = d(x0, y1, tx, ty - 1), e = d(x1, y1, tx - 1, ty - 1);
      out[y * N + x] = (a + (b - a) * vx) * (1 - vy) + (c + (e - c) * vx) * vy; } }
  return out;
}
export function makeNoise(N = 512) {
  const sum = (oct, seed, g = .5) => { const o = new Float32Array(N * N); let a = 1; for (const c of oct) { const p = perlinTile(N, c, seed++); for (let i = 0; i < o.length; i++) o[i] += p[i] * a; a *= g; }
    let lo = 1e9, hi = -1e9; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < o.length; i++) o[i] = (o[i] - lo) / (hi - lo); return o; };
  const A = sum([4, 8, 16, 32, 64], 11, .55), B = sum([64, 128, 256], 40, .8), C = sum([16, 32], 77, .6), D = sum([8, 16, 32, 64, 128], 99, .62);
  const d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { d[i * 4] = A[i] * 255; d[i * 4 + 1] = B[i] * 255; d[i * 4 + 2] = (1 - Math.abs(C[i] * 2 - 1)) * 255; d[i * 4 + 3] = D[i] * 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---- geometry builder: merge many pieces into one buffer
export class Geo {
  constructor(attrs = { position: 3, normal: 3, uv: 2 }) { this.a = attrs; this.d = {}; for (const k in attrs) this.d[k] = []; this.i = []; this.n = 0; this.cur = {}; }
  v(p, n, uv) { this.d.position.push(p[0], p[1], p[2]); this.d.normal.push(n[0], n[1], n[2]); if (this.d.uv) this.d.uv.push(uv ? uv[0] : 0, uv ? uv[1] : 0); for (const k in this.cur) { const o = this.d[k]; if (o) { const c = this.cur[k]; for (let i = 0; i < c.length; i++) o.push(c[i]); } } return this.n++; }
  quad(a, b, c, d, n, uv) { // counter-clockwise seen from the front
    if (!n) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; let l = Math.hypot(...n); if (l < 1e-9) { const p = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; l = Math.hypot(...n); } n = l < 1e-9 ? [0, 1, 0] : n.map(x => x / l); }
    uv = uv || [[0, 0], [1, 0], [1, 1], [0, 1]]; const i = this.v(a, n, uv[0]); this.v(b, n, uv[1]); this.v(c, n, uv[2]); this.v(d, n, uv[3]); this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  /** a quad wound so that its front is the side n points to */
  face(a, b, c, d, n, uv) { const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; if ((e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] >= 0) return this.quad(a, b, c, d, n, uv); return this.quad(b, a, d, c, n, uv && [uv[1], uv[0], uv[3], uv[2]]); }
  tri(a, b, c, n, uv) { if (!n) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); } uv = uv || [[0, 0], [1, 0], [.5, 1]]; const i = this.v(a, n, uv[0]); this.v(b, n, uv[1]); this.v(c, n, uv[2]); this.i.push(i, i + 1, i + 2); return this; }
  /** oriented box: centre, half sizes, yaw; bottom optional */
  box(cx, cy, cz, hx, hy, hz, yaw = 0, faces = 63) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c], N = (x, y, z) => [x * c + z * s, y, -x * s + z * c];
    if (faces & 1) this.quad(P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz), N(0, 0, 1), [[0, 0], [hx * 2, 0], [hx * 2, hy * 2], [0, hy * 2]]);
    if (faces & 2) this.quad(P(hx, -hy, -hz), P(-hx, -hy, -hz), P(-hx, hy, -hz), P(hx, hy, -hz), N(0, 0, -1), [[0, 0], [hx * 2, 0], [hx * 2, hy * 2], [0, hy * 2]]);
    if (faces & 4) this.quad(P(hx, -hy, hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), N(1, 0, 0), [[0, 0], [hz * 2, 0], [hz * 2, hy * 2], [0, hy * 2]]);
    if (faces & 8) this.quad(P(-hx, -hy, -hz), P(-hx, -hy, hz), P(-hx, hy, hz), P(-hx, hy, -hz), N(-1, 0, 0), [[0, 0], [hz * 2, 0], [hz * 2, hy * 2], [0, hy * 2]]);
    if (faces & 16) this.quad(P(-hx, hy, hz), P(hx, hy, hz), P(hx, hy, -hz), P(-hx, hy, -hz), [0, 1, 0], [[0, 0], [hx * 2, 0], [hx * 2, hz * 2], [0, hz * 2]]);
    if (faces & 32) this.quad(P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, -hy, hz), P(-hx, -hy, hz), [0, -1, 0]);
    return this;
  }
  /** tapered tube between two points */
  tube(a, b, ra, rb = ra, seg = 8, caps = false) {
    const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), L = d.length(); d.divideScalar(L || 1);
    const u = Math.abs(d.y) > .95 ? new V3(1, 0, 0) : new V3(0, 1, 0), x = u.cross(d).normalize(), y = d.clone().cross(x), i0 = this.n;
    for (let k = 0; k <= seg; k++) { const t = k / seg * TAU, c = Math.cos(t), s = Math.sin(t), n = [x.x * c + y.x * s, x.y * c + y.y * s, x.z * c + y.z * s];
      this.v([A.x + n[0] * ra, A.y + n[1] * ra, A.z + n[2] * ra], n, [k / seg, 0]); this.v([B.x + n[0] * rb, B.y + n[1] * rb, B.z + n[2] * rb], n, [k / seg, L]); }
    for (let k = 0; k < seg; k++) { const i = i0 + k * 2; this.i.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
    if (caps) for (const [p, r, s] of [[B, rb, 1], [A, ra, -1]]) { const n = [d.x * s, d.y * s, d.z * s], c = this.v([p.x, p.y, p.z], n, [.5, .5]); const j = this.n; for (let k = 0; k <= seg; k++) { const t = k / seg * TAU * s, ct = Math.cos(t), st = Math.sin(t); this.v([p.x + (x.x * ct + y.x * st) * r, p.y + (x.y * ct + y.y * st) * r, p.z + (x.z * ct + y.z * st) * r], n, [.5 + ct * .5, .5 + st * .5]); } for (let k = 0; k < seg; k++) this.i.push(c, j + k, j + k + 1); }
    return this;
  }
  /** one skin along a whole branch: rings share vertices, so bends never open up */
  path(P, R, seg = 8) { const n = P.length, i0 = this.n; let u = null, len = 0; for (let k = 0; k < n; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)], d = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (!u) u = (Math.abs(d.y) > .95 ? new V3(1, 0, 0) : new V3(0, 1, 0)).cross(d).normalize(); else u.addScaledVector(d, -u.dot(d)).normalize(); const y = d.clone().cross(u); if (k) len += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]); for (let j = 0; j <= seg; j++) { const t = j / seg * TAU, c = Math.cos(t), s = Math.sin(t), N = [u.x * c + y.x * s, u.y * c + y.y * s, u.z * c + y.z * s]; this.v([P[k][0] + N[0] * R[k], P[k][1] + N[1] * R[k], P[k][2] + N[2] * R[k]], N, [j / seg * 2, len * .8]); } if (k) for (let j = 0; j < seg; j++) { const p = i0 + (k - 1) * (seg + 1) + j, q = p + seg + 1; this.i.push(p, p + 1, q, q, p + 1, q + 1); } } return this; }
  add(g, m) { // append a THREE geometry
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, i0 = this.n, v = new V3(), nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); const P = [v.x, v.y, v.z]; v.fromBufferAttribute(n, i); if (nm) v.applyMatrix3(nm).normalize(); this.v(P, [v.x, v.y, v.z], u ? [u.getX(i), u.getY(i)] : null); }
    if (g.index) for (const j of g.index.array) this.i.push(j + i0); else for (let j = 0; j < p.count; j++) this.i.push(i0 + j); return this;
  }
  build() { if (this.g && !this.i.length) return this.g; const g = this.g = new THREE.BufferGeometry(); for (const k in this.a) g.setAttribute(k, new THREE.Float32BufferAttribute(this.d[k], this.a[k])); g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); /* the lists are let go: a second build() hands out the same geometry */ this.i = []; for (const k in this.d) this.d[k] = []; return g; }
}

/** Many instances of one model, culled per 48 m cell and copied into the draw buffer only when the visible set changes. */
export class Scatter {
  constructor(scene, parts, { near = 0, far = 220, shadow = true, cell = 48, colors = false, name = '', keep = 55 } = {}) {
    this.parts = parts; this.near = near; this.far = far; this.cs = cell; this.cells = new Map(); this.colors = colors; this.n = 0; this.scene = scene; this.shadow = shadow; this.sig = ''; this.meshes = null; this.keep = keep; this.name = name; this.r = 4;
  }
  add(x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx, c = null, tilt = null) {
    const k = Math.floor(x / this.cs) + ',' + Math.floor(z / this.cs); let C = this.cells.get(k); if (!C) this.cells.set(k, C = { m: [], c: [], x: (Math.floor(x / this.cs) + .5) * this.cs, z: (Math.floor(z / this.cs) + .5) * this.cs, y: 0 });
    const co = Math.cos(yaw), s = Math.sin(yaw);
    if (tilt) C.m.push(...tilt.elements); else C.m.push(co * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, co * sz, 0, x, y, z, 1);
    C.y = Math.max(C.y, y); if (this.colors) C.c.push(c ? c.r : 1, c ? c.g : 1, c ? c.b : 1); this.n++; return this;
  }
  finish() {
    if (!this.n) return this; this.list = [...this.cells.values()]; let mx = 0;
    for (const C of this.list) { C.m = new Float32Array(C.m); C.c = new Float32Array(C.c); C.n = C.m.length / 16; mx += C.n; }
    // capacity: worst case inside the radius
    const cap = this.cap = Math.min(mx, this.capFor(this.far));
    // three sets over the same instances: near, the far end of the street with fewer triangles, and what throws a shadow
    let R0 = 0; for (const C of this.list) for (let i = 0; i < C.m.length; i += 16) this.hi = Math.max(this.hi || 0, Math.hypot(C.m[i + 4], C.m[i + 5], C.m[i + 6])); for (const [g] of this.parts) { if (!g.boundingSphere) g.computeBoundingSphere(); R0 = Math.max(R0, g.boundingSphere.radius + Math.max(0, g.boundingSphere.center.y)); } this.hi *= R0; R0 = Math.max(...this.parts.map(q => q[0].boundingSphere.radius)); const e = clamp(R0 * .035, .02, .08), L = this.parts.map(([g, m]) => m.map || m.alphaTest > 0 ? null : thin(g, e)); let win = 0; this.parts.forEach(([g], k) => { if (L[k]) win += (g.index.count - L[k].count) / 3; }); const lo = this.parts.map(([g], k) => L[k] ? share(g, L[k]) : g); this.lodR = win > 110 && e * 1100 + this.cs < this.far ? e * 1100 : 1e9; let lf = lo, ls = lo; if (this.name.startsWith('tree')) { /* most of a tree's triangles are twigs: past 42 m those under 3 cm are less than a pixel, and under 5 cm about a texel of the shadow map */ const cut = w => this.parts.map(([g, m], k) => { if (m.alphaTest > 0) return g; const ix = broad(g, w); return ix ? share(g, ix) : lo[k]; }); lf = cut(.016); ls = cut(.024); this.lodR = 42; }
    const set = (geo, n, sh) => { const a = []; let im = null, ic = null; this.parts.forEach(([, m, noSh, plain], k) => { if (sh && noSh) return; const I = new THREE.InstancedMesh(geo[k], m, 0); I.instanceMatrix = im || (im = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16)); im.setUsage(THREE.DynamicDrawUsage); I.frustumCulled = false; I.castShadow = sh; I.receiveShadow = !sh; if (this.colors && !plain && !sh) { I.instanceColor = ic || (ic = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); ic.setUsage(THREE.DynamicDrawUsage); } I.count = 0; I.visible = false; I.name = this.name; this.scene.add(I); a.push(I); if (sh) SHADE.set.push(I); }); return { a, im, ic, n, h: 1, o: 0 }; };
    this.near_ = set(this.parts.map(q => q[0]), this.lodR < 1e9 ? Math.min(cap, this.capFor(this.lodR + this.cs)) : cap, false); this.far_ = this.lodR < 1e9 ? set(lf, cap, false) : null; this.sh_ = this.shadow && this.parts.some(q => !q[2]) ? set(ls, Math.min(cap, this.capFor(Math.min(this.far, 175))), true) : null; this.meshes = this.near_.a; this.parts = this.parts.map(q => [q[0], q[1], q[2], q[3]]); this.cp = [1e9, 1e9]; this.cand = []; this.V = [[], [], []]; return this;
  }
  /** lay one instance over in the direction it was pushed */
  topple(ref, dx, dz) { const C = this.cells.get(ref.k); if (!C || !this.meshes) return; const m = C.m, o = ref.i * 16, a = Math.atan2(dx, dz), e = new THREE.Matrix4().makeRotationAxis(new V3(Math.cos(a), 0, -Math.sin(a)), 1.42); e.setPosition(m[o + 12], m[o + 13] + .05, m[o + 14]); m.set(e.elements, o); this.sig = null; }
  /** lift one instance out of the batch; returns where it stood */
  take(ref) { const C = this.cells.get(ref.k); if (!C || !(C.m instanceof Float32Array)) return null; const o = ref.i * 16, M = new THREE.Matrix4().fromArray(C.m, o); if (!M.elements[0] && !M.elements[2]) return null; if (this.colors) M.color = new THREE.Color(C.c[ref.i * 3], C.c[ref.i * 3 + 1], C.c[ref.i * 3 + 2]); C.m.fill(0, o, o + 12); C.m[o + 13] = -999; this.sig = null; return M; }
  last(x, z) { const k = Math.floor(x / this.cs) + ',' + Math.floor(z / this.cs), C = this.cells.get(k); return { S: this, k, i: C.m.length / 16 - 1 }; }
  capFor(R) { let best = 0; const L = this.list; for (let k = 0; k < L.length; k += Math.max(1, L.length / 60 | 0)) { let s = 0; for (const C of L) if (Math.hypot(C.x - L[k].x, C.z - L[k].z) < R + this.cs * 1.5) s += C.n; if (s > best) best = s; } return Math.ceil(best * 1.35) + 8; }
  update(cam, fr, scale = 1) {
    if (!this.meshes) return; const px = cam.position.x, pz = cam.position.z, cs = this.cs, R = this.far * scale + cs * .7, V = this.V, sh = this.sh_, rr = cs * .75 + this.r; if (Math.abs(px - this.cp[0]) + Math.abs(pz - this.cp[1]) > 14 || this.cR !== R) { this.cp[0] = px; this.cp[1] = pz; this.cR = R; this.cand.length = 0; for (const C of this.list) if (Math.hypot(C.x - px, C.z - pz) < R + 15) this.cand.push(C); }
    let h0 = 17, h1 = 17, h2 = 17; V[0].length = V[1].length = V[2].length = 0; for (let i = 0; i < this.cand.length; i++) { const C = this.cand[i], d = Math.hypot(C.x - px, C.z - pz); if (d > R || d < this.near - cs) continue; S.center.set(C.x, C.y, C.z); S.radius = cs * .75 + 12; const id = C.id || (C.id = ++SHADE.id);
      if (fr.intersectsSphere(S) && !(d - cs * .71 > 200 && OCC.hidden && OCC.hidden(C.x - cs / 2, C.x + cs / 2, C.z - cs / 2, C.z + cs / 2, C.y + this.hi))) { if (this.far_ && d - cs * .71 > this.lodR) { V[1].push(C); h1 = Math.imul(h1 ^ id, 16777619); } else { V[0].push(C); h0 = Math.imul(h0 ^ id, 16777619); } } if (sh && SHADE.has(C.x, C.y, C.z, rr)) { V[2].push(C); h2 = Math.imul(h2 ^ id, 16777619); } }
    this.fill(this.near_, V[0], h0); if (this.far_) this.fill(this.far_, V[1], h1); if (sh) this.fill(sh, V[2], h2); if (this.sig === null) this.sig = '';
  }
  fill(T, V, h) { if (h === T.h && this.sig !== null) return; T.h = h; const M = T.im.array, K = T.ic && T.ic.array; let o = 0; for (const C of V) { if (o + C.n > T.n) { if (o < T.n) { M.set(C.m.subarray(0, (T.n - o) * 16), o * 16); if (K) K.set(C.c.subarray(0, (T.n - o) * 3), o * 3); o = T.n; } break; } M.set(C.m, o * 16); if (K) K.set(C.c, o * 3); o += C.n; }
    for (const I of T.a) { I.count = o; if (I.castShadow) I.userData.sh = o > 0; else I.visible = o > 0; } if (!o) return; T.im.clearUpdateRanges(); T.im.addUpdateRange(0, o * 16); T.im.needsUpdate = true; if (K) { T.ic.clearUpdateRanges(); T.ic.addUpdateRange(0, o * 3); T.ic.needsUpdate = true; } }
}
/** what stands in the way (occl.js) */
export const OCC = { hidden: null };
/** the block of town the near shadow map looks at; its own list of casters is shown only while that map is drawn */
export const SHADE = { id: 0, set: [], x: new V3(1, 0, 0), y: new V3(0, 0, 1), c: new V3(), r: 1e9, look(L, c, r) { this.x.set(0, 1, 0).cross(L).normalize(); this.y.copy(L).cross(this.x); this.c.copy(c); this.r = r; }, has(x, y, z, r) { if (this.r > 1e8) return true; x -= this.c.x; y -= this.c.y; z -= this.c.z; return Math.abs(x * this.x.x + y * this.x.y + z * this.x.z) < this.r + r && Math.abs(x * this.y.x + y * this.y.y + z * this.y.z) < this.r + r; }, show(on) { for (const I of this.set) I.visible = on && !!I.userData.sh; } };
const S = new THREE.Sphere();
export function canvasTex(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; if (w * h >= 262144) t.onUpdate = () => { c.width = c.height = 1; t.onUpdate = null; }; /* on the card now: the canvas is not needed again */ if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

/** weathered boulder: a sphere pushed about by layered noise and cut by a few flat planes, normals shared so it reads as one stone */
export function boulder(seed = 1, detail = 3, flat = .72) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, r = rng(seed), cut = Array.from({ length: 7 }, () => [new V3(r() - .5, (r() - .5) * .8, r() - .5).normalize(), .62 + r() * .26]), ph = [r() * 9, r() * 9, r() * 9], v = new V3(), M = new Map(), id = [], P = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = v.toArray().map(q => Math.round(q * 1e4)).join(); let j = M.get(k); if (j === undefined) { let d = 1 + .13 * Math.sin(v.x * 3.1 + ph[0]) * Math.sin(v.y * 2.7 + ph[1]) + .06 * Math.sin(v.z * 7.3 + ph[2] + v.x * 4) + .025 * Math.sin(v.y * 17 + v.x * 13 + ph[0]); for (const [n, h] of cut) { const q = v.dot(n) * d; if (q > h) d *= lerp(1, h / q, .86); } j = P.length / 3; P.push(v.x * d, v.y * d * flat, v.z * d); M.set(k, j); } id.push(j); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); o.setIndex(id); o.computeVertexNormals(); return o; }
export const ROCK = (a, b, moss = '.0') => `{ vec3 wn=wNorm(normal); vec3 w=abs(wn); w/=w.x+w.y+w.z; vec4 A=texture2D(uNoise,vWP.zy*.37)*w.x+texture2D(uNoise,vWP.xz*.37)*w.y+texture2D(uNoise,vWP.xy*.37)*w.z; vec4 B=texture2D(uNoise,vWP.zy*2.3)*w.x+texture2D(uNoise,vWP.xz*2.3)*w.y+texture2D(uNoise,vWP.xy*2.3)*w.z; float px=length(fwidth(vWP)); float nd=smoothstep(.06,.008,px); vec3 c=mix(${glc(a)},${glc(b)},A.r*.6+A.a*.4); c*=.78+.30*B.r; c*=1.-smoothstep(.80,.97,A.b)*.35; c=mix(c,c*1.25+.02,smoothstep(.62,.75,B.a)*.4); c=mix(c,vec3(.085,.105,.045),smoothstep(.52,.72,A.g*.5+A.r*.5+wn.y*.12)*${moss}*(1.-uSeason.w)); diffuseColor.rgb*=c; vec3 gr=vec3(B.r-.5,B.g-.5,B.a-.5)*.9*nd+vec3(A.r-.5,A.g-.5,A.a-.5)*.7; normal=vNorm(normalize(wn+gr-wn*dot(gr,wn))); }`;
