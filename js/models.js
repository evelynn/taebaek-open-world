import { decodeBytes as dec } from './geometryBytes.js';
// models.js — landmark buildings and park furniture modelled in Blender for this project (data/places.json), and the one material that dresses them by part number
import { MIR, MIRROR } from './mirror.js';
import { THREE, std } from './core.js';
import { W } from './world.js';

const GEO = {};
export const hasModel = k => !!(W.models3 && W.models3[k]) || !!GEO[k];
export function modelGeo(k) { if (GEO[k]) return GEO[k]; const m = W.models3[k], p = dec(m.p, Uint16Array), n = dec(m.nm, Int8Array), P = new Float32Array(p.length), N = new Float32Array(p.length); for (let i = 0; i < p.length; i++) { P[i] = p[i] / 65535 * m.s + m.lo[i % 3]; N[i] = n[i] / 127; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aCo', new THREE.BufferAttribute(dec(m.c, Uint8Array), 3, true)); g.setAttribute('aPt', new THREE.BufferAttribute(Float32Array.from(dec(m.pt, Uint8Array)), 1)); g.setAttribute('aAo', new THREE.BufferAttribute(dec(m.ao, Uint8Array), 1, true)); g.setIndex(new THREE.BufferAttribute(m.big ? dec(m.i, Uint32Array) : dec(m.i, Uint16Array), 1)); g.computeBoundingSphere(); delete W.models3[k]; return GEO[k] = g; }

/* 0 render 1 paint 2 porcelain tile 3 window glass 4 green glass 5 painted metal 6 roof coating 7 brick 8 granite 9 shingle 10 metal roof 11 polished stone 13 timber 14 letters 15 ashlar 16 boulder 17 lamp 18 banded granite 19 aluminium */
const FRAG = `flat varying float vPt; varying float vAo; varying vec3 vCl,vO,vON,vCO; uniform vec3 uFl; float gAO=1.;
float seam(vec2 q,vec2 s,float w,out vec2 id){ vec2 r=q/s; id=floor(r); vec2 f=fract(r); vec2 d=min(f,1.-f)*s; float px=max(length(fwidth(q)),1e-4); float e=min(d.x,d.y); return (1.-smoothstep(w,w+px*1.2+.0015,e))*smoothstep(.22,.05,px*.25/max(w,.001)*.25+px*.35); }
void model(inout vec3 c,inout float ro,inout float me,inout vec3 em,inout vec3 dn){
 c=pow(vCl,vec3(2.2))*.80; float P=floor(vPt+.5); vec3 n=normalize(vON),an=abs(n); vec3 T=an.y>.8?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x)); vec2 q=an.y>.8?vO.xz:vec2(dot(vO,T),vO.y); vec3 Bt=an.y>.8?vec3(0.,0.,1.):vec3(0.,1.,0.); float px=length(fwidth(vO)); float nr=smoothstep(.09,.012,px); me=0.; vec2 id; vec2 bm=vec2(0.);
 vec4 lo=texture2D(uNoise,q*.11+.3),md=texture2D(uNoise,q*.9),hi=texture2D(uNoise,q*4.1); float run=texture2D(uNoise,vec2(q.x*.62,q.y*.030+.2)).r;
 if(P==0.){ vec4 d=det(0.,q/1.6); bm=(d.xy-.5)*.55; c*=.88+.10*lo.r+.10*md.g+(d.b-.5)*.16*nr; c=mix(c,c*vec3(.66,.63,.57),smoothstep(.55,.86,run)*.34*step(an.y,.5)); ro=.90; }
 else if(P==1.){ c*=.90+.09*lo.r+.06*md.g; c=mix(c,c*vec3(.62,.60,.56),smoothstep(.56,.88,run)*.36*step(an.y,.5)); if(n.y>.6) c*=.72+.22*lo.g; ro=.62+.2*md.r; }
 else if(P==2.){ float j=seam(q,vec2(.90,.60),.0035,id); float h=h21(id+3.); c*=(.94+.08*h)*(.95+.07*lo.r); c=mix(c,c*.42,j*.8); c=mix(c,c*vec3(.74,.73,.70),smoothstep(.60,.90,run)*.25); ro=.26+.10*h; bm=vec2(h-.5,h21(id+9.)-.5)*.012; }
 else if(P==3.||P==4.){ vec3 d=normalize(vO-vCO); d+=sign(d)*1e-4; float w=3.4,dp=5.2; float fy=(vO.y-uFl.x)/uFl.y; float fl=floor(fy); vec2 cl=vec2(floor(q.x/w),fl); float h=h21(cl+floor(vCl.g*91.)+P*7.); vec3 L=vec3(fract(q.x/w)*w,fract(fy)*uFl.y,0.); vec3 D=vec3(dot(d,T),d.y,-dot(d,n)); D.z=max(D.z,.02); float tx=((D.x>0.?w:0.)-L.x)/D.x,ty=((D.y>0.?uFl.y:0.)-L.y)/D.y,tz=dp/D.z; float t=min(tx,min(ty,tz)); vec3 e=L+D*t; vec3 wc=mix(vec3(.34,.33,.30),vec3(.30,.34,.33),h); vec3 r; if(t==ty) r=D.y>0.?vec3(.42)*(.8+.2*step(.05,min(fract(e.x/.6),fract(e.z/.6)))):vec3(.13,.115,.10); else if(t==tx) r=wc*.78; else r=wc*mix(.55,1.,step(.9,e.y)); float da=exp(-e.z*.42); float on=step(.60,h21(cl+31.7)); vec3 lit=r*(.05+.62*da); 
  float lamp=(t==ty&&D.y>0.)?step(abs(fract(e.x/1.7)-.5)*1.7,.08)*step(abs(e.z-2.4),1.7):0.; float nL=on*uNight; em+=(r*vec3(1.,.86,.66)*.62+lamp*vec3(1.,.93,.80)*3.)*nL; lit+=lamp*vec3(.9)*on*(1.-uNight);
  float bl=h21(cl+77.1); if(bl>.52&&P==3.){ float dr=uFl.y*mix(.25,.72,fract(bl*7.)); if(L.y>uFl.y*.92-dr){ float sl=.82+.18*sin(q.y*150.)*smoothstep(.02,.004,px); vec3 bc=mix(vec3(.50,.48,.43),vec3(.42,.46,.48),step(.76,bl))*sl; lit=bc*.62; em*=.0; em+=bc*vec3(1.,.80,.55)*nL*.30; } }
  float veil=smoothstep(.54,.86,run*.68+md.a*.32);
  lit*=mix(.52,.82,h)*mix(1.,.88,veil);
  dn=T*((lo.a-.5)*.012+(h-.5)*.016)+Bt*((lo.g-.5)*.018);
  c=lit*(P==4.?vec3(.22,.62,.50):vec3(.78,.86,.84)); if(P==4.) em*=vec3(.45,.85,.70); ro=.085+.06*lo.r+.14*veil; gSpec=.038*(1.-.6*uNight); gAO=1.; return; }
 else if(P==5.){ c*=.90+.12*md.r; float ru=smoothstep(.70,.86,md.g*.6+lo.b*.5); c=mix(c,vec3(.17,.07,.03),ru*.35); ro=.42+.25*ru; me=.25*(1.-ru); }
 else if(P==6.){ vec4 d=det(1.,q/2.3); c*=.62+.35*lo.r+.30*d.b; c=mix(c,vec3(.22,.21,.18),smoothstep(.5,.8,lo.g)*.55); float j=seam(q,vec2(3.,30.),.01,id); c*=1.-j*.35; ro=.86; }
 else if(P==7.){ vec4 d=det(7.,q/vec2(.92,.90)); vec2 b=q/vec2(.23,.075); b.x+=.5*mod(floor(b.y),2.); float h=h21(floor(b)); vec3 br=c*(.70+.55*d.b)*mix(.84,1.14,h)*mix(vec3(1.),vec3(.80,.70,.66),step(.88,h)); vec3 mo=mix(c,vec3(.42,.38,.33),.72)*(.8+.3*md.r); float fr=smoothstep(.10,.02,px); c=mix(mix(c*.92,br,.5+.5*fr),mix(c*.92,mix(mo,br,smoothstep(.25,.8,d.a)),fr),1.); c*=.90+.14*lo.r; c=mix(c,c*vec3(.60,.56,.52),smoothstep(.56,.88,run)*.40*step(an.y,.5)); bm=(d.xy-.5)*.8*fr; ro=.88; }
 else if(P==8.||P==18.){ vec2 s=P==18.?vec2(.90,.60):vec2(1.2,.75); float j=P==18.?seam(q,s,.004,id):0.; if(P==8.) id=floor(q/s); float h=h21(id+1.7); float g1=texture2D(uNoise,q*9.).r,g2=texture2D(uNoise,q*17.+.4).g; float sp=smoothstep(.02,.004,px); c*=.93+.07*h+.05*lo.r; c*=1.+((g1-.5)*.42+(g2-.5)*.40)*sp; if(P==18.){ float bd=step(3.5,mod(id.y+1.,5.)); c*=mix(1.,.76,bd); c=mix(c,c*.40,j*.75); } c=mix(c,c*vec3(.66,.65,.60),smoothstep(.58,.90,run)*.36*step(an.y,.5)); if(P==8.) c=mix(c,c*vec3(.60,.61,.54),smoothstep(.45,.8,lo.g)*.45); ro=P==18.?.48:.72; bm=(vec2(g1,g2)-.5)*.10*sp; }
 else if(P==9.){ vec2 u=vec2(dot(vO,T),length(vec2(dot(vO,cross(n,T)),0.))); vec2 b=u/vec2(.33,.145); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float h=h21(floor(b)); float fr=smoothstep(.12,.02,px); float e=max(1.-smoothstep(.0,.10,f.y),(1.-smoothstep(.0,.035,min(f.x,1.-f.x)))); c*=mix(1.,(.72+.55*h),.4+.6*fr)*(.85+.25*md.g); c*=1.-e*.55*fr; c=mix(c,vec3(.10,.115,.045),smoothstep(.60,.84,lo.g)*.35); bm=vec2(0.,smoothstep(.2,.0,f.y))*.5*fr; ro=.90; }
 else if(P==10.){ c*=.88+.16*lo.r; float u=dot(vO,T); if(an.y<.5){ float j=seam(q,vec2(1.05,1.25),.006,id); c*=(.92+.14*h21(id))*(1.-j*.45); } c=mix(c,c*.72,smoothstep(.5,.8,md.g)*.2); ro=.42; me=.35; }
 else if(P==11.){ float j=seam(q,vec2(.75,.60),.003,id); c*=(.8+.35*h21(id+2.))*(1.+(texture2D(uNoise,q*11.).r-.5)*.9*nr); c*=1.-.5*j; ro=.14; }
 else if(P==13.){ float g=texture2D(uNoise,vec2(q.x*7.,q.y*.5)).r; c*=.66+.55*g; ro=.74; }
 else if(P==14.){ c*=.95+.05*md.r; ro=.34; em+=c*uNight*.85; }
 else if(P==15.){ float row=floor(q.y/.31); float wd=.44+.22*h11(row*3.7); vec2 s=vec2(wd,.31); vec2 u=vec2(q.x+h11(row*7.1)*wd,q.y); float j=seam(u,s,.010,id); float h=h21(id+4.); vec4 d=det(1.,(q+h*5.)/1.1); c*=(.62+.42*h)*(.62+.72*d.b); c=mix(c,vec3(.20,.195,.18),j*.75); c=mix(c,vec3(.085,.10,.045),smoothstep(.55,.85,lo.g+smoothstep(-.4,-1.4,vO.y)*.35)*.55); bm=(d.xy-.5)*.9+sign(fract(u/s)-.5)*smoothstep(.42,.5,abs(fract(u/s)-.5))*.35; ro=.88; }
 else if(P==16.){ vec4 d=det(5.,(an.x>an.z?vO.zy:vO.xy)/1.7); float sp=texture2D(uNoise,q*8.).r; c*=(.55+.75*d.b)*(.85+.3*lo.r)*(1.+(sp-.5)*.5*nr); c=mix(c,vec3(.10,.115,.06),smoothstep(.60,.86,lo.g+n.y*.12)*.45); bm=(d.xy-.5)*1.1; ro=.90; }
 else if(P==17.){ em+=c*(.12+uNight*5.5); ro=.4; }
 else { c*=.94+.08*md.r; ro=.36; me=.35; }
 if(P==0.||P==1.||P==6.||P==7.||P==18.){
   vec4 wear=det(1.,q/3.85);
   float wall=1.-smoothstep(.32,.72,an.y);
   float rain=smoothstep(.48,.76,run*.64+wear.b*.36);
   c*=clamp(1.+(wear.b-.5)*.88,.67,1.24)*mix(.68,1.015,wear.a);
   c*=mix(vec3(1.),vec3(.67,.65,.59),rain*wall);
   bm+=(wear.rg-.5)*.48*nr;
 }
 float gr=smoothstep(.9,.0,vO.y)*step(an.y,.5)*(P==0.||P==1.||P==2.||P==7.||P==18.?1.:0.); c*=1.-gr*(.10+.22*md.b); dn=T*bm.x+Bt*bm.y; }`;
let MAT = {};
const mat = (fl, fh) => { const k = fl + ',' + fh; return MAT[k] || (MAT[k] = std({ color: 0xffffff, roughness: .8 }, { key: 'model3', snow: false, uniforms: { uFl: { value: new THREE.Vector3(fl, fh, 0) }, ...MIR }, vhead: 'attribute vec3 aCo; attribute float aPt,aAo; flat varying float vPt; varying float vAo; varying vec3 vCl,vO,vON,vCO;', vert: 'vPt=aPt; vAo=aAo; vCl=aCo; vO=position; vON=normal;\n#ifdef USE_INSTANCING\n vCO=transpose(mat3(modelMatrix*instanceMatrix))*(cameraPosition-(modelMatrix*instanceMatrix)[3].xyz);\n#else\n vCO=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz);\n#endif', head: MIRROR + FRAG,
  color: `{ gAO=vAo; vec3 dn=vec3(0.); vec3 em_=vec3(0.); model(diffuseColor.rgb,roughnessFactor,metalnessFactor,em_,dn); totalEmissiveRadiance+=em_; vec3 wn_=wNorm(normal); if(dot(dn,dn)>1e-6){ vec3 t_=normalize(vec3(wn_.z,1e-5,-wn_.x)); vec3 lt=normalize(vec3(vON.z,1e-5,-vON.x)); vec3 b_=abs(wn_.y)>.8?vec3(0.,0.,1.):vec3(0.,1.,0.); vec3 lb=abs(vON.y)>.8?vec3(0.,0.,1.):vec3(0.,1.,0.); wn_=normalize(wn_-t_*dot(dn,lt)-b_*dot(dn,lb)); normal=vNorm(wn_); } if(uSnow>.01&&vPt!=3.&&vPt!=4.) addSnow(diffuseColor.rgb,roughnessFactor,wn_,vWP,uSnow*smoothstep(.45,.75,vAo)); float up_=sat(wn_.y); diffuseColor.rgb*=1.-uWet*.32*up_; roughnessFactor=mix(roughnessFactor,roughnessFactor*.45,uWet*up_); }`,
  patch: s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n{ vec3 rw=wNorm(reflect(-geometryViewDir,geometryNormal)); if(roughnessFactor<.45){ vec4 mr=mirror(vWP,rw,roughnessFactor); radiance=mix(radiance,mr.rgb,mr.a); } }').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float a_=mix(.22,1.,sat(gAO*1.18)); reflectedLight.indirectDiffuse*=a_; reflectedLight.indirectSpecular*=mix(.25,1.,a_); }'); } })); };
/** one placed model. x,y,z and the direction its front faces; fl, fh: floor level and storey height for the rooms behind the glass */
export function place(scene, k, x, y, z, yaw, fl = 0, fh = 3.3) { const m = new THREE.Mesh(modelGeo(k), mat(fl, fh)); m.position.set(x, y, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.name = 'model:' + k; scene.add(m); return m; }
/** many copies: list of [x, y, z, yaw, scale] */
export function many(scene, k, list) { if (!list.length) return null; const I = new THREE.InstancedMesh(modelGeo(k), mat(0, 3.3), list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); list.forEach(([x, y, z, a, s = 1], i) => I.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, a), new THREE.Vector3(s, s, s)))); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; I.name = 'model:' + k; scene.add(I); return I; }
