// Street-facing details observed in Taebaek, April 2025 panoramas.
// Dimensions and colours are approximations. No photos or remote assets at runtime.
import { roadRoom } from './world.js';
import { col } from './core.js';

// Each face runs left to right when viewed from the street. Entries give
// tenant, number of bays and the door bay. Null reserves a gap in the row.
// Unlocated tenants remain in the floor directory, never behind a different sign.
export const elevations = new Map([
  // Gamcheon-ro, read from left to right when looking south.
  [1076,{tint:'#d8deda',faces:{3:[['원조태성실비식당',10,6]]}}],
  [1168,{tint:'#c3c8c9',faces:{2:[['뚜레쥬르',6,4],['죽이야기',3,1]]}}],
  [55,{tint:'#d0a399',faces:{
    3:[['세븐일레븐',5,3],['터공인중개사사무소',3,1],[null,2],
       ['수제돈까스쌍둥이네',4,2],['오늘도참예쁘다',3,1],['헤어데코',3,1]]
  }}],
  [579,{tint:'#bab8aa',faces:{3:[['태백농협',7,3]]}}],
  [672,{tint:'#d8d8d3',faces:{4:[['새마을금고',6,2]]}}],
  [1305,{tint:'#e5ddce',faces:{3:[['대림만물',4,2],['황소식육점',3,1]]}}],
  [857,{tint:'#c4bfba',faces:{1:[['동서상사BYCTRY',4,1],['두해의류',3,1],['스잔나미용실',2,1]]}}],
  // 시장북2길 corner. One broad frontage under a continuous red awning.
  [730,{tint:'#dad7cb',faces:{7:[['우리동네',8,4]]}}],
  [3805,{tint:'#d2cfbf',faces:{5:[['태양세탁소',6,3]]}}],
  // 영플라자. 황지로 and 황지연못길, joined by the wrap-around corner sign.
  [66, { tint: '#384761', faces: {
    18: [['황금당',4,2],['보떼화장품',4,1],['스파이더',4,2],['까스텔바쟉',3,1]],
    19: [[null,9],['CU',4,2],[null,3]]
  }}],
  [206, { tint: '#845859', faces: {
    5: [['강릉장칼국수 & 국밥',4,2],['우쿠야',2,1],['태평양기사식당',2,1],['이레베이커리',2,0],['태백김약국',2,1]]
  }}],
  [1209,{ tint: '#474849', faces: {5:[['MG새마을금고',6,0],[null,1]]} }],
  [575, { tint: '#dad6cb', faces: {0:[[null,3],['태백현대의원',3,1],[null,3]]} }],
  [1996,{ tint: '#ddb981', faces: {3:[['역전복권방 & 휴대폰',2,1],['한우애',2,0],['황원이용소',2,1],['하이얀세탁소',2,0]]} }],
  [400, { tint: '#e5e1d4', faces: {3:[['대명식육실비식당',5,3],[null,2],['GS25',5,1]]} }],
  [389, { tint: '#a39f98', faces: {0:[['황소실비',4,2]]} }],
  [123, { tint: '#b78b80', faces: {5:[['네일화장품',2,1],['밝은눈안경원',2,1],['카페띠아모',4,2],['대황지약국',3,1],[null,1]]} }],
  [810, { tint: '#c6bdb2', faces: {4:[[null,1],['빽다방',3,0],['테라',3,1]]} }],
  [850, { tint: '#363b47', faces: {0:[[null,2]]} }],
  [6364,{ tint: '#313743', faces: {0:[['서광지업사',3,1]]} }],
  [4850,{ tint: '#49464c', faces: {0:[['로사네트워크',3,1]]} }],
  [1144,{ tint: '#d7c6b1', faces: {6:[['내가본싸롱화',3,1]],2:[['황지복권방',3,1],['태백꽃집',3,0]]} }]
]);

// The shop shader continues to supply animated glazing and rooms at ground
// level. The upper storeys use the town's lighting with custom panel seams.
export const elevationMaterial = `
  if(st>23.5) {
    vec2 wall=vec2(dot(vWP,vec3(nw.z,0.,-nw.x)),vWP.y);
    float dirt=texture2D(uNoise,wall*.23).r;
    dc=base*(.93+.13*dirt);
    ro=.53;
    if(st>25.5) {
      vec2 size=vec2(seed,fr);
      vec2 cell=wall/size;
      vec2 edge=(.5-abs(fract(cell)-.5))*size;
      float aa=max(.001,length(fwidth(wall))*.48);
      float grout=min(size.x,size.y)*.017;
      float k=1.-smoothstep(grout-aa,grout+aa,min(edge.x,edge.y));
      float detail=1.-smoothstep(.028,.11,aa);
      dc*=(.935+.125*h21(floor(cell)))*(1.-.48*k*detail);
      vec2 slope=sign(fract(cell)-.5)*(1.-smoothstep(vec2(grout),vec2(grout+.018+aa),edge))*detail;
      nw=normalize(nw+vec3(nw.z*slope.x,slope.y,-nw.x*slope.x)*.31);
      ro=clamp(.49+.14*dirt+.21*k-.23*uWet,.16,.87);
    } else if(st>24.5) {
      float up=smoothstep(-.25,.45,reflect(-V,nw).y);
      float shade=.75+.25*smoothstep(.08,.9,fract(wall.y*.32+.14));
      dc*=(.41+.39*up+.12*seed)*shade;
      // View-dependent reflection of the sky and broken roofline in ribbon glazing.
      vec3 ray=reflect(-V,nw);
      float az=atan(ray.z,ray.x);
      float ridge=.055+.18*h11(floor(az*8.)+12.);
      float openSky=smoothstep(ridge-.018,ridge+.028,ray.y);
      float slat=fract(wall.y*11.8);
      float blind=step(.61,seed)*(1.-smoothstep(.31,.43,fract(wall.y*.32+.14)));
      float weave=1.-smoothstep(.022,.08,pw);
      dc+=vec3(.066,.063,.052)*blind*(.72+.28*weave*smoothstep(.12,.26,slat))*(1.-.68*uNight);
      dc+=uFogA*(.03+.16*openSky+.055*up)*(.93+.14*seed)*(1.-.76*uNight);
      dc*=1.-.13*(1.-smoothstep(.02,.13,fract(wall.y*.32+.14)));
      ro=.17;
      gSpec=.105*(1.-.7*uNight);
      paneFilm(wall,pw,1.,vec3(nw.z,0.,-nw.x),dc,nw,ro);
      em+=base*vec3(1.3,.88,.51)*uNight*step(.82,seed);
    }
    return;
  }
`;

const ink='#27272a', light='#eeeae4', frost='#b6bec2', coal='#242835', blue='#32546d';
export function wall(g, signs, b, i) {
  const a=b.p[i], q=b.p[(i+1)%b.p.length], dx=q[0]-a[0], dz=q[1]-a[1];
  const L=Math.hypot(dx,dz), nx=-dz/L, nz=dx/L, yaw=Math.atan2(nx,nz);
  const pos=(s,h,d)=>[a[0]+nz*(s+L/2)+nx*d, b.y+h, a[1]-nx*(s+L/2)+nz*d];
  const room=(s,w,d)=>{
    const [x,,z]=pos(s,0,0);
    return roadRoom(x,z,nx,nz,w/2,d,.02);
  };
  function box(s,h,w,v,colour,out=.09,depth=.06,kind=24,u=.3,t=1) {
    if (out>0) {
      const available=room(s,w,out);
      if (available < .01) return;
      depth *= available/out;
      out = available;
    }
    const c=col(colour);
    g.cur.color=[c.r,c.g,c.b];
    g.cur.aS=[kind,u,1,t];
    g.cur.aU=[0,0,1,1];
    g.box(...pos(s,h,out-depth/2),w/2,v/2,depth/2,yaw);
  }
  const tiles=(s,h,w,v,colour,u,t,out=.08)=>box(s,h,w,v,colour,out,.11,26,u,t);
  function pane(s,h,w,v,n=2,colour=blue,frame=ink,split=.35,out=.19) {
    box(s,h,w,v,frame,out,.14);
    // Recess the glazing between the returns. All projections use roadRoom.
    for(const side of [-1,1])box(s+side*(w*.5-.034),h,.068,v,frame,out+.087,.108);
    box(s,h-v*.5+.022,w+.036,.078,'#798088',out+.167,.193);
    box(s,h-v*.5-.014,w+.036,.032,'#434951',out+.174,.03);
    box(s,h+v*.5-.022,w,.056,frame,out+.113,.134);
    const pitch=(w-.108)/n;
    for(let j=0;j<n;j++) {
      const x=s+(j-(n-1)/2)*pitch;
      if(j)box(x-pitch*.5,h,.047,v-.074,frame,out+.076,.095);
      box(x,h,pitch-.062,v-.16,colour,out+.025,.042,25,((j+3)*17+i*7+Math.round(h*9))%19/19);
    }
    if(split) box(s,h+v*(split-.5),w-.04,.056,frame,out+.057,.043);
  }
  function text(s,h,w,v,label,bg,c=light,d=.25) {
    signs.add(bg?'paper':'glass',{s:label,n:label,bg,c,f:'black'},...pos(s,h,0),nx,nz,w,v,d,.87);
  }
  function canopy(s,w,h,colour,reach=.79) {
    reach = Math.min(reach,room(s,w,reach+.02)-.02);
    if (reach<.12) return;
    // Sheet, fascia, two end stays.
    const C=col(colour), p=(x,d)=>pos(s+x*w/2,h-d*.32,d);
    g.cur.color=[C.r,C.g,C.b];
    g.cur.aS=[24,.25,1,0];g.cur.aU=[0,0,1,1];
    g.quad(p(-1,reach),p(1,reach),p(1,.02),p(-1,.02),[.305*nx,.952,.305*nz]);
    g.quad(p(-1,.02),p(1,.02),p(1,reach),p(-1,reach),[-.305*nx,-.952,-.305*nz]);
    box(s,h-reach*.32-.067,w,.148,colour,reach+.02,.04);
    // Sewn hems follow the slope. End stays and hinges remain within the
    // measured projection even on the narrowest pavement.
    const lower=h-reach*.32-.067;
    box(s,lower-.056,w,.016,'#f0dcc1',reach+.023,.009);
    const bolt=(a,b,r,c)=>{
      const tone=col(c);
      g.cur.color=[tone.r,tone.g,tone.b];
      g.tube(a,b,r,r,6,true);
    };
    const count=Math.ceil(w/.88);
    for(let i=1;i<count;i++){
      const u=i*2/count-1;
      const a=p(u,.024),b=p(u,reach);
      a[1]+=.006;b[1]+=.006;
      bolt(a,b,.006,'#846d61');
    }
    for(const t of [-1,1]){
      const x=s+t*(w/2-.14);
      const hinge=pos(x,lower+.026,reach-.038);
      box(x,lower+.046,.038,.042,ink,reach,reach);
      bolt(pos(x,h-.025,.055),hinge,.017,'#727368');
      bolt(pos(x,lower-.19,.055),hinge,.014,'#535250');
      box(x,lower-.112,.075,.27,'#383732',.075,.045);
      box(x,lower+.024,.08,.06,'#b2a997',reach-.025,.06);
    }
  }
  // Inset glazing with a circular or semi-elliptical head.
  function arc(s,h,w,v,colour,half=false,out=.18) {
    const limit=room(s,w,out);
    if(limit < .012) return;
    out=limit;
    const c=col(colour), p=t=>pos(s+w*Math.cos(t),h+v*Math.sin(t),out);
    g.cur.color=[c.r,c.g,c.b];
    g.cur.aS=[24,.3,1,1];
    g.cur.aU=[0,0,1,1];
    const n=half?12:24;
    for(let k=0;k<n;k++) g.tri(pos(s,h,out),p(k*Math.PI/12),p((k+1)*Math.PI/12),[nx,0,nz]);
  }
  function trim(x0,y0,x1,y1,h,d,colour){
    const c=col(colour);
    g.cur.color=[c.r,c.g,c.b];g.cur.aS=[24,.25,1,0];g.cur.aU=[0,0,1,1];
    g.quad(pos(x0,y0,d),pos(x1,y1,d),pos(x1,y1+h,d),pos(x0,y0+h,d),[nx,0,nz]);
  }
  return {L,box,tiles,pane,text,canopy,arc,trim};
}

const boards={
  '세븐일레븐':['#f8faf3','#16715a','7-ELEVEN'],
  '터공인중개사사무소':['#ebd962','#243751'],
  '오늘도참예쁘다':['#efe4d1','#694738'],
  '동서상사BYCTRY':['#ffffff','#c72630','BYC   동서상사   TRY'],
  '황금당':['#367c8a','#fff8de','황 금 당'],
  '보떼화장품':['#d8bacb','#684758','BEAUTÉ'],
  '스파이더':['#8c8e93',light,'SPYDER'],
  '까스텔바쟉':['#32394c',light,'Castelbajac'],
  'CU':['#672e85','#a7e12e','CU'],
  '강릉장칼국수 & 국밥':['#faf9f4','#312022','강릉 장칼국수 & 국밥'],
  '우쿠야':['#39241b','#bed78c'], '태평양기사식당':['#4f281c','#f6bc52'],
  '이레베이커리':['#372d29','#ffbf86'], '태백김약국':['#77aa42',light,'태백 김 약국'],
  'MG새마을금고':['#154997',light,'MG 새마을금고       태백 · 역전지점'],
  '태백현대의원':['#eeeeee',ink,'태 백  현 대 의 원'],
  '역전복권방 & 휴대폰':['#3f5475',light,'복권판매점  휴대폰'],
  '한우애':['#ffcc40','#922e19'], '황원이용소':[light,'#9e4039','이 용 소'],
  '하이얀세탁소':[light,'#216754'], 'GS25':['#332e2d','#8bdeee','GS25'],
  '대명식육실비식당':['#592c24','#f6c647'], '황소실비':['#382723','#fff2cc'],
  '네일화장품':['#32343a',light], '밝은눈안경원':['#532032',light,'밝은눈 안경 · 콘택트'],
  '카페띠아모':['#272527','#e5d9b7','caffè TIAMO'], '대황지약국':['#309bc4',light,'대 황 지 약 국'],
  '빽다방':['#ffbf0e','#1c3866','빽 다 방'], '테라':['#454458',light,'Q. TERRA  테라'],
  '서광지업사':['#faf6ef','#26252b'], '로사네트워크':['#fad634','#af1d30','휴 대 폰 아 울 렛'],
  '내가본싸롱화':['#817a73',light,'내가본 싸롱화  수입'], '태백꽃집':['#62564d','#f1dc93']
};

export function dressStreet(c,b,signs) {
  const face=i=>wall(c.f,signs,b,i);
  const {L,box,tiles,pane,text,canopy}=face(b.front);
  const top=b.hb, base=b.g0, id=b.i;
  const band=(s,h,w,v,n)=>pane(s,h,w,v,n,'#325976','#202a33',.62);
  if (id===1076) {
    const red='#a42f39', wine='#672632', frame='#39696d';
    tiles(0,(top+3.8)/2,L,top-3.8,'#e0e4df',1.25,.84);
    pane(0,5.25,L-.5,2.48,6,'#65949c',frame,0);
    for(const side of [-1,1]) {
      pane(side*L*.29,8.6,2.1,1.53,2,blue,light,0);
      pane(side*L*.29,11.85,2.1,1.53,2,blue,light,0);
    }
    box(0,3.37,L,1.28,red,.22,.20);
    text(-L*.39,3.37,L*.19,.97,'원조  한우전문',red,'#f8da80',.241);
    text(L*.08,3.37,L*.72,1.2,'태 성 실 비 식 당',red,light,.244);
    for(let j=-1;j<=1;j++) canopy(j*L/3,L/3-.07,2.79,wine,.99);
    const e=b.ten[0];
    if(e) text(e.s+e.door.offset,2.39,3.65,.27,'건물 뒤 주차장 이용하세요',red,light,.12);
    return;
  }
  if (id===1168) {
    const green='#163b35', slate='#263743';
    const v=top-base;
    tiles(0,base+v/2,L,v,'#bec6c6',1.3,.67);
    pane(0,base+v*.20,L-.45,v*.35,13,'#386174',slate,0);
    pane(0,base+v*.76,L-.45,v*.34,12,'#234657',slate,0);
    for(const {s,w,t} of b.ten) {
      const cafe=t.n==='뚜레쥬르';
      box(s,3.35,w-.03,1.35,green,.25,.22);
      text(s,3.35,w*.91,1.03,cafe?'TOUS les JOURS  Café':'죽이야기',green,'#f8f4db',.28);
      canopy(s,w-.12,2.72,cafe?'#aa9e86':green,.79);
      for(const side of [-1,1]) box(s+side*(w/2-.12),1.4,.19,2.8,green,.18,.17);
    }
    const y=base+v*.466;
    box(0,y,L*.63,1.22,light,.26,.22);
    text(-L*.094,y,L*.32,1.02,'아맛나',light,ink,.28);
    text(L*.145,y,L*.15,1.02,'포차',light,'#b82737',.28);
    text(0,base+.56,4,.32,'2층    아 맛 나 포 차    2층',slate,light,.31);
    box(0,top-.15,L,.91,slate,.22,.24);
    text(L*.28,top-.15,L*.35,.75,'미뉴에트  Minuet',slate,light,.25);
    return;
  }
  for(const e of b.ten) {
    const f=face(e.i), {s,w,t}=e, [bg,fg,label]=boards[t.n] || [ink,light];
    const high=id===123 || id===4850, h=high?1.32:id===206?1.04:.94;
    const y=id===4850?3.55:Math.min(base-.38,high?3.45:3.26);
    if (id===730) {
      f.text(s,y,w*.33,h,'우리동네','#fdf8ee','#a32232');
      for (const side of [-1,1])
        f.text(s+side*w*.329,y,w*.326,h,side<0?'주방 · 생활용품':'생활 잡화 전문점','#c22e3c','#fff8ed');
      f.canopy(0,L-.14,2.81,'#cc3d27',1.12);
      f.tiles(0,(top+3.83)*.5,L,top-3.83,'#dcdbd6',.31,.63);
      for (const floor of [5.05,8.23]) for(const j of [-1,0,1])
        f.pane(j*L/3,floor,L*.295,1.54,3,'#809396','#3e4548',0);
      continue;
    }
    if (id===3805) {
      f.text(s,y-.19,w-.12,.84,'태양세탁소','#d5e2e9','#1e506c');
      f.box(0,3.23,L,.12,'#596476',.28,.27);
      continue;
    }
    if(id===579) {
      f.tiles(0,(top+3.2)*.5,w,top-3.2,'#c4c2b9',1.1,.68,.075);
      f.pane(0,top*.71,w-.8,Math.max(1.45,top*.46-1.04),9,'#558086','#aaa99e',.7,.17);
      for(const j of [-1,1]) f.pane(j*w*.32,1.54,w*.275,2.41,3,'#285756','#b6b3aa',.8,.18);
      f.box(0,3.43,w-.71,1.04,'#009874',.29,.17);
      f.text(-.69,3.43,6.9,.88,'NH  태 백 농 협','#009874',light,.32);
      f.text(w*.35,3.43,1.73,.39,'황지지점','#009874',light,.32);
      continue;
    }
    if(id===672) {
      f.box(0,3.4,w,.94,'#272c32',.31,.28);
      f.text(0,3.39,Math.min(6.6,w-.5),.73,'MG 새마을금고','#272c32',light,.345);
      f.box(0,3.96,w,.14,'#434950',.35,.34);
      const height=top-3.85;
      f.pane(0,4.04+height/2,w-.05,height,8,'#42767d','#263b43',0,.27);
      for(let k=1;k<5;k++)f.box(0,4.04+height*k/5,w,.043,'#263b43',.30,.052);
      for(const s of [-1,1])f.box(s*(w-.2)/2,top/2,.2,top+.35,'#3a4148',.335,.25);
      continue;
    }
    if(id===1305) {
      f.tiles(s,3.89,w,2.02,'#583b2f',.127,2.02,.26);
      f.text(s,3.81,w*.83,.73,t.n,null,t.n==='황소식육점'?'#ffce93':'#a6dced',.31);
      if(t.n==='대림만물')f.canopy(s,w-.03,2.91,'#92292b',.78);
      continue;
    }
    if(id===857 && t.n==='동서상사BYCTRY') {
      f.box(s,y,w-.045,h,'#fff',.26,.18);
      continue;
    }
    f.text(s,y,w-.045,h,label||t.n,bg,fg);
    if(t.n==='강릉장칼국수 & 국밥') {
      for(const side of [-1,1]) f.canopy(s+side*w/4,w*.435,2.81,'#c71e26');
      for(const k of [-1,0,1]) f.box(s+k*(w/2-.16),1.4,.29,2.8,light,.17,.14);
    }
    const colour={'한우애':'#cb5541','대명식육실비식당':'#ad2522','빽다방':'#213e85',
      '테라':'#8e5366','서광지업사':'#742432','내가본싸롱화':'#138583','태백꽃집':'#138583'}[t.n];
    if(colour) f.canopy(s,w-.13,y-h/2+.05,colour,t.n==='태백꽃집' ? .34 : t.n==='빽다방' ? .42 : .83);
    if(t.n.endsWith('약국'))f.text(s-w*.32,1.62,.78,.89,'약',null,'#c62e23',.063);
    if(t.n==='이레베이커리')f.text(s-w*.31,1.35,.54,1.9,'제\n과\n점',light,'#ac2c29',.075);
  }
  if (id===55) {
    const pink='#d2a89e',red='#96575b';
    tiles(0,6.58,L,5.1,pink,.22,.24);
    pane(0,6.45,L-.41,2.8,16,'#536473','#787678',.76);
    for(const h of [4.77,8.07,8.88]) box(0,h,L,.18,red,.27);
    const ads=['명품수선세탁','앤필라테스','쟝글리졔'];
    for(let j=0;j<3;j++)text((j-1)*L/3,7.54,L/3-.35,.95,ads[j],
      ['#252834','#ece699','#f4ebdd'][j],j===0?light:ink,.36);
    box(0,5.04,4.23,8.27,red,.37,.37);
    pane(0,5.26,3.75,7.3,4,'#577478',frost,.43,.42);
    face(3).arc(0,8.92,2.11,1.72,red,true,.36);
    face(3).arc(0,8.92,1.73,1.39,'#728b8c',true,.41);
    text(0,4.28,4.15,.91,'청솔상가','#343137',light,.54);
    const north=face(4);
    north.tiles(0,4.5,north.L,9,pink,.21,.24,.18);
    for(const h of [3.45,7.86,8.78])north.box(0,h,north.L,.17,red,.24);
    north.pane(-7,5.6,6.5,1.85,4,'#577578',frost,0,.24);
    north.pane(5.06,4.92,3.4,2.01,2,blue,ink,0,.24);
    north.text(-7.14,7,8.59,1.16,'앤필라테스','#eadb61',ink,.37);
    north.text(-6.65,2.96,9.4,1.1,'터공인중개사사무소','#483736',light,.38);
    north.text(7.1,5.04,8.3,1.61,'수제돈까스 쌍둥이네','#e4d34d',ink,.36);
    north.box(2.12,4.25,.21,8.43,'#918983',.36,.21);
  } else if(id===857) {
    tiles(0,5.28,L,3.32,'#b7b1a7',.35,.4);
    pane(0,5.46,L-.62,1.96,6,'#6e858c','#babdb8',.74);
    text(-2.54,5.49,5.17,1.23,'스잔나 웨딩클럽','#34545d',light,.29);
    text(-3.4,3.32,2.07,.88,'BYC','#fff','#cf2738',.35);
    text(-.21,3.32,1.8,.88,'TRY','#fff','#e07627',.35);
    canopy(1.31,3.21,2.81,'#bc5f79',.61);
  } else if (id===206) {
    tiles(0,(top+1+base)/2,L,top+1-base,'#84595b',2.11,.83);
    band(0,5.46,L,3.04,21);
    box(0,7.04,L,.105,ink,.26,.30);
    for(const h of [8.86,12.09]) for(let j=0;j<6;j++)
      pane((j-2.5)*L/6,h,1.60,1.25,2,'#44606a',frost,.39);
    for(let j=0;j<4;j++)
      text((j-1.5)*L/6,13.85,1.78,1.81,'태평모텔'[j],null,'#e5e4ed',.24);
    box(0,top+.98,L+.08,.18,'#242626',.31,.36);
    // The upper storey sits behind the coping, screened along its terrace.
    pane(-L*.098,top+2.29,L*.805,2.59,13,'#5e5958','#aca7a0',.24,.13);
    box(-.09*L,top+3.63,.82*L,.11,'#383b38',.24,.46);
    tiles(L*.405,top+2.1,L*.19,2.08,'#815557',1.9,.8);
    pane(L*.405,top+2.11,1.58,1.19,2,blue,frost);
  } else if(id===1209) {
    tiles(0,8.33,L,10.27,'#454446',.32,.12);
    for(const h of [4.81,7.65]) for(let i=0;i<3;i++)
      pane((-.34+i*.265)*L,h,L*.234,1.37,3,'#283753',ink);
    pane(L*.395,6.25,1.32,5.63,1,'#273553',ink);
    for(let j=-1;j<=1;j++)pane(j*3.05,10.57,j===-1?.62:1.28,.87,1,blue,ink);
    text(0,9.18,8.45,1.32,'테라피',null,'#dfc893');
    text(L*.457,7.53,.78,5.95,'엘\n도\n라\n도\n·\n쉼\n터',light,'#844522',.32);
  } else if(id===575) {
    tiles(0,6.86,L,7.26,'#d7d5d0',.77,.84);
    for(let j=0;j<7;j++) {
      const x=(j-3)*L/7;
      for(const h of [5.06,8.08])pane(x,h,L/7-.49,1.65,3,'#40656b','#8e9592',0);
      if(j!==3) {
        tiles(x,1.67,L/7+.01,3.39,'#d2d1cb',.8,.86);
        pane(x,1.67,L/7-.51,1.53,2,'#2a494a','#858681',0);
      }
      box(x,2.76,L/7-.29,.115,'#aaa99e',.58,.61);
    }
    box(0,10.42,L,.16,'#a28f76',.31,.38);
  } else if(id===1996) {
    box(0,6.86,L,6.86,'#d8ac75',.075,.12);
    for(let j=0;j<4;j++)for(const h of [5.21,8.28])
      pane((j-1.5)*L/4,h,2.21,1.41,3,'#748889',frost,0);
    for(let i=0;i<=4;i++)box((i-2)*(L-.33)/4,6.85,.34,6.54,'#ab6c56',.37,.38);
    for(const h of [3.67,6.51,9.59])box(0,h,L,.58,'#ac6f58',.38,.4);
  } else if(id===400) {
    for(const j of [3,0]) {
      const f=face(j), width=f.L;
      f.pane(0,5.05,width,3.04,Math.round(width/1.34),blue,coal,.67);
      f.tiles(0,7.53,width,1.89,'#e0dcd2',1.75,.9);
      f.box(0,8.51,width+.19,.135,'#a88f5e',.27,.32);
      if(j===0) {
          f.box(-width*.34,9.21,.084,1.53,coal,.15,.08);
          f.text(-width*.34,9.73,2.04,1.08,'GS25','#262e3b','#81d9ed',.23);
        f.pane(0,1.38,width,2.69,6,'#829c9f',frost,.32);
        f.text(0,3.26,width,.97,'GS25','#352f30','#87dcef');
        f.box(0,.58,width,.15,'#47b5b8',.24,.07);
      }
    }
    for(const side of [-1,1])box(8.1+side*3.8,3.43,2.94,.085,'#43acc6',.30,.07);
  } else if(id===389) {
    const f=face(2);
    f.tiles(0,base/2,f.L,base+.05,'#afa99f',6.2,.21);
    f.box(0,base-.18,f.L,.42,'#402e28',.22,.27);
    f.box(0,.39,f.L,.83,'#46332b',.28,.30);
    for(let j=-1;j<=1;j++) {
      const x=j*f.L*.309;
      f.box(x,2.15,2.37,2.46,'#392a24',.20,.17);
      f.pane(x,2.15,1.87,1.97,2,'#263232',frost,0,.245);
      f.text(x,2.16,1.4,1.06,'황소실비',null,'#ded2ae',.315);
    }
    for(let j of [-1,1]) f.box(j*(f.L/2-.16),base/2,.29,base,'#402e27',.245,.26);
    const side=face(1);
    side.tiles(0,base/2,side.L,base,'#a59b92',5,.20);
    side.pane(0,2.05,side.L-.98,2.58,5,'#394643','#473630',0);
    side.text(0,2.12,6.23,1.22,'황 소 실 비','#eee6d9','#5d2018',.31);
    canopy(0,L-.18,2.86,'#443531',1.27);
  } else if(id===123) {
    tiles(0,7.62,L,7.68,'#ad8377',.155,.28);
    for(let j=0;j<6;j++) for(const h of [5.16,8.84])
      pane((j-2.5)*L/6,h,L/6-.44,1.93,4,'#526472','#524344',.42);
    text(L*.315,6.75,L*.34,1.3,'밝 은 안 과 의원','#2b9ed0');
    text(L*.435,2.58,.88,2.66,'밝\n은\n안\n과','#217eb2');
  } else if(id===810) {
    const side=face(5);
    side.tiles(0,6.52,side.L,6.2,'#bdb9b3',1.21,.75);
    for(const h of [5.1,8.12])side.pane(0,h,side.L-.8,1.77,6,'#747f8c',frost,.75);
    side.text(-side.L*.37,5.43,1.2,3.02,'산\n재','#f3f0ea',ink,.33);
    tiles(0,6.91,L,7.26,'#d3c8b9',.9,.72);
    for(const h of [5.02,8.16])for(let j=0;j<3;j++){
      const x=(j-1)*L/3;
      pane(x,h,L/3-.38,1.71,3,'#7a8c9c',frost,0);
      text(x,h,2.81,.91,[['폐암  위로금','근골격계','광업소'],['난청  직업병','진폐등급','폐질환']][h>6?1:0][j],'#324357',light,.28);
    }
    text(0,6.62,L*.91,.85,'진폐 · 산재 상담      2,3층','#344b80');
  } else if(id===850 || id===6364) {
    tiles(0,4.83,L,3.05,'#353a46',.48,3.2);
    pane(0,4.76,L*.58,1.66,3,'#3b5160',frost,0);
    if(id===850)text(0,3.02,L,.71,'옐로베베  2층','#e7e2d8',ink);
  } else if(id===4850) {
    text(0,4.93,L-.03,1.48,'스마트폰 할인전문점','#eacd2c','#921f22',.255);
  } else if(id===1144) {
    for(const i of [6,0,1,2]) {
      const f=face(i);
      f.tiles(0,6.85,f.L,7.37,'#dacfc0',.17,.24);
      const cols=Math.max(1,Math.round(f.L/3.25));
      for(const h of [5.15,8.44])for(let k=0;k<cols;k++)
        f.pane((k+.5-cols/2)*f.L/cols,h,f.L/cols*.65,1.44,2,'#41515d','#ede6d7',0);
      if(i===0 || i===1)f.canopy(0,f.L,2.83,'#178580');
    }
    const f=face(6);
    f.text(0,6.48,5.8,.91,'민 치 과 의원',null,'#fbe39c');
    f.text(0,9.71,5.81,.79,'미주헤어샵','#aea39a','#793c54');
    face(2).text(0,6.61,6.82,1.07,'민 치 과 의원',null,'#ffe3a2');
  }
}
