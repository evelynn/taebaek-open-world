import { THREE, TAU, std } from './core.js';

// The first destination also supplies the opening camera. Position is on foot.
export const events = {
  spring: [
    ['태백 천상의 산나물축제','4.24–26 장성 탄탄마을 · 문화광장 체험전',566,-847,14],
    ['태백단오','6.15–21 · 황지연못 본행사 6.19–21',560,-875,17]
  ],
  summer: [
    ['한강·낙동강 발원지 축제','7.25–8.2 · 황지연못 야간 공연',566,-853,20],
    ['흠뻑놀장','물놀이장과 미끄럼틀',636,-822,13],
    ['쿨 시네마 페스티벌','7.24 당골광장 · 시내 야외 상영관',604.7,-866,20.3],
    ['태백 해바라기 축제','구와우마을 · 시내 해바라기 정원',603.8,-853,15]
  ],
  autumn: [
    ['태백제','10.3–4 · 태백시청 앞 동별 대항전과 시민가요제',138,190,16],
    ['태백 상생 페스타','11.14–15 · 황지연못 문화광장 장터',565,-848,17.7]
  ],
  winter: [
    ['태백산 눈축제','2027.1.30–2.9 예정 · 문화광장 눈조각 체험전',565,-848,14],
    ['황지연못의 크리스마스','별빛 트리와 눈꽃 조명 산책길',565,-847,19]
  ]
};

export function previewSeason(cam,k,t) {
  const [x,y,z,u,v,w] = {
    spring:[580,45,-827,562,40,-855],
    summer:[573,43,-851,562,40.7,-869],
    autumn:[147,57,187,133,54,164],
    winter:[569,42.8,-842,561.5,41.4,-856]
  }[k];
  cam.fov=47;
  cam.updateProjectionMatrix();
  cam.position.set(x+Math.sin(t*.11)*2.8,y+Math.sin(t*.14)*.5,z);
  cam.lookAt(u,v,w);
  return {x:u,y:v,z:w};
}

function light(f,x,z,h,power,reach) {
  (f.S.glow ||= []).push([x,f.y(x,z)+h,z,power,reach,h]);
}

function spring(f) {
  const x=559,z=-881,y=f.y(x,z);
  const palette=['#3162a5','#faf1d8','#c84437','#423a45','#f3bd4e'];
  const a=f.pole(x-4,z,5), b=f.pole(x+4,z,5);
  f.string(a,b,.45,'lantern',palette,.84);
  f.tent(x,z,0,'태백단오  ·  단오선 만들기',{w:4,c:'#246c6b',tc:'#ae3534'});
  const m=f.S.c;
  // Folded paper fans with alternating slopes and bamboo ribs.
  for(let j=-1;j<=1;j++) {
    const base=[x+j*1.14,y+.82,z+1.67];
    let last;
    for(let i=0;i<=18;i++){
      const t=(i-9)*.135,p=[base[0]+.55*Math.sin(t),base[1]+.55*Math.cos(t),base[2]+(i%2)*.065];
      if(last) m.c(palette[(Math.floor(i/4)+j+5)%5]).tri(base,last,p);
      m.c('#c0914c').tube(base,p,.008,.005,4);
      last=p;
    }
  }
  f.spot({type:'fest',name:'단오 부채',text:'오방색 한지를 접어 부채를 만듭니다. 황지연못에 초여름 바람이 붑니다.',x,z:z+3});
  f.spot({type:'fest',name:'탄탄마을 산나물 체험전',text:'장성 탄탄마을에서 나는 곰취와 두릅을 맛보는 시내 체험전입니다.',x:566,z:-851});
}

function summer(f) {
  const {m,obj}=f.S, x=604.9,z=-876,y=f.y(x,z);
  m.c('#172337').box(x,y+3.2,z,3.90,2.26,.17);
  for(let i=-4;i<=4;i++) f.solid(x+i*.87,z,.5,5.55);
  for(const s of [-3.5,3.5]) m.c('#38485d').box(x+s,y+1,z,.11,1.2,.12);
  // An original continuous mountain panorama. World coordinates keep the screen stable.
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(7.4,4.15),
    std({color:0xffffff,roughness:.9},{key:'outdoorcinema',snow:false,color:`
      vec2 uv=(vWP.xy-vec2(604.9,${(y+3.2).toFixed(3)}))/vec2(7.4,4.15);
      vec3 c=mix(vec3(1.,.39,.19),vec3(.035,.13,.41),smoothstep(-.2,.5,uv.y));
      float d=length((uv-vec2(.17,.13+.045*sin(uTime*.19)))*vec2(1.92,1.));
      c+=vec3(1.,.68,.2)*(1.-smoothstep(.104,.109,d));
      for(int i=0;i<4;i++){
        float j=float(i), p=uv.x*7.+uTime*(.07+.05*j)+j*4.3;
        float h=.05-.112*j+.084*sin(p)+.035*cos(p*2.7)+.018*sin(p*5.3);
        c=mix(c,mix(vec3(.33,.14,.21),vec3(.012,.045,.103),j/3.),1.-smoothstep(h-.003,h+.003,uv.y));
      }
      diffuseColor.rgb=c*.15;
      totalEmissiveRadiance+=c*(.86+.34*uNight);`}));
  screen.position.set(x,y+3.2,z+.19);
  obj.add(screen);
  f.board(x,y+5.88,z,7.48,.88,0,f.text('쿨 시네마  ·  고원의 저녁',{bg:'#10233d',fg:'#fff0bc'}));
  f.chairs(x,z+5,0,6,3,'#126787');
  light(f,x,z+2,3.6,1.2,13);
  f.spot({type:'fest',name:'쿨 시네마',text:'당골광장 쿨 시네마를 기념하는 시내 상영관입니다. 고원의 노을을 감상해 보세요.',x,z:z+8,r:4});
  // Two raised beds, with a clear path down the middle.
  for(const side of [-1,1]){
    const X=603.8+side*2.25,Z=-856,Y=f.y(X,Z);
    m.c('#835336').box(X,Y+.13,Z,1.38,.19,1.23);
    m.c('#47372e').box(X,Y+.32,Z,1.31,.04,1.16);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      f.solid(X+i*.9,Z+j*.86,.48,1.1);
      const px=X+i*.9+f.r()*.19,pz=Z+j*.86+f.r()*.18,h=Y+1.5+f.r()*.52-j*.27;
      const P=[px,h,pz];
      m.c('#568234').tube([px,Y+.3,pz],P,.026,.018,5);
      for(const s of [-1,1])m.c('#709442').quad([px,h-.5,pz],[px+.18*s,h-.31,pz-.1],[px+.35*s,h-.35,pz],[px+.17*s,h-.35,pz+.14]);
      for(let n=0;n<15;n++){
        const q=(a,r,d)=>[px+Math.cos(a)*r,h+Math.sin(a)*r,pz+d],a=n*TAU/15;
        m.c(n%2?'#ffb410':'#ffdb35').quad(P,q(a-.22,.185,.02),q(a,.27,.05),q(a+.22,.185,.02));
      }
      m.c('#683513').tube([px,h,pz-.03],[px,h,pz+.05],.11,.095,12,true);
    }
  }
  f.spot({type:'fest',name:'구와우 해바라기 정원',text:'구와우마을의 해바라기밭을 담은 작은 정원입니다.',x:603.8,z:-856});
}

function autumn(f) {
  f.arch(565,-845,0,['태백 상생 페스타','황지연못 문화광장'], '#b54f32','#f6b33f');
  const colors=['#913747','#166457','#bf5c2e'];
  for(let i=0;i<6;i++){
    const side=i<3?-1:1, z=-864+i%3*5;
    f.tent(565+side*7,z,-side*Math.PI/2,
      ['영수증 교환소','태백 한우','고원 사과','전통시장 장터','산나물 반찬','메밀전병'][i],{
        w:4,c:colors[i%3],tc:colors[(i+1)%3],menu:i?'food':null,
        goods:i?(...p)=>f.baskets(...p,['#cc492b','#f6ae36','#688d38']):null
      });
  }
  for(const z of [-866,-859,-852])
    f.string(f.pole(560,z,5),f.pole(570,z,5),.68,'bulb',['#ffd183','#ffedbf'],.6);
  f.spot({type:'fest',x:560,z:-864,name:'상생 페스타',text:'태백 가게에서 받은 영수증을 들고 장터를 찾은 시민들이 줄을 섭니다.'});
}

function christmas(f) {
  const {m,l,w,pts}=f.S, x=565,z=-855,y=f.y(x,z);
  const point=(a,h,r)=>[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r];
  f.solid(x,z,2.32,8);
  m.c('#694628').tube([x,y-.2,z],[x,y+6.9,z],.36,.12,10);
  const bulb=new THREE.SphereGeometry(.104,8,6), mat=new THREE.Matrix4();
  for(let j=0;j<8;j++){
    const h=.92+j*.775,r=2.63-j*.286;
    m.c(j%2?'#195442':'#103d33').tube([x,y+h,z],[x,y+h+1.91,z],r,.02,19,true);
    for(let i=0;i<19;i++){
      const a=TAU*i/19+j*.37, tip=point(a,h-.08-.18*f.r(),r*1.05);
      const edge=(s,d=0)=>point(a+s*.19,h+.4+d,r*.81);
      m.c(i%2?'#19614c':'#235743').quad(edge(-1),tip,edge(1),point(a,h+1.34,r*.28));
      if(i%3!==1) w.c('#86bde9').quad(edge(-1,.045),[tip[0],tip[1]+.06,tip[2]],edge(1,.045),point(a,h+.78,r*.63));
      const p=point(a,h+.16+.09*Math.sin(a*4),r*.97);
      l.c(i%3?'#ffd476':'#e04b36').add(bulb,mat.makeTranslation(...p));
      pts.push([...p,i%3?'#ffda8c':'#fc5144']);
    }
  }
  for(let i=0;i<10;i++){
    const star=j=>{let a=j*Math.PI/5,r=j%2?.34:.8;return [x+Math.sin(a)*r,y+8.54+Math.cos(a)*r,z]};
    l.c(i%2?'#ffe78e':'#ffb52d').quad(star(i),[x,y+8.54,z+.24],star(i+1),[x,y+8.54,z-.24]);
  }
  pts.push([x,y+8.54,z,'#ffeeb2']);
  for(let i=0;i<12;i++){
    const p=point(i*TAU/12,.32,1.93);
    m.c(['#bd3334','#457b74','#ca8034'][i%3]).box(...p,.35,.33,.36);
    m.c('#ffdfa1').box(...p,.064,.34,.37);
    m.box(...p,.36,.34,.055);
  }
  for(const s of [-1,1])light(f,x+s*1.7,z,3.2,.78,10);
  f.spot({type:'fest',name:'황지연못 성탄 트리',text:'별빛 아래에 작은 소원을 남겨 보세요. 태백산 눈축제의 눈조각도 광장에 전시되어 있습니다.',x,z:z+3.3,r:3.6});
}

export function decorateSeason(f) {
  ({spring,summer,autumn,winter:christmas})[f.S.k](f);
}
