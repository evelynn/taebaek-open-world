// Street elevation and forecourt from the five evening views of Mungok.
// Coordinates below are metres along the surveyed front and out toward Sangjang-ro.
import { THREE, Geo, TAU, canvasTex, std, lerp, rng } from './core.js';
import { W, heightAt, roadD } from './world.js';

// Repaint the lettering rather than embedding the visitors or vehicles in a photo.
function mural() {
  const s=W.lowq ? .5 : 1;
  return canvasTex(1024*s,576*s,x=>{
    x.scale(s,s);
    const r=rng(1962), ink='#302e31';
    const oval=(a,b,w,h,col,angle=0)=>{
      x.fillStyle=col; x.beginPath(); x.ellipse(a,b,w,h,angle,0,TAU); x.fill();
    };
    const line=(pts,c,width)=>{
      x.beginPath(); x.strokeStyle=c; x.lineWidth=width;
      pts.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b)); x.stroke();
    };
    function tag(t,a,b,sz,theta) {
      x.save(); x.translate(a,b); x.rotate(theta); x.scale(.73,1);
      x.font='700 '+sz+'px sans-serif'; x.fillStyle=ink; x.fillText(t,0,0); x.restore();
    }
    x.lineCap=x.lineJoin='round';
    x.fillStyle='#e5dfd2'; x.fillRect(0,0,1024,576);
    for(let i=0;i<260;i++) oval(1024*r(),570-r()*24,7+r()*19,18+r()*55,'rgba(85,71,61,.045)');
    tag('GRAFFITI',95,106,31,-.24); tag('TAEBAEK',258,112,68,-.07);
    tag('MUN',35,204,35,-.24); tag('GOK',53,246,36,-.22);
    tag('KEEP',60,424,43,-.19); tag('GOING!',67,475,45,-.19);
    tag('1962',364,451,68,-.15);
    for(let i=0;i<25;i++) {
      const a=176+r()*520,b=164+r()*162;
      line([[a,b],[a-2,b+42+r()*99]],i%2?'#a84932':'#d18637',2+r()*4);
    }
    const grad=x.createLinearGradient(0,142,0,359);
    grad.addColorStop(0,'#efab29');grad.addColorStop(.58,'#e47c27');grad.addColorStop(1,'#c53a20');
    x.font='900 171px "Noto Sans KR",sans-serif';
    for(let i=0;i<3;i++) {
      const t='문곡역'[i]; x.save(); x.translate(180+166*i,324-i*9); x.rotate([-.12,.05,-.1][i]);
      x.lineWidth=47;x.strokeStyle=ink;x.strokeText(t,-6,22);
      x.lineWidth=42;x.strokeStyle='#fff2cc';x.strokeText(t,0,0);
      x.lineWidth=32;x.strokeStyle='#c65a24';x.strokeText(t,0,0);x.restore();
      x.fillStyle=grad;x.fillText(t,179+i*166,325-i*9);
    }
    line([[765,376],[694,355],[626,305]],ink,22);
    line([[872,365],[940,336],[966,276]],ink,22);
    oval(965,268,29,24,'#ee4f32'); oval(620,296,29,23,'#f5e8cb');
    oval(820,379,105,116,'#29282a',-.22);
    oval(806,261,112,78,'#26262b',-.16);
    line([[699,265],[911,232]],'#ffc82d',27);
    line([[721,292],[900,266]],'#f4bb21',14);
    oval(797,268,27,29,'#fff1bf');oval(797,268,17,19,'#e75d25');
    for(const a of [779,842]) {
      oval(a,353,27,39,'#fffcde');oval(a-4,349,13,25,ink);
      oval(a-8,340,4,7,'white');
    }
    oval(809,395,53,22,'#e64c27');oval(821,415,11,14,'#fff5d0');
    for(let i=0;i<5200;i++) oval(r()*1024,r()*576,.5+r()*1.5,.6+r()*1.6,'rgba(68,49,35,.10)');
  });
}

export function mungok(K,{frame,M,wall,bx,plat,steps,text,concrete}) {
  const pin=W.poi.find(q=>q[0]==='station2' && q[1]==='문곡역'), b=pin && W.b[pin[4]];
  if(!b) return;
  for(const q of W.b) if(q.t===0 && Math.hypot(q.cx-b.cx,q.cz-b.cz)<70 && q.cx<482) q.openYard=1;
  const P=b.p;
  let e=0, best=Infinity;
  for(let i=0;i<P.length;i++) {
    const a=P[i], c=P[(i+1)%P.length];
    if(Math.hypot(a[0]-c[0],a[1]-c[1])<15) continue;
    const d=roadD((a[0]+c[0])/2,(a[1]+c[1])/2);
    if(d<best){ best=d; e=i; }
  }
  const A=P[e],B=P[(e+1)%4],C=P[(e+2)%4],D=P[(e+3)%4];
  const y=Math.max(...P.map(q=>heightAt(...q)),heightAt(b.cx,b.cz))+.06;
  const F=frame(A,B,y),{X,P:pt,L,yaw}=F,mid=L*.51,v1=5.5;
  b.y=y; b.lo=y-1.8; b.top=y+4.32; b.h=4.32;
  // The new envelope replaces the old baked station mesh, including its rear wing.
  if(W.models3) delete W.models3.mungok;
  const batch=new K.bag.constructor(), light=new K.bag.constructor();
  const box=(c,u,h,v,w,hh,d)=>bx(F,c,u,h,v,w/2,hh/2,d/2,batch);
  const rod=(c,a,b,r=.023,n=7)=>batch.c(c).tube(pt(...a),pt(...b),r,r,n,true);
  const post=(u,v,r,h,kind='post')=>W.addSolid(...X(u,v),r,h,kind);
  const sign=(t,u,h,v,w,d,g=.18)=>K.board(t,...pt(u,h,v),w,d,yaw,{g});
  const dark='#252b2f', cream='#eee6d5', green='#153732', steel='#bfc6c5';
  const win=(u,w,nx)=>({u0:u-w/2,u1:u+w/2,h0:.96,h1:2.20,nx,fr:'#efece4'});
  const door={u0:mid-.9,u1:mid+.9,h0:.015,h1:2.34,t:'door',fr:green,col:green,nx:2,panel:.92,sill:0};
  const wings=[win(1.65,1.36,2),win(4,1.62,2),win(6.28,1.52,2),win(mid+3.25,2.54,4)];
  // 'blind' requests the shared masonry builder's frame without its opaque
  // placeholder pane. The display boxes sit behind one reflective glass batch.
  for(const o of wings) o.t='blind';
  const split=mid+5.5;
  wall(F,M.red,.32,3.04,wings.slice(0,3),{u1:door.u0,rev:cream});
  wall(F,M.red,.015,3.04,[door],{u0:door.u0,u1:door.u1,rev:green});
  wall(F,M.red,.32,3.04,[wings[3]],{u0:door.u1,u1:split,rev:cream});
  for(const [u0,u1] of [[0,door.u0],[door.u1,split]]) box(cream,(u0+u1)/2,.025,-.115,u1-u0,.59,.24);
  for(const face of [frame(B,C,y),frame(C,D,y),frame(D,A,y)]) {
    const n=face.L>12 ? 7 : 2;
    const ops=Array.from({length:n},(_,i)=>win(face.L*(i+.5)/n,1.52,2));
    wall(face,M.red,.31,3.04,ops,{rev:cream});
    bx(face,'#c8c3b7',face.L/2,-.49,-.12,face.L/2,.81,.13,concrete);
  }
  // Shallow furnished bays keep the interior visible at oblique camera angles.
  const glazing=new Geo(), decor=rng(61);
  for(const o of wings) {
    const u=(o.u0+o.u1)*.5,w=o.u1-o.u0;
    glazing.quad(pt(o.u0,.96,-.127),pt(o.u1,.96,-.127),pt(o.u1,2.2,-.127),pt(o.u0,2.2,-.127));
    bx(F,'#816448',u,1.58,-1.14,w/2,.63,.025,light);
    for(const edge of [o.u0,o.u1])box('#938371',edge,1.58,-.652,.044,1.25,.989);
    for(const h of [.948,2.207])box('#ac926f',u,h,-.651,w,.04,1.01);
    for(let i=0;i<o.nx;i++) {
      const a=u+w*((i+.5)/o.nx-.5);
      if(i%2) for(let j=0;j<9;j++) box('#aa956e',a,2.08-.023*j,-.23,w/o.nx*.86,.01,.041);
      if(u>mid || i===0) {
        rod(dark,[a,2.20,-.63],[a,1.95,-.63],.009,4);
        batch.c(u>mid?'#a62a24':'#59422e').tube(pt(a,1.84,-.63),pt(a,1.96,-.63),.123,.051,9,true);
        light.c('#ffc574').tube(pt(a,1.812,-.63),pt(a,1.84,-.63),.068,.084,7,true);
      }
    }
    box('#704330',u,1.121,-.743,w-.04,.338,.36);
    box('#c59663',u,1.303,-.743,w,.044,.42);
    for(let j=0;j<(W.lowq?4:9);j++) {
      const h=.12+decor()*.17;
      box(['#b54335','#e4cc92','#435447','#9b7a5d'][j%4],u-w*.43+j*.067,1.32+h*.5,-.68,.059,h,.114);
    }
    box('#573723',u+.31,1.68,-1.08,.39,.47,.068);
    box('#dfc79c',u+.31,1.68,-1.036,.33,.413,.02);
  }
  const pane=new THREE.Mesh(glazing.build(),std({
    color:0x698c9a,metalness:.28,roughness:.09,transparent:true,opacity:.24,depthWrite:false
  },{key:'mungokGlass',snow:false}));
  pane.name='Mungok windows';pane.matrixAutoUpdate=false;K.scene.add(pane);
  for(const s of [-1,1]) {
    for(let i=0;i<8;i++) box('#21493e',mid+s*(.11+.096*i),.5,-.081,.079,.76,.013);
    rod('#ddbd7e',[mid+.113*s,.68,-.035],[mid+.113*s,1.58,-.035],.019);
    bx(F,'#574738',mid+.445*s,1.60,-.148,.383,.591,.003,light);
  }
  sign(text([['타는 곳  →',42,.5,.48]],272,72,green,'#ffecaf'),mid+.44,2.01,-.112,.61,.16,.65);
  sign(text([['상장로',24,.5,.23],['61',68,.5,.64]],144,120,'#16427e','#fff'),mid+1.41,2.25,.023,.30,.25);
  sign(text([['문곡역',44,.5,.24],['1962',84,.5,.64]],232,176,'#263f56','#e8d5aa'),mid-1.28,1.79,.03,.39,.3);
  box('#523929',mid,2.51,.035,2.35,.23,.09);
  for(let j=-6;j<=6;j++) box('#974f39',mid+j*.17,2.51,.09,.155,.215,.035);
  for(const u of [7.51,split-.12]) box('#823b2b',u,1.56,.115,.29,2.99,.24);
  box('#ded6c5',(split+L)*.5,1.49,-.15,L-split,3.09,.30);
  sign(mural(),(split+L)*.5,1.52,.014,L-split-.04,2.93,.17);
  // Low shingled gable. UVs follow the roof pitch in metres.
  const roof=M.roof(), ridge=-3.45;
  for(const v of [1.04,-7.47]) {
    const a=-.39,c=L+.39,d=Math.hypot(v-ridge,1.19);
    const nz=(v>0?1:-1)*1.19/d,ny=Math.abs(v-ridge)/d;
    roof.face(pt(a,3.13,v),pt(c,3.13,v),pt(c,4.32,ridge),pt(a,4.32,ridge),
      [F.N[0]*nz,ny,F.N[1]*nz],[[0,0],[c-a,0],[c-a,d],[0,d]]);
    box(dark,L*.5,3.09,v,L+.84,.16,.125);
    for(const u of [a,c])rod('#747974',[u,3.14,v],[u,4.34,ridge],.075);
  }
  box('#666f70',L/2,4.32,ridge,L+.82,.102,.18);
  box(cream,L/2,2.995,-3.2,L+.68,.075,8.34);
  for(const u of [0,L]) {
    const cap=M.cream(),n=[...F.T];
    cap.face(pt(u,3,-7.35),pt(u,3,.98),pt(u,4.32,ridge),pt(u,4.32,ridge),
      [n[0]*(u?1:-1),0,n[1]*(u?1:-1)],[[0,0],[8,0],[4,1.32],[4,1.32]]);
  }
  // The small extension faces the back tracks.
  const end=L/2+15.76;
  K.solid([[L-.12,-6.68],[L-.12,-4.03],[end,-4.03],[end,-6.68]].map(q=>X(...q)),y,2.65);
  box('#dfd8c7',(L+end)/2,1,-5.355,end-L,3.24,2.65);
  box('#535c60',(L+end)/2,2.65,-5.355,end-L+.2,.15,2.95);
  box('#729795',end-1.24,1.08,-4.02,1.08,2.12,.07);
  for(const u of [.32,7.84,split-.32,L-.2]) {
    rod(dark,[u,.08,.11],[u,2.81,.11],.045);
    rod(dark,[u,2.81,.11],[u,3.06,1.01],.044);
    for(const h of [.38,1.92]) box(steel,u,h,.11,.117,.034,.11);
  }
  // Enamel roof sign, with the separate white uplighter on the gutter.
  box('#243551',mid,3.91,.31,2.27,1.18,.123);
  sign(text([['문 곡 역',142,.50,.354,900],['Mungok Station | 文曲驛',41,.5,.778,700]],
    640,328,'#0951b8','#ffffff',{draw(x){x.fillStyle='white';x.fillRect(55,202,530,4);}}),
    mid,3.91,.383,2.23,1.14,1.3);
  for(const u of [mid-.81,mid+.81])box(steel,u,3.4,.21,.052,.57,.06);
  for(const [u,h,v] of [[mid,3.26,1.08],[mid-2.38,2.78,.65],[mid+3.01,2.78,.65],[3.53,2.84,.63]]) {
    box(dark,u,h+.05,v,.255,.1,.155);
    bx(F,'#b6ddff',u,h-.004,v,.105,.036,.084,light);
    K.arcL.push([...pt(u,h,v),1.13]);
  }
  box('#c8c3b4',split-.5,1.57,.095,.24,.36,.16);
  box('#4b504b',split-.5,1.61,.186,.17,.104,.03);
  rod(steel,[split-.5,1.72,.09],[split-.5,2.95,.09],.015);

  // Dark block paving and patched concrete at the entrance share one deck.
  const left=-.66,right=L+1.15,start=-.42,top=mid-3.68,edge=7.12;
  const stairL=mid-2.07,stairR=mid+2.07;
  const deck=new Geo();
  deck.quad(pt(left,.012,0),pt(left,.012,v1),pt(right,.012,v1),pt(right,.012,0),
    [0,1,0],[[left,0],[left,v1],[right,v1],[right,0]]);
  const paving=std({roughness:.89},{
    key:'mungokPavers', vhead:'varying vec2 vCourt;', vert:'vCourt=uv;', head:'varying vec2 vCourt;',
    color:`{
      vec2 p=vCourt;
      vec4 grit=det(1.,p/1.65);
      vec2 tiles=p/vec2(.385,.38);
      vec2 seam=abs(fract(tiles)-.5);
      float joint=smoothstep(.455,.49,max(seam.x,seam.y))*(1.-smoothstep(.08,.47,length(fwidth(tiles))));
      float wear=texture2D(uNoise,p*.32).r;
      float repair=step(p.y+.26*wear,1.26)+step(abs(p.x-11.53)+wear*.36,1.57)*step(p.y,2.05);
      vec3 tone=mix(vec3(.125,.108,.096),vec3(.265,.236,.204),h21(floor(tiles)))*(1.-joint*.57);
      tone=mix(tone,vec3(.33,.31,.275)*(.67+.54*wear),min(1.,repair));
      diffuseColor.rgb=tone*clamp(.52+grit.b,.54,1.45)*(.62+.38*grit.a);
      normal=vNorm(normalize(wNorm(normal)+vec3(grit.x-.5,0.,grit.y-.5)*.65));
    }`
  });
  const pavingMesh=new THREE.Mesh(deck.build(),paving);
  pavingMesh.receiveShadow=true; pavingMesh.name='Mungok court'; K.scene.add(pavingMesh);
  plat(F,left,right,0,v1+.014,y+.015);
  const pour=(u0,u1,v0,v2,h=0)=>bx(F,'#a9a397',(u0+u1)/2,h-.83,(v0+v2)/2,(u1-u0)/2,.83,(v2-v0)/2,concrete);
  pour(left,right,0,v1);
  pour(top,stairL,v1,edge,.01);
  pour(stairR,right,v1,v1+.12);
  plat(F,top-.01,stairL,v1,edge,y+.01);
  // Use the road surface at the bottom tread to keep both ends walkable.
  const foot=heightAt(...X(mid,v1+1.68));
  steps(F,'#948f87',stairL,stairR,v1,y,foot,.33);
  const low=heightAt(...X(start,edge-.54))-y+.018;
  const grade=u=>lerp(low,.01,(u-start)/(top-start));
  const ramp=(u,v)=>pt(u,grade(u),v);
  concrete.c('#aca79f').quad(ramp(start,v1),ramp(start,edge),ramp(top,edge),ramp(top,v1));
  concrete.c('#b1a898').quad(pt(start,-1.52,edge),pt(top,-1.52,edge),ramp(top,edge),ramp(start,edge));
  W.platforms.push({p:[X(start,v1),X(top,v1),X(top,edge),X(start,edge)],y,
    f:(x,z)=>y+grade((x-A[0])*F.T[0]+(z-A[1])*F.T[1])});
  // Rounded upper railing and vertical balusters alongside the slope.
  function fence(a,b,at) {
    const count=Math.ceil((b-a)/(W.lowq?.30:.205));
    const point=(u,h)=>[u,at(u)+h,edge-.045];
    rod(steel,point(a,.95),point(b,.95),.033,10);
    for(let i=0;i<=count;i++) {
      const u=lerp(a,b,i/count);
      rod('#a7b0b2',point(u,-.03),point(u,.94),.016,6);
      if(i%2===0) post(u,edge-.045,.055,1.1);
    }
  }
  fence(start,top,grade);fence(top,stairL,()=>.01);
  rod(steel,[stairL,.96,edge-.045],[stairL,.96,v1+.08],.032);
  for(let j=0;j<=8;j++) rod(steel,[stairL,.01,v1+.08+j*.185],[stairL,.95,v1+.08+j*.185],.016);
  for(let i=0;i<5;i++)post(stairL,v1+.10+i*.35,.05,1);
  // Tactile path along the court with a turn towards the entrance.
  const guidance=(u,v,along)=>{
    box('#c5a261',u,.022,v,.294,.016,.294);
    if(!W.lowq) for(const d of [-.09,-.03,.03,.09])
      box('#dfbd79',u+(along?0:d),.032,v+(along?d:0),along?.25:.022,.007,along?.022:.25);
  };
  for(let i=1;i<=39;i++)guidance(mid-i*.30,2.335,true);
  for(let i=1;i<=17;i++)guidance(mid,i*.30-.065,false);
  for(let j=-2;j<=2;j++)guidance(mid+j*.30,5.335,true);

  function seat(u,len) {
    box('#d29b19',u,.424,.48,len,.104,.45);
    box('#333433',u,.70,.245,len-.04,.50,.087);
    for(const s of [-1,1])box('#9f731a',u+s*(len/2-.24),.214,.48,.132,.421,.42);
    for(let i=0;i<Math.ceil(len/.53);i++)post(u-len/2+.25+.52*i,.45,.238,.86);
  }
  seat(4.04,3.12);seat(mid+3.17,3.26);
  function chairs(u,count,c) {
    const v=.53;
    for(let i=0;i<count;i++){
      const h=.43+i*.062;
      box(c,u,h,v,.498,.046,.49);
      box(c,u,h+.215,v-.225,.462,.414,.045);
      rod(c,[u-.19,h+.392,v-.225],[u+.19,h+.392,v-.225],.048);
      for(const s of [-1,1]) {
        if(i===0 || i===count-1) for(const side of [-1,1])
          rod(c,[u+.237*s,h-.428,v+side*.234],[u+.191*s,h,v+side*.159],.026,6);
        rod(c,[u+s*.224,h+.169,v-.227],[u+s*.224,h+.12,v+.154],.022,6);
      }
    }
    post(u,v,.29,1.54);
  }
  chairs(mid-3.25,6,'#717876');chairs(split-.62,11,'#f5f1df');
  box('#22262a',mid-2.54,1.19,.51,.535,.72,.04);
  rod(steel,[mid-2.54,.07,.51],[mid-2.54,1.15,.51]);
  box('#323638',mid-2.54,.057,.51,.45,.064,.37);
  post(mid-2.54,.51,.21,1.6);
  box('#dd8d15',L+.23,.402,1.04,.91,.78,.69);
  box('#f0a21b',L+.23,.827,1.04,.99,.09,.76);
  post(L+.23,1.04,.48,.87);
  // Raised planters, evergreen screen, camera and a high anchor for each catenary.
  W.xtree ||= [];
  for(const [u,v,k] of [[.28,4.76,.85],[2.57,4.93,.43],[5.44,4.91,.92],
    [split+.26,4.94,.88],[19.16,4.93,.33],[20.56,4.93,.29],[22.55,4.93,.92]]) {
    pour(u-.57,u+.57,v-.45,v+.45,.204);
    box('#5d503f',u,.211,v,.97,.032,.77);
    W.xtree.push([1,...X(u,v),k,y+.21]);
  }
  for(const u of [6.34,16.95]) {
    rod('#777c7e',[u,0,4.86],[u,3.75,4.86],.041);
    post(u,4.86,.08,3.76);
  }
  box(cream,6.34,3.49,4.94,.27,.135,.31);
  rod(dark,[6.34,3.45,5.05],[6.34,3.42,5.15],.057);
  const bulb=(u,h,v,r,c)=>{
    const g=light.c(c);
    if(W.lowq || r<.03) {
      // Eight triangles per small lamp, with no duplicate caps inside the wire.
      const rim=[[r,0],[0,-r],[-r,0],[0,r]].map(([i,j])=>pt(u+i,h,v+j));
      for(let i=0;i<4;i++){
        g.tri(pt(u,h+r,v),rim[i],rim[(i+1)%4]);
        g.tri(pt(u,h-r,v),rim[(i+1)%4],rim[i]);
      }
      return;
    }
    g.tube(pt(u,h-r,v),pt(u,h,v),r*.48,r,6,true);
    g.tube(pt(u,h,v),pt(u,h+.92*r,v),r,r*.56,6,true);
  };
  function strand(a,b,sag,n) {
    let prev=a;
    for(let i=1;i<=n;i++){
      const t=i/n,p=a.map((v,j)=>lerp(v,b[j],t));
      p[1]-=4*sag*t*(1-t);
      rod('#30291f',prev,p,.011,5);
      const [u,h,v]=p;
      box('#3d3936',u,h-.055,v,.04,.108,.04);
      bulb(u,h-.146,v,.06,'#ffc577');
      prev=p;
    }
    const m=a.map((v,j)=>(v+b[j])/2);
    K.arcL.push([...pt(m[0],m[1]-sag,m[2]),.86]);
  }
  // Leave a clear sightline between the door, station sign and the steps.
  for(const [p,q,s,n] of [
    [[.22,3.24,1],[6.34,3.3,4.86],.45,12],
    [[6.34,3.3,4.86],[7.51,3.1,.94],.36,7],
    [[16.9,3.1,.94],[16.95,3.26,4.86],.31,7],
    [[16.95,3.26,4.86],[22.55,3.4,4.93],.47,11],
    [[22.55,3.4,4.93],[L-.12,3.1,.95],.32,7]
  ]) strand(p,q,s,n);

  // The little illuminated briquette pyramid sits just right of the stair head.
  const u=stairR+.88,v=v1-.77,R=rng(62);
  box('#484443',u,.112,v,1.49,.20,1.44);post(u,v,.74,1.87,'coal');
  for(let j=0;j<8;j++){
    const count=8-j,h=.214+j*.194;
    for(let i=0;i<count;i++)for(let k=0;k<count;k++){
      if(i && k && i!==count-1 && k!==count-1)continue;
      const a=u+(i-(count-1)/2)*.177,d=v+(k-(count-1)/2)*.177;
      batch.c(['#b38462','#d2a884','#a87156','#bb906e'][R()*4|0])
        .tube(pt(a,h,d),pt(a,h+.19,d),.088,.088,W.lowq?7:10,true);
    }
  }
  let prev;
  const count=W.lowq?72:135;
  for(let i=0;i<=count;i++){
    const f=i/count,a=f*TAU*5.35,r=.786-.69*f,t=r/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));
    const p=[u+Math.cos(a)*t,.274+1.495*f,v+Math.sin(a)*t];
    if(prev && !W.lowq)rod('#917962',prev,p,.006,4);
    bulb(...p,.023,i%3?'#fff1ce':'#cdd9ff');prev=p;
  }
  K.arcL.push([...pt(u,1.79,v),.68]);
  const glow=std({vertexColors:true,roughness:.46},{key:'mungokLights',snow:false,
    color:'totalEmissiveRadiance+=diffuseColor.rgb*(.21+uNight*4.6);'});
  for(const [geo,mat,name] of [[light,glow,'lamps'],[batch,K.mat,'fixtures']]){
    const m=new THREE.Mesh(geo.build(),mat);
    m.name='Mungok '+name; m.matrixAutoUpdate=false;
    m.castShadow=geo===batch; m.receiveShadow=geo===batch; K.scene.add(m);
  }
  for(const u of [5,mid,L-4]) {
    const c=[...X(u,v1*.5),6.3];
    W.bareC.push(c); (W.clearC ||= []).push(c);
  }
  const [x,z]=X(mid,2.4);
  K.spot({x,z,y,type:'info',name:'문곡역1962',r:2.6,stamp:'문곡역',
    text:'1962년 12월에 문을 연 태백선의 작은 역입니다. 하루 2천 톤의 무연탄이 여기서 실려 나갔습니다. 여객열차는 2009년에 끊겼고, 2024년 가을 문화공간으로 다시 문을 열었습니다. 해가 지면 연탄 벽화 앞마당에 전구가 켜집니다. 이 게임에서는 관광열차가 잠시 섭니다.'});
  W.mungok={x,z,y,F,mid,v1,L};
}
