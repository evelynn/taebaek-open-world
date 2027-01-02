import { bodyKit,hubKit,joinParts,CloseTyres } from './coachwork.js';
import { WheelSpray } from './wheelSpray.js';
import { decodeBytes as dec } from './geometryBytes.js';
// cars.js — the vehicles you see: modelled bodies (data/cars.json, made in Blender for this project), one material that knows its parts, wheels, lights
import { MIR, MIRROR } from './mirror.js';
import { THREE, G, V3, std, glc, Geo, clamp, rng, col, canvasTex, SHADE } from './core.js';
import { share } from './lod.js';
import { Headlights } from './headlights.js';
import { W } from './world.js';


export function decodeModel(m) { const p = dec(m.p, Uint16Array), n = dec(m.nm, Int8Array), P = new Float32Array(p.length), N = new Float32Array(p.length); for (let i = 0; i < p.length; i++) { P[i] = p[i] / 65535 * m.s + m.lo[i % 3]; N[i] = n[i] / 127; } for (let i = 0; i < N.length; i += 3) if (Math.abs(N[i]) + Math.abs(N[i + 1]) + Math.abs(N[i + 2]) < .2) { N[i] = 0; N[i + 1] = 1; N[i + 2] = 0; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(dec(m.i, Uint16Array), 1)); if (m.pt) { g.setAttribute('aPt', new THREE.BufferAttribute(Float32Array.from(dec(m.pt, Uint8Array)), 1)); g.setAttribute('aAo', new THREE.BufferAttribute(dec(m.ao, Uint8Array), 1, true)); } if (m.rc) { const r = dec(m.rc, Uint16Array); g.setAttribute('aR', new THREE.BufferAttribute(Float32Array.from(r, v => v / 65535 * 2.5), 1)); } if (m.r) { g.setAttribute('aReg', new THREE.BufferAttribute(Float32Array.from(dec(m.r, Uint8Array)), 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(dec(m.si, Uint8Array)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(dec(m.sw, Uint8Array), v => v / 255), 4)); } g.computeBoundingSphere(); return g; }

const plates = () => canvasTex(1024, 2048, (x, w, h) => { const r = rng(8), K = '가나다라마거너더러머고노도로모구누두루무', C = '바사아자', d = (a, b) => a + r() * (b - a) | 0; for (let i = 0; i < 128; i++) { const X = (i % 4) * 256, Y = (i >> 2) * 64, biz = i > 123, car = i < 112; x.fillStyle = biz ? '#e9c51e' : '#f1f2f0'; x.fillRect(X, Y, 256, 64); x.strokeStyle = '#33373b'; x.lineWidth = 3; x.strokeRect(X + 4, Y + 4, 248, 56); let ox = 0; if (car && i % 2 === 0) { x.fillStyle = '#1f3f94'; x.fillRect(X + 6, Y + 6, 22, 52); x.fillStyle = '#fff'; x.font = '700 11px sans-serif'; x.textAlign = 'center'; x.fillText('KOR', X + 17, Y + 50); ox = 11; } x.fillStyle = '#15171a'; x.font = `700 ${car && i % 2 === 0 ? 37 : 41}px "Noto Sans KR","Noto Sans CJK KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(car ? (i % 2 === 0 ? d(101, 689) : String(d(1, 69)).padStart(2, '0')) + K[r() * 20 | 0] + ' ' + d(1000, 9999) : biz ? '강원 ' + C[i % 4] + ' ' + d(1000, 9999) : d(80, 97) + K[r() * 20 | 0] + ' ' + d(1000, 9999), X + 128 + ox, Y + 35, 214); } });
const signs = () => canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#060504'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffa21c'; ['1 태백역 · 태백로','2 태백역 · 문곡역','3 황지시장 · 번영로','4 태백역 · 오투로','5 태백역 · 화전','6 서학로 · 대학길','회송','운행 준비'].forEach((t, i) => { x.font = '700 46px "Noto Sans KR","Noto Sans CJK KR",sans-serif'; x.fillText(t, 256, i * 64 + 34, 490); }); x.fillStyle = '#060504'; for (let i = 0; i < 512; i += 4) { x.fillRect(i, 0, 1.2, 512); x.fillRect(0, i, 512, 1.2); } });

/* part numbers written by the modeller: 0 paint 1 glass 2 black trim 3 chrome 5 running light 6 lamp unit 7 tail lens 8 tail light 9 indicator 10 lamp bowl 12 plate 13 gap 14 underside 16 bright metal 17 reversing lamp 18 destination sign; 20 tyre 21 wheel 22 dark wheel 23 caliper 24 bolts */
const BODY = `float bGL=0.; flat varying vec3 vCO; flat varying vec4 vC; varying vec3 vO,vON; flat varying float vPt; varying float vAo; uniform vec4 uD,uIn,uSt; uniform vec2 uPy; uniform float uKind; uniform sampler2D uPlate,uDest;
float ln(float d,float w,float a){return 1.-smoothstep(w-a,w+a,abs(d));}
void body(inout vec3 c,inout float ro,inout float me,inout float cc,inout vec3 em){
 vec3 p=vO,n=normalize(vON); float a=max(length(fwidth(p)),.0006)*.8; float L=uD.x,Wd=uD.y,bl=uD.z; float brake=fract(vC.x),lamp=floor(vC.x),id=vC.y,skin=mod(vC.z,4.),occ=step(3.5,vC.z),blink=vC.w; float P=floor(vPt+.5); float sgn=p.z>0.?1.:-1.; bool bus=uKind>2.5;
 // The two pairs of door panes belong to the body mesh. Reveal the
 // recessed stairwell between their seals during the actual dwell.
 if(bus && blink>3. && p.x< -1.18 && p.y>.38 && p.y<2.59) {
   float aperture=smoothstep(4.,5.,blink);
   blink=0.;
   float z=p.z-(p.z>2.?4.335:.15), w=(p.z>2.?.515:.59)*aperture;
   if(abs(z)<w && w>.002) {
     vec3 ray=normalize(p-vCO);
     float side=ray.z/max(.3,ray.x);
     float inner=z+side*.22;
     float room=1.-smoothstep(w-.06,w,abs(inner));
     vec3 fill=mix(vec3(.006,.007,.008),vec3(.012,.017,.019),room);
     float h=p.y-.38, stepHeight=.176;
     float pane=smoothstep(1.28,1.32,p.y)*smoothstep(2.48,2.41,p.y)*room;
     fill+=vec3(.038,.052,.064)*pane*(.68+.32*ray.y);
     float tread=smoothstep(.025,.12,mod(h,stepHeight));
     float edge=ln(mod(h,stepHeight)-.145,.012,min(.012,a));
     float stairs=1.-smoothstep(.51,.55,h);
     fill=mix(fill,mix(vec3(.014,.013,.012)*(1.+tread),vec3(.49,.28,.045),edge),stairs);
     float rail=ln(abs(inner)-.42,.019,min(.014,a))*smoothstep(.46,.52,h);
     fill=mix(fill,vec3(.42,.21,.03),rail);
     c=fill*smoothstep(.0,.045,w-abs(z));
     ro=.79; me=0.; cc=0.; em+=c*(.19+.44*uNight);
     return;
   }
 }
 if(bus && blink>3.) blink=0.;
 vec3 paint=c; me=mix(.12,.42,smoothstep(.75,.25,dot(paint,vec3(.33)))); ro=.34; cc=1.;
 if(P<.5){
   if(bus){ vec3 liv=skin<.5?${glc('#e9e7df')}:${glc('#dfe6e2')},b2=skin<.5?${glc('#2a6f4b')}:${glc('#1f5f9e')}; float w=.86+.20*sin(p.z*.55+.6); c=mix(b2,liv,smoothstep(-a,a,p.y-w)); c=mix(c,b2*1.6,ln(p.y-w-.10,.030,a)); c=mix(c,b2,smoothstep(-a,a,p.y-2.74)*step(p.y,3.02)*.0); me=0.; }
   if(skin>.5&&skin<1.5&&uKind<1.5){ float st=smoothstep(a,-a,abs(p.y-.70)-.085)*step(.45,abs(n.x)); vec3 pc=mix(${glc('#1d3f91')},${glc('#e0b91c')},step(.5,fract(p.z*1.6+p.y*1.6))); c=mix(c,pc,st*step(p.z,1.5)*step(-1.7,p.z)); }
   if(skin>1.5&&skin<2.5&&uKind<1.5){ float st=smoothstep(a,-a,abs(p.y-.585)-.045)*step(.45,abs(n.x)); c=mix(c,${glc('#d8641c')},st*step(p.z,1.7)*step(-1.8,p.z)); } }
 else if(P<1.5){ // glass, with what is behind it: seats, a dashboard, the driver, daylight through the far windows
   vec3 d=normalize(p-vCO); d+=sign(d)*1e-4; float in_=bl+.02,tp=uIn.z,hw_=Wd-.16,za=uIn.x,zb=uIn.y; if(bus) in_=.62; float tx=(sign(d.x)*hw_-p.x)/d.x,ty=((d.y>0.?tp:in_)-p.y)/d.y,tz=((d.z>0.?za:zb)-p.z)/d.z; tx=tx<0.?9.:tx; float t=max(min(tx,min(ty,tz)),0.); vec3 q=p+d*t; vec3 ic; float winy=smoothstep(bl,tp,q.y);
   if(t>=ty-1e-3) ic=d.y>0.?vec3(.085,.083,.078):vec3(.016,.016,.018); else { float pl=tx<tz?1.-smoothstep(.05,.07,abs(fract((q.z-uSt.x+.12)/(bus?1.4:1.02)+.5)-.5)*(bus?1.4:1.02)):0.; ic=mix(vec3(.17,.20,.225)*(.7+.9*winy),vec3(.03),pl); if(bus&&q.y<bl) ic=vec3(.05,.052,.055); }
   vec3 cloth=mix(vec3(.030,.030,.033),vec3(.10,.085,.065),step(.72,id)); if(bus) cloth=vec3(.03,.09,.13);
   for(int i=0;i<3;i++){ float zs; if(bus){ float k=floor((p.z+4.6)/.86); zs=-4.6+.86*(d.z>0.?k+1.+float(i):k-float(i)); if(zs<-4.9||zs>3.4) continue; } else { zs=i==0?uSt.x:i==1?uSt.y:uSt.z; if(zs<-8.) continue; }
     float ts=(zs-p.z)/d.z; if(ts>0.&&ts<t){ vec3 s=p+d*ts; float cx=bus?.78:Wd*.40; float sx=abs(abs(s.x)-cx),b0=bus?1.02:bl+.16; float w=bus?.36:.165; float bk=length(max(vec2(sx-w,abs(s.y-b0+.10)-.24),0.))-.06,hr=length(max(vec2((bus?abs(sx-.20):sx)-.07,abs(s.y-(b0+.31))-.03),0.))-.045; float se=1.-min(smoothstep(0.,.02,bk),smoothstep(0.,.02,hr)); ic=mix(ic,cloth*(.7+.6*smoothstep(in_,tp,s.y)),se); if(se>.5) t=ts; } }
   if(occ>.5){ float zs=bus?4.55:uSt.x+.17; float ts=(zs-p.z)/d.z; vec3 s=p+d*ts; float cx=bus?.72:Wd*.40,b0=bus?1.42:bl+.20; if(ts>0.&&ts<t+.2){ float hd=length((s.xy-vec2(cx,b0+.27))/vec2(.082,.118))-1.; float sh=length(max(vec2(abs(s.x-cx)-.13,s.y-b0),0.))-.08; vec3 hc=mix(vec3(.30,.19,.14),vec3(.018,.015,.013),step(d.z<0.?.35:-.75,(s.y-b0-.27)/.118)); vec3 sc=.5*vec3(h11(id*91.),h11(id*37.+.3),h11(id*17.+.7))*vec3(.25)+.02; ic=mix(ic,sc,1.-smoothstep(0.,.02,sh)); ic=mix(ic,hc,1.-smoothstep(0.,.15,hd)); } }
   { float dz=bus?4.9:uIn.w,dy=bus?1.10:bl+.07; float td=(dy-p.y)/d.y; vec3 s=p+d*td; if(td>0.&&td<t+.5&&s.z>dz-.42&&s.z<za+.2) ic=vec3(.030,.030,.032); float tw=(dz-.36-p.z)/d.z; vec3 w2=p+d*tw; float wr=length(vec2(w2.x-(bus?.72:Wd*.40),(w2.y-dy-.02)*1.12)); if(tw>0.&&tw<t+.1) ic=mix(ic,vec3(.012),1.-smoothstep(.012,.020,abs(wr-(bus?.22:.175)))); }
   c=ic*(abs(n.x)<.5&&p.z>0.?.66:.40)*mix(1.,.45,uNight); if(bus) em+=ic*uNight*lamp*.55; bGL=1.; ro=.035; me=0.; cc=0.;
   // Fresnel sky tint and the reflected horizon move across curved glass.
   vec3 viewRay=normalize(p-vCO);
   vec3 refl=reflect(viewRay,n);
   float grazing=1.-clamp(abs(dot(viewRay,n)),0.,1.);
   float skyVis=smoothstep(.04,.29,refl.y);
   float edgeTint=(.032+.13*skyVis)*(.65+grazing*grazing)*(1.-uNight);
   c+=uFogA*edgeTint*vec3(.76,.91,1.);
   c*=.74+.26*smoothstep(.0,.093,abs(p.y-bl));
   // Rain beads cling to the glass in vehicle space, with a less reflective
   // band where the side seals collect road dust.
   vec2 pane=vec2(abs(n.x)>.62?p.z:p.x,p.y);
   float seal=1.-smoothstep(.0,.105,abs(p.y-bl));
   ro+=.084*seal;
   if (uRain>.03 && a<.035) {
     vec2 grid=pane*vec2(62.,39.);
     vec2 rand=h22(floor(grid)+id);
     vec2 offset=fract(grid)-.5-(rand-.5)*.51;
     float bead=(1.-smoothstep(.07,.21,length(offset)))*smoothstep(.38,.79,rand.x);
     float drop=bead*uRain*(1.-smoothstep(.002,.022,a));
     // A pair of overlapping wiper paths clears the windscreen as it rains.
     if(!bus && abs(n.x)<.46 && p.z>.02 && n.z>.1){
       float sweep=.16+1.12*(.5-.5*cos(uTime*5.9));
       for(int j=0;j<2;j++){
         vec2 pivot=vec2((float(j)-.60)*Wd*.85,bl+.025);
         vec2 w=vec2(p.x-pivot.x,(p.y-pivot.y)*1.41);
         float arc=atan(w.y,w.x), radius=length(w);
         float band=smoothstep(.085,.14,radius)*(1.-smoothstep(.74*Wd,.78*Wd,radius));
         float cleared=band*smoothstep(.08,.18,arc)*(1.-smoothstep(1.24,1.32,arc));
         drop*=1.-.88*cleared;
         float blade=ln((arc-sweep)*radius,.011,min(.022,a))*band;
         c=mix(c,vec3(.009),blade);bGL*=1.-blade;
       }
     }
     ro+=.11*drop;
     c+=vec3(.12,.15,.17)*drop;
   }
   // Rear demister filaments on sloping back glass.
   if(uKind<1.5 && p.z<-.48 && n.z<-.23 && abs(n.x)<.48 && a<.018){
     float q=abs(fract((p.y-bl)*36.)-.5);
     float line=(1.-smoothstep(.012,.042+a*19.,q))*min(1.,.002/a);
     c=mix(c,vec3(.092,.046,.023),.55*line);
   }
   return; }
 else if(P<2.5){ c=vec3(.020,.020,.021); ro=.50; me=0.; cc=.12; }
 else if(P<3.5){ c=vec3(.66,.67,.68); ro=.13; me=1.; cc=0.; }
 else if(P<5.5){ c=vec3(.78,.80,.83); ro=.15; me=0.; em+=vec3(1.,.97,.92)*(.50+lamp*2.4); }
 else if(P<6.5){ c=vec3(.62,.64,.67); ro=.06; me=.55; em+=vec3(1.,.95,.86)*lamp*10.; }
 else if(P<7.5){ c=vec3(.26,.007,.008); ro=.07; me=0.; em+=vec3(1.,.025,.012)*(brake*1.3+lamp*.32+.012); }
 else if(P<8.5){ c=vec3(.42,.020,.018); ro=.14; me=0.; em+=vec3(1.,.030,.014)*(brake*7.+lamp*2.2+.06); }
 else if(P<9.5){ c=vec3(.62,.23,.02); ro=.10; me=0.; em+=vec3(1.,.42,.04)*6.*step(.5,blink*sign(p.x)+step(1.5,abs(blink))); }
 else if(P<10.5){ c=vec3(.050,.052,.056); ro=.20; me=.55; cc=1.; }
 else if(P<12.5){ float yc=sgn>0.?uPy.x:uPy.y; vec2 pl=clamp(vec2(p.x*sgn/.52+.5,(p.y-yc)/.11+.5),.004,.996); float k=uKind>1.5&&uKind<2.5?112.+floor(id*11.99):skin>1.5||bus?124.+floor(id*3.99):floor(id*111.99); c=texture2D(uPlate,vec2((mod(k,4.)+pl.x)*.25,1.-(floor(k*.25)+1.-pl.y)/32.)).rgb; ro=.4; me=0.; cc=.2; }
 else if(P<13.5){ c=vec3(.0035); ro=1.; me=0.; cc=0.; }
 else if(P<14.5){ c=vec3(.020,.020,.021); ro=.90; me=0.; cc=0.; }
 else if(P<16.5){ c=vec3(.56,.57,.58); ro=uKind>1.5&&uKind<2.5&&n.y>.7?.55:.16; me=1.; cc=0.; }
 else if(P<17.5){ c=vec3(.62,.62,.60); ro=.10; me=0.; }
 else if(P>18.5){c=vec3(.45,.48,.51);ro=.28;me=.83;cc=.36;}
 else { float hw=sgn>0.?.94:.62; float k=floor(id*7.99); vec2 u=clamp(vec2(p.x*sgn/hw*.5+.5,(p.y-(sgn>0.?2.90:2.88))/.16+.5),.01,.99); vec3 t=texture2D(uDest,vec2(u.x,1.-(k+1.-u.y)/8.)).rgb; c=vec3(.004); ro=.3; me=0.; em+=t*t*(1.5+uNight*.8); }
 // Offset grille cells on the dark intake material only.
 if((abs(P-2.)<.1 || abs(P-13.)<.1) && p.z>L-.26 && p.y<bl-.09 && abs(p.x)<Wd*.68 && a<.016){
   vec2 q=p.xy*vec2(32.,44.);
   float row=floor(q.y);
   vec2 tile=abs(fract(q+vec2(.5*mod(row,2.),0.))-.5);
   float border=max(tile.x,.52*tile.x+tile.y*.76);
   float web=smoothstep(.367,.49,border)*(1.-smoothstep(.004,.016,a));
   c=mix(c,vec3(.094,.102,.11),web);
   ro=mix(ro,.37,web);me=mix(me,.62,web);
 }
 if(abs(P-13.)<.1)return;
 // Moulded optics: prismatic cells, internal separators and a lens rim.
 if(P>4.5 && P<9.5 && a<.048){
   vec2 cell=vec2(abs(n.x)>.65?p.z:p.x,p.y)*vec2(26.,37.);
   vec2 lens=abs(fract(cell)-.5);
   float nearLens=1.-smoothstep(.008,.048,a);
   float lines=smoothstep(.31,.485,max(lens.x,lens.y))*nearLens;
   float glint=(1.-smoothstep(.06,.31,length(fract(cell)-vec2(.32,.68))))*nearLens;
   c=c*(1.-.43*lines)+vec3(.094,.076,.058)*glint;
   em*=1.-.46*lines+.24*glint;
   ro+=.115*lines;
 }
 if(P<.5) {
   vec2 panel=abs(n.y)>.55?p.xz:vec2(abs(n.x)>.55?p.z:p.x,p.y);
   vec4 fleck=texture2D(uNoise,panel*3.6+id);
   float detail=1.-smoothstep(.004,.042,a);
   float gloss=clamp(.72+.27*id+.17*(fleck.b-.5),.55,1.);
   // Wet hood and roof collect rounded beads, with brighter uphill rims.
   if(uWet>.1 && n.y>.44 && detail>.02){
     vec2 tile=p.xz*63.;
     vec2 rnd=h22(floor(tile)+id);
     vec2 d=fract(tile)-.5-(rnd-.5)*.53;
     float beads=(1.-smoothstep(.11,.22,length(d)))*step(.57,rnd.x)*detail*uWet;
     c+=vec3(.17,.19,.22)*beads*smoothstep(-.11,.12,d.y);
     ro-=.16*beads;
   }
   cc*=gloss;
   ro=clamp(ro-.085*uWet+.06*(fleck.g-.5)*detail,.17,.51);
   float grazing=pow(1.-clamp(abs(dot(normalize(vCO-p),n)),0.,1.),3.);
   c*=1.-.14*grazing;
   float horizon=reflect(normalize(p-vCO),n).y;
   float ribbon=smoothstep(.055,.26,horizon)*(1.-smoothstep(.26,.57,horizon));
   c+=uFogA*vec3(.83,.92,1.)*(.085*ribbon+.018*smoothstep(.04,.18,horizon))*(1.-uNight)*detail;
   float sill=1.-smoothstep(.18,.51,p.y);
   c*=1.-.22*sill;
   c*=1.+.085*(fleck.r-.5)*detail;
   float flake=smoothstep(.025,.20,dot(paint,vec3(.2126,.7152,.0722)));
   me=mix(me,.24+.13*fleck.g,(1.-flake)*detail);
   c*=mix(vec3(1.),vec3(.89,.97,1.09),grazing*(1.-flake)*.7);
 }
 float dirt=texture2D(uNoise,p.zy*.55+id*7.).r; float dl=smoothstep(uKind>1.5?.95:.70,.20,p.y)*(.30+uWet*.4+uSnow*.5)*dirt; c=mix(c,vec3(.16,.14,.12),dl*.55); ro=mix(ro,.8,dl*.5); cc*=1.-dl*.7;
}`;
export const TYPES = {
  sedan: { kind: 0, mass: 1.5, top: 47, acc: 6.3, name: '중형 세단', py: [.447, .765], inn: [.95, -1.55, 1.37, .78], st: [-.40, -1.22, -9] },
  compact: { kind: 0, mass: 1.3, top: 45, acc: 6.0, name: '준중형 세단', py: [.423, .7225], inn: [.92, -1.5, 1.35, .75], st: [-.40, -1.16, -9] },
  suv: { kind: 1, mass: 1.9, top: 43, acc: 5.7, name: 'SUV', py: [.500, .845], inn: [.95, -2.15, 1.61, .78], st: [-.36, -1.24, -9] },
  city: { kind: 1, mass: 1.05, top: 38, acc: 4.9, name: '경차', py: [.575, .80], inn: [1.02, -1.6, 1.61, .84], st: [-.22, -.98, -9] },
  van: { kind: 1, mass: 2.3, top: 41, acc: 4.8, name: '승합차', py: [.500, .86], inn: [1.55, -2.4, 1.69, 1.36], st: [.40, -.62, -1.55] },
  truck: { kind: 2, mass: 2.2, top: 33, acc: 4.2, name: '1톤 트럭', py: [.425, .655], inn: [2.30, .99, 1.88, 2.14], st: [1.22, -9, -9] },
  bus: { kind: 3, mass: 9, top: 25, acc: 2.4, name: '시내버스', py: [.545, 1.52], inn: [5.30, -5.32, 3.0, 5.0], st: [3.7, -9, -9] } };
for (const k in TYPES) TYPES[k].key = k;
const WCOL = `if(vPt<20.5){ diffuseColor.rgb=vec3(.013,.0132,.014)*(1.+.6*texture2D(uNoise,vO.yz*.8).r); float wear=texture2D(uNoise,vO.yz*8.).b;
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.54,1.38,1.22),wear*(1.-uWet));
    // Wheel coordinates rotate with the model; avoid aliasing at distance.
    float footprint=length(fwidth(vO));
    float radius=length(vO.yz);
    if(footprint<.07 && radius>.69){
      float detail=1.-smoothstep(.015,.07,footprint);
      float tread=smoothstep(.94,.99,radius);
      float turn=atan(vO.y,vO.z);
      float chevron=abs(fract(turn*10.1859+abs(vO.x)*1.08)-.5);
      float ribs=min(abs(abs(vO.x)-.18),abs(vO.x));
      float groove=max(1.-smoothstep(.036,.108,chevron),1.-smoothstep(.012,.031,ribs));
      float ring=1.-smoothstep(.006,.023,min(abs(radius-.80),abs(radius-.91)));
      float lettering=step(.41,fract(turn*17.19))*smoothstep(.8,.92,cos(turn*3.))*(1.-smoothstep(.017,.045,abs(radius-.857)));
      diffuseColor.rgb*=1.+detail*mix(.48*ring+.54*lettering,.27-.8*groove,tread);
    }
    roughnessFactor=.87+.09*wear-.28*uWet; metalnessFactor=0.; } else if(vPt<21.5){ diffuseColor.rgb=vec3(.55,.56,.58); roughnessFactor=.27; metalnessFactor=.95; } else if(vPt<22.5){ diffuseColor.rgb=vec3(.12,.12,.125); roughnessFactor=.42; metalnessFactor=.8; } else if(vPt<23.5){ diffuseColor.rgb=vec3(.10); roughnessFactor=.5; metalnessFactor=.3; } else { diffuseColor.rgb=vec3(.30); roughnessFactor=.4; metalnessFactor=1.; } if(vPt>12.5&&vPt<13.5){ diffuseColor.rgb=vec3(.006); roughnessFactor=1.; metalnessFactor=0.; } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.071,.066),.13*texture2D(uNoise,vO.zy*.35+.3).r*(1.+uWet));`;
const AOFIX = '\n radiance*=mix(.10,1.,vAo);', AOD = '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=mix(.14,1.,sat(vAo*1.15));';
/** every parked car the detailed models do not reach: body, dark glass, roof, wheels in some 40 triangles, one draw per type, so that car parks look full from the hills */
class Lots {
  constructor(scene) { const n = 700, mat = std({ color: 0xffffff, vertexColors: true, roughness: .34, metalness: .25 }, { key: 'farcar', vert: '\n#ifdef USE_INSTANCING\n transformed*=smoothstep(1250.,1080.,distance(instanceMatrix[3].xyz,cameraPosition));\n#endif' }); this.K = {}; this.sp = new THREE.Sphere(new V3(), 4); this.sc = new V3(1, 1, 1); this.M = new THREE.Matrix4(); this.h = 0; for (const k in TYPES) { const I = new THREE.InstancedMesh(this.shape(TYPES[k]), mat, n); I.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.instanceColor.setUsage(THREE.DynamicDrawUsage); I.frustumCulled = false; I.receiveShadow = true; I.count = 0; I.visible = false; I.name = 'model:lot'; scene.add(I); this.K[k] = I; } }
  shape(T) { const g = new Geo({ position: 3, normal: 3, color: 3 }), w = T.W, l = T.L, y0 = T.wr * .62, yb = T.belt, [zf, zr, yr] = T.inn, hw = w * .80, P = [1, 1, 1], D = [.018, .021, .024], c = q => { g.cur.color = q; }; // P takes the car's own colour
    const box = (z0, z1, a, b, u) => { g.face([-u, a, z1], [u, a, z1], [u, b, z1], [-u, b, z1], [0, 0, 1]); g.face([-u, a, z0], [u, a, z0], [u, b, z0], [-u, b, z0], [0, 0, -1]); for (const s of [-1, 1]) g.face([s * u, a, z0], [s * u, a, z1], [s * u, b, z1], [s * u, b, z0], [s, 0, 0]); g.face([-u, b, z0], [u, b, z0], [u, b, z1], [-u, b, z1], [0, 1, 0]); };
    c(P); if (T.kind === 3) { box(-l, l, y0, 1.35, w); c(D); box(-l + .05, l - .02, 1.35, 2.45, w * .985); c(P); box(-l, l, 2.45, 3.05, w); } else { box(-l, l, y0, yb * (T.kind === 2 ? .98 : 1), w); const sf = T.kind === 0 ? .62 : .34, sr = T.kind === 0 ? .55 : T.kind === 2 ? .04 : .16, a0 = zf + (T.kind === 2 ? .05 : .28), a1 = zr - (T.kind === 0 ? .25 : .10), b0 = a0 - sf, b1 = a1 + sr; c(D); const q = (A, B, C, E, n) => g.face(A, B, C, E, n); q([-w * .94, yb, a0], [w * .94, yb, a0], [hw, yr - .05, b0], [-hw, yr - .05, b0], [0, .5, .8]); q([-w * .94, yb, a1], [w * .94, yb, a1], [hw, yr - .05, b1], [-hw, yr - .05, b1], [0, .4, -.9]); for (const s of [-1, 1]) q([s * w * .95, yb, a1], [s * w * .95, yb, a0], [s * hw, yr - .05, b0], [s * hw, yr - .05, b1], [s * .97, .25, 0]); c(P); q([-hw, yr, b1], [hw, yr, b1], [hw, yr, b0], [-hw, yr, b0], [0, 1, 0]); }
    c([.012, .012, .013]); for (const z of T.wbz) for (const s of [-1, 1]) g.face([s * (w + .012), .02, z - T.wr * .9], [s * (w + .012), .02, z + T.wr * .9], [s * (w + .012), T.wr * 1.75, z + T.wr * .8], [s * (w + .012), T.wr * 1.75, z - T.wr * .8], [s, 0, 0]); return g.build(); }
  /** near: the cars drawn in full this frame */
  draw(parked, near, fr, cp) { this.t = (this.t | 0) + 1; for (const v of near) if (v.parked) { v.lt = this.t; v.lm = null; } const V = this.V = this.V || []; V.length = 0;
    const extra=this.extra??=[]; extra.length=0; let h = 17; for (let i = 0; i < parked.length; i++) { const v = parked[i]; if (v.lt === this.t) continue; const dx = v.x - cp.x, dz = v.z - cp.z; if (dx * dx + dz * dz > 1562500) continue; this.sp.center.set(v.x, v.y + 1, v.z); if (!fr.intersectsSphere(this.sp)) continue;
      // The preview camera and the title flyover can be far from the player.
      // Keep cars with visible wheels out of the rectangular distance mesh.
      if(dx*dx+dz*dz<80*80) { extra.push(v); v.lm=null; continue; }
      V.push(v); h = Math.imul(h ^ (v.li || (v.li = ++Lots.n)), 16777619); } if (h === this.h) return; this.h = h;
    for (const k in this.K) this.K[k].count = 0; for (const v of V) { const I = this.K[v.type], n = I.count; if (n >= 700) continue; if (!v.lm) v.lm = this.M.compose(v.p, v.q, this.sc).toArray(new Float32Array(16)); I.instanceMatrix.array.set(v.lm, n * 16); I.instanceColor.setXYZ(n, v.c.r, v.c.g, v.c.b); I.count++; } this.n = V.length; for (const k in this.K) { const I = this.K[k]; I.visible = I.count > 0; if (!I.count) continue; for (const [a, s] of [[I.instanceMatrix, 16], [I.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, I.count * s); a.needsUpdate = true; } } }
}
Lots.n = 0;
// Closed eight-sided shells for the taxi sign and the emergency light bar.
function roofPod(g, x, z, sections) {
  let prev;
  for (const [y, w, d, bevel] of sections) {
    const ring = [[-w,-d+bevel],[-w,d-bevel],[-w+bevel,d],[w-bevel,d],
      [w,d-bevel],[w,-d+bevel],[w-bevel,-d],[-w+bevel,-d]].map(([a,b])=>[x+a,y,z+b]);
    for (let i=0;i<8;i++) {
      const j=(i+1)%8;
      if (prev) g.quad(prev[i],prev[j],ring[j],ring[i]);
      else g.tri([x,y,z],ring[j],ring[i]);
      if (y===sections[sections.length-1][0]) g.tri([x,y,z],ring[i],ring[j]);
    }
    prev=ring;
  }
}
export class Fleet { // draws every vehicle in the game with a handful of instanced meshes
  constructor(scene) {
    this.scene = scene; const C = W.cars, U0 = { uPlate: { value: plates() }, uDest: { value: signs() } }; this.K = {}; const cap = 130; this.lk = 1;
    for (const [k, T] of Object.entries(TYPES)) { const M = C[k]; Object.assign(T, { L: M.L, W: M.W, belt: M.belt, wr: M.wr, wbz: M.wb, wb: M.wb[0] - M.wb[1], tr: M.tr, w: M.w }); const V4 = THREE.Vector4, U = { uD: { value: new V4(M.L, M.W, M.belt, 0) }, uIn: { value: new V4(...T.inn) }, uSt: { value: new V4(...T.st, 0) }, uPy: { value: new THREE.Vector2(...T.py) }, uKind: { value: T.kind }, ...U0, ...MIR };
      const mat = std({ color: 0xffffff, roughness: .4, metalness: .3, clearcoat: 1, clearcoatRoughness: .045 }, { key: 'carbody', reflectivity: 'max(gGL,.70*gCC)*(1.-smoothstep(.22,.56,material.roughness))*vAo', physical: true, snow: false, uniforms: U, vhead: 'attribute vec4 aC; attribute float aPt,aAo; flat varying vec3 vCO; flat varying vec4 vC; varying vec3 vO,vON; flat varying float vPt; varying float vAo;', vert: 'vCO=vec3(0.,1.5,9.);\n#ifdef USE_INSTANCING\n vCO=transpose(mat3(instanceMatrix))*(cameraPosition-instanceMatrix[3].xyz);\n#endif\n vC=aC; vO=position; vON=normal; vPt=aPt; vAo=aAo;', head: MIRROR + BODY, color: `{ float cc_=1.; body(diffuseColor.rgb,roughnessFactor,metalnessFactor,cc_,totalEmissiveRadiance); gCC=cc_; gGL=bGL; vec3 wn_=wNorm(normal); if(uSnow>.01&&vPt!=1.&&vPt!=13.) addSnow(diffuseColor.rgb,roughnessFactor,wn_,vO*2.,uSnow*.7*smoothstep(.35,.7,vAo)); }`, patch: s => { s.fragmentShader = s.fragmentShader.replace('void main() {', 'float gCC=1.;float gGL=0.;\nvoid main() {').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
{ vec3 rw=wNorm(reflect(-geometryViewDir,geometryNormal)); float az=atan(rw.z,rw.x)*2.6; vec2 cl=floor(vWP.xz/9.); float k=az+h21(cl)*9.; float i0=floor(k*2.),kf=smoothstep(.25,.75,fract(k*2.)); float s0=mix(.10,.42,h11(i0*7.3+cl.x))*step(.25,h11(i0*3.1+cl.y)),s1=mix(.10,.42,h11((i0+1.)*7.3+cl.x))*step(.25,h11((i0+1.)*3.1+cl.y)),sk=mix(s0,s1,kf); float m=smoothstep(sk-.16,sk+.16,rw.y)*smoothstep(-.30,.02,rw.y+.10); m=mix(m,1.,step(.55,rw.y)); float q=mix(.16,1.,m); radiance*=mix(vec3(q),vec3(1.),smoothstep(.2,.6,roughnessFactor)); clearcoatRadiance*=q; vec4 mr=mirror(vWP,rw,roughnessFactor),mc=mirror(vWP,rw,.02); radiance=mix(radiance,mr.rgb,mr.a); clearcoatRadiance=mix(clearcoatRadiance,mc.rgb,mc.a); } { float ao_=mix(.06,1.,vAo); radiance*=ao_; clearcoatRadiance*=mix(.2,1.,vAo); }`).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=mix(.12,1.,sat(vAo*1.2));').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=gCC; material.clearcoatRoughness+=.11*(1.-gCC); material.specularF90=mix(1.,.62,gGL); material.specularColor=mix(material.specularColor,vec3(.085),gGL);'); } });
      mat.userData.plate=U0.uPlate.value;
      mat.userData.plateHeight=T.py;
      mat.userData.vehicleKind=T.kind;
      const base = M.lod.map(decodeModel); base[0]=joinParts(base[0],bodyKit(k,T)); /* two lighter bodies over the vertices of the third (data/carlod.json) */ for (const ix of W.carlod && W.carlod[k] || []) base.push(share(base[2], new THREE.BufferAttribute(dec(ix, Uint16Array), 1))); const lod = base.map(g => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aC', a); const I = new THREE.InstancedMesh(g, mat, cap); I.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.frustumCulled = false; I.castShadow = I.receiveShadow = true; I.count = 0; I.visible = false; scene.add(I); return I; });
      const sh = [2, Math.min(3, base.length - 1)].map(l => { const I = new THREE.InstancedMesh(share(base[l], base[l].index), mat, 60); I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.frustumCulled = false; I.castShadow = true; I.visible = false; I.count = 0; scene.add(I); SHADE.set.push(I); return I; }); for (const I of lod) I.castShadow = false; this.K[k] = { T, lod, sh, extra: this.extra(k, T, cap), c: lod.map(() => 0) }; }
    const wm = std({ color: 0xffffff }, { key: 'carwheel', snow: false, vhead: 'attribute float aPt,aAo; varying vec3 vO; flat varying float vPt; varying float vAo;', vert: 'vO=position; vPt=aPt; vAo=aAo;', head: 'varying vec3 vO; flat varying float vPt; varying float vAo;', color: WCOL, patch: s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>' + AOFIX).replace('#include <aomap_fragment>', AOD); } });
    this.Wh = {}; for (const k of new Set(Object.values(TYPES).map(t => t.w))) this.Wh[k] = [...C['w_' + k], null].map((mm, l) => { const ix = W.carlod && W.carlod['w_' + k]; const I = new THREE.InstancedMesh(mm ? (l===0?joinParts(decodeModel(mm),hubKit(k)):decodeModel(mm)) : ix ? share(this.w2, new THREE.BufferAttribute(dec(ix[0], Uint16Array), 1)) : this.w2, wm, [80, 320, 400, 400][l]); if (l === 2) this.w2 = I.geometry; I.frustumCulled = false; I.castShadow = l < 2; I.receiveShadow = true; I.count = 0; I.visible = false; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(I); return I; }); delete W.cars; delete W.carlod;
    this.closeTyres=new CloseTyres(wm);
    scene.add(this.closeTyres);
    this.spray=new WheelSpray();
    scene.add(this.spray);
    this.lots = new Lots(scene); this.blob = this.blobs(); this.headlights = new Headlights(); this.M = new THREE.Matrix4(); this.M2 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.all = new Set();
  }
  extra(k, T, cap) { const out = {}; const mk = (g, m, n = cap) => { const I = new THREE.InstancedMesh(g, m, n); I.frustumCulled = false; I.castShadow = true; I.receiveShadow = true; I.count = 0; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(I); return I; };
    if (k === 'truck') { const l = new Geo(), r = rng(4); for (let i = 0; i < 9; i++) l.box(-.55 + (i % 3) * .55, 1.06 + (i > 5 ? .4 : 0), -2.0 + (i / 3 | 0) % 2 * .75 + (i > 5 ? .25 : 0), .25, .2, .33, r() * .2); out.b = mk(l.build(), std({ color: 0xa88a5e, roughness: .9 }, { key: 'std' })); }
    if (k === 'sedan') { const t = new Geo(); roofPod(t,0,-.32,[
      [1.417,.19,.083,.035],[1.458,.234,.102,.04],
      [1.564,.187,.057,.027],[1.58,.155,.043,.018]
    ]); out.taxi = mk(t.build(), std({ color: 0xf2d34a, emissive: 0xffc840, emissiveIntensity: 1, roughness: .4 }, { key: 'glow2', color: 'totalEmissiveRadiance*=.25+uNight*2.2;' }), 24); const p = new Geo(); roofPod(p,0,-.32,[[1.455,.515,.107,.05],[1.496,.56,.134,.079]]); for (const s of [-1, 1]) p.box(s * .42, 1.445, -.32, .03, .02, .10); out.pol = mk(p.build(), std({ color: 0x202226, roughness: .3 }, { key: 'std' }), 12);
      const R = new Geo(), B = new Geo(); for (const [g,x] of [[R,-.33],[B,.33]]) roofPod(g,x,-.32,[
        [1.496,.214,.124,.063],[1.553,.209,.119,.061],[1.58,.18,.096,.05]
      ]); const lm = c => std({ color: 0x0a0a0a, emissive: c, emissiveIntensity: 0, roughness: .2 }, { key: 'std' }); out.red = mk(R.build(), lm(0xff1408), 12); out.blue = mk(B.build(), lm(0x1a50ff), 12); }
    return out; }
  /** soft contact shadow that ties a body to the road, sun or no sun */
  blobs() { const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, vertexShader: 'attribute vec4 aTyres; varying vec4 tyres; varying vec2 u; varying float d; void main(){ tyres=aTyres; u=position.xz; vec4 w=instanceMatrix*vec4(position,1.); d=distance(w.xyz,cameraPosition); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `varying vec2 u; varying vec4 tyres; varying float d;
      void main(){
        vec2 q=abs(u);
        float k=max(q.x,q.y)*.55+length(q*q*q)*.45;
        float body=(1.-smoothstep(.46,1.,k))*.73;
        float axle=min(abs(u.y-tyres.y),abs(u.y-tyres.z));
        vec2 patchUV=vec2((q.x-tyres.x)*6.6,axle*tyres.w);
        float tyre=.84*(1.-smoothstep(.04,1.,dot(patchUV,patchUV)));
        float alpha=1.-(1.-body)*(1.-tyre);
        gl_FragColor=vec4(.012,.013,.016,alpha*(1.-smoothstep(90.,150.,d)));
      }` }), I = new THREE.InstancedMesh(g, m, 260);
    I.userData.groundPatch=12;
    this.tyres=new THREE.InstancedBufferAttribute(new Float32Array(260*4),4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTyres',this.tyres);
    I.frustumCulled = false; I.renderOrder = 13; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(I); return I; }

  draw(list, cam, dt, parked) { // list of vehicle objects {type,pos,quat,color,...}
    const fr = this.fr || (this.fr = new THREE.Frustum()), sp = this.sp || (this.sp = new THREE.Sphere()); fr.setFromProjectionMatrix(this.M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const cp = cam.position; if (parked) {
      this.lots.draw(parked, list, fr, cp);
      if(this.lots.extra.length) {
        const visible=this.byCamera??=[];
        visible.length=0;
        visible.push(...list,...this.lots.extra);
        list=visible;
      }
    }
    this.closeTyres.count=0;
    this.spray.update(list,cp,W.lowq?10:32);
    const lk = this.lk; this.headlights.update(list, cp, dt); let on = 0; for (const k in this.K) { const K = this.K[k]; K.c.fill(0); for (const I of K.sh) I.count = 0; for (const e in K.extra) K.extra[e].count = 0; } for (const k in this.Wh) for (const I of this.Wh[k]) I.count = 0; const M = this.M, M2 = this.M2, o = new V3(), sc = new V3(1, 1, 1), t = G.uTime.value, up = new V3(0, 1, 0);
    for (const v of list) { const K = this.K[v.type], T = K.T, d = Math.hypot(v.x - cp.x, v.z - cp.z, (v.y - cp.y) * .7); v.dist = d; if (d > 480) continue; const big = T.kind === 3 ? 1.5 : 1; if (d > 45) { sp.center.set(v.x, v.y + 1, v.z); sp.radius = T.L * .6 + 1; if (!fr.intersectsSphere(sp) && !(d < 180 && SHADE.has(v.x, v.y, v.z, 9))) continue; } const top = K.c.length - 1; let l = d < (v.parked ? 11 : 17) * lk * big ? 0 : d < (v.parked ? 28 : 36) * lk * big ? 1 : d < 80 * lk * big ? 2 : d < 190 * lk * big ? 3 : 4; if (l > top) l = top; while (l < top && K.c[l] >= 130) l++; if (K.c[l] >= 130) continue; const i = K.c[l]++, I = K.lod[l]; M.compose(v.p, v.q, sc); I.setMatrixAt(i, M); if (d < 190 && SHADE.has(v.x, v.y, v.z, 6)) { const s = K.sh[d < 45 ? 0 : 1]; if (s.count < 60) s.setMatrixAt(s.count++, M); } /* the shadow does not need the door handles */ I.instanceColor.setXYZ(i, v.c.r, v.c.g, v.c.b); const lamp = v.lights ? 1 : 0, bk = v.blink || 0; I.geometry.attributes.aC.setXYZW(i, lamp + clamp(v.brake || 0, 0, .95), v.id, (v.skin || 0) + (v.parked ? 0 : 4), v.service && v.atStop && v.doorOpen>0 ? 4+v.doorOpen : bk && (t * 1.5 + v.id) % 1 < .5 ? bk : 0);
      if (d < 150 && on < 260 && v.y - (v.gy ?? v.y) < .5) { o.set(0, .035, 0).applyQuaternion(v.q).add(v.p); S3.set(T.W + .20, 1, T.L + .22); M2.compose(o, v.q, S3); this.tyres.setXYZW(on,T.tr*.5/S3.x,T.wbz[0]/S3.z,T.wbz[1]/S3.z,S3.z/(T.wr*.94));
        this.blob.setMatrixAt(on++, M2); }
      if (d < 200) { const E = K.extra, put = e => { if (e.count < e.instanceMatrix.count) e.setMatrixAt(e.count++, M); }; if (E.b && v.id > .45) put(E.b); if (v.skin === 2 && E.taxi) put(E.taxi); if (v.skin === 1 && E.pol) { put(E.pol); put(E.red); put(E.blue); } }
      if (d < (v.parked ? 90 : 140)) { const r = T.wr, tw = T.tr / 2, wl = this.Wh[T.w], lv = d < 8 * lk * big ? 0 : d < 36 * lk * big ? 1 : d < 80 * lk * big ? 2 : 3; for (let f = 0; f < 2; f++) for (let s = -1; s <= 1; s += 2) for (let e = 0; e < (f && T.kind > 1 && lv < 2 ? 2 : 1); e++) { const z = T.wbz[f]; o.set(s * (tw - e * (T.kind === 3 ? .32 : .20)), r + (v.susp ? v.susp[f * 2 + (s > 0 ? 1 : 0)] || 0 : 0), z); o.applyQuaternion(v.q).add(v.p); Q1.setFromAxisAngle(up, (f === 0 ? (v.steer || 0) : 0) + (s < 0 ? Math.PI : 0)); Q2.setFromAxisAngle(XA, (v.spin || 0) * (s < 0 ? -1 : 1)); Q1.multiply(Q2); this.q.copy(v.q).multiply(Q1); M2.compose(o, this.q, S3.set(r, r, r)); let q = e ? Math.max(lv, 1) : lv; while (q < 3 && wl[q].count >= wl[q].instanceMatrix.count) q++; if (wl[q].count < wl[q].instanceMatrix.count) {
          wl[q].setMatrixAt(wl[q].count++, M2);
          if(q===0) this.closeTyres.put(M2,T.w,cp,fr,W.lowq,M,s);
        } } }
    }
    for (const k in this.K) { const K = this.K[k]; for (const I of K.sh) { I.userData.sh = I.count > 0; if (I.count) I.instanceMatrix.needsUpdate = true; } K.lod.forEach((I, l) => { I.count = K.c[l]; I.visible = I.count > 0; if (I.count) { I.instanceMatrix.needsUpdate = I.instanceColor.needsUpdate = I.geometry.attributes.aC.needsUpdate = true; } }); for (const e in K.extra) { K.extra[e].visible = K.extra[e].count > 0; K.extra[e].instanceMatrix.needsUpdate = true; } } const E = this.K.sedan.extra, f = Math.floor(t * 7) % 4; E.red.material.emissiveIntensity = this.siren && f < 2 ? 14 : .1; E.blue.material.emissiveIntensity = this.siren && f >= 2 ? 16 : .1;
    this.closeTyres.visible=this.closeTyres.count>0;
    if(this.closeTyres.visible)this.closeTyres.instanceMatrix.needsUpdate=true;
    for (const k in this.Wh) for (const I of this.Wh[k]) { I.visible = I.count > 0; if (I.count) I.instanceMatrix.needsUpdate = true; } this.blob.count = on; this.tyres.needsUpdate=true; this.blob.instanceMatrix.needsUpdate = true;  }
}
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), XA = new V3(1, 0, 0), S3 = new V3();
