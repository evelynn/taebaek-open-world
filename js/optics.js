// Shared between world surfaces, flying water and the camera's view ray.
// All distances and the three occlusion probes are in world metres.
export const beamProfile = `
uniform float uSpot;
float torchProfile(float ct){
  return mix(smoothstep(.86,.987,ct),2.8*smoothstep(.974,.998,ct),uSpot);
}
float beamMask(vec3 v, vec3 dir, vec3 extent) {
  float f = dot(dir,v);
  float side = dot(v.xz,vec2(dir.z,-dir.x))/max(.1,f);
  float reach = mix(extent.y,side<0.?extent.x:extent.z,smoothstep(0.,.25,abs(side)));
  return (1.-smoothstep(reach,reach+1.2,f))*(1.-smoothstep(32.,46.,f));
}`;

export const lightInAir = `
uniform vec4 uHdP;
uniform vec3 uHdD,uHdS,uHdRange;
${beamProfile}
float inBeam(vec3 v) {
  float f=dot(v,uHdD);
  if(f<=0. || f>46.) return 0.;
  float d2=dot(v,v);
  float profile;
  if(dot(uHdS,uHdS)<.01) profile=torchProfile(f*inversesqrt(max(d2,.0001)));
  else {
    // Two dipped beams meet gradually beyond the bumper.
    float x=abs(dot(v,uHdS));
    float y=v.y-uHdD.y*f;
    vec2 slopes=vec2(x-.64,x+.64)/(.36+f);
    vec2 pair=max(vec2(0.),1.-slopes*slopes*6.);
    profile=dot(pair,pair)*(1.-smoothstep(-.014,.06,y/f))*smoothstep(-.45,-.12,y/f);
  }
  return profile*beamMask(v,uHdD,uHdRange)*uHdP.w*smoothstep(.04,.64,f)*10./(5.+d2);
}`;

export const sprayVertex = `
${lightInAir}
uniform vec3 uSunDir,uSunCol;
varying vec3 vLight;
varying vec2 vGlint;
void lightDrop(vec3 rel){
  float beam=uHdP.w>.001 ? inBeam(rel+(cameraPosition-uHdP.xyz)) : 0.;
  float rim=smoothstep(.55,1.,dot(normalize(rel),uSunDir));
  vLight=min(uSunCol,vec3(2.))*(.26+rim*1.6)+vec3(1.,.79,.52)*beam*3.6;
  vec3 source=mat3(viewMatrix)*mix(uSunDir,normalize((uHdP.xyz-cameraPosition)-rel+vec3(.001)),smoothstep(.02,.25,beam));
  vGlint=source.xy*.52+vec2(-.13,.22);
}`;

// A spherical cap at close range, fading to its mean radiance below two pixels.
// Mist and snow retain a diffuse profile rather than little glass rims.
export const sprayFragment = `
varying vec3 vLight;
varying vec2 vGlint;
vec4 waterBead(vec2 p,vec3 base,float coverage,float diffuse){
  float r2=dot(p,p);
  float pixel=max(fwidth(p.x),fwidth(p.y));
  float sharp=(1.-diffuse)*(1.-smoothstep(.32,1.2,pixel));
  float rim=pow(min(r2,1.),2.);
  vec2 d=p-vGlint;
  float glint=exp(-dot(d,d)/( .034+pixel*pixel*.16));
  vec3 radiance=base+vLight*.34;
  vec3 closeUp=base*(.44+.59*rim-.22*p.y)+(vLight+base)*(.24*rim+glint*2.6);
  float a=mix(1.-smoothstep(.01,1.,r2),1.-smoothstep(.62,1.,r2),sharp);
  return vec4(mix(radiance,closeUp,sharp),coverage*a);
}`;

export const shaftShader = `
${lightInAir}
uniform mat3 uViewRays;
uniform vec3 uEye;
uniform float uAir,uLite;
float metres(vec2 uv) {
  float z=texture2D(tD,uv).r;
  return uNF.x/max(1.-z*(1.-uNF.x/uNF.y),.000001);
}
// Integrate only the front half-space of the lamp and stop at the first
// opaque pixel. Quadratic spacing concentrates samples close to the light.
vec3 beamMist(vec2 uv) {
  if(uHdP.w<.001 || uAir<.001) return vec3(0.);
  vec3 ray=uViewRays*vec3(uv*2.-1.,1.);
  float end=metres(uv)*length(ray);
  ray=normalize(ray);
  vec3 off=uEye-uHdP.xyz;
  float along=dot(ray,uHdD), front=dot(off,uHdD);
  float start=0.;
  if(along>.001) start=max(0.,-front/along);
  else if(front<0.) return vec3(0.);
  else if(along<-.001) end=min(end,-front/along);
  end=min(end,28.-dot(off,ray));
  if(start>=end) return vec3(0.);
  int count=uLite>.5 ? 5 : 10;
  float total=0., a=start;
  for(int i=0;i<10;i++){
    if(i>=count) break;
    float t=float(i+1)/float(count);
    float b=mix(start,end,t*(.25+.75*t));
    total+=(b-a)*inBeam(off+ray*((a+b)*.5));
    a=b;
  }
  float phase=.72+.58*along*along;
  return vec3(1.,.84,.61)*(.018*uAir*phase*total);
}`;

// The film remains wet briefly after a shower. A wipe resets the film and
// delays new beads. Keep this independent of the road's much slower drying.
export class WetLens {
  amount=0;
  clock=0;
  hold=0;
  wipe(){ this.amount=0; this.hold=2.5; }
  update(dt,rain,enabled=true){
    this.hold=Math.max(0,this.hold-dt);
    if(!enabled || this.hold>0) return this.amount=0;
    const target=Math.max(0,Math.min(1,rain));
    this.amount+=(target-this.amount)*(1-Math.exp(-dt*(target>this.amount ? .62 : .31)));
    if(this.amount<.008 && !target) this.amount=0;
    if(this.amount>0) this.clock+=dt;
    return this.amount;
  }
}

export const lensShader = `
uniform float uFilm,uClock,uFocus,uAperture;
// Optical power is proportional to inverse distance. Use a disk in screen
// pixels and reject samples across foreground edges to keep contours intact.
vec3 focusScene(vec2 uv,vec3 sharp){
  if(uFocus==0.) return sharp;
  float focus=uFocus<0. ? metres(vec2(.5)) : uFocus;
  float z=metres(uv);
  float coc=min(7.,abs(1./z-1./focus)*uAperture);
  if(coc<.48) return sharp;
  float w=1.;
  vec3 sum=sharp;
  vec2 v=vec2(.91,.415);
  int count=uLite>.5 ? 8 : 16;
  for(int i=0;i<16;i++){
    if(i>=count) break;
    v=mat2(-.73737,.67549,-.67549,-.73737)*v;
    vec2 q=uv+v*sqrt((float(i)+.5)/float(count))*coc/uRes;
    float depth=metres(q);
    float same=1.-smoothstep(.025,.16,abs(depth-z)/z);
    vec3 color=texture2D(tDiffuse,q).rgb;
    // A small highlight retains energy as it spreads.
    float tap=same*(1.+min(dot(color,vec3(.23,.53,.24)),2.)*.4);
    w+=tap;
    sum+=color*tap;
  }
  return mix(sharp,sum/w,smoothstep(.48,1.25,coc));
}
vec3 beadSeed(vec2 cell){
  vec3 a=fract(cell.xyx*vec3(.1361,.1597,.0973));
  a+=dot(a,a.zyx+24.51);
  return fract((a.xxy+a.yzz)*a.zyx);
}
vec3 glassLayer(vec3 src,vec2 pos,float cells,float strength){
  vec2 grid=pos*cells;
  // Offset entire columns independently. Radius and slip must not be
  // correlated with sub-cell placement or large beads line up in rows.
  grid.y+=fract(floor(grid.x)*.75487767);
  vec3 seed=beadSeed(floor(grid));
  vec2 motion=fract(seed.zy*vec2(47.73,39.43)+seed.xz*15.19);
  float age=fract(uClock*(.065+.093*motion.y)+motion.x);
  float slip=smoothstep(.37,.89,age);
  float life=smoothstep(.0,.13,age)*(1.-smoothstep(.79,1.,age));
  float cover=life*strength*smoothstep(seed.z,seed.z+.08,uFilm*.58);
  if(cover<.005) return src;
  vec2 local=fract(grid)-.5-(seed.xy-.5)*vec2(.66,.30);
  local.y+=(slip-.5)*.26;
  float radius=(.032+.118*motion.y*motion.y)*(.68+.32*life);
  vec2 p=local/radius;
  p.y*=.93-.22*sin(slip*3.14159);
  p.x+=(seed.z-.5)*.28*p.y*p.y;
  float r2=dot(p,p);
  if(r2>1.) return src;
  float edge=smoothstep(.48,.96,r2);
  float mask=cover*(1.-smoothstep(.76,1.,r2));
  vec2 shift=-p*(radius/cells)*vec2(uRes.y/uRes.x,1.)*(1.65+1.08*r2);
  vec3 glass=texture2D(tDiffuse,clamp(vUv+shift,.001,.999)).rgb;
  vec2 light=normalize(vec2(-.32,.68)+clamp(uSunS.xy-vUv,-.31,.31)*min(uSunS.z,1.));
  vec2 d=p-light*.52;
  float glint=exp(-dot(d,d)*32.);
  float arc=smoothstep(.25,.72,-dot(p,light))*(1.-edge);
  float lum=min(1.5,dot(glass,vec3(.24,.66,.1)));
  vec3 sheen=mix(vec3(.78,.9,1.),vec3(1.,.81,.52),uWarm);
  glass=glass*(.91-.51*edge)+sheen*(glint+.32*arc)*(.06+1.15*lum+.22*(1.-uNt)+.12*uNt*uHdP.w);
  return mix(src,glass,mask*.86);
}
vec3 wetGlass(vec3 c){
  if(uFilm<.01) return c;
  vec2 pos=(vUv-.5)*vec2(uRes.x/uRes.y,1.);
  // Preserve the centre of the road and the aiming area. HUD is a separate layer.
  float edge=smoothstep(.16,.49,length(pos*vec2(1.,1.18)));
  if(edge<.005) return c;
  c=glassLayer(c,pos+.37,9.,edge);
  if(uLite<.5) c=glassLayer(c,pos+.079,22.,edge*.85);
  return c;
}`;
