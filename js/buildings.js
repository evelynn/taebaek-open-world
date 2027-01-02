// buildings.js — 6,380 buildings: footprints, storeys, heights, structure and age from the national register, facades drawn procedurally in the shader, signs, rooftops
import { MIR, MIRROR } from './mirror.js';
import { Rooms, ROOMS, RMU, ROOM, roomOf, roomOfKind } from './rooms.js';
import { hash2, THREE, G, std, glc, Geo, Scatter, rng, clamp, lerp, col, canvasTex } from './core.js';
import { Signs } from './signs.js';
import { h11, f32 } from './trim.js';
import { Fronts, shopDoor } from './shopfront.js';
import { streetFront, shopLayouts } from './frontages.js';
import { wall, elevations, elevationMaterial, dressStreet } from './roadview.js';
import { finishes, dressPlace, panelled } from './namedPlaces.js';
import { W, heightAt, roadD, roadRoom, polyD, riverD, railD, inside } from './world.js';

const FACADE = `
varying vec4 vU; flat varying vec4 vS;
float bx(vec2 p,vec2 c,vec2 h){vec2 q=abs(p-c)-h;return max(q.x,q.y);}
vec3 roomCol(vec2 p,vec3 D,float bw,float fh,float id,float lit,out float lum){ // interior mapping: a small furnished box behind the glass
  float dep=2.6+1.5*h11(id*7.1); vec3 o=vec3(p.x,p.y,0.); vec3 inv=1./(abs(D)+1e-4); float tx=(bw*.5-sign(D.x)*o.x)*inv.x, ty=(D.y>0.?fh-.12-o.y:o.y)*inv.y, tz=dep*inv.z; float t=min(tx,min(ty,tz)); vec3 h=o+D*t; float r=h11(id*3.7+1.); 
  vec3 wall=mix(vec3(.52,.47,.38),mix(vec3(.50,.52,.50),vec3(.55,.42,.36),r),step(.5,r)); vec3 c=wall; 
  if(tz<=tx&&tz<=ty){ float sh=step(.55,h11(id*5.3)); float bk=step(.5,fract(h.y*2.2))*step(.3,h11(floor(h.x*3.)+floor(h.y*2.2)*17.+id)); c=mix(c,vec3(.25,.16,.10)+bk*vec3(.25,.18,.12),sh*step(h.y,1.9)*step(.35,h.y)); c*=.85; }
  else if(ty<=tx){ c=D.y>0.?vec3(.62):mix(vec3(.30,.20,.12),vec3(.38,.36,.33),step(.5,r)); if(D.y>0.){ float l=smoothstep(.55,.35,length(vec2(h.x,h.z+dep*.45))); c+=l*2.5*lit; } }
  lum=1.; return c*(.35+.65*exp(-(-h.z)*.32)); }
uniform sampler2D uTen;
// Condensation and small rivulets on vertical glazing. Work in metres so
// the same runoff continues down a tall pane as the camera changes LOD.
void paneFilm(vec2 uv,float pixel,float mask,vec3 tangent,inout vec3 tint,inout vec3 normalW,inout float rough){
  if(uRain<.035 || mask<.04 || pixel>.038)return;
  vec2 q=uv*vec2(21.,3.6);
  float lane=h11(floor(q.x)+.29);
  q.y+=uTime*(.26+lane*.63)+lane*8.;
  vec2 drop=fract(q)-.5;
  drop.x+=.28*(lane-.5)+.046*sin(uv.y*24.+lane*50.);
  float film=uRain*mask*(1.-smoothstep(.008,.038,pixel))*smoothstep(.25,.85,lane);
  float run=(1.-smoothstep(.02,.13,abs(drop.x)))*smoothstep(-.33,-.25,drop.y)*(1.-smoothstep(-.25,.48,drop.y));
  drop.y=(drop.y+.26)*3.7;
  float lens=(1.-smoothstep(.05,.21,length(drop)));
  normalW=normalize(normalW+film*(tangent*drop.x*(run+1.5*lens)+vec3(0.,drop.y*lens,0.)));
  rough=mix(rough,.058,film*run);
  tint+=vec3(.13,.15,.17)*film*(.18*run+lens);
}

void facade(inout vec3 dc,inout float ro,inout float me,inout vec3 nw,inout vec3 em){
  float st=vS.x,seed=vS.y,fl=floor(vS.z+.004),ag=fract(vS.z+.004)/.98,fr=vS.w; vec2 p=vU.xy; float len=vU.z,H=vU.w; float pw=max(length(vec2(length(dFdx(p.xy)),length(dFdy(p.xy))))*.7,.0008); vec3 V=normalize(cameraPosition-vWP); vec3 base=dc;
  float dst=distance(vWP,cameraPosition);
  ${elevationMaterial}
  if(st>19.5){ // ---- roofs
    vec4 n=texture2D(uNoise,vWP.xz*.09+seed),nn=texture2D(uNoise,vWP.xz*.7);
if(st>22.5){ float s=step(.5,fract(p.x/.62)); dc=mix(base,vec3(.60,.58,.53),s*step(.52,seed)*.9); float weave=(1.-smoothstep(.002,.022,pw))*sin(241.*p.x)*sin(165.*p.y);
      dc*=(.80+.26*n.r+.045*weave)*(1.-uWet*.16); ro=.89-.31*uWet; }
    else if(st<20.5){ vec4 d=det(1.,vWP.xz/2.9+seed),d2=det(0.,vWP.zx/6.3); dc=base*(.42+.62*d.b+.30*d2.b)*mix(.6,1.03,d.a)*(.82+.30*n.r); float pud=smoothstep(.50,.66,n.a*.75+nn.r*.25); dc=mix(dc,dc*vec3(.55,.57,.55),pud*.7); float wr=smoothstep(.60,.74,texture2D(uNoise,vWP.xz*.043+seed).a*.62+nn.r*.20+d.b*.20); dc=mix(dc,vec3(.33,.32,.30)*(.55+.9*d.b),wr*.6); float jl=smoothstep(.488,.497,max(abs(fract(p.x/2.7)-.5),abs(fract(p.y/2.7)-.5))); dc*=1.-jl*.3*smoothstep(.12,.04,pw); ro=.86-.2*pud; vec3 wn0=nw; if(wn0.y>.6) nw=normalize(nw+vec3(d.x-.5,0.,d.y-.5)*1.1); else { vec3 T0=normalize(vec3(nw.z,0.,-nw.x)+1e-4); vec4 d3=det(1.,vec2(dot(vWP,T0),vWP.y)/2.1); dc*=.8+.4*d3.b; nw=normalize(nw+T0*(d3.x-.5)+vec3(0.,d3.y-.5,0.)); } }
    else if(st<21.5){ float w=.34; float x=abs(fract(p.x/w)-.5); float k=smoothstep(.10,.03,pw); float r=smoothstep(.36,.46,x); vec4 d=det(0.,p/3.3+seed),d2=det(3.,p/2.2); float sheet=h11(floor(p.x/1.02)+seed*31.); dc=base*(.66+.26*n.r+.26*d.b)*(.90+.16*sheet)*(1.-.34*(1.-smoothstep(.0,.10,abs(x-.36)))*k); float ed=smoothstep(.9,.0,p.y); float ru=smoothstep(.60,.80,n.a*.62+d.b*.30+ed*.16+smoothstep(.40,.5,x)*.05); vec3 rc=mix(${glc('#46291a')},${glc('#8e5531')},d2.b); dc=mix(dc,rc,ru*.85); float fade=smoothstep(.35,.75,texture2D(uNoise,vWP.zx*.055+seed).r); dc=mix(dc,dc*.72+.10,fade*.35); float lap=smoothstep(.012+pw,.0,abs(fract(p.y/2.4)-.02)*2.4)*k; dc*=1.-lap*.45; vec2 sc=vec2(fract(p.x/w)-.5,fract(p.y/.8)-.5); float bolt=smoothstep(.022,.012,length(vec2((abs(sc.x)-.46)*w,sc.y*.8)))*smoothstep(.012,.004,pw); dc*=1.-bolt*.4; vec3 T1=normalize(cross(nw,vec3(0.,1.,0.))+1e-4); nw=normalize(nw+T1*(fract(p.x/w)-.5)*r*1.8*k+vec3(d.x-.5,0.,d.y-.5)*.18); ro=mix(.88,.96,ru); me=0.; }
    else { float w=.28; float x=fract(p.x/w)-.5; float k=smoothstep(.12,.03,pw); float y=fract(p.y/.30); vec4 d=det(1.,p/1.9+seed); dc=base*(.50+.30*n.r+.45*d.b)*(.86+.26*h21(floor(vec2(p.x/w,p.y/.30)))); dc=mix(dc,${glc('#5b6348')},smoothstep(.6,.8,n.a+d.b*.1)*.4); dc*=mix(1.,.55+.75*cos(x*3.14159),k); dc*=mix(1.,.72+.4*y,k); vec3 T=normalize(cross(nw,vec3(0.,1.,0.))+1e-4); nw=normalize(nw+T*sin(x*6.28)*.7*k); ro=.62; }
    return; }
  vec3 N=nw,T=vec3(N.z,0.,-N.x); vec3 D=vec3(-dot(V,T),-V.y,-max(dot(V,N),.12)); // view ray in wall space, going inwards
  vec4 nA=texture2D(uNoise,p*vec2(.11,.045)+seed*3.),nB=texture2D(uNoise,p*.55+seed),nC=texture2D(uNoise,vec2(p.x*.23,p.y*.022)+seed*5.);
  float fh=2.9,g0=2.9,bw=3.1,hw=.8,s0=.95,s1=2.25; vec3 frame=vec3(.80); float lp=.42; float sw=0.;
  if(st>.5&&st<1.5){bw=3.4;hw=1.05;s0=.85;s1=2.3;}
  else if(st<2.5&&st>1.5){fh=3.3;g0=3.9;bw=2.7;hw=1.05;s0=.9;s1=2.55;lp=.25;}
  else if(st>2.5&&st<3.5){fh=2.8;g0=2.8;bw=4.1;hw=1.72;s0=.98;s1=2.42;lp=.5;}
  else if(st>3.5&&st<4.5){fh=3.5;g0=3.5;bw=3.0;hw=1.22;s0=.95;s1=2.75;lp=.12; if(seed>.985){ hw=1.40;s0=1.15;s1=2.55; } }
  else if(st>4.5&&st<5.5){fh=max(H-.6,3.);g0=fh;bw=4.6;hw=1.3;s0=fh-1.45;s1=fh-.6;lp=.06;}
  else if(st>5.5&&st<6.5){fh=3.6;g0=3.6;bw=4.2;hw=1.35;s0=1.05;s1=2.5;lp=.3;}
  float cv=0.; if(st>3.5&&st<4.5){ cv=seed<.10?1.:seed<.20?2.:seed<.30?3.:seed<.38?4.:seed<.50?5.:seed<.65?6.:0.; if(cv>.5&&cv<1.5){bw=5.4;hw=2.5;s0=1.5;s1=3.0;} else if(cv>1.5&&cv<3.5){bw=3.3;hw=1.5;s0=.92;s1=2.86;lp=.10;} else if(cv>3.5&&cv<4.5){bw=1.55;hw=.76;s0=.80;s1=3.46;lp=.30;} else if(cv>4.5&&cv<5.5){bw=3.4;hw=1.66;s0=1.0;s1=2.5;lp=.45;} else if(cv>5.5){bw=2.5;hw=.84;s0=.62;s1=2.86;lp=.16;} 
    if(cv>5.5&&fr>.5){ float n0=max(1.,floor(len/bw+.15)); if(n0>4.5&&abs(p.x-len*.5)<len/n0*1.5){ cv=4.; s0=.12; s1=3.44; bw=2.5; hw=1.2; lp=.4; } } }
  if(cv>.5){} else if(st>1.5&&st<2.5&&seed>.585&&seed<.655&&fl>2.5){ bw=1.62;hw=.76;s0=.42;s1=3.12; } else if(st<2.5||(st>3.5&&st<4.5&&seed<.965)){ bw*=.86+.42*h11(seed*51.); hw*=.82+.38*h11(seed*53.); }
  { float sk=1.; if(st>1.5&&st<2.5) sk=H/(g0+(fl-1.)*fh); else if(st<4.5||st>5.5) sk=H/(fl*fh); sk=clamp(sk,.6,3.); fh*=sk;g0*=sk;s0*=sk;s1*=sk; }
  float f=p.y<g0?0.:1.+floor((p.y-g0)/fh); float fy=p.y<g0?p.y:mod(p.y-g0,fh); float cfh=f<.5?g0:fh; bool body=p.y>0.&&f<fl;
  float n=max(1.,floor(len/bw+.15));
  if(fr>99.5 && f<.5) n=max(1.,floor(texelFetch(uTen,ivec2(32,int(fr-99.5)),0).r*255.+.5));
  float b=len/n; float ci=floor(p.x/b); float x=(p.x/b-ci-.5)*b; float id=h21(vec2(ci+seed*91.,f*13.+seed*17.)+floor(vWP.xz*.0)); hw=min(hw,b*.5-(cv>3.5&&cv<5.5?.035:.22));
  float core=st>2.5&&st<3.5&&len>17.&&n>4.5&&fl>4.5&&mod(ci+floor(seed*9.),4.)<.5?1.:0.; if(core>.5){ hw=.62; s0=1.30; s1=2.30; }
  float nd=smoothstep(.030,.010,pw), md=smoothstep(.16,.05,pw), fd=1.-smoothstep(.45,1.5,pw);
  // ---- wall skin: each finish has its own relief
  vec2 so=vec2(seed*7.3,seed*3.1); vec4 dt=vec4(.5,.5,.5,1.); float dk=0.; bool bk=(st<.5&&seed>.90)||(st>.5&&st<1.5&&(seed<.32||seed>.89))||(st>1.5&&st<2.5&&seed>.72);
  if(p.y<.0&&(st>.5||seed>.45)){ dt=det(1.,p/2.6+so); vec3 fc=mix(${glc('#7b776f')},${glc('#a29d93')},dt.b)*mix(.6,1.04,dt.a)*(.80+.25*nB.r); dc=mix(fc,fc*.55,smoothstep(.45,.75,texture2D(uNoise,vec2(p.x*.8,p.y*.12+seed)).a)*.7); float fj=1.-smoothstep(.004,.014,abs(fract(p.x/2.4+seed)-.5)*2.4); dc*=1.-fj*.35; dc=mix(dc,${glc('#4f5b36')},smoothstep(.58,.80,nB.r+(1.-dt.a)*.15)*.35*(1.-uSeason.w)); ro=.95; dk=.9; }
  else if(p.y<.0){ dt=det(8.,p/3.0+so); dc=mix(${glc('#66625a')},${glc('#a19b8f')},dt.b)*mix(.28,1.05,dt.a)*(.75+.3*nB.r); dc=mix(dc,${glc('#4f5b36')},smoothstep(.55,.75,nB.r+(1.-dt.a)*.15)*.5*(1.-uSeason.w)); ro=.95; dk=1.9; }
  else if(bk){ dt=det(7.,p/vec2(.92,.90)); vec3 bc=st<.5?${glc('#84695e')}:mix(vec3(dot(base,vec3(.3,.6,.1))),base,.72)*.86; dc=mix(${glc('#8c867b')}*(.7+.5*dt.b),bc*(.42+1.16*dt.b)*(.82+.3*nA.r),smoothstep(.25,.8,dt.a)); ro=.92; dk=1.35; if(st>.5&&st<1.5){ float band=1.-smoothstep(.0,.012,abs(fy-.06)-.10); if(p.y>.2){ dc=mix(dc,vec3(.42,.40,.37)*(.75+.4*nB.r),band*.92); dk*=1.-band*.8; } } }
  else if(st<.5){ if(seed>.14&&seed<.30){ float lp2=.19; float y=fract(p.y/lp2); dt=det(0.,p/3.1+so); dc=base*(.90+.16*dt.b)*(.92+.12*nA.r); dc*=mix(1.,mix(.50,1.,smoothstep(.0,.10,y)),nd*.9+md*.1); float vj=smoothstep(.006+pw,.002,abs(fract(p.x/3.6+mod(floor(p.y/lp2),2.)*.5)-.5)*3.6); dc*=1.-vj*.35*nd; nw=normalize(nw+vec3(0.,mix(-.16,.9,smoothstep(.90,.99,y)),0.)*nd); ro=.62; dk=.22; }
    else { dt=det(0.,p/2.1+so); dc=base*(.60+.80*dt.b)*mix(.55,1.03,dt.a)*(.88+.2*nA.r); ro=.94; dk=1.05; } }
  else if(st<1.5){ if(seed<.62){ vec2 ts=seed<.47?vec2(.20,.10):vec2(.10,.10); vec2 q=p/ts; vec2 e=min(fract(q),1.-fract(q))*ts; float mo=1.-smoothstep(.002,.007,min(e.x,e.y)); vec3 hv=vec3(h21(floor(q)),h21(floor(q)+7.7),0.); dt=det(1.,p/3.+so); dc=base*(.74+.22*nA.r+.18*dt.b)*mix(1.,.86+.24*hv.x,md); dc=mix(dc,vec3(.30,.29,.27),mo*.62*nd); nw=normalize(nw+(T*(hv.x-.5)+vec3(0.,hv.y-.5,0.))*.055*nd); ro=.42+mo*.4; dk=.22; } else { dt=det(0.,p/2.6+so); dc=base*(.56+.86*dt.b)*mix(.55,1.03,dt.a); ro=.93; dk=1.15; } float band=1.-smoothstep(.0,.012,abs(fy-.06)-.10); if(p.y>.2) dc=mix(dc,base*.62,band*.8); }
  else if(st<2.5){ vec2 ts=seed<.22?vec2(.10,.10):vec2(.60,.60)*(seed<.40?vec2(1.,.5):vec2(1.6,1.)); vec2 q=p/ts; vec2 e=min(fract(q),1.-fract(q))*ts; float mo=1.-smoothstep(.003,.009,min(e.x,e.y)); vec3 hv=vec3(h21(floor(q)),h21(floor(q)+7.7),0.); dt=det(1.,p/2.7+so); dc=base*(.70+.22*nA.r+.26*dt.b)*mix(1.,.88+.22*hv.x,md)*mix(.8,1.,dt.a); dc*=1.-mo*.6*nd; nw=normalize(nw+(T*(hv.x-.5)+vec3(0.,hv.y-.5,0.))*.03*nd); ro=seed<.22?.38:.52; dk=.4; }
  else if(st<3.5){ dt=det(1.,p/4.2+so); dc=base*(.74+.36*dt.b+.08*nA.r)*mix(.86,1.,dt.a); vec3 acc=seed<.33?${glc('#6d8ba6')}:seed<.66?${glc('#b98a5a')}:${glc('#7d9a86')}; if(len>17.) dc=mix(dc,acc*(.7+.5*dt.b),step(b*.5-.30,abs(x))*.75); if(len<17.&&len>7.){ float bd=max(step(abs(p.x-len*.5),len*.13)*step(fl*2.8*.2,p.y)*step(p.y,(fl-3.4)*2.8),step((fl-.55)*2.8,p.y)); dc=mix(dc,acc*(.72+.5*dt.b),bd*.62*step(6.,fl)); } dc=mix(dc,mix(base*1.06,acc,.38)*(.76+.3*dt.b),core*.9); if(fl>8.5&&p.y<g0+fh*2.){ vec3 bs=seed<.5?${glc('#8f7a6c')}:${glc('#7f8488')}; dc=mix(dc,bs*(.8+.35*dt.b),.80); } if(p.y<g0) dc=mix(${glc('#6f6962')},${glc('#8f887e')},dt.b)*(.85+.25*nB.r); if(core>.5){ float e=b*.5-abs(x); dc*=mix(1.,.62,smoothstep(.10,.02,e)*md); } float lj=1.-smoothstep(.01,.03,abs(fy)); dc*=1.-lj*.3*md; ro=.88; dk=.45; }
  else if(st<4.5&&seed>.985){ dt=det(7.,p/vec2(.92,.90)); dc=mix(${glc('#8f8a80')}*(.7+.5*dt.b),base*(.55+.80*dt.b)*(.9+.2*nA.r),smoothstep(.25,.8,dt.a)); float bd=smoothstep(fh-.50-pw,fh-.50+pw,fy)+(1.-smoothstep(.16-pw,.16+pw,fy))*step(.5,f); dc=mix(dc,${glc('#b5ada0')}*(.75+.4*nB.r),min(bd,1.)); ro=.9; dk=.9; }
  else if(cv>.5){ vec3 pal=seed*10.-floor(seed*10.)<.25?${glc('#7fa3b8')}:seed*10.-floor(seed*10.)<.5?${glc('#d39a5a')}:seed*10.-floor(seed*10.)<.75?${glc('#86a878')}:${glc('#c98577')};
    if(cv<1.5){ float w=.30; float c=fract(p.y/w)-.5; dt=det(0.,p/4.+so); dc=base*(.80+.14*nA.r+.12*dt.b)*(1.-.30*smoothstep(.40,.5,abs(c))*md); float vj=smoothstep(.015+pw,.004,abs(fract(p.x/5.4)-.5)*5.4); dc*=1.-vj*.4*md; if(f<.5) dc=mix(${glc('#7d7a74')},${glc('#97938b')},dt.b)*(.8+.3*nB.r); float ab=smoothstep(.02,.0,abs(p.y-g0-.35)-.35); dc=mix(dc,${glc('#2f6fa3')}*(.85+.2*dt.b),ab*.9); nw=normalize(N+vec3(0.,sin(c*6.28)*.35*md*step(.5,f),0.)); ro=.45; me=.25*step(.5,f); dk=.15; }
    else if(cv<2.5){ dt=det(0.,p/2.8+so); dc=base*(.80+.30*dt.b)*mix(.8,1.02,dt.a)*(.92+.10*nA.r); if(fy<s0-.06&&fy>.12&&abs(x)<hw&&f<fl) dc=mix(dc,pal*(.80+.26*dt.b),.86); float bd=1.-smoothstep(.0,.015,abs(fy-.02)-.12); dc=mix(dc,vec3(.80,.79,.75)*(.85+.2*dt.b),bd*.8); ro=.9; dk=.55; }
    else if(cv<3.5){ dt=det(7.,p/vec2(.92,.90)); dc=mix(${glc('#8f8a80')}*(.7+.5*dt.b),base*(.55+.80*dt.b)*(.9+.2*nA.r),smoothstep(.25,.8,dt.a)); float bd=smoothstep(fh-.42-pw,fh-.42+pw,fy)+(1.-smoothstep(.12-pw,.12+pw,fy))*step(.5,f); dc=mix(dc,${glc('#cfc8ba')}*(.75+.35*nB.r),min(bd,1.)); ro=.9; dk=.9; }
    else if(cv<4.5){ dt=det(1.,p/5.+so); dc=${glc('#33464d')}*(.8+.4*nA.r); float sp=smoothstep(.0,.03,s0-fy); dc=mix(vec3(.60,.62,.63)*(.9+.15*dt.b),dc,sp*step(.05,fy)*step(abs(x),hw)); ro=mix(.45,.10,sp); me=.2; dk=.05; }
    else if(cv<5.5){ vec2 q=p/vec2(.20,.10); vec2 e=min(fract(q),1.-fract(q))*vec2(.20,.10); float mo=1.-smoothstep(.002,.007,min(e.x,e.y)); dt=det(1.,p/3.+so); dc=base*(.86+.10*nA.r+.10*dt.b)*mix(1.,.92+.12*h21(floor(q)),md); dc*=1.-mo*.35*nd; float bd=1.-smoothstep(.0,.012,abs(fy-s0+.32)-.14); dc=mix(dc,seed>.42&&seed<.45?base*.62:${glc('#3f8f86')}*(.85+.2*dt.b),bd*.9*step(f,fl-.5)); if(f<.5) dc=mix(dc,${glc('#8f928f')}*(.8+.3*dt.b),step(fy,.75)); ro=.35; dk=.12; }
    else { vec2 ts=vec2(1.2,.60); vec2 q=p/ts; q.x+=.5*mod(floor(q.y),2.); vec2 e=min(fract(q),1.-fract(q))*ts; float mo=1.-smoothstep(.004,.010,min(e.x,e.y)); float sk=h21(floor(p*95.)); float hv=h21(floor(q)); dt=det(1.,p/3.4+so); dc=base*(.80+.10*nA.r+.12*dt.b)*mix(1.,.90+.18*hv,md)*mix(1.,.86+.28*sk,smoothstep(.03,.008,pw)); if(p.y<.9) dc*=vec3(.46,.45,.45); dc*=1.-mo*.55*nd; ro=.50; dk=.12; } }
  else if(st<4.5){ dt=det(1.,p/3.4+so); dc=base*(.70+.42*dt.b+.08*nA.r)*mix(.8,1.,dt.a); if(f<.5&&seed<.965&&fract(seed*37.)>.6) dc=mix(${glc('#66615d')},${glc('#8a847e')},dt.b); vec2 q=p/vec2(1.2,.7); vec2 e=min(fract(q),1.-fract(q)); float mo=1.-smoothstep(.004,.014,min(e.x*1.2,e.y*.7)); dc*=1.-mo*.42*md; ro=.80; dk=.6; }
  else if(st<5.5){ float w=.25; float c=fract(p.x/w)-.5; dt=det(0.,p/4.+so); dc=base*(.70+.34*nA.r+.2*dt.b)*(1.-.26*smoothstep(.25,.5,abs(c))*md); nw=normalize(N+T*sin(c*6.28)*.6*md); ro=.48; me=.30; float ru=smoothstep(.55,.80,nC.r*.7+dt.b*.25+(1.-min(p.y,1.8)/1.8)*.28); dc=mix(dc,mix(${glc('#4d2f1e')},${glc('#8a5432')},dt.b),ru*.75); ro=mix(ro,.95,ru); dk=.3; }
  else { dt=det(1.,p/3.5+so); dc=base*(.80+.24*dt.b+.06*nA.r); float band=step(fh-.62,fy)+step(fy,.18)*step(.5,f); dc=mix(dc,vec3(.74,.74,.72)*(.8+.3*dt.b),min(band,1.)); ro=.74; dk=.4; }
  if(st>.5&&st<1.5&&seed>.86&&p.y>0.&&len>4.){ float e=min(p.x,len-p.x),k=mod(floor(p.y/.34),2.); float qn=step(e,.34+k*.22); vec2 qf=vec2(e,fract(p.y/.34)*.34); float qe=smoothstep(.0,.03,min(qf.y,.34-qf.y)); dc=mix(dc,vec3(.40,.385,.36)*(.7+.5*nB.r)*mix(.55,1.,qe),qn*.92); }
  // Map the photographed grain and cavity channels to surface finish.
  // Resolve pores nearby and fade high frequencies with the pixel footprint.
  vec2 slope=(dt.xy-.5)*2.;
  float pores=clamp(1.-dt.a,0.,1.), grain=dot(slope,slope);
  float fine=1.-smoothstep(.012,.115,pw);
  ro=clamp(ro+(.095*(.5-dt.b)+.09*pores+.032*(nA.g-.5))*fine+.035*min(1.,grain),.09,.99);
  dc*=1.-.13*pores*fine;
  float age=ag>.01?mix(.03,1.,ag*ag)*(.75+.5*h11(seed*17.3)):.06+.94*pow(h11(seed*17.3),1.5);
  // Lime render chalks towards the parapet. Fired clay stays warm in the pores.
  float lime=(1.-step(4.5,st))*(bk?0.:1.)*(1.-smoothstep(.10,.34,me));
  float chalk=lime*age*smoothstep(.18,1.,p.y/max(H,1.))*(.3+.7*nA.r);
  dc=mix(dc,vec3(.54,.50,.42),.18*chalk);
  if(bk) dc*=mix(vec3(1.055,.959,.915),vec3(.915,.825,.733),pores*fine);
  ro=mix(ro,.93,clamp(chalk*.37,0.,1.));
  // Mortar holds water longer than the fired brick face. Coated cladding
  // sheds it. The glass pass below still writes its own specular finish.
  float coating=smoothstep(.13,.57,me);
  float clay=bk && p.y>=0. ? 1. : 0.;
  float finish=mix(.12,.19,clay)+.15*coating;
  float filmWall=uWet*clamp(.35+.53*pores+.21*nA.r,0.,1.);
  ro=clamp(ro+(.07*pores-.13*dt.b)*clay*fine-finish*filmWall,.12,.98);
  dc*=1.-filmWall*(.08+.14*clay)*(1.-coating);
  dk*=mix(.32,1.,fine)*(1.-.46*coating)*(1.-.23*filmWall);
  nw=normalize(nw+(T*(dt.x-.5)+vec3(0.,dt.y-.5,0.))*dk*2.);
  if(len>1.2&&p.y>0.&&st<5.5){ float ce=min(p.x,len-p.x)+(dt.b-.5)*.012, sg=p.x<len*.5?-1.:1.; float rw_=.022+.02*h11(seed*31.); float ek=smoothstep(rw_+pw*.6,0.,ce)*smoothstep(.16,.03,pw); nw=normalize(nw+T*sg*ek*.95); dc=mix(dc,dc*1.12+.018,ek*.7); float chip=smoothstep(.70,.78,texture2D(uNoise,vec2(p.y*.37+seed*3.,seed*7.)).r*.7+texture2D(uNoise,vec2(p.y*1.3,ce*2.)).a*.3)*smoothstep(.05,.0,ce+(dt.b-.5)*.09+(dt.x-.5)*.05); if(st<2.5) dc=mix(dc,vec3(.36,.35,.33)*(.6+.8*dt.b),chip*.8*smoothstep(.05,.015,pw)); }
  // Masonry near the slab edge receives less sky. Tie the shadow and
  // rain marks to the actual floor pitch, including partially exposed bases.
  if(st>2.5 && st<3.5 && body) {
    // Recessed red-brick ends and a light rendered border on old walk-ups.
    if(fl<3.5 && len>6. && len<15. && ag>.59) {
      vec2 course=vec2(p.x/.245,p.y/.089);
      course.x+=.5*mod(floor(course.y),2.);
      vec2 edge=abs(fract(course)-.5);
      float joint=smoothstep(.43,.5,max(edge.x,edge.y));
      float fade=1.-smoothstep(.024,.11,pw);
      vec3 clay=vec3(.208,.082,.057)*(.75+.37*h21(floor(course)));
      float inset=smoothstep(.22,.31,min(p.x,len-p.x))*smoothstep(.54,.63,p.y);
      dc=mix(dc,mix(vec3(.196,.093,.073),clay+vec3(.095)*joint,fade),inset*.92);
    }
    float below=max(0.,cfh-fy);
    float lip=1.-smoothstep(.04,.42+pw,below);
    float edgeRun=smoothstep(.58,.84,.48*nB.a+.52*nA.g);
    dc*=1.-(.17+.14*edgeRun)*lip*md;
    dc*=1.-.08*edgeRun*(1.-smoothstep(.08,1.1,below))*md;
  }
  // years of weather: black run-off from the parapet, rain splash at the foot, worn paint
  float topy=g0+(fl-1.)*fh; float run=texture2D(uNoise,vec2(p.x*.62+seed*9.,p.y*.020)).a*.55+texture2D(uNoise,vec2(p.x*2.9,p.y*.045+seed)).r*.45; float up=st<.5?smoothstep(2.2,.0,topy-p.y):smoothstep(5.5,-.4,topy-p.y); dc*=mix(vec3(1.),vec3(.50,.51,.48),smoothstep(.50,.74,run+up*.10)*up*age*.52*step(st,4.5)); dc*=mix(1.,.80+.30*nC.a,.6*step(st,4.5));
  float spl=smoothstep(1.05,.0,p.y+(nB.r-.5)*.9)*step(0.,p.y); dc=mix(dc,dc*vec3(.58,.54,.47),spl*(.40+.45*age)); dc=mix(dc,${glc('#5a6340')}*.8,smoothstep(.62,.80,nB.r+spl*.18)*spl*.55*(1.-uSeason.w)*step(st,4.5));
  if(st<1.5&&!bk&&p.y>0.){ float pl=smoothstep(.700,.715,texture2D(uNoise,p*.17+so).a*.7+dt.b*.22+age*.08); dc=mix(dc,vec3(.33,.32,.30)*(.6+.8*dt.b),pl*.85); }
  float top=g0+(fl-1.)*fh; dc*=1.-.28*smoothstep(.45,.0,abs(p.y-top+.05))*nC.r;
  // Rain-darkened pores and narrow mineral trails on the older blocks.
  // Runoff is anchored in facade metres, not in screen space.
  float porous=bk?.93:clamp(.38+.45*age+.23*pores,.2,1.);
  float channel=smoothstep(.39,.72,run+.11*nC.g);
  float capillary=1.-smoothstep(.05,.85+.36*nB.g,p.y);
  float damp=uWet*clamp(.14+.66*channel+.22*up+.52*capillary,0.,1.);
  dc*=1.-damp*(.08+.31*porous);
  ro=mix(ro,.21+.24*porous,damp*.72);
  float efflorescence=capillary*age*porous*(1.-uWet)*smoothstep(.57,.78,nB.g*.55+run*.45);
  dc=mix(dc,vec3(.47,.46,.41),efflorescence*.24*md);
  // Recessed expansion joints and sill caps break up large blank elevations.
  if(body && pw<.095 && len>2.5){
    float close=1.-smoothstep(.024,.095,pw);
    float edge=min(p.x,len-p.x);
    float side=1.-smoothstep(.024,.09+pw,abs(edge-.12));
    float bed=fy-.125;
    float course=1.-smoothstep(.007,.027+pw,abs(bed));
    float trim=close*max(.52*side,course*step(1.,f));
    dc*=1.-trim*.35;
    nw=normalize(nw+vec3(0.,sign(bed)*course*step(1.,f)*close*.24,0.));
    float baseRail=(1.-smoothstep(.01,.032+pw,abs(p.y-.21)))*close;
    dc=mix(dc,vec3(.17,.155,.13)*(.86+.25*nB.g),.63*baseRail);
    ro=mix(ro,.45,baseRail*.63);
  }
  if(!body){ return; }
  float lat=.5+.5*uNight; float ck_=st>3.5&&st<4.5&&h11(id*7.9)<.6?h11(floor(ci*.25)+f*7.1+seed*97.):h11(id*11.3); /* ceiling lamps in Korean homes are mostly cool white, bedside and older ones warm; a television flickers blue */ vec3 warm=ck_<.34?vec3(.92,.96,1.):ck_<.60?vec3(1.,.93,.80):ck_<.78?vec3(1.,.80,.56):ck_<.92?vec3(1.,.66,.36):vec3(.42,.58,1.)*(.62+.38*sin(uTime*2.3+id)*sin(uTime*5.1+id*3.)); float lv_=exp2((h11(id*17.31+3.7)-.76)*(st>3.5&&st<4.5?3.6:4.6))*(ck_>.92?.4:1.);
  float on=step(1.-lp,h11(id*2.31+.17))*smoothstep(.12+.5*h11(id*9.),.45+.5*h11(id*9.),uNight*1.3);
  // ---- shop window on street fronts
  if(st>1.5&&st<2.5&&f<.5&&fr>.5){ float kf=floor(fr+.5),Tk=fract((fr-kf+.45)/.9+floor((ci+.5)*b/5.2)*.618),ub=0.,uc=1.,doorCode=127.; if(fr>99.5){ vec4 tn_=floor(texelFetch(uTen,ivec2(int(clamp(ci,0.,31.)),int(fr-99.5)),0)*255.+.5); kf=tn_.r; Tk=tn_.g/255.; doorCode=tn_.b; uc=max(tn_.a,1.); ub=uc>1.5?mod(doorCode,128.):0.; }
    float rm_=kf-1.,us=seed*61.+(ci-ub)*1.37,open=step(max(uNight*.34,.12),Tk); vec4 ly_=texelFetch(uRmP,ivec2(int(rm_+.5),4),0); bool shut=open<.5&&(ly_.z<.5||h11(us+.7)<.22),bare=ly_.w>.5; float xu=x+(ub+.5-uc*.5)*b,wd=uc*b-.12; vec2 q=vec2(x,fy); float sh_=min(1.32,(g0-.78)*.5-.065),yt=.13+2.*sh_;
    float eL=ub<.5?b*.5-.10:b*.5+.02,eR=ub>uc-1.5?b*.5-.10:b*.5+.02,g=max(max(x-eR,-eL-x),max(.07-fy,fy-yt)); float w=pw*.7,in_=aa(-g,w); if(in_<.002) return; float side=min(ub<.5?eL+x:9.,ub>uc-1.5?eR-x:9.);
    if(shut){ float pt=fy/.082,r=fract(pt); float sq=h11(us*1.9); vec3 gl=(sq<.5?vec3(.40,.41,.42):sq<.66?vec3(.15,.22,.32):sq<.80?vec3(.36,.33,.27):vec3(.16,.26,.21)); gl*=mix(.88,.62+.52*sin(r*3.1416),md)*(.72+.42*nC.a)*(.92+.12*h11(floor(pt)+us)); gl=mix(gl,vec3(.22,.135,.08)*(.7+.6*dt.b),smoothstep(.56,.76,nC.r+.28*smoothstep(.6,.0,fy))*.55); float gd=aa(.045-side,w)+aa(.10-(fy-.07),w); gl=mix(gl,vec3(.33,.34,.35)*(.8+.3*nB.r),min(gd,1.)); gl*=1.-.55*aa(.02-abs(side-.05),w)*md; gl*=1.-.5*smoothstep(.28,.0,yt-fy); float lk=bx(vec2(xu,fy),vec2(0.,.20),vec2(.05,.03)); gl=mix(gl,vec3(.05),aa(-lk,w)*md); ro=mix(ro,.52,in_); me=mix(me,.45,in_); nw=normalize(nw+vec3(0.,cos(r*3.1416)*.35*nd,0.)*in_); dc=mix(dc,gl,in_); return; }
    bool RL_=fr>99.5&&distance(vWP.xz-T.xz*xu,cameraPosition.xz)<uFrR; float fk=h11(us*3.3); vec3 fcol=fk<.36?vec3(.56,.57,.58):fk<.66?vec3(.055,.056,.06):fk<.80?vec3(.17,.095,.055):fk<.92?vec3(.68,.68,.66):vec3(.10,.20,.31); 
    if(bare){ float fo=max(aa(.055-side,w),aa(.06-(yt-fy),w)); gReal=RL_; vec3 rm=shopCol(vec2(xu,fy),D,wd,3.2,us,rm_,md,open); vec3 c=mix(rm*mix(.50,.16,uNight)*(.5+.5*smoothstep(2.8,.2,fy)),fcol,fo); dc=mix(dc,c,in_); ro=mix(ro,.85,in_); me*=1.-in_; nw=normalize(mix(nw,N,in_)); em+=in_*(1.-fo)*rm*mix(.17,.39,uNight); return; }
    float dbay=uc<1.5?1.:step(128.,doorCode),dx=uc>1.5?0.:(doorCode/254.-.5)*(b-1.5); float dl=abs(x-dx)-.47; bool isD=dbay>.5&&dl<0.; float kh=h11(us*2.3),kp=kh<.34?.09:kh<.72?.36+.18*h11(us*9.):.17; if(isD) kp=.16;
    float md2=min(side,min(uc>1.5?abs(abs(x)-b*.5):9.,dbay>.5?abs(dl):9.)); if(b>2.4&&dbay<.5) md2=min(md2,abs(x)+.006); float ht=isD?2.12:min(2.34,yt-.22); float fm=max(aa(.030-md2,w),max(aa(.032-abs(fy-ht),w),aa(.05-(yt-fy),w))); float kk=aa(kp-fy,w);
    vec2 hq=vec2(abs(x-dx)-.34,fy-1.08); float hd=isD?aa(.013-abs(hq.x),w)*aa(.34-abs(hq.y),w):0.;
    gReal=RL_; vec3 rm=shopCol(vec2(xu,fy),D,wd,3.2,us,rm_,md,open); float vk=h11(us*4.1); float vin=step(.80,vk)*max(aa(.010-abs(fy-1.24),w),aa(.005-abs(fy-1.20),w)); float fz=step(vk,.12)*aa(.17-abs(fy-1.05),w); vec3 kc=kh<.34?fcol:h11(us*8.)<.5?mix(vec3(.17,.16,.155),vec3(.34,.33,.31),dt.b)*(1.-.4*smoothstep(.006+pw,.0,abs(fract(xu/.6)-.5)*.6)):fcol*.85;
    rm=pow(rm*1.05,vec3(1.22)); vec3 gl=rm*mix(.12,.05,uNight)*(.6+.4*smoothstep(2.8,.4,fy)); gl=mix(gl,vec3(.42),max(vin*.8,fz*.55)*md); vec3 c=mix(gl,fcol*(.80+.3*nB.r),fm); c=mix(c,kc,kk*(1.-.0*fm)); c=mix(c,vec3(.55,.56,.57),hd); float gz=(1.-fm)*(1.-kk)*(1.-hd); c=mix(c,vec3(.45,.40,.12),isD?aa(-bx(vec2(x-dx,fy),vec2(.22,1.32),vec2(.055,.035)),w)*md:0.);
    dc=mix(dc,c,in_); nw=normalize(mix(nw,N+(T*(sin(q.x*1.3+seed*50.+ci)*.010+(h11(ci+seed*9.)-.5)*.03)+vec3(0.,sin(q.y*1.1+ci)*.008,0.))*gz,in_)); float seal=1.-smoothstep(.02,.11,md2);
    dc*=mix(vec3(1.),vec3(.88,1.022,1.075),gz*in_*.63);
    ro=mix(ro,mix(.39,.062+.13*seal+.055*nC.g,gz),in_); gSpec=in_*gz*.065*(1.-.7*uNight);
    float smudge=md*in_*gz*(1.-smoothstep(.025,.28,min(md2,abs(fy-.14))));
    float residue=smudge*(.3+.7*nB.b);
    ro+=residue*.12;
    dc+=vec3(.014,.016,.015)*residue;
    gSpec*=1.-residue*.52;
    paneFilm(p,pw,in_*gz,T,dc,nw,ro);
     me=mix(me,.35*(1.-gz)*step(kk,.5),in_); em+=in_*gz*rm*(1.-.5*max(vin,fz))*mix(.15,open>.5?.52:0.,uNight);
    return; }
  if(st>4.5&&st<5.5&&fr>.5&&abs(ci-floor(n*.5))<.5){ float g=bx(vec2(x,fy),vec2(0.,1.9),vec2(min(1.8,b*.42),1.9)); float in_=aa(-g,pw); float r=fract(fy/.16); dc=mix(dc,vec3(.40,.42,.44)*(.7+.4*r*md),in_); if(g>-.0) return; return; }
  // side walls of slabs stay almost blank; some bays are blank
  float blank=0.; if(st>2.5&&st<3.5&&len<17.) blank=step(.5,abs(ci-floor(n*.5))+step(n,1.5)*.0)*1.; if(st>2.5&&st<3.5&&len<17.){ hw=.5; s0=1.1;s1=2.2; if(n<1.5||mod(ci,2.)<.5||fl>5.5) blank=1.; }
  if(cv>.5){ if(cv<1.5) blank=f>fl-1.5||(f<.5&&fr>.5)?0.:1.; else if(cv<3.5&&len<13.5) blank=step(.5,abs(ci-floor(n*.5))); else if(cv>4.5&&cv<5.5&&len<9.) blank=step(.5,mod(ci,2.)); else if(len<3.) blank=1.; }
  if(st>3.5&&st<4.5&&seed>.965&&seed<.985) blank=1.; if(st<1.5&&fr<.5&&fr>-.5) blank=step(.66,h11(ci*7.3+seed*31.)); if(st>4.5&&st<5.5) blank=step(.6,h11(ci*3.3+seed*11.));
  bool dr=false; if(st<1.5&&f<.5&&fr>.5&&abs(ci-floor(n*.5+seed*.9))<.5){ dr=true; hw=.55; s0=.02; s1=2.15; blank=0.; }
  if(st<1.5&&!dr){ float k=h11(ci*5.7+seed*23.); hw*=k>.55?1.:.72; if(k<.18){ s0=1.45; hw=.4; } }
  if(blank>.5) return;
  // ---- window with real reveal depth
  vec2 q=vec2(x,fy),c=vec2(0.,(s0+s1)*.5),h=vec2(hw,(s1-s0)*.5); float w=pw*.75; float g=bx(q,c,h); float in_=aa(-g,w);
  // Paired aluminium channels: outer shadow, sun-facing bevel and gasket.
  if(!dr && g>-.015 && g<.17 && pw<.08) {
    float close=1.-smoothstep(.028,.08,pw);
    float casing=aa(.034-abs(g-.036),w)*close;
    float bead=aa(.009-abs(g-.063),w)*close;
    float contact=aa(.014-abs(g-.008),w)*close;
    float ledge=aa(.055-abs(q.y-s0+.115),w)*aa(hw+.1-abs(x),w);
    dc*=1.-.38*ledge*close;
    vec3 alloy=mix(vec3(.095,.106,.112),vec3(.47,.45,.42),step(.5,h11(seed*32.)));
    dc=mix(dc,alloy*(.78+.36*nB.g),casing);
    dc=dc*(1.-.73*contact)+vec3(.14)*bead;
    me=mix(me,.56,casing);ro=mix(ro,.32,casing);
    vec3 outDir=abs(q.x)-h.x>abs(q.y-c.y)-h.y ? T*sign(q.x):vec3(0.,sign(q.y-c.y),0.);
    nw=normalize(nw+outDir*(bead-contact)*.47);
  }
  if(in_>.001){ float dep=st>2.5&&st<3.5?.10:.16; vec2 q2=q+D.xy/(-D.z)*dep; float g2=bx(q2,c,h); float glz=mix(1.,aa(-g2,w),md); 
    float fw=st<2.5?.055:.045; float fm=aa(fw+g2,w); float mu=aa(.030-abs(q2.x),w); if(st>2.5&&st<3.5) mu=max(aa(.028-abs(abs(q2.x)-hw*.5),w),mu); if(st>1.5&&st<2.5) mu=max(mu,aa(.03-abs(q2.y-s1+.55),w)); if(cv>1.5&&cv<3.5) mu=max(mu,max(aa(.024-abs(abs(q2.x)-hw*.5),w),aa(.024-abs(q2.y-s1+.62),w))); if(cv>4.5&&cv<5.5) mu=max(mu,aa(.024-abs(abs(q2.x)-hw*.5),w)); if(cv>.5&&cv<1.5) mu=max(mu,aa(.03-abs(abs(q2.x)-hw*.5),w)); if(cv>3.5&&cv<4.5&&hw<1.) mu=aa(.022-abs(q2.y-s0-1.7),w); fm=max(fm,mu); 
    vec3 fcol=st>1.5&&st<2.5&&seed>.4?vec3(.13,.13,.14):vec3(.74,.75,.76); if(st<1.5&&seed<.3) fcol=${glc('#6b4a30')}; if(cv>3.5&&cv<4.5) fcol=vec3(.50,.52,.53); else if(cv>5.5) fcol=vec3(.16,.16,.17); if(cv<.5&&st<2.5){ float ow=h11(id*13.7+seed*5.); fcol=ow<.07?vec3(.10,.10,.11):ow<.12?${glc('#6b4a30')}:ow<.17?vec3(.62,.60,.55):fcol; }
    if(dr){ vec3 dcx=mix(${glc('#4b3325')},${glc('#5d6469')},step(.5,h11(seed*5.))); float pn=smoothstep(.0,.02,abs(bx(vec2(abs(q2.x),mod(q2.y,.98)),vec2(.27,.5),vec2(.17,.36)))); dc=mix(dc,mix(vec3(.09),dcx*(.7+.3*pn),glz)*(.8+.3*nB.r),in_); ro=mix(ro,.5,in_); return; }
    float lum=1.; vec3 rm=dst<150.?roomCol(vec2(q2.x,q2.y),D,b,cfh,id*31.,on,lum):vec3(.16,.15,.14); float ct=h11(id*4.7); /* drapes drawn, drapes half open, roller blind, slatted blind, nothing */ float bl_=h11(id*6.7+1.9),drp=s1-(s1-s0)*mix(.22,1.02,bl_); float cw=ct<.24?1.:ct<.44?step(hw*(.25+.5*h11(id*6.)),abs(q2.x)):ct<.80?step(drp,q2.y):0.; float fold=ct<.44?.80+.20*sin(q2.x*44.+id*9.+2.2*sin(q2.x*7.+id*5.))-.10*step(.93,fract(q2.x*3.7+id)):ct<.64?.97-.20*smoothstep(.035,.02,abs(q2.y-drp-.03)):mix(.80,.62+.38*smoothstep(.15,.45,abs(fract(q2.y/.05)-.5)),smoothstep(.035,.012,pw)); vec3 cc=mix(vec3(.62,.58,.50),mix(vec3(.40,.50,.58),vec3(.66,.47,.34),h11(id*8.1)),.72)*mix(.72,1.12,h11(id*3.9+.6))*mix(1.,fold,md); vec3 inn=mix(rm*.30,cc*.40,cw*.85);
    float shade=mix(1.,.45+.55*smoothstep(.0,.35,s1-q2.y),md); vec3 gc=inn*shade*mix(.62,1.,cw); float hm=st<2.5?step(h11(seed*41.7+1.3),st<.5?.20:.36):st<3.5?step(h11(seed*41.7),.30)*.8:st<4.5?.35:0.; float flm=hm*step(.16,h11(id*3.3+.7)); if(uNight>.5) flm*=1.-on; float fk=h11(seed*63.1); vec3 fcl=fk<.55?vec3(.020,.115,.098):fk<.76?vec3(.022,.100,.062):fk<.90?vec3(.030,.066,.105):vec3(.070,.046,.028); { float fa=h11(id*6.1+2.+step(0.,q2.x)*3.7); fcl*=.55+.85*fa*fa+.35*texture2D(uNoise,q2*.33+id).r; } fcl=mix(fcl,vec3(dot(fcl,vec3(.3,.6,.1)))*1.25,.30+.38*h11(seed*77.)); gc=mix(gc,fcl*mix(1.,.72+.28*fold,cw)*mix(.55,1.,shade),flm*.80); if(st>1.5&&st<2.5&&f>.5){ float shk=h11(id*7.7+.31); if(shk<.11){ vec3 pc=shk<.065?vec3(.46,.46,.44):shk<.09?vec3(.045,.085,.19):vec3(.20,.035,.03); float edge=step(abs(abs(q2.x)-hw*.5),hw*.40)*step(s0+.12,q2.y)*step(q2.y,s1-.14); gc=mix(gc,pc*(.78+.3*nB.r),edge); } } if(cv>3.5&&cv<4.5) gc=mix(gc,vec3(.030,.075,.080),.62); else if(cv>5.5) gc=mix(gc,vec3(.03,.045,.05),.35); if(st>1.5&&st<2.5&&seed>.585&&seed<.655&&fl>2.5) gc=mix(gc,vec3(.035,.085,.075),.72); float fe=abs(fw+g2); float sash=smoothstep(.004+w*.6,.0,abs(abs(q2.x)-.031))*step(st,2.5); vec3 fc2=fcol*mix(.75,1.,nB.r)*(.80+.20*smoothstep(.0,.03,-g2)); fc2*=1.-.60*max(smoothstep(.007+w*.6,.0,fe),sash)*md; fc2*=mix(.72,1.,smoothstep(.0,.10,s1-q2.y)); // A recessed pane darkens at the jambs and reflects more sky
    // above the blind. Keep night lighting in the room emission pass.
    float jamb=smoothstep(.0,.17+pw,hw-abs(q2.x));
    float skyBand=smoothstep(.0,1.,(q2.y-s0)/max(.1,s1-s0));
    gc*=mix(1.,(.79+.21*jamb)*(.85+.22*skyBand),md*(1.-uNight));
    gc+=vec3(.009,.016,.023)*skyBand*jamb*(1.-uNight)*md;
    vec3 wc=mix(gc*mix(.45,1.,smoothstep(.0,.05,-(fw+g2))),fc2,fm); vec3 rev=dc*mix(.42,.75,step(q2.y,s0)); vec3 cl=mix(rev,wc,glz); 
    float gm=in_*glz*(1.-fm); vec3 avg=mix(vec3(.10,.115,.13),fcol,.18); cl=mix(avg,cl,fd); dc=mix(dc,cl,in_); ro=mix(ro,mix(ro,mix(.13,.38,fm),glz),in_); me*=1.-in_; gSpec=gm*(.055+.05*flm)*(1.-.6*uNight);
    float rimDust=gm*md*(1.-smoothstep(0.,.20,min(hw-abs(q2.x),q2.y-s0)));
    ro+=rimDust*(.034+.082*nB.a);
    gSpec*=1.-rimDust*.34;
     { float pnl=step(0.,q2.x); vec2 wv=vec2(sin(q2.x*2.3+id*41.+q2.y*.7),sin(q2.y*1.7+id*23.+q2.x*.9)); nw=normalize(mix(nw,N+T*((h11(id+pnl*3.1)-.5)*.022+wv.x*.007)+vec3(0.,(h11(id*2.+pnl*5.7)-.5)*.018+wv.y*.006,0.),step(.5,gm))); } { float up_=sat((q2.y-s0)/max(s1-s0,.1)); float sd_=h11(id*23.1); float fall=mix(1.,.12+.88*smoothstep(-1.1,.9,q2.x/hw*(sd_>.75?1.:-1.)),step(.5,sd_)*.8)*mix(mix(.72,1.12,up_),mix(.50,1.,up_)*(1.-.35*smoothstep(.2,1.,abs(q2.x)/hw)),cw); em+=gm*on*warm*lv_*(mix(rm,cc*cc*1.35,cw)*.95+.02)*mix(1.15,.72,cw)*fall*step(.01,uNight)*fd+in_*(1.-fd)*on*warm*lv_*mix(.30,.16,cw); }
    paneFilm(p,pw,gm,T,dc,nw,ro);
  } else { // sill, drip shadow and apartment rail
    float sl=aa(.05-abs(q.y-s0+.045),w)*aa(hw+.09-abs(q.x),w); dc=mix(dc,mix(dc,vec3(.55,.54,.52),.75),sl*md); float dp=smoothstep(1.0,.0,s0-.09-q.y)*step(q.y,s0-.09)*smoothstep(hw+.12,hw-.1,abs(q.x)); float hw_=h11(id*6.7+.3); float dn=texture2D(uNoise,vec2(p.x*1.15+id*3.,p.y*.045+seed)).a*.6+texture2D(uNoise,vec2(p.x*3.7,p.y*.05+id)).r*.4+smoothstep(.16,.0,abs(abs(q.x)-hw-.03))*.16; dc*=mix(vec3(1.),vec3(.56,.55,.51),dp*smoothstep(.46,.78,dn)*mix(.10,.95,smoothstep(.55,.75,hw_))); }
}`;

/** 0..1: how readily the shop behind this wall pulls its shutters down; the shader and the window lettering share it */
const o_low = s => (s * 7.31) % 1 > .7;
const shutT = (x, z) => hash2(Math.round(x * 2) * .37, Math.round(z * 2) * .53);
const TAG = ['25년 전통', '친절 상담', '당일 배송', '원조', '전문점', '도 · 소매', '예약 환영', '주차 가능', '태백 1호', '직영', '30년 외길', '맞춤 · 수선'];
/** shop boards as sign makers in small towns lay them out: emblem and name, name over a phone strip, two-tone blocks, underlined capitals */
const signFace = (x, n, X, Y, W2, H2, P, F, sty, i, fit) => { const cy = Y + H2 / 2, ph = '태백시 황지동', sm = (t, px, py, s, w = '700', al = 'center') => { x.textAlign = al; x.font = `${w} ${s}px ${FONTS[3]}, "Noto Sans CJK KR", sans-serif`; x.fillText(t, px, py); x.textAlign = 'center'; }, big = (px, mx, s) => { if (F === FONTS[3]) x.font = 'bold 1px x'; fit(x, n, F, s, mx); if (F === FONTS[3]) x.font = '900 ' + x.font; x.fillText(n, px, cy + 4); };
  if (sty === 1) { x.beginPath(); x.arc(X + H2 * .52, cy, H2 * .33, 0, 7); x.fill(); x.fillStyle = P[0]; sm(n[0], X + H2 * .52, cy + 3, H2 * .38, '900'); x.fillStyle = P[1]; big(X + W2 * .56, W2 * .62, H2 * .56); }
  else if (sty === 2) { const h = H2 * .32; x.fillRect(X, Y + H2 - h, W2, h); x.fillStyle = P[0]; sm(TAG[i % 12] + '   ' + ph, X + W2 / 2, Y + H2 - h * .60, h * .56); x.fillStyle = P[1]; const c = cy; x.save(); x.translate(0, -H2 * .12); big(X + W2 / 2, W2 * .84, H2 * .50); x.restore(); }
  else if (sty === 3) { const w = W2 * .24; x.fillRect(X, Y, w, H2); x.fillStyle = P[0]; const t = TAG[(i * 3) % 12]; sm(t.split(' ')[0], X + w / 2, cy - H2 * .13, H2 * .22, '900'); sm(t.split(' ').slice(1).join(' ') || ph.slice(4), X + w / 2, cy + H2 * .17, H2 * .17); x.fillStyle = P[1]; big(X + w + (W2 - w) / 2, (W2 - w) * .84, H2 * .58); }
  else if (sty === 4) { x.fillStyle = '#1d1f22'; x.fillRect(X, Y, W2, H2); x.fillStyle = ['#f1ece0', '#f0c35a', '#f1ece0', '#9fd0c4'][i % 4]; big(X + W2 / 2, W2 * .66, H2 * .50); x.fillRect(X + W2 * .2, Y + H2 * .82, W2 * .6, 3); }
  else if (sty === 5) { sm(ph, X + W2 - 16, Y + H2 * .30, H2 * .20, '700', 'right'); sm(TAG[(i * 7) % 12], X + W2 - 16, Y + H2 * .68, H2 * .20, '700', 'right'); big(X + W2 * .36, W2 * .60, H2 * .62); }
  else { x.lineWidth = 5; x.strokeStyle = P[1]; x.strokeRect(X + 13, Y + 13, W2 - 26, H2 - 26); big(X + W2 / 2, W2 * .78, H2 * .52); } };
const COL = { // tint palettes (sRGB)
  house: ['#d3cfc4', '#c6c1b4', '#dedbd2', '#bdb5a5', '#b6bcbb', '#cbc0b2', '#bcbeb2', '#aca79d', '#a4a29b', '#c9d3c4', '#cfb9a6', '#d8c9a4', '#b9c8cd', '#d6bfb6', '#e2ddd0', '#c4b189', '#a9b8a6'], brick: ['#94776a', '#8a6c60', '#9c7f70', '#86695e', '#a08a7c', '#8f5a49', '#7a4d42', '#b59277', '#a99c88'], villa: ['#c2ab8c', '#b58f78', '#b9b4aa', '#a9a59c', '#c9c5ba', '#9d9a93', '#b3ab9c', '#c4bdb0', '#aeb1ae', '#d2cec4'], shop: ['#dcdad4', '#d9d6cf', '#cfccc4', '#b4aea4', '#c8b48e', '#a39e95', '#8d8a84', '#9fb0b8', '#c9a98a', '#d6cdbd', '#6f7478', '#b98f78', '#b3b6a8', '#e0ddd6', '#c2a07c'],
  apt: ['#e2dccd', '#d9d5ca', '#dccfb8', '#d8c9b4', '#cfd4d5', '#e0d3c0', '#c9cfcc', '#dcd0c2', '#d5cbb9'], pub: ['#cfc7b6', '#c1b7a6', '#b98f74', '#d6d1c6', '#a8674c'], ware: ['#7f98ab', '#9aa3a6', '#5f7f98', '#b9bbb6', '#6e8a78'],
  gable: ['#6f7375', '#6a6d6e', '#7b7d7c', '#5f6466', '#757775', '#38618a', '#2f557c', '#7a4438', '#6e7274', '#456a58', '#4a4d52', '#8a5a44', '#626668'], flat: ['#7f8078', '#8b8a83', '#76776f', '#3f7258', '#4a7d62', '#44705a', '#969288', '#84847d', '#8a5a48'] };
const pick = (r, a) => a[r() * a.length | 0];
/** which family of public building this is: [façade seed, wall colour, kind] */
const civic = (b, r, area) => { const Y = b.Y || 1985, q = () => .015 + r() * .07, n = b.n || ''; let hn = 7; for (const ch of n) hn = (hn * 31 + ch.charCodeAt(0)) % 997;
  if (b.s === 'gym' && area > 900 || /체육관|강당|테니스장/.test(n)) return [q(), '#c9ced1', 'hall']; if (b.s === 'school') { // every school keeps to its own two colours; blocks of different years differ within it
      const F = { 황지초등학교: [[1, '#e9e2cf'], [5, '#d9d4c8'], [3, '#a8674c']], 황지중학교: [[3, '#9a5a42'], [0, '#e4dccb'], [5, '#cfd2cf']], 황지고등학교: [[2, '#e6e1d2'], [3, '#8f5340'], [5, '#d8d3c6']], 황지정보산업고등학교: [[5, '#d5cdbd']], 상장중학교: [[0, '#dfe2dc'], [3, '#a06049']], 상장초등학교: [[2, '#ece6d8'], [1, '#e6dcc4'], [5, '#dcd8cb']], 태서초등학교: [[4, '#eee3d6'], [3, '#b0714f']], 황지중앙초등학교: [[0, '#ebe6da'], [5, '#d3d6d4'], [4, '#ece0d0']], 세연중학교: [[4, '#e2d6c6'], [3, '#94543f']] }, k0 = n || (b.i === 6068 ? '황지초등학교' : b.i > 6080 ? '상장초등학교' : ''), f = F[k0], rk = W.b.filter(q => q.s === 'school' && q.t === 4 && q.i < b.i && (q.n || '') === n).length, e = f ? f[b.i === 6068 ? 0 : b.i === 6089 ? 1 : b.i === 6108 ? 2 : rk % f.length] : [(hn % 4), ['#e9e2cf', '#e4dccb', '#ece6d8', '#dfe2dc'][hn % 4]];
      return [e[0] === 3 ? .20 + q() : e[0] === 5 ? .515 + r() * .11 : .10 + ((e[0] % 4 === 0 && e[0] ? 3 : e[0]) * .25 + .06 + r() * .1) * .1, e[1], 'school']; }
  if (b.s === 'hospital') return [.38 + q() + .01, ['#e7e8e4', '#dfe3e0'][hn % 2], 'hospital']; if (b.s === 'gym') return [.30 + q() * .9, '#aab0b2', 'gov']; if (b.s === 'post') return [.50 + q(), '#d9d2c4', 'post']; if (b.s === 'police') return [.50 + q(), '#cfd2d2', 'police'];
  if (n === '태백소방서 임시청사') return [.54, '#d6d6d2', 'gov'];
  if (b.s === 'gov' || b.s === 'culture' || b.s === 'court' || b.s === 'univ') return Y > 2006 && r() < .5 ? [.30 + q() * .9, '#b9bdbd', 'gov'] : [.51 + r() * .12, ['#c9bfae', '#bdb8ae', '#d3cabb', '#b8a794'][hn % 4], 'gov'];
  const u = r(); if (area > 260 && b.f > 1) return u < .30 ? [.51 + r() * .12, pick(r, ['#c9bfae', '#bdb8ae', '#d3cabb', '#b9a48c']), 'office'] : u < .42 && Y > 1998 ? [.30 + q() * .9, '#aab0b2', 'office'] : u < .60 ? [.38 + q() + .01, '#dcdad2', 'office'] : [.66 + r() * .29, pick(r, COL.pub), 'office']; return [.66 + r() * .29, pick(r, COL.pub), '']; };
// roof paint as the satellite shows it: r brick red, n brown, b blue, t teal, c grey, k charcoal, g waterproof green, w pale
const RC = { p: ['#b0796b', '#a9725f', '#b58072'], r: ['#6a3a31', '#74413a', '#5d342d', '#7d4b40'], n: ['#4a382e', '#413129', '#54402f', '#3c302a', '#5b4738'], b: ['#33588a', '#2c4f7e', '#3f6a99', '#2a4668', '#4a6f96'], t: ['#3d6a63', '#35605b', '#4a7a6d'], c: ['#4f5354', '#5b5f60', '#676a6a', '#464a4c', '#737675'], k: ['#2e3134', '#383b3d', '#27292c', '#424546'], g: ['#4d7763', '#456d5a', '#577f69', '#4b7367', '#62856f'], w: ['#a9a8a1', '#9a9a94', '#b6b4ac'] }, RF = { c: ['#8a877e', '#98948a', '#7d7a72', '#a09c92', '#7c9d89', '#86a893', '#6f957f', '#93ad9d'], n: ['#7f7466', '#74695c', '#8b7d6b'], r: ['#74493d', '#693f36'], b: ['#4b6a90', '#426088'], g: ['#6f9d84', '#7fa991', '#64907b', '#88ae9b'], w: ['#b3b1a9', '#c0beb6', '#a3a199'] };
const roofOf = (r, b) => pick(r, (b.k === 'f' ? RF[b.r] : 0) || RC[b.r] || RC.c);

// ---- what the register tells about the walls: structure and year of approval pick the finish
const styleSeed = (b, r) => { const c = b.c || '', Y = b.Y || 0, u = r(), q = r(), R = (a, z) => a + (z - a) * q; if (b.t === 0) { if (c === 's' || c === 'S') return u < .85 ? R(.145, .295) : R(.32, .88); if (c === 'k') return u < .74 ? R(.905, .995) : R(.32, .88); if (c === 'w') return u < .12 ? R(.145, .295) : u < .5 ? R(.01, .135) : R(.305, .89); if (c === 'r') return u < .3 ? R(.905, .995) : R(.31, .89); return u < .10 ? R(.145, .295) : u < .15 ? R(.905, .995) : u < .42 ? R(.01, .135) : R(.305, .89); }
  if (b.t === 1) { if (c === 'k') return u < .70 ? R(.01, .31) : u < .84 ? R(.895, .99) : R(.33, .61); if (Y && Y < 1993) return u < .45 ? R(.33, .61) : u < .78 ? R(.01, .31) : R(.63, .85); if (Y < 2004) return u < .55 ? R(.01, .31) : u < .72 ? R(.866, .885) : u < .82 ? R(.33, .61) : R(.63, .85); return u < .50 ? R(.63, .85) : u < .74 ? R(.895, .99) : u < .86 ? R(.866, .885) : R(.01, .31); }
  if (b.t === 2) { const t = u < .42 ? R(.01, .215) : u < .62 ? R(.225, .395) : u < .80 ? R(.73, .99) : R(.41, .58); if (!Y || Y < 1992) return t; if (Y < 2005) return u < .16 ? R(.01, .215) : u < .36 ? R(.225, .395) : u < .62 ? R(.73, .99) : u < .76 && b.f > 2 ? R(.588, .652) : R(.41, .58); return u < .30 && b.f > 2 ? R(.588, .652) : u < .52 ? R(.73, .99) : u < .62 ? R(.225, .395) : R(.41, .58); } return Math.min(r(), .96); };
export const arcD = (x, z) => { let d = 99; for (const a of W.arc || []) { const dx = a[2] - a[0], dz = a[3] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - a[4] / 2); } return d; };

// ---- signs
const FONTS = ['"Black Han Sans"', '"Do Hyeon"', '"Jua"', '"Noto Sans KR"'];
export function signAtlas(sc = 1) {
  const names = [], idx = new Map(); const want = n => { if (n && !idx.has(n) && names.length < 272) { idx.set(n, names.length); names.push(n); } };
  W.poi.filter(p => !['peak', 'park', 'pond', 'waterfall', 'pavilion', 'field', 'univ', 'substation', 'monument'].includes(p[0])).forEach(p => want(p[1])); (W.shops || []).forEach(want); W.b.forEach(b => { if ((b.t === 4 || b.t === 5) && !b.sh) want(b.n); });
  const poiN = new Set(W.poi.map(p => p[1])); const vert = W.b.filter(b => b.t === 2 && b.s === 'hotel' && b.n && b.n.length < 9).map(b => b.n); W.b.forEach(b => { if (b.t === 2 && b.n && !poiN.has(b.n) && !vert.includes(b.n) && b.n.length < 8 && (W.shops || []).includes(b.n) && vert.length < 50) vert.push(b.n); }); const apt = [...new Set(W.b.filter(b => b.t === 3 && b.n).map(b => b.n))].slice(0, 96), dgs = [...new Set(W.b.filter(b => b.d).map(b => b.d))].slice(0, 64);
  const PAL = [['#c8281e', '#fff'], ['#1c4fa0', '#fff'], ['#f3f0e6', '#b3201a'], ['#0f7a4b', '#fff'], ['#f7c51e', '#2a1a10'], ['#222428', '#ffd84a'], ['#fdfdf8', '#1b3f8b'], ['#e8661b', '#fff'], ['#5a2d82', '#fff'], ['#f3f0e6', '#1c6b3c'], ['#2f3336', '#fff'], ['#8f1d3f', '#ffe9a8'], ['#fff7dc', '#5a2a12']];
  const HW = 512, HH = 82, wd = 4096, hd = 2048, NY = 0, NM = 350, NMAX = 160, used = new Map(), A = { wd, hd, idx, apt, ar: HW / HH }; const r = rng(5);
  const fit = (x, s, f, px, mw) => { x.font = `${px}px ${f}, "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`; let w = x.measureText(s).width; if (w > mw) { px *= mw / w; x.font = x.font.replace(/[\d.]+px/, px + 'px'); } return px; };
  let x = null; A.tex = canvasTex(wd * sc, hd * sc, c => { x = c; }); /** letter only the names the houses asked for, once they are all built */
  A.paint = lists => { /* cut to the rows in use, and the coordinates with it */ const need = Math.min(hd, NM + Math.ceil(used.size / 8) * HH + 2), k = hd / need; x.canvas.height = need * sc; for (const l of lists) for (let i = 1; i < l.length; i += 2) l[i] = 1 - (1 - l[i]) * k; x.scale(sc, sc); x.textBaseline = 'middle'; x.textAlign = 'center'; A.n = used.size;
    names.forEach((n0, i) => { const k0 = used.get(i); if (k0 === undefined) return; const n = n0, X = (k0 % 8) * HW, Y = NM + (k0 >> 3) * HH, inst = /은행|농협|축협|금고|병원|의원|외과|내과|치과|교회|성당|마트$|빌딩|웨딩|호텔|모텔|민박|어린이집|유치원|사우나|찜질|플라자/.test(n), off = !inst && /행정|시청|의회|노동|법원|시험장|보건소|공사|공단|학교|복지|센터|지구대|우체국/.test(n), P = off ? [['#f4f4f0', '#20406e'], ['#20406e', '#fff'], ['#e9e6de', '#2b2b2b']][i % 3] : /은행|농협|축협|금고/.test(n) ? [['#1f4f8f', '#fff'], ['#f4f4f0', '#1f4f8f'], ['#1d6a4a', '#fff'], ['#f4f4f0', '#23614a'], ['#2a3a55', '#f3e3b0']][(n.charCodeAt(0) + n.length) % 5] : /병원|의원|외과|내과|치과|교회|성당|어린이집|유치원/.test(n) ? [['#f4f5f2', '#1f5c86'], ['#f4f5f2', '#2c6a52'], ['#e9ece9', '#38404a']][(n.charCodeAt(0) + n.length) % 3] : /웨딩/.test(n) ? ['#7a2a4b', '#fff3df'] : PAL[(i * 7 + n.length * 3) % PAL.length], F = off || /은행|농협|축협|금고|병원|의원|외과|내과|치과|교회|성당/.test(n) ? FONTS[3] : FONTS[i % 3]; x.save(); x.beginPath(); x.rect(X, Y, HW, HH); x.clip(); x.fillStyle = P[0]; x.fillRect(X, Y, HW, HH); const g = x.createLinearGradient(0, Y, 0, Y + HH); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.20)'); x.fillStyle = g; x.fillRect(X, Y, HW, HH); x.fillStyle = P[1]; const sty = off || inst ? 0 : (i * 5 + n.length) % 7, sub = !off && !inst && i % 3 !== 1; if (sty) { signFace(x, n, X, Y, HW, HH, P, F, sty, i, fit); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 5; x.strokeRect(X + 2, Y + 2, HW - 4, HH - 4); x.restore(); return; } if (F === FONTS[3]) x.font = 'bold 1px x'; fit(x, n, F, sub ? 56 : 60, HW - (sub ? 130 : 40)); if (F === FONTS[3]) x.font = '900 ' + x.font; x.fillText(n, X + HW / 2 - (sub ? 34 : 0), Y + HH / 2 + 4); if (sub) { x.font = `20px ${FONTS[3]}, sans-serif`; x.globalAlpha = .9; x.fillText('태백시 황지동', X + HW - 62, Y + HH - 22); x.fillText(['Since 1981', '황지점', '원조', '태백본점', '연중무휴'][i % 5], X + HW - 62, Y + 26); x.globalAlpha = 1; } x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 5; x.strokeRect(X + 2, Y + 2, HW - 4, HH - 4); x.restore(); });
    const Y1 = NY; dgs.forEach((t, k) => { x.fillStyle = '#2f4a68'; const X = (k % 32) * 128 + 64, Y = Y1 + (k >> 5) * 100 + 50; fit(x, t, '900 1px', 62, 116); x.font = `900 ${t.length > 3 ? 40 : /\d{3}/.test(t) ? 62 : 54}px ${FONTS[3]}, "Noto Sans CJK KR", sans-serif`; x.fillText(/\d{3}|-/.test(t) ? t : t + '동', X, Y, 116); }); apt.forEach((n, i) => { x.fillStyle = '#2f4a68'; const X = (i % 16) * 256, Y = Y1 + 204 + (i / 16 | 0) * 24, t = n.replace(/아파트$/, ''); x.font = `900 ${Math.min(21, 235 / t.length * 1.2)}px ${FONTS[3]}, "Noto Sans CJK KR", sans-serif`; x.fillText(t, X + 128, Y + 12); });
  }; A.h = n => { const i = idx.get(n); if (i === undefined) return null; let k = used.get(i); if (k === undefined) { if (used.size >= NMAX) return null; used.set(i, k = used.size); } const u = (k % 8) * HW, v = NM + (k >> 3) * HH; return [u / wd, 1 - (v + HH) / hd, (u + HW) / wd, 1 - v / hd]; };
  A.num = t => { const k = dgs.indexOf(t); if (k < 0) return null; const u = (k % 32) * 128, v = NY + (k >> 5) * 100; return [u / wd, 1 - (v + 100) / hd, (u + 128) / wd, 1 - v / hd]; };
  A.nmw = n => Math.min(240, n.replace(/아파트$/, '').length * Math.min(21, 235 / n.replace(/아파트$/, '').length * 1.2) * 1.02 + 6); A.nm = n => { const i = apt.indexOf(n); if (i < 0) return null; const m = A.nmw(n), u = (i % 16) * 256 + 128 - m / 2, v = NY + 204 + (i / 16 | 0) * 24; return [u / wd, 1 - (v + 24) / hd, (u + m) / wd, 1 - v / hd]; };
  return A;
}

/** wall data in 24 bytes instead of 32: u,v in metres and the seed untouched (the houses' fittings are placed by the same hash of it); length and height in 1/256 m; style, storeys, shutter (or tenant row + 40000) */
function tight(g) { const U = g.attributes.aU.array, S = g.attributes.aS.array, n = U.length / 4, a = new Float32Array(n * 3), b = new Uint16Array(n * 2), c = new Uint16Array(n * 4), q = v => v < 0 ? 0 : v > 65535 ? 65535 : Math.round(v); for (let i = 0, j = 0, k = 0; i < n; i++, j += 4, k += 2) { a[i * 3] = U[j]; a[i * 3 + 1] = U[j + 1]; a[i * 3 + 2] = S[j + 1]; b[k] = q(U[j + 2] * 256); b[k + 1] = q(U[j + 3] * 256); c[j] = q(S[j]); c[j + 2] = q(S[j + 2] * 1000); const f = S[j + 3]; c[j + 3] = f > 39 ? 40000 + q(f) : q(f * 1000); } g.setAttribute('aU', new THREE.BufferAttribute(a, 3)); g.setAttribute('aV', new THREE.BufferAttribute(b, 2)); g.setAttribute('aS', new THREE.BufferAttribute(c, 4)); return g; }

/** what stands behind the glass: 0 goods, 1 tables, 2 clinic, 3 office counter, 4 waiting hall, 5 clothes and beds */
export const shopKind = b => /생선|건어물|횟집|수산/.test(b.n) ? 9 : /쌀상회|약초|참기름|방앗간|건강식품/.test(b.n) ? 11 : /과일|야채|채소|청과|배추|화원|꽃집|종묘/.test(b.n) ? 10 : /미용실|헤어|이발|이용원|네일|피부|두피/.test(b.n) ? 6 : /마트|슈퍼|편의점|상회|할인점|주류|과일|야채|채소|청과|생선|건어물|반찬/.test(b.n) ? 7 : /신발|구두|제화|운동화|등산화/.test(b.n) ? 8 : /식당|한우|닭갈비|분식|국수|냉면|감자탕|순대|치킨|중국집|제과|다방|커피|카페|떡|정육|석탄회관|연탄구이|호프|맥주|피자|김밥|횟집|갈비|곰탕|국밥|칼국수|족발|삼겹살|곱창|구이|매운탕|돈까스|빙수|도넛/.test(b.n) ? 1 : b.s === 'hospital' || /의원|병원|약국|치과|한약/.test(b.n) ? 2 : b.s === 'bank' || b.s === 'hotel' || /모텔|호텔|여관|여인숙|은행|농협|축협|금고|학원|교실|공부방|여행사|보험|행정사|교습|피아노|독서실|법무사|휴대폰|컴퓨터|시계점|금은방|광고|열쇠|부동산|공인|법무|세무|우체국|노래|당구|PC|학원|사무/.test(b.n) ? 3 : b.s === 'hotel' || b.s === 'sauna' || /목욕탕|찜질방|볼링장|탁구장|헬스|검도|게임방|모텔|여관|여인숙|장$|사우나|역$/.test(b.n) ? 4 : /세탁|커튼|청바지|아동복|속옷|모자|가방|네일|컷트|이용원|스키|의상|양복|한복|옷|미용|이발|헤어|안경|신발|침구|이불|가구|등산/.test(b.n) ? 5 : 0;
/** what a pane throws back: the street in the mirror cube, an invented skyline beyond it */
const glaze = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif(uNight>.05&&roughnessFactor<.3) reflectedLight.directSpecular*=mix(1.,.012,uNight);').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n if(roughnessFactor<.2){ vec3 rw=wNorm(reflect(-geometryViewDir,geometryNormal)); float az=atan(rw.z,rw.x)*3.1; vec2 cl=floor(vWP.xz/14.); float i0=floor(az*2.4+h21(cl)*9.); float sk=mix(.06,.34,h11(i0*7.3+cl.x))*step(.22,h11(i0*3.1+cl.y)); float m=smoothstep(sk-.012,sk+.012,rw.y); radiance=mix(uFogA*(.10+.16*h11(i0*5.1))*(1.-uNight*.8),radiance,m);  vec4 mr=mirror(vWP,rw,roughnessFactor); radiance=mix(radiance,mr.rgb,mr.a); }`); };
export class Buildings {
  constructor(scene, q, deferred=false) {
    this.scene = scene; this.atlas = signAtlas(q && q.trees < .5 ? .5 : 1); this.chunks = new Map(); const CS = 210;
    W.shopKind = shopKind; W.arcD = arcD; this.rooms = new Rooms(q); this.tenA = new Uint8Array(33 * 4096 * 4); W.tenantLayout = this.tenA; this.tenN = 0; this.tenT = new THREE.DataTexture(this.tenA, 33, 4096, THREE.RGBAFormat); this.signs = new Signs(scene, q);
    this.mat = std({ color: 0xffffff, vertexColors: true, roughness: .9 }, { key: 'facade', reflectivity: 'smoothstep(.012,.055,gSpec)*(1.-smoothstep(.16,.32,material.roughness))', uniforms: { uTen: { value: this.tenT }, ...RMU, ...MIR }, vhead: 'attribute vec3 aU; attribute vec2 aV; attribute vec4 aS; varying vec4 vU; flat varying vec4 vS;', vert: 'vU=vec4(aU.xy,aV/256.);vS=vec4(aS.x,aU.z,aS.z/1000.,aS.w>39999.?aS.w-40000.:aS.w/1000.);', head: MIRROR + '\n' + ROOMS + FACADE, color: `{ vec3 nw_=wNorm(normal); facade(diffuseColor.rgb,roughnessFactor,metalnessFactor,nw_,totalEmissiveRadiance); normal=vNorm(nw_); if(vS.x>19.5){ metalnessFactor*=1.-uNight; roughnessFactor=mix(roughnessFactor,.92,uNight); } }`, patch: glaze });
    this.signMat = std({ map: this.atlas.tex, roughness: .42, alphaTest: .5 }, { key: 'sign', vhead: 'varying float vNk;', vert: 'vNk=length(normal);', head: 'varying float vNk;', color: `{ if(vNk<.9&&uNight*.34>(vNk-.5)*2.) discard; float lu=dot(diffuseColor.rgb,vec3(.3,.6,.1)); totalEmissiveRadiance+=diffuseColor.rgb*uNight*mix(1.05,.26,smoothstep(.10,.70,lu)); }` });
    this.props = { tank: this.tankS(scene), ac: this.acS(scene), vent: this.ventS(scene), fronts: new Fronts(scene, glaze) };
    this.CS=CS;
    if (!deferred) { this.buildSpan(0,W.b.length); this.outer(); }
  }
  async populate(yieldFrame) {
    let start=performance.now();
    for(let i=0; i<W.b.length; i+=32) {
      const end=Math.min(i+32,W.b.length);
      this.buildSpan(i,end);
      if(performance.now()-start>13) {
        await yieldFrame(end/W.b.length);
        start=performance.now();
      }
    }
    this.outer();
  }
  buildSpan(lo,hi) {
    const CS=this.CS;
    for(let i=lo;i<hi;i++) { const b=W.b[i]; if (b.retired) continue; const k = Math.floor(b.cx / CS) + ',' + Math.floor(b.cz / CS); let c = this.chunks.get(k); if (!c) this.chunks.set(k, c = { f: new Geo({ position: 3, normal: 3, color: 3, aU: 4, aS: 4 }), s: new Geo() }); this.make(b, c); }
  }
  /** the registered buildings beyond the walkable edge: plain bodies with the same walls and roofs, seated on the horizon mesh */
  outer() { const at = W.farMesh; if (!at) return; let n = 0; for (const [q, t, f, h, pit] of W.outer || []) { const P = []; for (let k = 0; k < q.length; k += 2) P.push([q[k], q[k + 1]]); if (polyArea(P, 1) > 0) P.reverse(); let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; } if (inside(cx, cz, -3)) continue; const y = at(cx, cz); if (y === null) continue; const r = rng(++n * 977 + 5), key = 'o' + Math.floor(cx / 640) + ',' + Math.floor(cz / 640); let c = this.chunks.get(key); if (!c) this.chunks.set(key, c = { f: new Geo({ position: 3, normal: 3, color: 3, aU: 4, aS: 4 }), s: new Geo() }); let lo = y; for (const p of P) { const e = at(...p); if (e !== null) lo = Math.min(lo, e); } const b = { t, f, Y: 0, c: '', k: pit ? 'g' : 'f', r: pick(r, ['k', 'c', 'n', 'r', 'b', 'k', 'n']) }, sd = styleSeed(b, r), H = h || (t === 2 ? 3.5 + (f - 1) * 3.05 : t === 3 ? f * 2.72 : t === 5 ? 4.4 : f * 2.75), tint = pick(r, t === 0 ? COL.house : t === 3 ? COL.apt : t === 5 ? COL.ware : t === 4 ? COL.pub : sd < .32 ? COL.brick : COL.villa), rf = roofOf(r, b); this.ag = .4 + r() * .5; const fr = P.map((_, i) => i === 0); if (pit && P.length === 4) this.gable(c, P, lo, y + .1, H, sd, f, tint, rf, fr, t === 5 ? 5 : t, 21, .4, .4, t === 5 ? 0 : r() < .7 ? 1 : 0); else this.prism(c, P, lo, y + .1, H, t, t === 3 ? r() : sd, f, tint, t === 3 ? '#77786f' : rf, fr, { par: t === 0 ? .4 : .9 }); } }
  *finish() { this.atlas.paint([...this.chunks.values()].map(c => c.s.d.uv)); this.tenT.needsUpdate = true; this.signs.finish(); this.meshes = []; yield; for (const c of this.chunks.values()) { yield; if (c.f.n) { const m = new THREE.Mesh(tight(c.f.build()), this.mat); m.castShadow = m.receiveShadow = true; m.layers.enable(2); m.matrixAutoUpdate = false; this.scene.add(m); this.meshes.push(m); } if (c.s.n) { const m = new THREE.Mesh(c.s.build(), this.signMat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m); } } this.chunks.clear(); for (const k in this.props) this.props[k].finish(); }
  chunkAt(x, z) { const k = Math.floor(x / this.CS) + ',' + Math.floor(z / this.CS); let c = this.chunks.get(k); if (!c) this.chunks.set(k, c = { f: new Geo({ position: 3, normal: 3, color: 3, aU: 4, aS: 4 }), s: new Geo() }); return c; }
  tankS(sc) { const g = new Geo(); g.tube([0, .25, 0], [0, 1.45, 0], .72, .72, 16); g.tube([0, 1.45, 0], [0, 1.72, 0], .72, .22, 16); g.tube([0, 1.72, 0], [0, 1.80, 0], .22, .2, 10, true); for (let y = .4; y < 1.4; y += .32) g.tube([0, y, 0], [0, y + .05, 0], .745, .745, 16); g.box(0, .12, 0, .7, .13, .7); return new Scatter(sc, [[g.build(), std({ roughness: .5 }, { key: 'std' })]], { far: 420, colors: true, name: 'tank' }); }
  acS(sc) {
    const g = new Geo(), d = new Geo();
    // Raised grille, fan hub, corner screws and cooling slots share the
    // two existing instanced materials on every nearby condenser.
    for(let i=-4;i<=4;i++){
      const x=i*.047, y=Math.sqrt(.232*.232-x*x);
      g.box(-.08+x,.32,.167,.0036,y,.004);
      g.box(-.08,.32+x,.171,y,.0036,.0036);
    }
    g.tube([-.08,.32,.16],[-.08,.32,.182],.046,.039,12,true);
    for(const x of [-.387,.387])for(const y of [.061,.579])
      d.tube([x,y,.149],[x,y,.16],.012,.01,6,true);
    for(let i=0;i<8;i++) d.box(.421,.116+i*.056,-.014,.002,.009,.093);
     g.box(0, .32, 0, .42, .30, .15); g.box(-.3, .01, 0, .03, .02, .2); g.box(.3, .01, 0, .03, .02, .2); d.tube([-.08, .32, .151], [-.08, .32, .158], .235, .235, 18, true); for (let i = 0; i < 5; i++) d.box(.29, .16 + i * .08, .152, .08, .012, .004); g.path([[.40, .42, .02], [.50, .44, -.02], [.53, .62, -.08], [.53, 1.32, -.12], [.50, 1.42, -.20]], [.030, .030, .030, .030, .030], 7); d.path([[.38, .16, .0], [.46, .10, -.05], [.47, -.35, -.10], [.44, -.8, -.12]], [.010, .010, .010, .010], 5); return new Scatter(sc, [[g.build(), std({ color: 0xd4d3cc, roughness: .55 }, { key: 'std' })], [d.build(), std({ color: 0x2b2c2e, roughness: .6 }, { key: 'std' }), true]], { far: 170, name: 'ac' }); }
  ventS(sc) { const g = new Geo(); g.tube([0, 0, 0], [0, .55, 0], .13, .13, 8); g.tube([0, .55, 0], [0, .72, 0], .22, .14, 10, true); g.tube([.5, 0, .2], [.5, 3.2, .2], .02, .012, 5); g.box(.5, 2.9, .2, .5, .01, .01); g.box(.5, 2.5, .2, .35, .01, .01); return new Scatter(sc, [[g.build(), std({ color: 0x8a8c8d, roughness: .45, metalness: .6 }, { key: 'std' })]], { far: 160, name: 'vent' }); }
  /** walls, parapet and flat roof over any footprint */
  prism(c, P, y0, floorY, H, st, seed, fl, tint, roof, fronts, o = {}) { if (this.cb && !this.cb.wc && tint) { this.cb.wc = tint.isColor ? tint.getHex() : tint; if (roof) this.cb.rc = roof.isColor ? roof.getHex() : roof; }
    const g = c.f, n = P.length, C = col(tint), par = o.par ?? .85, top = floorY + H; g.cur.color = [C.r, C.g, C.b];
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .05) continue; const N = [-dz / L, 0, dx / L]; // outward for the clockwise-in-xz rings built in world.js
      const fr = fronts && fronts[i] ? (+fronts[i] >= 100 ? +fronts[i] : +fronts[i] - .45 + .9 * shutT((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) : 0, yt = top + par, v0 = y0 - 2.2 - floorY, v1 = yt - floorY; g.cur.aS = [st, seed, fl + (this.ag || 0), fr];
      // looking at the wall from outside, u must grow to the right
      const pts = [[a, 0], [b, L]], T = [N[2], 0, -N[0]], s = (dx * T[0] + dz * T[2]) > 0, l = s ? a : b, r = s ? b : a; const V = (p, y, u) => { g.cur.aU = [u, y - floorY, L, H]; return g.v([p[0], y, p[1]], N); };
      const i0 = V(l, y0 - 2.2, 0); V(r, y0 - 2.2, L); V(r, yt, L); V(l, yt, 0); g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); }
    // parapet + roof slab
    const t = .22, In = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], d1 = nrm(p, a), d2 = nrm(b, p), bx = d1[0] + d2[0], bz = d1[1] + d2[1], k = t / Math.max(.35, (bx * d1[0] + bz * d1[1])); return [p[0] - bx * k, p[1] - bz * k]; }); if (o.open) return top; const pc = o.parCol ? col(o.parCol) : C; g.cur.color = [pc.r * .9, pc.g * .9, pc.b * .9]; g.cur.aS = [20, seed, 1, 0]; g.cur.aU = [0, 0, 1, 1];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, yt = top + par; g.quad([P[i][0], yt, P[i][1]], [P[j][0], yt, P[j][1]], [In[j][0], yt, In[j][1]], [In[i][0], yt, In[i][1]], [0, 1, 0]); if (!upq(P[i], P[j], In[j])) flip(g); if (par > .1) { const d = nrm(P[j], P[i]); g.quad([In[i][0], top, In[i][1]], [In[j][0], top, In[j][1]], [In[j][0], yt, In[j][1]], [In[i][0], yt, In[i][1]], [-d[0], 0, -d[1]]); if (!facing(g)) flip(g); } }
    if (par > .3 && n < 16) { g.cur.color = [pc.r * .70 + .13, pc.g * .70 + .13, pc.b * .70 + .125]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .4) continue; const d = nrm(b, a); if (roadRoom((a[0]+b[0])/2, (a[1]+b[1])/2, ...d, L/2+.08, .16, .01) < .16) continue; g.box((a[0] + b[0]) / 2 - d[0] * .10, top + par + .05, (a[1] + b[1]) / 2 - d[1] * .08, L / 2 + .08, .062, .225, Math.atan2(d[0], d[1]), 55); } }
    const R = col(roof); g.cur.color = [R.r, R.g, R.b]; const tr = THREE.ShapeUtils.triangulateShape(In.map(p => new THREE.Vector2(p[0], p[1])), []); const i0 = g.n; for (const p of In) { g.cur.aU = [p[0], p[1], 1, 1]; g.v([p[0], top, p[1]], [0, 1, 0]); } for (const [a, b, e] of tr) { const u = upq(In[a], In[b], In[e]); g.i.push(i0 + a, i0 + (u ? b : e), i0 + (u ? e : b)); } return top;
  }
  gable(c, P, y0, floorY, H, seed, fl, tint, roof, fronts, st = 0, kind = 21, over = .45, pitch = .42, hip = 0, bare = 0) { // P: 4 corners
    // Reserve space for the diagonal overhang and the gutter, including
    // on the short ends of each wing of a pitched roof.
    let gutter = true;
    for (let i = 0; i < 4; i++) {
      const [x,z] = P[i], [u,v] = P[(i+1)%4], len = Math.hypot(u-x,v-z);
      if (!len) continue;
      const gap = roadRoom((x+u)/2, (z+v)/2, (z-v)/len, (u-x)/len, len/2, over*1.5+.14, .015);
      if (gap < .13) gutter = false;
      over = Math.min(over, Math.max(0, (gap - .13) / 1.5));
    }
    const g = c.f, C = col(tint), R = col(roof), top = floorY + H; let [a, b, d, e] = P; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < Math.hypot(d[0] - b[0], d[1] - b[1])) { [a, b, d, e] = [b, d, e, a]; fronts = fronts && [fronts[1], fronts[2], fronts[3], fronts[0]]; } // a-b long side
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], m1 = mid(b, d), m0 = mid(e, a), wd = Math.hypot(d[0] - b[0], d[1] - b[1]), rh = wd / 2 * pitch, Q = [a, b, d, e]; g.cur.color = [C.r, C.g, C.b];
    Q.forEach((p, i) => { const q = Q[(i + 1) % 4], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), N = [-dz / L, 0, dx / L], T = [N[2], 0, -N[0]], s = dx * T[0] + dz * T[2] > 0, l = s ? p : q, r = s ? q : p; g.cur.aS = [st, seed, fl + (this.ag || 0), fronts && fronts[i] ? (+fronts[i] >= 100 ? +fronts[i] : +fronts[i] - .45 + .9 * shutT((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) : 0]; const V = (w, y, u) => { g.cur.aU = [u, y - floorY, L, H]; return g.v([w[0], y, w[1]], N); }; if (bare) { if (i % 2 && !hip) { const m = i === 1 ? m1 : m0, k = V(l, top - .05, 0); V(r, top - .05, L); V(m, top + rh, L / 2); g.i.push(k, k + 1, k + 2); } return; } const k = V(l, y0 - 2.2, 0); V(r, y0 - 2.2, L); V(r, top, L); V(l, top, 0); g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); if (i % 2 && !hip) { const m = i === 1 ? m1 : m0; V(m, top + rh, L / 2); g.i.push(k + 3, k + 2, k + 4); } });
    const ux = (b[0] - a[0]), uz = (b[1] - a[1]), UL = Math.hypot(ux, uz), ex = ux / UL * over, ez = uz / UL * over, hx = hip ? Math.min(wd * .5, UL * .42) : 0, r0 = [m0[0] - ex + ux / UL * (hx + (hip ? over : 0)), m0[1] - ez + uz / UL * (hx + (hip ? over : 0))], r1 = [m1[0] + ex - ux / UL * (hx + (hip ? over : 0)), m1[1] + ez - uz / UL * (hx + (hip ? over : 0))]; g.cur.color = [R.r, R.g, R.b]; g.cur.aS = [kind, seed, 1, 0]; const th = .10;
    for (const [p, q, sgn] of [[a, b, 1], [e, d, -1]]) { const nx = (p[0] - m0[0]) / (wd / 2), nz = (p[1] - m0[1]) / (wd / 2), e0 = [p[0] - ex + nx * over, p[1] - ez + nz * over], e1 = [q[0] + ex + nx * over, q[1] + ez + nz * over], ye = top - over * pitch, L = Math.hypot(e1[0]-e0[0],e1[1]-e0[1]), gutterYaw = Math.atan2(e0[1]-e1[1],e1[0]-e0[0]), S = Math.hypot(wd / 2 + over, rh + over * pitch), N = (() => { const l = Math.hypot(1, pitch); return [nx * pitch / l, 1 / l, nz * pitch / l]; })();
      const cx_ = Math.abs(ux) > Math.abs(uz) ? Math.sign(ux) : Math.sign(uz), wu = w => (w[0] * ux + w[1] * uz) / UL * cx_, V = (w, y, u, v, n) => { g.cur.aU = [bare ? wu(w) : u, v, 1, 1]; return g.v([w[0], y, w[1]], n); }; const face = (A, B, D, E, n) => { const k = V(...A, n); V(...B, n); V(...D, n); V(...E, n); g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); if (!facing(g)) flip(g); };
      if (gutter && !bare && !o_low(seed) && UL > 3) { const kc = g.cur.color, ks = g.cur.aS, G3 = seed > .5 ? .62 : .30; g.cur.color = [G3, G3, G3 * .98]; g.cur.aS = [20, seed, 1, 0]; g.box((e0[0] + e1[0]) / 2 + nx * .05, ye + .045, (e0[1] + e1[1]) / 2 + nz * .05, L / 2, .055, .06, gutterYaw); g.cur.color = kc; g.cur.aS = ks; } const hi = hip ? hx + over : 0; face([e0, ye + th, 0, 0], [e1, ye + th, L, 0], [r1, top + rh + th, L - hi, S], [r0, top + rh + th, hi, S], N); { const gx = (e0[0] + e1[0]) / 2 + nx * .06, gz = (e0[1] + e1[1]) / 2 + nz * .06; g.cur.color = [R.r * .5 + .16, R.g * .5 + .16, R.b * .5 + .16]; g.cur.aS = [20, seed, 1, 0]; g.cur.aU = [0, 0, 1, 1]; if (gutter && st < 5) g.box(gx, ye + .035, gz, L / 2, .038, .045, gutterYaw, 63); g.cur.aS = [kind, seed, 1, 0]; } g.cur.color = [R.r * .55, R.g * .55, R.b * .55]; face([e0, ye, 0, 0], [e1, ye, L, 0], [r1, top + rh, L, S], [r0, top + rh, 0, S], N.map(v => -v)); g.cur.color = [R.r * .8, R.g * .8, R.b * .8]; face([e0, ye, 0, 0], [e1, ye, L, 0], [e1, ye + th, L, .1], [e0, ye + th, 0, .1], [nx, 0, nz]); for (const [u, w, s] of hip ? [] : [[e0, r0, -1], [e1, r1, 1]]) face([u, ye, 0, 0], [w, top + rh, S, 0], [w, top + rh + th, S, .1], [u, ye + th, 0, .1], [ux / UL * s, 0, uz / UL * s]); g.cur.color = [R.r, R.g, R.b]; }
    if (hip) for (const [p, q, rr, s] of [[a, e, r0, -1], [b, d, r1, 1]]) { const kx = Math.abs(uz) > Math.abs(ux) ? Math.sign(uz) : Math.sign(ux), wv = m => (m[0] * uz - m[1] * ux) / UL * kx; const tx = ux / UL * s, tz = uz / UL * s, w = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, sx = (q[0] - p[0]) / w * over, sz = (q[1] - p[1]) / w * over, A = [p[0] + tx * over - sx, p[1] + tz * over - sz], B = [q[0] + tx * over + sx, q[1] + tz * over + sz], ye = top - over * pitch, pt = (rh + over * pitch) / (hx + over), l = Math.hypot(1, pt), N = [tx * pt / l, 1 / l, tz * pt / l], S = (hx + over) * l, W2 = w + 2 * over, V = (m, y, u, v, n) => { g.cur.aU = [bare ? wv(m) : u, v, 1, 1]; return g.v([m[0], y, m[1]], n); };
      for (const [dy, k2, n] of [[th, 1, N], [0, .55, N.map(v => -v)]]) { g.cur.aS = [kind, seed, 1, 0]; g.cur.color = [R.r * k2, R.g * k2, R.b * k2]; const k = V(A, ye + dy, 0, 0, n); V(B, ye + dy, W2, 0, n); V(rr, top + rh + dy, W2 / 2, S, n); const up = (B[1] - A[1]) * (rr[0] - A[0]) - (B[0] - A[0]) * (rr[1] - A[1]) > 0; g.i.push(k, k + ((dy > 0) === up ? 1 : 2), k + ((dy > 0) === up ? 2 : 1)); }
      { g.cur.color = [R.r * .8, R.g * .8, R.b * .8]; g.cur.aU = [0, 0, 1, 1]; g.box((A[0] + B[0]) / 2, ye + th / 2, (A[1] + B[1]) / 2, Math.hypot(B[0]-A[0],B[1]-A[1])/2, th / 2, .03, Math.atan2(A[1]-B[1],B[0]-A[0]), 63); }
      g.cur.aS = [kind, seed, 1, 0]; g.cur.aU = [0, 0, 1, 1]; g.cur.color = [R.r * .7, R.g * .7, R.b * .7]; for (const m of [A, B]) { const y = [ye + th, top + rh + th], dir = [rr[0] - m[0], y[1] - y[0], rr[1] - m[1]], pl = Math.hypot(dir[0], dir[2]) || 1, nx = -dir[2] / pl * .10, nz = dir[0] / pl * .10; for (const f of [1, -1]) { g.quad([m[0] + nx * f, y[0] - .01, m[1] + nz * f], [m[0], y[0] + .07, m[1]], [rr[0], y[1] + .07, rr[1]], [rr[0] + nx * f, y[1] - .01, rr[1] + nz * f], [nx * f * 3, .9, nz * f * 3]); if (!facing(g)) flip(g); } } }
    g.cur.aU = [0, 0, 1, 1]; g.cur.color = [R.r * .7, R.g * .7, R.b * .7]; const rm = [(r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2]; g.box(rm[0], top + rh + th + .03, rm[1], Math.max(.1, Math.hypot(r1[0] - r0[0], r1[1] - r0[1]) / 2 + (hip ? .06 : 0)), .06, .13, Math.atan2(-uz, ux), 31); return top + rh;
  }
  sign(c, uv, x, y, z, w, h, nx, nz, dep = .14) { // box sign on a wall, facing (nx,nz)
    if (!uv) return; const g = c.s, T = [nz, 0, -nx], P = (a, b, d) => [x + T[0] * a + nx * d, y + b, z + T[2] * a + nz * d], q = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], e = uv[0] + .002, f = uv[1] + .001, k = [[e, f], [e, f], [e, f], [e, f]];
    g.quad(P(-w / 2, -h / 2, dep), P(w / 2, -h / 2, dep), P(w / 2, h / 2, dep), P(-w / 2, h / 2, dep), [nx * (this.nk ?? 1), 0, nz * (this.nk ?? 1)], q); if (dep < .03) return; g.quad(P(-w / 2, h / 2, dep), P(w / 2, h / 2, dep), P(w / 2, h / 2, 0), P(-w / 2, h / 2, 0), [0, 1, 0], k); g.quad(P(-w / 2, -h / 2, 0), P(w / 2, -h / 2, 0), P(w / 2, -h / 2, dep), P(-w / 2, -h / 2, dep), [0, -1, 0], k); g.quad(P(w / 2, -h / 2, dep), P(w / 2, -h / 2, 0), P(w / 2, h / 2, 0), P(w / 2, h / 2, dep), T, k); g.quad(P(-w / 2, -h / 2, 0), P(-w / 2, -h / 2, dep), P(-w / 2, h / 2, dep), P(-w / 2, h / 2, 0), [-T[0], 0, -T[2]], k);
  }
  blade(c, uv, x, y, z, w, h, nx, nz) { if (!uv) return; const g = c.s, T = [nz, 0, -nx], q = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], P = (o, b, s) => [x + nx * o + T[0] * s, y + b, z + nz * o + T[2] * s], e = [uv[0] + .002, uv[1] + .001], k = [e, e, e, e]; // projecting sign, readable from both directions
    g.quad(P(.25, -h / 2, -.09), P(.25 + w, -h / 2, -.09), P(.25 + w, h / 2, -.09), P(.25, h / 2, -.09), [-T[0], 0, -T[2]], q); if (!facing(g)) flip(g); g.quad(P(.25 + w, -h / 2, .09), P(.25, -h / 2, .09), P(.25, h / 2, .09), P(.25 + w, h / 2, .09), T, q); if (!facing(g)) flip(g); g.quad(P(.25 + w, -h / 2, -.09), P(.25 + w, -h / 2, .09), P(.25 + w, h / 2, .09), P(.25 + w, h / 2, -.09), [nx, 0, nz], k); if (!facing(g)) flip(g); g.box(x + nx * .13, y + h * .3, z + nz * .13, .03, .03, .14, Math.atan2(nx, nz)); }
  /** a box standing off wall i: along u0..u1, out from o0 to o1 (negative goes inwards) */
  ext(P, i, u0, u1, o0, o1) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1], t[0]], q = (u, o) => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o]; return [q(u0, o1), q(u1, o1), q(u1, o0), q(u0, o0)]; }
  roomFor(b, E, m = .5) { for (const p of [...E, [(E[0][0] + E[1][0]) / 2, (E[0][1] + E[1][1]) / 2]]) { if (roadD(...p) < m || riverD(...p) < 1.2 || railD(...p) < 8 || Math.abs(heightAt(...p) - b.y) > 1.1) return false; for (const q of W.cellOf(W.bg, ...p)) if (q !== b && polyD(q.p, ...p) < .5) return false; } return true; }
  /** eaves height from the registered height (which is taken to the middle of a pitched roof) */
  wallH(b, r, area, rise) { const f = b.f, t = b.t; let H = b.H || 0; if (H && rise) H -= rise * .5; const lo = f * 2.2; if (H && H < lo) H = lo; if (!H) H = t === 2 ? (f === 1 ? 3 + r() * .55 : 3.5 + (f - 1) * 3.05) : t === 0 ? (b.s === 'shed' ? 1.95 + r() * .45 : (b.c === 'k' || b.c === 'r' ? 2.75 : b.c ? 2.45 : 2.25) + r() * .3 + (f - 1) * 2.75) : t === 1 ? f * 2.85 : t === 3 ? f * 2.7 : t === 5 ? 3.3 + Math.min(4.2, Math.sqrt(area) * .13) + r() * .5 + (f - 1) * 2.6 : t === 6 ? f * 3.7 : f === 1 ? 3.2 + Math.min(2, area / 400) : f * 3.35; return H; }
  /** walls to the surveyed outline, then the roof: one slab, or a pitched roof over every wing of the plan */
  closeRoof(P) {
    return P.some(([x,z],i) => {
      const [u,v] = P[(i+1)%P.length], l = Math.hypot(x-u,z-v) || 1;
      return roadRoom((x+u)/2,(z+v)/2,(z-v)/l,(u-x)/l,l/2,1.35,.01) < 1.35;
    });
  }
  shell(c, b, y, H, st, seed, tint, rf, fronts, o = {}) { tint = finishes[b.i] ?? b.tint ?? tint; if (b.k === 'f') return this.prism(c, b.p, b.lo, y, H, st, seed, b.f, tint, rf, fronts, o); const hip = b.k === 'h' ? 1 : 0, kind = o.kind || 21, P = b.p, ov = b.ov, pt = b.pt; if (P.length === 4 && !b.w && !this.closeRoof(P)) return this.gable(c, P, b.lo, y, H, seed, b.f, tint, rf, fronts, st, kind, ov, pt, hip); this.prism(c, P, b.lo, y, H + .02, st, seed, b.f, tint, rf, fronts, { par: 0, open: 1 });
    // Rectangular roof wings can bridge a cut corner even with zero eaves.
    if (!b.w || b.w.some(w => this.closeRoof(w))) return this.fittedRoof(c.f,b,y+H,seed,tint,rf,kind);
    let t = y + H; for (const w of b.w || [P]) { const R = w.map(p => [p[0], p[1]]); if (polyArea(R, 1) > 0) R.reverse(); t = Math.max(t, this.gable(c, R, y, y, H, seed, b.f, tint, rf, null, st, kind, ov, pt, hip, 1)); } return t; }
  // Intersect each footprint triangle with the roof planes. The sloped
  // surfaces and the gable ends now share the same non-rectangular eaves.
  fittedRoof(g, b, y, seed, tint, roof, kind) {
    const P = b.p, wing = b.w?.[0] || P;
    let ux = 1, uz = 0, longest = 0;
    wing.forEach(([x,z],i) => {
      const [a,c] = wing[(i+1)%wing.length], l = Math.hypot(a-x,c-z);
      if (l > longest) { longest = l; ux = (a-x)/l; uz = (c-z)/l; }
    });
    const planes = [], pitch = b.pt;
    function slope(dx,dz) {
      const start = Math.min(...P.map(([x,z]) => dx*x+dz*z));
      const h = ([x,z]) => .05 + pitch*(dx*x+dz*z-start);
      planes.push({h,normal:new THREE.Vector3(-dx*pitch,1,-dz*pitch).normalize().toArray()});
    }
    slope(-uz,ux); slope(uz,-ux);
    if (b.k === 'h') { slope(ux,uz); slope(-ux,-uz); }
    const triangles = THREE.ShapeUtils.triangulateShape(P.map(p=>new THREE.Vector2(...p)), []);
    let peak = y;
    for (const plane of planes) {
      const {h,normal} = plane;
      // Clip a closed face or a single boundary edge against the other slopes.
      function clip(points, edge = false) {
        for (const other of planes) {
          if (other === plane || points.length < 2) continue;
          const out = [];
          points.forEach((p,i) => {
            const q = points[(i+1)%points.length];
            const a = h(p)-other.h(p), d = h(q)-other.h(q);
            if (a <= 0) out.push(p);
            if ((!edge || !i) && a*d < 0) out.push([lerp(p[0],q[0],a/(a-d)),lerp(p[1],q[1],a/(a-d))]);
          });
          points = out;
        }
        return points;
      }
      g.cur.color = col(roof).toArray();
      g.cur.aS = [kind, seed, 1, 0];
      for (const tri of triangles) {
        const face = clip(tri.map(i=>P[i]));
        if (face.length < 3) continue;
        const start = g.n;
        for (const p of face) {
          const [x,z] = p, top = y+h(p);
          g.cur.aU = [ux*x+uz*z, uz*x-ux*z, 1, 1];
          g.v([x,top,z], normal);
          peak = Math.max(peak,top);
        }
        for (let i=2; i<face.length; i++) {
          const a=start+i-1, d=start+i;
          if (upq(face[0],face[i-1],face[i])) g.i.push(start,a,d);
          else g.i.push(start,d,a);
        }
      }
      g.cur.color = col(tint).toArray();
      g.cur.aS = [20, seed, 1, 0];
      P.forEach((p,i) => {
        const [a,d] = clip([p,P[(i+1)%P.length]], true);
        if (!d) return;
        g.quad([a[0],y,a[1]], [d[0],y,d[1]], [d[0],y+h(d),d[1]], [a[0],y+h(a),a[1]]);
      });
    }
    return peak;
  }
  make(b, c) { this.cb = b;
    const r = rng(b.i * 7919 + 13), P = b.p, n = P.length, t = b.t; b.ag = b.Y ? clamp((2026 - b.Y) / 58, .03, .97) : t === 3 ? .5 : b.c ? .62 : .72 + r() * .24; this.ag = b.ag * .98; let seed = styleSeed(b, r); if (b.t === 2 && b.s === 'hotel' && b.f > 2) seed = .42 + r() * .15; if (b.s === 'station' || b.s === 'terminal' || b.s === 'site' || b.s === 'gas' || b.s === 'station2' || b.s === 'cityhall' || b.n === '천주교 황지성당' || b.n === '도서관' && b.Y === 1991 || b.n === '태백국민체육센터' || b.i === 0 || b.i === 69 || b.i === 78 || b.i === 4944) { b.custom = 1; b.h = b.H || 7; b.g0 = b.fh = 3.5; return; }
    const mids = P.map((p, i) => { const q = P[(i + 1) % n]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1])]; }), rd = mids.map(m => m[2] < 1.6 ? 60 : Math.min(roadD(m[0], m[1]), t < 3 ? arcD(m[0], m[1]) : 99)), rw = rd.map((d, i) => d - Math.min(mids[i][2], 14) * .42 + (t < 3 && mids[i][2] > 1.6 && this.faceBlocked(b, mids[i], P[i], P[(i + 1) % n], mids[i][2]) ? 30 : 0) + (w => t > 3 ? Math.max(0, w - .5) * 6 + Math.max(0, -w - .6) * 7 : Math.max(0, -w - 1.6) * 3)(heightAt(mids[i][0] - (P[(i + 1) % n][1] - P[i][1]) / mids[i][2] * 1.6, mids[i][1] + (P[(i + 1) % n][0] - P[i][0]) / mids[i][2] * 1.6) - b.y));
    const AIM = { cityhall: [0, 1, 20], 태백문화예술회관: [.62, .78, 9], fire: [0, -1, 9] }[b.s === 'cityhall' || b.s === 'fire' ? b.s : b.n], fallback = AIM ? mids.map((m, i) => { const p = P[i], q = P[(i + 1) % n], N = [-(q[1] - p[1]) / m[2], (q[0] - p[0]) / m[2]]; return m[2] < AIM[2] ? -9 : N[0] * AIM[0] + N[1] * AIM[1] + m[2] * .004; }).reduce((k, v, i, a) => v > a[k] ? i : k, 0) : W.lots && W.lots.front[b.i] !== undefined && b.p.length > W.lots.front[b.i] ? W.lots.front[b.i] : rw.indexOf(Math.min(...rw));
    // Keep surveyed entrances fixed. A cadastral frontage may face a
    // neighbour's wall, especially at the back of a school or an estate.
    const fixed = streetFront(b, W.roads, -1);
    let best = fixed >= 0 ? fixed : fallback, approach = .9, offset = 0, enclosed = false;
    if (fixed < 0 && !AIM && b.s !== 'shed') {
      const clear = (i,depth,shift=0) => {
        const [x,z,l] = mids[i], a = P[i], q = P[(i+1)%n];
        if (l < 1.6) return false;
        const nx = (a[1]-q[1])/l, nz = (q[0]-a[0])/l;
        for (const d of [.36,depth]) {
          const u=x+d*nx+shift*nz, v=z+d*nz-shift*nx;
          for (const o of W.cellOf(W.bg,u,v))
            if (polyD(o.p,u,v)<.33) return false;
        }
        return true;
      };
      if (!clear(best,.9)) {
        // Even in a narrow passage leave at least the player's radius
        // on either side of the point where a pedestrian stops.
        for (const d of [.9,.62,.45,.36]) {
          let score = Infinity;
          for (let i=0;i<n;i++) if (rw[i]<score && clear(i,d)) {
            best=i; score=rw[i];
          }
          if (score < Infinity) { approach=d; break; }
        }
        if (t===0 && !clear(best,approach)) {
          // In a row of attached houses a pedestrian may only fit near
          // one end. Never send deliveries to an entirely enclosed wall.
          enclosed = true;
          let score = Infinity;
          for (let i=0;i<n;i++) {
            const half = mids[i][2]/2;
            for (let u=.65; u<2*half-.64; u+=.2) {
              const shift=u-half, cost=rw[i]+Math.abs(shift);
              if (cost>=score || !clear(i,.38,shift)) continue;
              score=cost; best=i; offset=shift; approach=.38; enclosed=false;
            }
          }
        }
      }
    }
    const fronts = rd.map((d, i) => !enclosed && i === best || (t === 2 && d < 5.5 && mids[i][2] > 1.6)); b.front = best; const fq = P[(best + 1) % n], fp = P[best], fl_ = mids[best][2], FN = [-(fq[1] - fp[1]) / fl_, (fq[0] - fp[0]) / fl_]; b.fn = FN; const entry = [mids[best][0]+FN[1]*offset,mids[best][1]-FN[0]*offset];
    b.door = enclosed ? null : [entry[0]+FN[0]*approach,entry[1]+FN[1]*approach];
    const area = polyArea(P); if (b.s === 'cityhall') { let h = b.y; mids.forEach((m, i) => { if (m[2] > 20) { const p = P[i], q = P[(i + 1) % n], N = [-(q[1] - p[1]) / m[2], (q[0] - p[0]) / m[2]]; for (const k of [-.4, 0, .4]) h = Math.max(h, heightAt(m[0] + N[0] * 5 + N[1] * k * m[2], m[1] + N[1] * 5 - N[0] * k * m[2])); } }); b.y = h + .12; }
    if (t === 5 && b.s === 'mart') { const setback = b.i === 16 ? .78 : 2.4, g = heightAt(mids[best][0] + FN[0] * setback, mids[best][1] + FN[1] * setback); if (Math.abs(g - b.y) < 2.6) b.y = g + .1; }
    if (t < 6) { const g = heightAt(mids[best][0] + FN[0] * 1.2, mids[best][1] + FN[1] * 1.2); if (g - b.y > .35 && g - b.y < 3.4) b.y = g + .08; }
    if (t === 6) { const g = heightAt(mids[best][0] + FN[0] * 1.6, mids[best][1] + FN[1] * 1.6); if (g - b.y > .4 && g - b.y < 3.2) b.y = g + .12; }
    // a shop floor sits level with its pavement
    if (t === 2 && b.y1 - b.y0 < 1.6) { const g = heightAt(mids[best][0] + FN[0] * .6, mids[best][1] + FN[1] * .6); if (Math.abs(g + .12 - b.y) < .9) b.y = g + .12 + (roadD(mids[best][0], mids[best][1], null, true) < 2.6 ? .14 : 0); }
    // The Cheongsol shops and the sales hall open onto the lower pavement.
    if (b.i === 55 || (b.i === 282 && b.n === '하이마트 태백점')) {
      b.y = heightAt(mids[best][0] + FN[0], mids[best][1] + FN[1]) + .15;
      b.lo = Math.min(b.lo,b.y-.35);
    }
    const y = b.y, rf = b.surveyRoof ?? roofOf(r, b), gap = b.g ?? 9; b.ov = Math.min(t === 5 ? .3 : b.s === 'shed' ? .2 : .42 + r() * .2, Math.max(.05, gap * .47 - .01)); b.pt = t === 5 ? .24 + r() * .06 : b.s === 'shed' ? .28 : t === 3 ? .42 : .36 + r() * .14; let rise = 0; if (b.k !== 'f') for (const w of b.w || [P]) rise = Math.max(rise, Math.min(Math.hypot(w[1][0] - w[0][0], w[1][1] - w[0][1]), Math.hypot(w[2][0] - w[1][0], w[2][1] - w[1][1])) / 2 * b.pt);
    if (b.i === 389) { b.pt = .40; rise = 2.19; }
    let H = this.wallH(b, r, area, rise), top; if (b.s === 'cityhall') { b.f = 4; H = 14; } b.h = b.hb = H; if (t === 2) { const k = H / (3.9 + (b.f - 1) * 3.3); b.g0 = 3.9 * k; b.fh = 3.3 * k; } else b.g0 = b.fh = H / b.f; const old = !b.Y || b.Y < 1990, tile = b.k !== 'f' && t < 2 && r() < (b.c === 'w' || !b.c ? .34 : .18) ? 22 : 21;
    // a smaller top storey, where the floor area on the register says so
    const setBack = (st, sd2, tint, par, fr2) => { tint = finishes[b.i] ?? b.tint ?? tint; const U = b.u.map(p => [p[0], p[1]]); if (polyArea(U, 1) > 0) U.reverse(); b.tf = b.f - 1; b.hb = H - b.fh; this.prism(c, P, b.lo, y, b.hb, st, seed, b.tf, tint, rf, fr2, { par: 1 }); const q = this.prism(c, U, y + b.hb - .1, y + b.hb, b.fh, st === 2 ? 1 : st, sd2, 1, tint, rf, U.map(() => 0), { par }); this.roofStuff({ ...b, p: U }, r, q, area * .6, c); return q; };
    if (b.s === 'stage') { this.stage(c, b, y, H); b.top = y + H; return; }
    if (b.s === 'deck') { top = this.deck(c, b, y, H); b.top = top; b.sd = .5; b.sdo = .97; b.frs = fronts; if (b.n) this.sign(c, this.atlas.h(b.n), mids[best][0], y + H - .4, mids[best][1], Math.min(12, fl_ * .7), Math.min(12, fl_ * .7) / this.atlas.ar, FN[0], FN[1], .3); return; }
    if (t === 0 && b.s === 'shed') { const tn = pick(r, ['#8b9296', '#a7a397', '#6f7f86', '#9a9184', '#7d8a80']); top = this.shell(c, b, y, H, r() < .4 ? 5 : 0, seed * .12, tn, rf, fronts, { par: .08 }); }
    else if (t === 0) { top = this.shell(c, b, y, H, 0, seed, pick(r, COL.house), rf, fronts, { par: .5, kind: tile }); if (b.k === 'f') this.roofStuff(b, r, top, area); }
    else if (t === 1) { const tint = pick(r, seed < .32 || seed > .89 ? COL.brick : COL.villa); if (b.u && b.k === 'f') top = setBack(1, seed, tint, .5, fronts); else { top = this.shell(c, b, y, H, 1, seed, tint, rf, fronts, { kind: tile }); if (b.k === 'f') this.roofStuff(b, r, top, area, c); } this.annex(b, c, r, seed, tint, rf, y, mids, best); this.wallAC(b, r, P, y, b.g0, b.fh, b.tf || b.f, .22); }
    else if (t === 2) { const survey = elevations.get(b.i), tint = survey?.tint ?? (b.s === 'hotel' && b.f > 2 ? ['#e6d3ae', '#d9b9a4', '#cfd6da', '#e3dccb', '#d2b48f', '#c7cfc4'][b.i % 6] : pick(r, seed > .72 ? COL.brick : COL.shop)), F2 = this.plan(b, seed, b.u && b.k === 'f' ? b.f - 1 : b.f, mids, fronts, best, P); if (b.u && b.k === 'f') top = setBack(2, seed, tint, .45, F2); else { top = this.shell(c, b, y, H, 2, seed, tint, b.i === 389 ? '#3b3434' : rf, F2, { par: b.f === 1 ? .55 : .95 }); if (b.k === 'f') this.roofStuff(b, r, top, area, c); } if (survey) dressStreet(c, b, this.signs);
      else {
        this.wallAC(b, r, P, y, b.g0, b.fh, b.tf || b.f, .12);
        this.shopFace(c, b, r, mids, fronts, best, y, H);
      } }
    else if (t === 3) { let hn = 7; for (const ch of b.n || 'x' + (b.cx / 90 | 0) + (b.cz / 90 | 0)) hn = (hn * 31 + ch.charCodeAt(0)) % 9973; const base = (hn % 3 + .04 + r() * .9) / 3, sd = /애시앙/.test(b.n) ? .72 + r() * .2 : base; top = this.shell(c, b, y, H, 3, sd, /애시앙/.test(b.n) ? '#dddfd9' : b.n==='태백황지청솔아파트' ? '#deded5' : COL.apt[hn % COL.apt.length], b.surveyRoof ?? (b.k !== 'f' ? rf : b.r === 'g' ? '#5f8472' : b.r === 'r' || b.r === 'n' ? '#8a5f50' : '#77786f'), fronts, { par: b.f > 6 ? 1.1 : .8 }); b.apartmentSeed=sd; this.aptExtras(c, b, r, y, H, top, sd); }
    else if (t === 4) { const ar = b.n === '태백문화예술회관' && area > 1500; if (ar) { H = 11.4; b.h = b.hb = H; b.g0 = b.fh = H / 3; } const CV = ar || b.s === 'fire' ? null : civic(b, r, area); b.cv = CV && CV[2]; b.sdo = ar ? .977 : CV ? CV[0] : seed; const tint = ar ? '#c3beb1' : b.s === 'fire' ? '#c9c4b8' : CV ? CV[1] : pick(r, COL.pub); if (b.u && b.k === 'f' && !ar) top = setBack(4, b.sdo, tint, .6, fronts); else top = this.shell(c, b, y, H, 4, b.sdo, tint, ar ? '#6f716e' : rf, fronts, ar ? { par: 1.3 } : {}); if (ar) { b.top = top; b.sd = b.sdo; b.frs = fronts; return; } if (b.k === 'f' && !b.tf) this.roofStuff(b, r, top, area, c); if (!b.campus && b.n && b.i!==135 && b.i!==133 && b.i!==228 && !b.familyCentre && b.s !== 'fire' && b.cv !== 'post' && b.cv !== 'police' && this.atlas.idx.has(b.n)) { const w = Math.min(9, fl_ * .7), h = w / this.atlas.ar; if (w > 1.6) this.sign(c, this.atlas.h(b.n), mids[best][0], y + (b.f > 1 ? (b.g0>3 ? Math.max(b.g0,3.5+h*.5) : b.g0) : Math.min(b.g0 - h * .5, 3.6)), mids[best][1], w, h, FN[0], FN[1], .08); } if (!b.campus && !b.familyCentre && b.i!==135 && b.s !== 'fire' && area > 90 && b.g0 > 3) this.porch(c, mids[best], y, FN, Math.min(6, fl_ * .4)); }
    else if (t === 5) { const mart = b.s === 'mart', pump = b.s === 'gas0'; if (mart || pump) this.ag = b.ag = .06; top = this.shell(c, b, y, H, pump ? 4 : 5, pump ? .56 : seed, pump ? '#d9dcda' : mart ? '#e4e6e1' : pick(r, COL.ware), b.k === 'f' ? '#80827c' : mart ? '#8f9a98' : rf, fronts, { par: .5 }); if (b.i === 16 || b.i === 83) { /* flush shopfront below */ } else if (mart) { // glazed shop front standing before the hall, one long fascia
        const w = Math.min(26, fl_ - 1.6), u0 = (fl_ - w) / 2, E = this.ext(P, best, u0, u0 + w, -.05, 1.5), h = 4.1; this.prism(c, E, b.lo, y, h, 2, .08, 1, '#eceeea', '#9aa39f', [1 + ROOM.mart, 1 + ROOM.mart, 1 + ROOM.mart, 0], { par: .9 }); const m = [mids[best][0] + FN[0] * 1.5, mids[best][1] + FN[1] * 1.5], uv = this.atlas.h(b.n), px = 14 / this.atlas.wd, py = 14 / this.atlas.hd, tw = Math.min(9, w * .5); this.sign(c, [uv[0] + px, uv[1] + py, uv[0] + px + .0004, uv[3] - py], m[0], y + h + .06, m[1], w - .1, 1.5, FN[0], FN[1], .12); this.sign(c, [uv[0] + px, uv[1] + py, uv[2] - px, uv[3] - py], m[0] + FN[0] * .125, y + h + .06, m[1] + FN[1] * .125, tw, tw / this.atlas.ar, FN[0], FN[1], .004); }
      else if (b.n && !b.sh) { const w = Math.min(10, fl_ * .72), h = w / this.atlas.ar; if (w > 2) this.sign(c, this.atlas.h(b.n), mids[best][0], y + Math.min(H - h * .5 - .15, 5.4), mids[best][1], w, h, FN[0], FN[1], .12); } }
    else { b.custom2 = 1; if (b.s === 'cityhall') { b.sdo = .993; top = this.prism(c, P, b.lo, y, H, 4, b.sdo, b.f, '#a56d4b', '#4f7a63', fronts, { par: 1.5, parCol: '#b9ada0' }); this.roofStuff(b, r, top, area, c); } else { const nw = b.Y > 2003; b.sdo = nw ? .74 : .9; b.pt = b.k === 'f' ? 0 : .8; top = this.shell(c, b, y, H, 1, b.sdo, nw ? '#cfc6b6' : '#8d4a35', b.k === 'f' ? '#77786f' : '#4a4d52', fronts, { par: .9 }); if (b.k === 'f') this.roofStuff(b, r, top, area, c); const pale = b.i===109 ? '#e2e1e0' : nw ? '#ddd6c9' : '#c9b8a4', E = this.ext(P, best, fl_ / 2 - 2.1, fl_ / 2 + 2.1, -.05, 1.7); b.tw = 0;
        if (fl_ > 6 && this.roomFor(b, E, .25)) { const th = Math.max(H + 1.8, 8.5); this.prism(c, E, b.lo, y, th, 20, .4, 1, pale, '#6f716e', null, { par: .5 }); const g = c.f, yw = Math.atan2(FN[0], FN[1]), q = o => [mids[best][0] + FN[0] * o, mids[best][1] + FN[1] * o], D = col('#4a3426'), d = q(1.72); g.cur.color = [D.r, D.g, D.b]; g.cur.aS = [20, .3, 1, 0]; g.cur.aU = [0, 0, 1, 1]; for (const e of [-.52, .52]) g.box(d[0] + FN[1] * e, y + 1.2, d[1] - FN[0] * e, .49, 1.2, .05, yw); const gl = col('#1d3540'), gy0 = y + b.g0 + .85, gy1 = y + th - .9; g.cur.color = [gl.r, gl.g, gl.b]; if (gy1 - gy0 > 1) g.box(d[0], (gy0 + gy1) / 2, d[1], .62, (gy1 - gy0) / 2, .03, yw); const fr = col('#efeae0'); g.cur.color = [fr.r, fr.g, fr.b]; if (gy1 - gy0 > 1) { for (let h = gy0; h <= gy1 + .01; h += (gy1 - gy0) / Math.max(1, Math.round((gy1 - gy0) / 1.2))) g.box(d[0], h, d[1], .68, .035, .06, yw); for (const e of [-.66, 0, .66]) g.box(d[0] + FN[1] * e, (gy0 + gy1) / 2, d[1] - FN[0] * e, .035, (gy1 - gy0) / 2, .06, yw); } g.box(d[0], y + 2.52, d[1], 1.2, .12, .09, yw); for (const e of [-1.1, 1.1]) g.box(d[0] + FN[1] * e, y + 1.25, d[1] - FN[0] * e, .09, 1.25, .09, yw); const o = q(-.2); b.tw = [o[0], y + th + .3, o[1]]; const s = q(1.7); if (this.atlas.idx.has(b.n)) this.sign(c, this.atlas.h(b.n), s[0], y + b.g0 + .1, s[1], 3.9, 3.9 / this.atlas.ar, FN[0], FN[1], .10); this.porch(c, [s[0], s[1], fl_], y, FN, 3.4, 1); }
        else { const w = Math.min(7, fl_ * .7); if (w > 2 && this.atlas.idx.has(b.n)) this.sign(c, this.atlas.h(b.n), mids[best][0], y + b.g0, mids[best][1], w, w / this.atlas.ar, FN[0], FN[1], .1); } } }
    dressPlace(c, b, this.signs);
    // 영플라자 has two pavements at different heights. Short runs at
    // individual doors leave a clear path between the entries and the bus stop.
    if (b.i === 66) for (const e of b.ten) {
      if (e.i !== 18 || e.rep) continue;
      const { x,z,nx,nz }=e.door;
      const drop=y-heightAt(x+.78*nx,z+.78*nz);
      if (drop>.32 && roadD(x,z)>1.6+2*drop)
        this.porch(c,[x,z],y,[nx,nz],2.05,1);
    }
    // a doorstep, or a whole flight, wherever the ground falls away from the threshold
    if (b.door && !b.hasPorch && !b.familyCentre && (t < 4 || b.y - heightAt(b.door[0], b.door[1]) > .55) && fl_ > 1.4 && b.s !== 'shed') { const g = heightAt(b.door[0], b.door[1]); if (y - g > .42 && y - g < 7) this.porch(c, entry, y, FN, Math.min(fl_ - .2, t === 3 ? 2.6 : t === 2 ? 2.8 : 1.5), 1); }
    // 연지로 6 slopes away at the lower end of the frontage. A central
    // doorstep would miss the shop by several metres.
    if (b.i === 181 || b.i === 282) for (const e of b.ten || []) {
      if (e.rep || e.i !== best) continue;
      const { x, z, nx, nz } = e.door;
      const drop = y - heightAt(x + nx * .78, z + nz * .78);
      if (drop > .42 && roadD(x, z) > 1.5 + 2 * drop) this.porch(c, [x, z], y, [nx, nz], 1.7, 1, true);
    }
    if (!b.familyCentre && t !== 2 && b.i !== 83) this.wallSigns(b, mids, best, y, H, FN, fl_);
    b.top = top; b.sd = b.sdo ?? seed; b.frs = fronts; b.st = t === 0 && b.s === 'shed' ? 9 : t;
  }
  /** multi-storey car park: open decks behind low walls */
  deck(c, b, y, H) { const f = b.f, fh = H / f, P = b.p, n = P.length, g = c.f; for (let k = 0; k <= f; k++) this.prism(c, P, k ? y + k * fh - .3 + 2.2 : b.lo, y + (k ? k * fh - .3 : 0), k ? .3 : .02, 4, .97, 1, '#b9b6ad', '#6f716e', null, { par: k < f || f === k ? 1.05 : .1 }); const C = col('#a9a69d'); g.cur.color = [C.r, C.g, C.b]; g.cur.aS = [20, .4, 1, 0]; g.cur.aU = [0, 0, 1, 1]; for (let i = 0; i < n; i++) { const a = P[i], q = P[(i + 1) % n], L = Math.hypot(q[0] - a[0], q[1] - a[1]), m = Math.max(1, Math.round(L / 6)), N = [-(q[1] - a[1]) / L, (q[0] - a[0]) / L]; for (let e = 0; e < m; e++) { const u = e / m; g.box(a[0] + (q[0] - a[0]) * u - N[0] * .35, y + H / 2, a[1] + (q[1] - a[1]) * u - N[1] * .35, .24, H / 2, .24, Math.atan2(N[0], N[1]), 15); } } this.prism(c, this.inset(P, 5), y - .5, y, H - .3, 4, .97, f, '#4d4f4e', '#6f716e', null, { par: 0, open: 1 }); return y + H; }
  inset(P, d) { const n = P.length, cx = P.reduce((s, p) => s + p[0], 0) / n, cz = P.reduce((s, p) => s + p[1], 0) / n; return P.map(p => { const l = Math.hypot(p[0] - cx, p[1] - cz) || 1, k = Math.max(.2, 1 - d / l); return [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]; }); }
  /** an open canopy on posts, for the culture-square stage and the shelters */
  stage(c, b, y, H) { const P = b.p, n = P.length, g = c.f; this.prism(c, P, y + H - .5 + 2.2, y + H - .5, .5, 4, .97, 1, '#e4e6e4', '#c9cccb', null, { par: .12 }); const Q = this.inset(P, .8); if (polyArea(Q, 1) > 0) Q.reverse(); const C = col('#c4c9ca'); g.cur.color = [C.r, C.g, C.b]; g.cur.aS = [20, .4, 1, 0]; g.cur.aU = [0, 0, 1, 1]; for (const p of Q) { g.box(p[0], y + H / 2 - .4, p[1], .14, H / 2, .14, .3, 15); W.addSolid(p[0], p[1], .2, H, 'post'); } for (const a of W.bg.values()) { const i = a.indexOf(b); if (i >= 0) a.splice(i, 1); } b.h = H; b.custom = 1; }
  /** which tenant trades behind which bay: the register's ground-floor shops shared out along the street walls, the rest shuttered */
  plan(b, seed, fl, mids, fronts, best, P) { const n = P.length, OWN = { hotel: 'inn', bank: 'bank', sauna: 'bath', hospital: 'clinic', mart: 'mart', hall: 'hall', gym: 'gym', pc: 'game', church: 'hall', gas: 'gas' }; let L = (b.sh || []).map(q => ({ n: q[0], b: q[1], tag: q[2], g: q[3], k: q[4] === 4 ? 3 : q[4], fl: q[5] }));
    const og = OWN[b.s]; if (og && b.n && !L.some(q => q.n === b.n || b.n.includes(q.n) || q.n.includes(b.n)) && !(b.s === 'hospital' && L.some(q => q.g === 'clinic' || q.g === 'med'))) L.unshift({ n: b.n, b: '', tag: '', g: /약국/.test(b.n) ? 'med' : og, k: { inn: 3, bank: 3, bath: 3, clinic: 2, mart: 7, hall: 3, gym: 3, game: 3, gas: 0 }[og], fl: 1, own: 1 });
    b.sf = seed; for (const q of L) q.rm = roomOf(q); b.tn = L; b.ten = []; b.tx = []; const G1 = L.filter(q => q.fl === 1), r = rng(b.i * 4391 + 7), bw = seed > .585 && seed < .655 && fl > 2.5 ? 1.62 : 2.7 * (.86 + .42 * h11(f32(f32(seed) * 51))), mk = G1[0] ? G1[0].rm : ROOM.empty;
    const E = fronts.map((f, i) => i).filter(i => fronts[i] && mids[i][2] >= 2.2 && !this.faceBlocked(b, mids[i], P[i], P[(i + 1) % n], mids[i][2])).sort((x, y) => (y === best) - (x === best) || Math.min(roadD(mids[x][0], mids[x][1], null, true), 20) - Math.min(roadD(mids[y][0], mids[y][1], null, true), 20)); if (!E.length || G1.length > E.reduce((s, i) => s + Math.max(1, Math.floor(mids[i][2] / 2.35)), 0)) for (const i of fronts.map((f, i) => i).sort((x, y) => (y === best) - (x === best) || mids[y][2] - mids[x][2])) if (fronts[i] && mids[i][2] >= 1.8 && !E.includes(i)) E.push(i); const F2 = fronts.map(f => f ? 1 + mk : 0), left = G1.slice(); let prev = null;
    const survey = elevations.get(b.i);
    if (survey) {
      b.streetDetail = true;
      E.length = 0;
      E.push(...Object.keys(survey.faces).map(Number));
      F2.fill(0);
    }
    E.forEach((i, ei) => { if (this.tenN > 4094) return; const Ln = mids[i][2];
      // Fit the registered ground-floor businesses on their address street.
      const units = survey?.faces[i];
      const layout = shopLayouts.get(b.i);
      const slots = i === layout?.[0] ? layout : null;
      const required = i === best && b.i === 369 ? Math.min(G1.length, Math.floor(Ln / 1.9)) : 1;
      const nb = units?.reduce((sum,u) => sum + u[1], 0) ?? slots?.[1] ?? Math.min(32, Math.max(required, Math.floor(Ln / bw + .15))), w1 = Ln / nb, cap = slots?.[3] ?? Math.max(1, Math.min(nb, 32, Math.floor(Ln / 1.9))), row = this.tenN++, A = this.tenA, _r = (b.rows = b.rows || []).push([i, row, nb, w1]), set = (c, rm, tk, u, n) => { if (c < 32) { const q = (row * 33 + c) * 4; A[q] = rm + 1; A[q + 1] = Math.round(tk * 255); A[q + 2] = u; A[q + 3] = n; } }; A[(row * 33 + 32) * 4] = nb; // last texel holds the number of bays
      F2[i] = 100 + row; for (let c = 0; c < nb; c++) set(c, ROOM.empty, .02, 0, 1);
      const put = (t, c0, c1, rep, doorBay) => { const tk = t.tk ?? (t.tk = /^(bar|conv|food|cafe|song|game|inn|mart|gas)$/.test(t.g) ? .55 + r() * .4 : .16 + r() * .34); for (let c = c0; c < c1; c++) set(c, t.rm, tk, c - c0, c1 - c0); 
        const s = -Ln / 2 + (c0 + c1) / 2 * w1;
        const a = P[i], q = P[(i + 1) % n], nx = (a[1] - q[1]) / Ln, nz = (q[0] - a[0]) / Ln;
        const door = shopDoor(seed, c0, c1 - c0, w1);
        if (doorBay !== undefined) {
          door.bay = doorBay;
          door.code = 127;
          door.offset = (doorBay + .5 - (c1 - c0) / 2) * w1;
        }
        const place = offset => Object.assign(door, {
          offset, nx, nz, x: mids[i][0] + nz * (s + offset), z: mids[i][1] - nx * (s + offset)
        });
        place(door.offset);
        // Only change a bay if the existing doorway collides with a footprint.
        // Keep the tenant on the same façade and within its assigned span.
        const clear = (offset, d) => {
          const x = door.x + nx * d + nz * offset, z = door.z + nz * d - nx * offset;
          return W.cellOf(W.bg, x, z).every(o => polyD(o.p, x, z) >= .34);
        };
        if (!rep && !clear(0, .78)) {
          for (let bay = 0; bay < c1 - c0; bay++) {
            const shift = (bay - door.bay) * w1;
            if (![.5, .78, 1.1, 1.4].every(d => clear(shift, d))) continue;
            place(door.offset + shift);
            door.bay = bay;
            break;
          }
        }
        b.ten.push({ t, i, c0, c1, s, w: (c1 - c0) * w1, main: ei === 0, rep, L: Ln, door });
      };
      if (units) {
        let first = 0;
        for (const [name, count, bay] of units) {
          const index = left.findIndex(t => t.n === name);
          if (index >= 0) put(left.splice(index, 1)[0], first, first + count, 0, bay);
          first += count;
        }
        return;
      }
      if (!left.length && arcD(mids[i][0], mids[i][1]) < 1.2) { if (G1.length) { const k = Math.min(cap, G1.length), m = nb / k; for (let q = 0; q < k; q++) put(G1[q], Math.round(q * m), Math.round((q + 1) * m), b.i === 2277 ? 1 : 0); } else { const hs = hash2(b.i, i + 7); for (let c = 0; c < nb; ) { const n = Math.min(nb - c, 1 + (hash2(b.i, c + 3) * 2 | 0)), open = hash2(b.i * 3, c) < .62, rm = [ROOM.cloth, ROOM.hanbok, ROOM.shoe, ROOM.variety, ROOM.snack, ROOM.herb][(hs * 6 + c * .37) % 6 | 0]; for (let q = 0; q < n; q++) set(c + q, open ? rm : ROOM.variety, open ? .5 + .4 * hs : .02, q, n); if (open) (b.lanes = b.lanes || []).push({ i, s: -Ln / 2 + (c + n / 2) * w1, w: n * w1, L: Ln, rm }); c += n; } } return; } if (!left.length) { const mj = roadD(mids[i][0], mids[i][1], null, true) < 6.5; if (prev && (mj || r() < .45)) put(prev, 0, Math.max(1, Math.min(nb, Math.round(6 / w1))), 1); return; }
      const k = Math.min(cap, left.length), T = left.splice(0, k), wide = /^(mart|inn|bath|hall|gym|auto|bank|gas)$/, mx = Math.max(1, Math.round(8.4 / w1)); const usable = slots?.[3] ?? nb, base = Math.floor(usable / k), ex = usable - base * k; let c = slots?.[2] ?? 0; T.forEach((t, q) => { let m = base + (q < ex ? 1 : 0), u = wide.test(t.g) && k < 3 ? m : Math.min(m, mx); put(t, c, c + u); c += m; }); prev = T[0]; });
    // uTen.b holds either the single-bay door offset or a bay index
    // with its high bit set on the door. Encode after assigning all tenants.
    for (const [i, row, nb, w] of b.rows || []) {
      const L = mids[i][2], N = [-(P[(i + 1) % n][1] - P[i][1]) / L, (P[(i + 1) % n][0] - P[i][0]) / L];
      const A = this.tenA;
      for (let c = 0; c < Math.min(nb, 32); ) {
        const q = (row * 33 + c) * 4, u = A[q + 3] || 1, s = -L / 2 + (c + u / 2) * w;
        const door = b.ten.find(e => e.i === i && e.c0 === c)?.door || shopDoor(seed, c, u, w);
        const { bay, code } = door;
        if (u === 1) A[q + 2] = code;
        else if (c + bay < 32) A[q + 4 * bay + 2] |= 128;
        this.props.fronts.unit(b, mids[i][0] + N[1] * s, mids[i][1] - N[0] * s, N, b.y, seed, c, u, w, A[q] - 1, A[q + 1] / 255, door);
        c += u;
      }
    }
    b.tx = left; return F2; }
  /** boards over the shops, strips for the floors above, names on the glass and a ladder of projecting signs at the corner */
  shopFace(c, b, r, mids, fronts, best, y, H) { const P = b.p, n = P.length, S = this.signs, tf = b.tf || b.f, flat = b.k === 'f', sy = Math.min(3.28, b.g0 - (flat && tf === 1 ? .1 : .52)), hs = Math.min(1, Math.max(.6, (sy - 2.1) / 1.1)), G1 = b.tn.filter(q => q.fl === 1), up = b.tn.filter(q => q.fl > 1), neon = b.s === 'hotel';
    const fr_ = i => { const p = P[i], q = P[(i + 1) % n], L = mids[i][2], N = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L], T = [N[1], -N[0]]; return { L, N, T, at: (s, o = 0) => [mids[i][0] + T[0] * s + N[0] * o, mids[i][1] + T[1] * s + N[1] * o] }; };
    const put = (k, t, F, s, h, w, hh, d, nk = 1, o = 0) => { const m = F.at(s, o); S.add(k, t, m[0], y + h, m[1], F.N[0], F.N[1], w, hh, d, nk); };
    for (const e of b.ten) { const F = fr_(e.i), t = e.t, nk = .5 + (t.tk ?? .5) * .5, big = t.own && t.g === 'mart' && e.w > 11, lone = G1.length === 1 && e.main; if (/다이소/.test(t.n)) { t.p = ['#b51f28', '#ffffff', '#ffffff']; t.mk = 1; } if (b.i===282) continue; if(b.i===1823 && t.n==='푸른약국') t.p=['#efcc59','#254434','#155938']; if(b.i===1730 && t.n==='국민은행') t.p=['#37383a','#ffbb12','#f7f5e9']; if(b.i===225)t.p=['#1b355b','#ffffff','#ffffff']; if(b.i===959)t.p=['#30373b','#ffffff','#ffffff']; const hh = big ? Math.min(1.25, b.g0 - 2.9) : Math.min((.74 + r() * .24) * hs * (neon ? .95 : 1), e.w * .42), w = big ? Math.min(e.w - .1, 24) : Math.min(e.w - .10, t.g === 'inn' || lone ? 9.5 : 8.6) * (e.rep ? .8 : 1); put('board', t, F, e.s, big ? 2.86 + hh / 2 : sy + (r() - .5) * .08, w, hh, .14 + r() * .12, nk); if (e.rep) continue;
      if (big && tf > 1) for (let k = 0, m = Math.floor(e.w / 7); k < m; k++) put('paper', { s: ['생활용품', '주방 · 수납', '문구 · 완구', '화장품 · 욕실'][k % 4], bg: ['#b51f28', '#f4f1ea', '#2f3a44'][k % 3], c: k % 3 === 1 ? '#b51f28' : '#ffffff' }, F, e.s - e.w / 2 + (k + .5) * e.w / m, b.g0 + b.fh * .5, 2.6, .8, .03, .9);
      const w1 = e.w / Math.max(1, e.c1 - e.c0), nb = Math.max(1, e.c1 - e.c0), bay = k => e.s - e.w / 2 + (clamp(k, 0, nb - 1) + .5) * w1, snap = u => bay(Math.floor((u + .5) * nb)), open = t.rm === ROOM.veg || t.rm === ROOM.fish || t.rm === ROOM.garage; if (!big && !(arcD(...F.at(e.s)) < 1.2) && r() < (/^(food|fruit|fish|mart|rice|meat)$/.test(t.g) ? .46 : t.g === 'cafe' ? .38 : .16)) this.awning(c, b, e.i, y, r, e.s, e.w * .47, sy - .5 * hs);
      // a round sign on an arm, for the ground floor alone
      if (tf === 1 && !big && r() < .55 && e.w > 1.9) { const sd = r() < .5 ? -1 : 1, m = F.at(e.s + sd * (e.w / 2 - .2)), rd = /^(cafe|bar|beauty|clinic|med)$/.test(t.g) || r() < .3, z = rd ? .62 : .5; S.add(rd ? 'disc' : 'blade', t, m[0], y + Math.max(2.45, sy - (rd ? .1 : .25)), m[1], F.N[0], F.N[1], z, rd ? z : .95, .14, nk, 1); }
      // an air sign on the pavement, lit from inside after dark
      if (/^(bar|food|song|game|cafe|beauty|mart|goods)$/.test(t.g) && r() < (t.g === 'bar' || t.g === 'song' ? .34 : .09) && t.n.length < 10) { const s = e.s + (r() < .5 ? -1 : 1) * Math.max(0, e.w / 2 - .5), m = F.at(s, 1.0 + r() * .35), h0 = heightAt(m[0], m[1]); if (!b.ten.some(unit => !unit.rep && unit.i === e.i && Math.abs(unit.s + unit.door.offset - s) < .95) && roadD(m[0], m[1]) > .75 && arcD(m[0], m[1]) > 1 && Math.abs(h0 - y) < .4 && !this.faceBlocked(b, [m[0], m[1]], [0, 0], [0, 0], 1)) { const g0 = h0 + (roadD(m[0], m[1], null, true) < 2.6 ? .14 : 0); S.add('air', t, m[0], g0 + 1.22, m[1], F.N[0], F.N[1], .52, 2.05, .1, nk); W.addSolid(m[0], m[1], .30, 2.2, 'sign'); } }
      if (open) continue; const film = /^(meat|food|mart|goods|cloth|beauty|med|office|edu|gym|bar|song|game)$/.test(t.g) && r() < (t.g === 'meat' || t.g === 'edu' || t.g === 'office' ? .62 : .30) && w1 > 1.6 && nb > 1, dw = e.door.bay;
      if (film) { const k = (dw + 1 + (r() * (nb - 1) | 0)) % nb, low = r() < .6; put('film', t, F, bay(k), low ? .92 : 2.0, w1 - .16, low ? .78 : .58, .036, nk); }
      if (t.tag && r() < .55) { const q = t.tag.split(' · '), gw = Math.min(e.w * .42, 1.9); put('glass', { n: t.n, s: q[r() * q.length | 0] }, F, snap(-.2), 1.62 + r() * .24, Math.min(gw, w1 * .8), .36, .040, nk); } if (r() < .5) put('glass', { n: t.n, s: ['영업중', '어서 오세요', '카드 됩니다', '주차 가능', 'OPEN'][r() * 5 | 0] }, F, snap(.27), 1.42, Math.min(.85, w1 * .7), .20, .042, nk); if (r() < .34) put('glass', { n: t.n, s: '영업시간\n' + [['오전 9시', '오후 8시'], ['오전 10시', '오후 9시'], ['오전 11시', '밤 10시'], ['오후 5시', '새벽 2시']][t.g === 'bar' || t.g === 'song' ? 3 : r() * 3 | 0].join(' - '), c: '#f4f1e6', f: 'noto' }, F, snap(.05), 1.16, Math.min(.52, w1 * .5), .22, .042, nk); if (r() < .3) put('paper', { s: t.g === 'food' || t.g === 'bar' ? '식사\n됩니다' : t.g === 'edu' ? '원생\n모집' : t.g === 'cafe' ? '포장\n할인' : '영업\n안내', c: ['#b3201a', '#1c4fa0', '#1d1d1f'][r() * 3 | 0], bg: ['#f7f4ea', '#f2d648', '#ffffff'][r() * 3 | 0] }, F, snap(.10) + w1 * .24, 1.50, .34, .46, .044, nk); }
    if (!b.ten.length && !b.tn.length) return;
    const M = fr_(b.ten.length ? b.ten[0].i : best);
    if (panelled(b,b.front)) return;
    // shops the frontage has no room for get a second, thinner row over the first
    if (b.tx.length && tf > 1) { const nx_ = b.tx.length, k = Math.min(nx_, Math.max(1, Math.floor(M.L / 2.0))); for (let q = 0; q < k; q++) { const w = M.L / k; put('board', b.tx[q], M, -M.L / 2 + (q + .5) * w, sy + .5 * hs + .36, Math.min(w - .16, 4.4), .52, .10, .9); } }
    if (neon && tf > 1) { const t = b.tn.find(q => q.g === 'inn') || G1[0]; if (t) { const tw = Math.min(M.L * .72, 9.5); put('board', t, M, 0, b.hb - (flat ? -.16 : .75), tw, Math.min(tw / 6.2, 1.5), .16, 1); if (tf > 2) for (const e of [-1, 1]) { const h0 = b.g0 + .35, h1 = b.hb + .1; put('paper', { s: '', bg: ['#e8508a', '#4a9fe0', '#e8b84a'][b.i % 3] }, M, e * (M.L / 2 - .16), (h0 + h1) / 2, .13, h1 - h0, .09, 1); } } }
    for (let f = 2; f <= tf; f++) { const U = up.filter(q => q.fl === f || f === tf && q.fl > tf); if (!U.length) continue; const k = Math.min(U.length, Math.max(1, Math.floor(M.L / 2.3))), w = M.L / k, h0 = b.g0 + (f - 2) * b.fh; for (let q = 0; q < k; q++) { const t = U[q], s = -M.L / 2 + (q + .5) * w, bw = Math.min(w - .3, 2.6 + t.n.length * .34, 6.2); t.tk = .55 + r() * .4; put('board', t, M, s + (k === 1 ? (r() - .5) * (w - bw) * .6 : 0), h0 + b.fh * .888, bw, .50 + r() * .12, .08, .92); }
      for (let q = k; q < Math.min(U.length, k * 2); q++) { const t = U[q]; t.tk = .8; put('board', t, M, -M.L / 2 + (q - k + .5) * w, h0 + .40, Math.min(w - .3, 3.6), .44, .07, .9); } }
    // the ladder of projecting signs
    if (tf > 1) { const Q = [...up].reverse().concat(b.tx, G1.length > 1 || r() < .6 ? G1 : []), room = b.hb - b.g0 - .25, one = Q.length === 1, h1 = neon ? clamp((tf - 1) * b.fh * .72, 2.4, 7.2) : one ? Math.min(2.2, room - .1) : Q.length < 4 && room > 4.4 ? 1.35 : .94, m = Math.min(neon ? 1 : Q.length, Math.floor(room / (h1 + .07))), sd = b.i & 1 ? 1 : -1, bw = neon ? h1 * .28 : one ? h1 * .42 : .86; for (let k = 0; k < m; k++) { const t = neon ? b.tn.find(q => q.g === 'inn') || Q[k] : Q[k], e = M.at(sd * (M.L / 2 - .28)); if (h1 > .5) S.add('blade', t, e[0], y + b.g0 + .28 + (m - 1 - k) * (h1 + .07) + h1 / 2, e[1], M.N[0], M.N[1], bw, h1, .17, .96, 1); } }
    // whoever still has no board goes on the plate directory beside the stair door
    b.tn.filter(q => !q.vis).slice(0, 6).forEach((t, q) => put('board', t, M, (b.i & 1 ? -1 : 1) * Math.max(0, M.L / 2 - .72), 2.12 - q * .31, Math.min(1.16, M.L - .2), .28, .05, .7)); }
  /** tenants of a hall, a flat or a public block: plain boards by the door */
  wallSigns(b, mids, best, y, H, FN, fl_) { const L = (b.sh || []).map(q => ({ n: q[0], b: q[1], tag: q[2], g: q[3], k: q[4], fl: q[5] })); if (!L.length) return; const S = this.signs, T = [FN[1], -FN[0]], m = mids[best], at = s => [m[0] + T[0] * s, m[1] + T[1] * s]; b.tn = L; if (b.t === 5) { const k = Math.min(L.length, Math.max(1, Math.floor(fl_ / 3.2))), w = Math.min(fl_ / k, 11); for (let q = 0; q < k; q++) { const bw = Math.min(w - .3, 8.5), hh = Math.min(1.1, bw * .24), p = at((q - (k - 1) / 2) * w); S.add('board', L[q], p[0], y + Math.min(H - hh * .5 - .15, 5.2), p[1], FN[0], FN[1], bw, hh, .14, .8); } return; }
    if (L.length > 4 || b.t === 3 && L.length > 1) { const k = Math.max(1, Math.floor(fl_ / 2.7)), G = L.slice(0, k * 3); G.forEach((t, q) => { const m1 = Math.min(k, G.length - (q / k | 0) * k), w = fl_ / m1, p = at(((q % k) - (m1 - 1) / 2) * w); S.add('board', t, p[0], y + 2.72 + (q / k | 0) * .62, p[1], FN[0], FN[1], Math.min(w - .2, 4), .54, .10, .9); }); return; }
    L.slice(0, 4).forEach((t, q) => { const s = (q % 2 ? 1 : -1) * (1.35 + (q >> 1) * 1.7), p = at(clamp(s, -fl_ / 2 + .7, fl_ / 2 - .7)); S.add('board', t, p[0], y + 2.25 + (q > 1 ? .5 : 0), p[1], FN[0], FN[1], Math.min(1.5, fl_ * .42), .42, .06, .8); }); }
  /** glazed-in balconies at the front: what turns a box into a Korean walk-up */
  annex(b, c, r, seed, tint, rf, y, mids, best) { const P = b.p, f = b.tf || b.f, fh = b.fh; if (f < 2 || r() > (b.Y > 2004 ? .25 : .58)) return; const L = mids[best][2], k = L > 11 ? 2 : 1; for (let q = 0; q < k; q++) { const w = Math.min(3.6, L / k - 1.1); if (w < 2.2) continue; const u = (q + .5) * L / k - w / 2 + (k === 1 ? (r() < .5 ? -1 : 1) * Math.max(0, L / 2 - w / 2 - .5) * .9 : 0), E = this.ext(P, best, u, u + w, -.05, .95), d = (E[0][0] + E[1][0]) / 2, e = (E[0][1] + E[1][1]) / 2; if ((b.g ?? 9) < 1.05 || roadRoom(d - b.fn[0]*.95, e - b.fn[1]*.95, ...b.fn, w/2 + .1, 1.04) < 1.04) continue; let bad = false; for (const q2 of W.cellOf(W.bg, d, e)) if (q2 !== b && polyD(q2.p, d, e) < .3) bad = true; if (bad) continue; { const g = c.f, C = col('#a9a59b'), yw = Math.atan2(b.fn[0], b.fn[1]); g.cur.color = [C.r, C.g, C.b]; g.cur.aS = [20, seed, 1, 0]; g.cur.aU = [0, 0, 1, 1]; g.box((E[0][0] + E[2][0]) / 2, y + b.g0 - .05, (E[0][1] + E[2][1]) / 2, w / 2 + .04, .08, .54, yw); } const br = seed < .32 || seed > .89; this.prism(c, E, y + b.g0 + 2.21, y + b.g0, (f - 1) * fh - .15, 1, br ? .7 : seed, f - 1, br ? '#c4c0b6' : tint, rf, [-1, -1, -1, -1], { par: .12 }); } }
  /** is this wall covered by a neighbour? then nobody hangs a sign on it */
  faceBlocked(b, m, a, q, L) { const x = m[0] - (q[1] - a[1]) / L * .5, z = m[1] + (q[0] - a[0]) / L * .5; for (const o of W.cellOf(W.bg, x, z)) if (o !== b && polyD(o.p, x, z) < .05) return true; return false; }
  // Roof arrays visible on the classroom wings in Kakao skyview. Leave
  // a central service gap and keep all frame corners inside the parapet.
  schoolRoof(b,top,g) {
    const row={
      42:[264.1,-137.4, .978, 28],
      70:[260.1,-207.6,-.544, 21],
      44:[-61.4,-1646.6,.272, 32],
      52:[-35.1,-1730.5,.326, 26],
        6365:[37,83,-.074,9]
    }[b.i];
    if (!row || (b.s!=='school' && !b.familyCentre)) return false;
    const [x,z,a,n]=row, C=Math.cos(a),S=Math.sin(a);
    const pos=(u,v,h)=>[x+C*u-S*v,top+h,z+S*u+C*v];
    g.cur.aS=[24,.23,1,1];
    g.cur.aU=[0,0,1,1];
    const shade=hex=>{ const c=col(hex); g.cur.color=[c.r,c.g,c.b]; };
    for(let j=-1;j<=1;j++)for(let k=-n;k<n;k++){
      const u=(k+.5)*1.08+Math.sign(k+.5)*1.55, v=j*2.05;
      const at=(s,t,h=0)=>pos(u+s,v+t,.72-t*.19+h);
      const corners=[at(-.53,.94),at(.53,.94),at(.53,-.94),at(-.53,-.94)];
      if(corners.some(p=>polyD(b.p,p[0],p[2])>-.8)) continue;
      shade('#8c969c');
      g.box(...pos(u,v-.78,.42),.034,.44,.034,-a);
      g.box(...pos(u,v+.78,.28),.034,.29,.034,-a);
      g.quad(...corners);
      shade((k+j)%3 ? '#213c53' : '#294761');
      g.quad(at(-.508,.912,.023),at(.508,.912,.023),at(.508,-.912,.023),at(-.508,-.912,.023));
    }
    return true;
  }
  roofStuff(b, r, top, area, c) { if ((c && this.schoolRoof(b,top,c.f)) || area < 45) return; const P = b.p, inn = () => { for (let k = 0; k < 14; k++) { const a = lerp(b.bb[0], b.bb[2], r()), d = lerp(b.bb[1], b.bb[3], r()); if (polyD(P, a, d) < -1.5) return [a, d]; } return null; }; const yaw = Math.atan2(-(P[1][1] - P[0][1]), P[1][0] - P[0][0]); let q;
    if (c && (q = inn()) && area > 75 && r() < .75) { const s = 1.5 + r() * .8, cs = Math.cos(-yaw), sn = Math.sin(-yaw), R = [[-s, -1.4], [s, -1.4], [s, 1.4], [-s, 1.4]].map(([x, z]) => [q[0] + x * cs - z * sn, q[1] + x * sn + z * cs]); if (R.every(p => polyD(P, ...p) < -.3)) { if (polyArea(R, 1) > 0) R.reverse(); this.prism(c, R, top + 2.2, top, 2.5, 0, .2, 1, '#cfc8ba', '#4a7d62', [1, 0, 0, 0], { par: .15 }); if (r() < .5) this.props.tank.add(q[0], top + 2.65, q[1], r() * 6, .9, .9, .9, col(r() < .4 ? '#b3994f' : '#47698a')); q = null; } }
    if (r() < .36 && (q = inn())) this.props.tank.add(q[0], top + .02, q[1], r() * 6, .8 + r() * .5, .8 + r() * .5, .8 + r() * .5, col(r() < .32 ? '#b3994f' : r() < .6 ? '#47698a' : '#b9bcb8')); for (let k = 0; k < 3; k++) if (r() < .5 && (q = inn())) this.props.ac.add(q[0], top + .02, q[1], yaw + (r() < .5 ? 0 : Math.PI / 2)); if (r() < .6 && (q = inn())) this.props.vent.add(q[0], top, q[1], r() * 6); }
  wallAC(b, r, P, y, g0, fh, fl, pr) { const n = P.length; for (let i = 0; i < n; i++) { const a = P[i], q = P[(i + 1) % n], L = Math.hypot(q[0] - a[0], q[1] - a[1]), N = [-(q[1] - a[1]) / L, (q[0] - a[0]) / L]; for (let f = i === b.front || (b.ten || []).some(e => e.i === i) ? 1 : 0; f < fl; f++) for (let u = 1.6; u < L - 1; u += 3.2) if (r() < pr * 1.9) { if (panelled(b,i)) continue; const k = u / L; if (!f && heightAt(a[0] + (q[0] - a[0]) * k + N[0] * .4, a[1] + (q[1] - a[1]) * k + N[1] * .4) > y - .02) continue; if (roadRoom(a[0]+(q[0]-a[0])*k, a[1]+(q[1]-a[1])*k, ...N, .6, .5) < .5) continue; this.props.ac.add(a[0] + (q[0] - a[0]) * k + N[0] * .22, y + (f ? g0 + (f - 1) * fh : 0) + (f ? .18 : .05), a[1] + (q[1] - a[1]) * k + N[1] * .22, Math.atan2(N[0], N[1])); } } }
  awning(c, b, i, y, r, sh = 0, hw = 0, hy = 2.86) { const P = b.p, a = P[i], q = P[(i + 1) % P.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), N = [-(q[1] - a[1]) / L, (q[0] - a[0]) / L], T = [N[1], -N[0]], m = [(a[0] + q[0]) / 2 + T[0] * sh, (a[1] + q[1]) / 2 + T[1] * sh], w = hw || Math.min(L * .46, 4), g = c.f, C = col(pick(r, ['#2f5f4a', '#8a2f28', '#2f5078', '#b9b3a4', '#5e4430', '#a03a30', '#3a3d40', '#b8722e'])), sd = r(), o1 = roadRoom(...m, ...N, w, .95 + r() * .35, .12), h0 = Math.min(2.86, hy), h1 = h0 - o1 * .44, k = [0, .47, 0], pos = (s, o, h) => [m[0] + T[0] * s + N[0] * o, y + h, m[1] + T[1] * s + N[1] * o]; g.cur.color = [C.r, C.g, C.b]; if (o1 < .38) return; g.cur.aS = [23, sd, 1, 0]; const face = (A, n) => { const i0 = g.n; for (const [s, o, h] of A) { g.cur.aU = [s + 9, o, 1, 1]; g.v(pos(s, o, h), n); } g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); if (!facing(g)) flip(g); }; const up = [N[0] * .4, .92, N[1] * .4], dn = up.map(v => -v), nO = [N[0], 0, N[1]], nI = [-N[0], 0, -N[1]], A = [[-w, o1, h1], [w, o1, h1], [w, .02, h0], [-w, .02, h0]]; face(A, up); face(A.map(p => [p[0], p[1], p[2] - .015]), dn); const V = [[-w, o1, h1 - .20], [w, o1, h1 - .20], [w, o1, h1], [-w, o1, h1]]; face(V, nO); face(V.map(p => [p[0], p[1] - .012, p[2]]), nI);
    face([V[0],V[1],[w,o1-.012,h1-.2],[-w,o1-.012,h1-.2]],[0,-1,0]);
    // A wall cassette and two folding arms share the awning's existing batch.
    g.cur.aS=[20,sd,1,0]; g.cur.aU=[0,0,1,1];
    const yaw=Math.atan2(N[0],N[1]);
    g.box(...pos(0,.04,h0-.02),w,.052,.055,yaw);
    for (const sign of [-1,1]) {
      const end=sign*w*.92, joint=sign*w*.67;
      const pivot=pos(joint,o1*.5,h0-.22*o1-.07);
      g.tube(pos(end,.04,h0-.06),pivot,.021,.021,5);
      g.tube(pivot,pos(end,o1-.02,h1-.05),.019,.019,5);
    }
    g.cur.aS=[23,sd,1,0]; for (const s of [-w, w]) { const S = [[s, .02, h0], [s, o1, h1], [s, o1, h1 - .20], [s, .02, h0 - .02]], t = Math.sign(s); face(S, [T[0] * t, 0, T[1] * t]); face(S.map(p => [p[0] - t * .012, p[1], p[2]]), [-T[0] * t, 0, -T[1] * t]); } }
  /** canopy on two posts, a landing and as many steps as the ground needs */
  porch(c, m, y, N, w, bare, rails = false) { const g = c.f, C = col('#c9c5bb'), T = [N[1], -N[0]], yaw = Math.atan2(N[0], N[1]), at = (s, o) => [m[0] + N[0] * o + T[0] * s, m[1] + N[1] * o + T[1] * s]; g.cur.color = [C.r, C.g, C.b]; g.cur.aS = [20, .3, 1, 0]; g.cur.aU = [0, 0, 1, 1];
    const hw = w / 2 + .3;
    const open = (s,d,half) => {
      const [x,z]=at(s,d);
      for (const o of W.cellOf(W.bg,x,z)) {
        if (o===this.cb || polyD(o.p,x,z)>half+.3) continue;
        for (let j=-half;j<=half+.25;j+=.5)
          if (polyD(o.p,...at(s+Math.min(j,half),d)) < .3) return false;
      }
      return true;
    };
    let available = roadRoom(...m.slice(0, 2), ...N, hw, 3.35, .12);
    for (let d=.2;d<available+.2;d+=.4)
      if (!open(0,d,hw)) { available = Math.max(0,d-.2); break; }
    if (available < .28) return;
    if (!bare) this.cb.hasPorch = true;
    if (!bare && available > .8) {
      const q = at(0, (available - .15) / 2);
      // Recessed soffit and oversailing cap, both inside the surveyed clearance.
      const depth=(available+.15)/2;
      g.box(q[0],y+3.19,q[1],hw-.135,.10,depth-.095,yaw);
      g.box(q[0],y+3.35,q[1],hw,.06,depth,yaw);
      if (available > 1.9) for (const side of [-1, 1]) {
        const p = at(side * w / 2, available - .75), gy = Math.min(y, heightAt(...p)) - .3;
        g.box(p[0], (y + 3.1 + gy) / 2, p[1], .122, (y + 3.1 - gy) / 2, .122, yaw);
        g.box(p[0],y+3.02,p[1],.184,.08,.25,yaw);
        g.box(p[0],(gy+y+.38)/2,p[1],.17,(y+.38-gy)/2,.17,yaw);
      }
    }
    const P = W.platforms = W.platforms || [], box = (s0, s1, o0, o1, top) => { const c4 = [at(s0, o0), at(s1, o0), at(s1, o1), at(s0, o1)], lo = Math.min(...c4.map(p => heightAt(...p))) - .4; if (lo >= top) return; const q = at((s0 + s1) / 2, (o0 + o1) / 2); g.box(q[0], (top + lo) / 2, q[1], (s1 - s0) / 2, (top - lo) / 2, (o1 - o0) / 2, yaw, 31); P.push({ p: c4, y: top }); };
    let D = Math.min(available, bare ? 1.1 : 2.9);
    const need = d => { let k = 0; while (k < 40 && y - (k + 1) * .165 > heightAt(...at(0, d + k * .32 + .3)) - .02) k++; return k; }; const n = need(D);
    // Check each tread from its own back edge so long flights do not
    // depend on the road index extending all the way to the wall.
    let straight = n <= 28;
    for (let i = 0; straight && i < n; i++)
      straight = open(0,D + i*.32 + .17,hw) && roadRoom(...at(0, D + i * .32), ...N, hw, .34, .12) >= .34;
    if (straight) { box(-hw, hw, 0, D, y); for (let k = 0; k < n; k++) box(-hw, hw, D + k * .32, D + k * .32 + .34, y - (k + 1) * .165);
      if (rails && n > 2) {
        const metal = col('#637079');
        g.cur.color = [metal.r, metal.g, metal.b];
        for (const side of [-1, 1]) {
          let previous;
          for (const step of [0, Math.ceil(n / 2), n]) {
            const [x, z] = at(side * (hw - .09), D + step * .32 - .12);
            const base = y - step * .165, top = [x, base + .92, z];
            g.tube([x, base - .06, z], top, .037, .037, 8, true);
            if (previous) {
              g.tube(previous, top, .045, .045, 8, true);
              g.tube([previous[0], previous[1] - .43, previous[2]], [x, top[1] - .43, z], .024);
            }
            W.addSolid(x, z, .05, 1, 'post');
            previous = top;
          }
        }
      }
      return;
    }
    D = Math.min(D, 1.7); box(-hw, hw, 0, D, y); // no depth in front: the flight turns along the wall
    const sd = heightAt(...at(hw + 2, D / 2)) > heightAt(...at(-hw - 2, D / 2)) ? 1 : -1; for (let k = 0; k < 40; k++) { const s0 = hw + k * .30, h = y - (k + 1) * .165; if (roadRoom(...at(sd * (s0 + .16), 0), ...N, .16, D, .12) < D) break; if (!open(sd * (s0 + .16),D/2,.16) || !open(sd * (s0 + .16),D,.16)) break; if (h < heightAt(...at(sd * (s0 + .3), D / 2)) - .02) break; box(Math.min(sd * s0, sd * (s0 + .32)), Math.max(sd * s0, sd * (s0 + .32)), .02, D, h); }
    if (n > 2) { const R = col('#8f9496'); g.cur.color = [R.r, R.g, R.b]; for (const h of [.5, 1]) { const q = at(0, D - .06); g.box(q[0], y + h, q[1], hw, .025, .025, yaw); } for (let e = 0; e <= 4; e++) { const q = at(-hw + e * hw / 2, D - .06); g.box(q[0], y + .5, q[1], .025, .5, .025, yaw); } } }
  // Older walk-ups have a row of sheltered stair doors rather than a
  // single entrance tower. Work in metres along one long, clear wall.
  walkup(c,b,i,L) {
    const f=wall(c.f,this.signs,b,i), a=b.p[i], q=b.p[(i+1)%b.p.length];
    const nx=(a[1]-q[1])/L, nz=(q[0]-a[0])/L;
    const count=Math.max(1,Math.round(L/12));
    const dark='#35424a', stone='#c0bdb2';
    for(let j=0;j<count;j++) {
      const s=L*((j+.5)/count-.5);
      const x=a[0]+nz*(s+L/2), z=a[1]-nx*(s+L/2);
      if(roadRoom(x,z,nx,nz,1.65,1.48)<1.48 ||
         W.cellOf(W.bg,x,z).some(o=>o!==b && polyD(o.p,x,z)<2.3)) continue;
      const drop=b.y-heightAt(x+nx,z+nz);
      if(drop<-.32 || drop>.74) continue;
      f.box(s,1.18,3.07,2.4,stone,.13,.18);
      f.pane(s,1.11,1.86,2.28,2,'#374c51',dark,.83,.19);
      for(const t of [-1,1]) f.box(s+t*.087,1.05,.04,.52,'#c1c4bc',.29,.06);
      f.box(s,2.44,3.06,.34,stone,1.28,1.28);
      f.box(s,2.66,3.16,.10,dark,1.36,1.36);
      // The return from the eaves bends back to a vertical drain.
      f.box(s+1.44,2.37,.09,.51,dark,1.35,.09);
      f.box(s+1.44,2.12,.09,.09,dark,1.35,1.22);
      f.box(s+1.44,1.04,.09,2.2,dark,.21,.09);
      for(let k=1;k<b.f;k++) {
        const h=b.fh*k+.84;
        f.box(s,h,3.1,.058,dark,.42,.08);
        for(let m=-5;m<=5;m++)f.box(s+m*.29,h-.36,.026,.72,'#71797b',.39,.032);
      }
    }
  }
  aptExtras(c, b, r, y, H, top, seed) { const P = b.p, n = P.length, g = c.f, fh = b.fh; const L = i => Math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]); let li = 0; for (let i = 0; i < n; i++) if (L(i) > L(li)) li = i; const C = col('#d5d0c4'), ends = [];
    for (let i = 0; i < n; i++) { const a = P[i], q = P[(i + 1) % n], l = L(i), N = [-(q[1] - a[1]) / l, (q[0] - a[0]) / l], m = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2], yaw = Math.atan2(N[0], N[1]);
      if (l > 17) {
        if (roadRoom(...m,...N,l/2+.11,.48,.03)<.48) continue;
        g.cur.color = [C.r, C.g, C.b]; g.cur.aS = [20, seed, 1, 0]; g.cur.aU = [0, 0, 1, 1]; const south = N[1] > -.2; const nb = Math.max(1, Math.floor(l / 4.1 + .15)), bb = l / nb, T = [N[1], -N[0]], fwd = (q[0] - a[0]) * T[0] + (q[1] - a[1]) * T[1] > 0, l0 = fwd ? a : q, at = u => [l0[0] + T[0] * u, l0[1] + T[1] * u], cores = []; if (nb > 4 && b.f > 4) for (let ci = 0; ci < nb; ci++) if ((ci + Math.floor(seed * 9)) % 4 === 0) cores.push(ci); const seg = []; let u0 = .3; for (const ci of cores) { if (ci * bb - u0 > .8) seg.push([u0, ci * bb - .05]); u0 = (ci + 1) * bb + .05; } if (l - .3 - u0 > .8) seg.push([u0, l - .3]);
        for (let f = 1; f < b.f; f++) for (const [p0, p1] of seg) { const k = at((p0 + p1) / 2); g.box(k[0] + N[0] * .2, y + f * fh + (south ? .02 : 0), k[1] + N[1] * .2, (p1 - p0) / 2, .075, south ? .28 : .14, yaw, 61); }
        for (const ci of cores) for (const e of [0, 1]) { const k = at((ci + e) * bb); g.box(k[0] + N[0] * .22, y + H / 2, k[1] + N[1] * .22, .11, H / 2, .24, yaw, 61); } }
      else if (l > 5.5 && b.f >= 3 && !this.faceBlocked(b, m, a, q, l)) ends.push([l, m, N]); }
    // A recessed end can have several parallel faces. Use the longest
    // clear panel on each side rather than repeating the block number.
    const panels=[];
    for(const side of ends.sort((a,b)=>b[0]-a[0])) {
      const [nx,nz]=side[2];
      if(panels.some(([, ,n])=>nx*n[0]+nz*n[1]>.83)) continue;
      panels.push(side);
      if(panels.length===2) break;
    }
    if (b.f===3 && b.Y<1995 && b.n?.includes('연립')) {
      const side=b.p[b.front] && L(b.front)>17 ? b.front : li;
      if(L(side)>17) this.walkup(c,b,side,L(side));
    }
    for (const [l, m, N] of panels) { const w = Math.min(6, l * .6, H * .42), h = w * .78, u = b.d ? this.atlas.num(b.d) : null, v = this.atlas.nm(b.n), y1 = y + H - Math.min(3.2, H * .24); if (u) this.sign(c, u, m[0], y1, m[1], w, h, N[0], N[1], .02); if (v) { const pw = this.atlas.nmw(b.n), sw = Math.min(l * .84, pw * .042), sh = sw * 24 / pw; this.sign(c, v, m[0], y1 - (u ? h * .5 + sh * .5 + .1 : 0), m[1], sw, sh, N[0], N[1], .02); } }
    if (b.k !== 'f') return; // lift housings on the tall ones, stair heads on the walk-ups
    const ax = [(P[(li + 1) % n][0] - P[li][0]) / L(li), (P[(li + 1) % n][1] - P[li][1]) / L(li)], nb = Math.max(1, Math.round(L(li) / 22)), lo = b.f < 7 ? .62 : 1; g.cur.aU = [0, 0, 1, 1]; for (let k = 0; k < nb; k++) { const s = ((k + .5) / nb - .5) * L(li), x = b.cx + ax[0] * s, z = b.cz + ax[1] * s; if (polyD(P, x, z) > -2.4) continue; g.cur.aS = [20, .4, 1, 0]; g.box(x, top + 1.5 * lo, z, 2.2, 1.5 * lo, 1.8, Math.atan2(-ax[1], ax[0]), 31); g.box(x, top + 3 * lo + .1, z, 2.45, .1, 2.05, Math.atan2(-ax[1], ax[0])); } }
}
const nrm = (p, a) => { const dx = p[0] - a[0], dz = p[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
const upq = (a, b, c) => (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; // does a,b,c face up?
export const polyArea = (P, s) => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); return s ? a / 2 : Math.abs(a / 2); };
function facing(g) { const k = g.i.length - 6, p = i => { const j = g.i[k + i] * 3; return [g.d.position[j], g.d.position[j + 1], g.d.position[j + 2]]; }, a = p(0), b = p(1), c = p(2), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], j = g.i[k] * 3; return n[0] * g.d.normal[j] + n[1] * g.d.normal[j + 1] + n[2] * g.d.normal[j + 2] > 0; }
function flip(g) { const k = g.i.length - 6; let t = g.i[k + 1]; g.i[k + 1] = g.i[k + 2]; g.i[k + 2] = t; t = g.i[k + 4]; g.i[k + 4] = g.i[k + 5]; g.i[k + 5] = t; }
