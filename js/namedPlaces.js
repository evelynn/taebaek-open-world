// Street observations for named map points. Keys refer to world building IDs.
// Reference links and uncertainty are recorded in resource/places/catalog.js.
import { col as colour } from './core.js';
import { wall } from './roadview.js';

export const finishes = {
  133: '#d7cebc', // 태백시 공공산후조리원
  27: '#e3dfd3', // 옛 강원관광대학교 본관
  282: '#e9e6df', // 하이마트 도로 쪽 매장
  329: '#927461', // 힐탑모텔
  593: '#e2e3de', // 이지스모텔
  236: '#393e44', // 성지사우나
  347: '#c0bdb7', // 황연동 행정복지센터
  324: '#e7deca', // 삼수동 행정복지센터
  114: '#964b39', // 태백운전면허시험장
  8: '#e8dec6', // 태백시보건소
  264: '#e4bfbe', // 동아모텔
  1730: '#444348', // 국민은행 태백점
  225: '#dcdad3', // 신한은행
  430: '#e8e5dc', // 엠모텔
  536: '#b17a4c', // 태백황지동우체국
  488: '#b16a59', // 패스텔모텔
  486: '#b84b37', // 중앙어린이집
  447: '#829fa1', // 하정사우나
  162: '#44484c', // NH농협은행 태백시지부
  557: '#e1ddd4', // 황지치과의원
  57: '#b7bfc2', // 태백우체국
  6083: '#d4c0ab', // 고용노동부 태백지청
  139: '#d2d1cb', // 진의원
  103: '#d6a38d', // 문민규정형외과
  1267: '#414248', // 홍현관동물병원
  105: '#536560', // 한국광해광업공단 강원지사
  28: '#aa6954', // 황지초등학교
  30: '#e2dccf', // KT 태백지사
  611: '#d9d9d3', // 황지지구대
  429: '#c6cbce', // 태백시법원·태백등기소
  9: '#b3b8b8', // 태백농협 본점
  6072: '#b77447', // 태백시의회
  228: '#9aabad', // 황지청소년장학센터
  321: '#d1a3a1', // 청솔사우나
  68: '#e4e1da', // 신태백병원
  215: '#954c3c', // 태백장로교회
  239: '#98503f', // 태백연동장로교회
  62: '#a5aaad', // JM휘트니스
  241: '#c1c6c7', // 동해삼척태백축협
  246: '#dadbd5', // 아센PC
  247: '#dfdfda', // 태백진폐복지회관
  285: '#e2e0da', // 태백문화원
  16: '#e3ddd1', // 다이소 롯데슈퍼태백점
  118: '#b2b4b6', // 고원웨딩홀
  793: '#c0bfbd', // 성은어린이집
  32: '#f5ce59', // 하늘빛유치원
  328: '#e3e1da', // 상장동 행정복지센터
  14: '#e6e5dd', // 상장중학교
  33: '#cc9d5b', // 태서초등학교
  473: '#c1ccc5', // 아르데코모텔
  135: '#d6d6d2', // 태백소방서 임시청사
  181: '#c4bfbb', // 태백관광호텔 카스텔로리젠시
  1823: '#dcb398', // 푸른약국
  287: '#c9cacf', // 리베라모텔
  444: '#b6a9a6', // 태백시보훈회관
  43: '#e2ded2', // 태백시 평생학습관
  121: '#eceae6', // 태백산소드림도서관
  35: '#ce822d', // 태화마트
  83: '#6d706c', // 태백마트
  71: '#e6e2dd', // 다이소 태백황지점
  88: '#e7e5e0', // 하이마트 태백점
  314: '#d6cfc1', // 태백시장애인복지회관
  530: '#e2dbcd', // 삼척MBC 태백지사
  198: '#d9d9d7', // 삼척세무서 태백지서
  60: '#b26651', // 태백노인전문요양원
  959: '#373939', // 태백새마을금고
  431: '#e2e3df', // 화전119안전센터
  29: '#b67470', // 태백순복음교회
  97: '#edeae3', // 제칠일안식일예수재림교회
  109: '#ecebe7', // 루아교회
  786: '#47464b', // 시대장모텔
  591: '#e8dea7', // 황연어린이집
  66: '#384761', // 영플라자
};

// Preserve the ground floor's door bays and the heights of setback storeys.
// Upper panels replace procedural trim only on the edges they actually span.
const glass='#345f79', pool='#447c86', silver='#adb5b7', ink='#242e37', white='#e9e6df';
const fronts = new Set([593,225,430,162,557,139,1267,321,62,241,246,118,473,181,287,786,66]);
export function panelled(b,i) {
  if(b.i===3758 && i===1)return true;
  if(b.i===133 && (i===1||i===2))return true;
  if(b.i===27){
    const [x,z]=b.p[i], [u,t]=b.p[(i+1)%b.p.length], d=Math.hypot(u-x,t-z);
    return d>=8 && (u-x)/d>=.84;
  }
  return (i===b.front && fronts.has(b.i)) || (b.i===66 && [7,18,19].includes(i));
}

export function dressPlace(c,b,signs) {
  const id=b.i, top=b.hb, base=b.g0, tint=finishes[id];
  if (b.familyCentre) {
    const west=wall(c.f,signs,b,0);
    for(let i=0;i<b.p.length;i++) {
      const f=wall(c.f,signs,b,i);
      f.tiles(0,2.18,f.L,4.36,'#8a5142',.34,.11);
      f.tiles(0,(top+4.36)/2,f.L,top-4.36,'#353e49',.57,4.6);
      if(i===0 || f.L<4)continue;
      const n=Math.max(1,Math.floor(f.L/4.7));
      for(let k=0;k<n;k++) {
        const x=(k+.5-n/2)*f.L/n;
        f.pane(x,2.4,2.46,2.5,2,glass,ink,.72);
        f.pane(x,top*.62,1.91,top*.51,2,'#38717b','#292f39',0);
        for(let j=1;j<=2;j++)f.box(x,top*(.37+.166*j),1.92,.105,ink,.24);
      }
    }
    west.pane(0,1.54,4.4,3.09,4,'#234550',ink,.8);
    west.text(0,3.65,5.3,.63,'태백시 통합가족센터','#353e49');
    for(const s of [-5.1,5.1]) {
      west.pane(s,2.13,2.68,2.93,2,'#325762',ink);
      west.pane(s,10.1,4.35,9.1,3,'#31879a','#1d303c',0);
      for(let j=1;j<6;j++)west.box(s,5.5+j*1.51,4.32,.055,ink,.24);
    }
    west.pane(0,9.42,2.55,10.48,2,'#1b4456',ink,0);
    return;
  }
  if(id===228) {
    // Yellow entrance bay and the green glazed west face, seen from the park.
    for(const i of [6,8,10,11]) {
      const f=wall(c.f,signs,b,i);
      f.tiles(0,top/2,f.L,top,'#d8c6a8',2.1,1.17);
      if(i===6) {
        f.tiles(.57,10.3,5.25,10.55,'#efac2d',1.13,1.38,.144);
        for(const h of [7.6,12.75]) f.pane(0,h,f.L-.54,1.15,4,'#52746c',silver,0,.22);
        f.pane(0,1.56,4.08,3.15,4,'#304549',silver,.81);
        f.text(0,3.88,5.83,.81,'상장청소년문화의집','#c4b8a4','#21487c',.34);
      } else if(f.L>4) {
        f.pane(0,10.4,f.L-.25,10.1,Math.ceil(f.L/2.4),'#49807a',silver,0);
        for(let j=0;j<10;j++)f.box(0,5.45+j*1.09,f.L,.082,silver,.51,.39);
        for(let j=0;j<3;j++)f.pane((j-1)*f.L/3,2.19,1.63,1.68,1,'#619585',silver);
      }
    }
    return;
  }
  if(id===273) {
    for(let i=0;i<b.p.length;i++) {
      if(i===b.front)continue;
      const f=wall(c.f,signs,b,i);
      f.tiles(0,top/2,f.L,top,'#e2e2de',2.4,1.15);
      if(f.L>8) for(let j=-1;j<=1;j++)
        f.pane(j*f.L*.31,5.36,2.1,1.48,2,'#6b7c85',silver,0);
    }
    return;
  }
  if(id===3758) {
    const f=wall(c.f,signs,b,1);
    for(const s of [-1,1]){
      f.tiles(8*s,5.3,7.07,4.21,'#b77953',1.24,1.48);
      f.pane(8*s,5.67,2.44,1.48,2,'#77858b',white,0);
    }
    f.pane(0,5.44,8.36,2.63,5,'#465059',white,.67);
    f.box(0,3.62,9.4,1.12,'#523c36',.31,.3);
    f.text(0,3.64,6.73,.86,'태백산 물닭갈비','#523c36',white,.36);
  }
  // Local houses. Keep the address floors and access edges, including the
  // shallow pair of upstairs windows below the parapet at the station lane.
  if (id===2544) {
    for (const i of [1,2]) {
      const f=wall(c.f,signs,b,i);
      f.tiles(0,2.68,f.L,5.36,'#c8b9aa',2.1,.73,.06);
      f.pane(.1,4.03,1.8,1.26,2,'#4b7374','#e8e8dd',0,.14);
      f.canopy(0,2.25,4.85,'#387d7b',.45);
      f.canopy(0,f.L-.1,2.68,'#387d7b',.5);
      for(let j=-3;j<=3;j++) f.box(.1+j*.235,4.02,.022,1.12,'#a6b2a9',.21,.035);
      f.pane(i===1?-.58:.58,1.5,1.65,1.33,2,'#385f62','#e2e4da',0,.14);
    }
    const f=wall(c.f,signs,b,1);
    f.arc(1.4,4.13,.33,.33,'#f1e6d4',false,.15);
    f.arc(1.4,4.13,.28,.28,'#879294',false,.16);
  }
  if (id===2165) {
    for (const i of [1,3,5]) {
      const f=wall(c.f,signs,b,i);
      f.canopy(0,f.L-.04,2.87,'#386595',.58);
      if(i!==1) f.pane(0,1.54,Math.min(f.L-.18,1.7),1.21,2,'#344754','#eeeade',0,.11);
    }
  }
  if (id===3077) {
    const f=wall(c.f,signs,b,2);
    f.pane(0,1.37,2.35,1.12,2,'#50646a','#eee4d5',0,.105);
    for(let j=-6;j<=6;j++)f.box(j*.168,1.38,.021,1.12,'#8b887e',.135,.024);
    f.box(0,2,2.5,.12,'#dbd8d0',.16,.15);
  }
  if (id===2336) {
    for(const i of [5,6]) {
      const f=wall(c.f,signs,b,i);
      f.box(0,top-.14,f.L,.15,'#635d50',.08,.1);
      if (i===6) f.pane(0,1.45,1.84,1.07,2,'#42545a','#edf0e7',0,.115);
    }
  }
  // Facing the approach alongside the round observation tower.
  if(id===427 && b.sh?.some(t=>t[0].includes('산부인과'))) {
    const f=wall(c.f,signs,b,2);
    f.box(0,top+.9,6.5,1.84,'#384347',.14,.18);
    f.text(0,top+.9,6.2,1.51,'산부인과','#254f4b',white,.18);
  }
  if(id===329) {
    const f=wall(c.f,signs,b,3);
    f.tiles(0,(top+base)/2,f.L,top-base,'#937664',1.1,.55);
    f.pane(0,(top+base)/2,1.48,top-base,1,'#274854',ink,0);
    for(let j=1;j<b.f;j++) {
      const y=base+(j-.5)*b.fh;
      for(const side of [-1,1]) {
        const x=side*f.L*.28;
        f.pane(x,y,1.77,1.66,2,glass,white,0);
        f.box(x,y-.87,2.05,.13,white,.31,.25);
        f.box(side*f.L*.28,y-b.fh*.48,f.L*.44,.14,'#d5c6ae',.18,.13);
      }
    }
    f.text(f.L*.28,top-.53,3.25,.63,'Hill Top','#846a5b',white);
    f.text(0,base-.66,f.L*.88,1.12,'힐 탑 모 텔','#c8d0d5','#334559');
    return;
  }
  if (!tint) return;
  const face=i=>wall(c.f,signs,b,i);
  const {L,box,tiles,pane,text,arc,canopy}=face(b.front);
  // A recessed double entrance under the existing public building canopy.
  if ([135,43,97,591,793,60,32,6072,347,444,105,228,314,198,530,8,114,121,247,285,6083].includes(id) && L>3.6) {
    const height=Math.min(2.72,base-.56);
    pane(0,height/2,2.52,height,2,'#274755',silver,0,.15);
    for(const s of [-.13,.13]) box(s,1.1,.05,.66,white,.23,.05);
  }
  const band=(h,v,color,out=.14)=>box(0,h,L-.03,v,color,out,.1);
  const rows=(cols,width,height,colour,frame=white,arched=false)=>{
    const w=(L-.55)/cols;
    for(let j=1;j<(b.tf||b.f);j++){
      const h=base+(j-.5)*b.fh, v=b.fh*height;
      for(let k=0;k<cols;k++){
        const s=(k-(cols-1)/2)*w;
        if((id===287 && k!==1) || (id===430 && (k===2||k===3))) continue;
        pane(s,h,w*width,v,2,colour,frame,.7);
        if(arched) arc(s,h+v/2-.05,w*width/2,.54,colour,true);
      }
    }
  };
  const curtain=(f,from,to,s,w,colour,frame=ink)=>{
    const n=Math.max(1,Math.round((to-from)/1.85));
    for(let j=0;j<n;j++)
      f.pane(s,from+(j+.5)*(to-from)/n,w,(to-from)/n+.006,Math.ceil(w/1.55),colour,frame,0);
  };
  const sill=base+.12, h=top-sill;
  if(panelled(b,b.front)&&h>.5) tiles(0,sill+h/2,L,h,tint,1.12,.58);
  // Keep the motel entrance on the long face. The twin drums sit on the
  // short station-facing return, above the pedestrian level of the arcade.
  if(id===593) {
    const g=c.f, f=face(3), [ax,az]=b.p[3], [bx,bz]=b.p[4];
    const nx=(az-bz)/f.L, nz=(bx-ax)/f.L;
    const pos=(x,y,d)=>[ax+nz*x+nx*d,b.y+y,az-nx*x+nz*d];
    const surface=(hex,kind=24)=>{
      const col=colour(hex);
      g.cur.color=[col.r,col.g,col.b]; g.cur.aS=[kind,.48,1,1]; g.cur.aU=[0,0,1,1];
    };
    function drum(x,d,r,h,lettering) {
      const at=y=>pos(x,y,d);
      const tube=(y,z,r0,r1,c)=>{surface(c);g.tube(at(y),at(z),r0,r1,24,true)};
      tube(3.12,h,r,r,tint);
      tube(2.88,3.52,r+.045,r+.045,ink);
      const rim=(a,y)=>pos(x+Math.sin(a)*(r+.023),y,d+Math.cos(a)*(r+.023));
      for(let j=0;j<b.f;j++) {
        const lo=3.55+(h-3.55)*j/b.f;
        const hi=lo+(h-3.55)/b.f-.07;
        for(const side of [-1,1]) for(let k=0;k<3;k++) {
          const a=side*.71+(k-1.5)*.16, t=a+.16;
          surface('#418c8e',25);
          g.face(rim(a,lo),rim(t,lo),rim(t,hi),rim(a,hi),
                 [nx*Math.cos(a)+nz*Math.sin(a),0,nz*Math.cos(a)-nx*Math.sin(a)]);
        }
      }
      tube(h-.15,h+.08,r+.075,r+.075,silver);
      for(let j=0;j<7;j++){
        const a=j*Math.PI/14, z=(j+1)*Math.PI/14;
        tube(h+r*Math.sin(a),h+r*Math.sin(z),r*Math.cos(a),r*Math.cos(z),'#545459');
      }
      tube(h+r-.06,h+r+.29,.22,.32,'#746457');
      tube(h+r+.29,h+r+.76,.32,.013,'#665345');
      if(lettering) for(const [j,ch] of [...'이지스'].entries())
        signs.add('glass',{s:ch,n:ch,c:'#453943',f:'black'},...pos(x,h-2.7-j*1.48,d+r+.06),nx,nz,1.02,1.31,.035,.85);
    }
    drum(.56,-.92,1.12,top+1.02,false);
    drum(f.L+1.24,-.45,1.73,top+2.62,true);
    for(const y of [top*.36,top*.68]) {
      f.pane(.38,y,1.27,2.57,2,glass,white,.68);
      f.arc(.38,y+1.2,.65,.55,glass,true,.2);
      f.box(.38,y-1.26,1.61,.15,white,.56,.54);
      for(let k=-3;k<=3;k++)f.box(.38+k*.218,y-.92,.055,.6,white,.51,.08);
      f.box(.38,y-.6,1.53,.09,white,.54,.12);
    }
    rows(5,.49,.48,glass);
    for(let j=1;j<b.f;j++)band(base+j*b.fh,.12,silver);
    return;
  }
  switch(id) {
    case 133: {
      const front=face(2), end=face(1), brick='#b2836b';
      end.tiles(0,top/2,end.L,top,brick,.26,.12);
      front.tiles(0,top/2,front.L,top,brick,.26,.12);
      front.box(0,base/2,front.L-.36,base-.16,'#69564c',.13);
      for(const s of [-.46,-.22,.28,.47]){
        front.box(s*front.L,base/2,.63,base,'#d8c7ba',.31,.25);
        front.box(s*front.L,base+(top-base)/2,.32,top-base,'#a69282',.15);
      }
      front.pane(0,2,8,3.45,6,'#254552',ink,.78,.23);
      for(const [s,w] of [[-.36,.14],[-.13,.13],[.10,.24],[.37,.10]]){
        front.pane(s*front.L,base+1.57,w*front.L,1.84,Math.ceil(w*front.L/1.35),pool,silver,.74);
      }
      front.text(-front.L*.16,top-.81,14,1.18,'태백시공공산후조리원','#493a36',white);
      face(4).pane(3.9,base+.44,2.27,4.2,2,glass,silver,.45);
      front.pane(0,1.44,2.7,2.88,2,'#21424b',silver,0,.33);
      for(const s of [-.12,.12])front.box(s,1.14,.055,.66,white,.39,.05);
      break;
    }
    case 27: {
      // South-facing recessed curtain wall flanked by lecture rooms.
      b.p.forEach(([x,z],i)=>{
        const [u,t]=b.p[(i+1)%b.p.length], f=face(i);
        if ((u-x)/f.L<.84 || f.L<8) return;
        if(f.L<12)curtain(f,base+.6,top,0,f.L-.2,'#274c7a',silver);
        else {
          f.tiles(0,(top+base)/2,f.L,top-base,tint,1.85,.67);
          for(let j=1;j<b.f;j++)f.pane(0,base+(j-.5)*b.fh,f.L-.5,b.fh*.51,Math.round(f.L/1.8),glass,silver,.6);
        }
      });
      break;
    }
    case 109: { // 루아교회
      for(const side of [-1,1]){
        const x=side*L*.31;
        tiles(x,top/2,L*.36,top,'#e3e2df',.8,.86);
        for(let j=0;j<4;j++)pane(x,2+j*top/4,1.25,1.38,1,glass,silver,0);
      }
      break;
    }
    case 536:
      tiles(0,4.33,L,1.5,tint,.24,.11);
      pane(0,4.76,1.2,.88,1,glass,ink,0);
      text(0,3.79,5.5,.58,'우체국   365   24',white,'#bd4130',.26);
      break;
    case 225: // 신한은행
      curtain(face(b.front),sill,top-.65,0,L*.81,'#26588d');
      for(const s of [-1,1]) box(s*L*.415,sill+h/2,.19,h,ink,.29,.24);
      band(top-.32,.68,white,.31);
      text(0,top-.29,5.6,.59,'신한은행',null,'#174377',.35);
      break;
    case 162: // 농협 시지부
      curtain(face(b.front),sill,top-1.55,0,L-.8,'#284253');
      for(let k=-2;k<=2;k++) box(k*(L-1)/4,sill+(h-1.5)/2,.39,h-1.5,white,.37,.34);
      for(let k=0;k<5;k++) band(top-1.54+k*.15,.11,'#b38d5e',.31);
      band(top-.44,.89,ink,.35);
      text(L*.25,top-.43,5.8,.76,'NH 농협은행',null,white,.39);
      break;
    case 241: // 축협
      curtain(face(b.front),sill,top-1,1.65,L-4.2,pool);
      arc(2.05-L/2,top-2.14,.9,.9,ink);
      arc(2.05-L/2,top-2.14,.81,.81,pool,false,.20);
      text(0,top-.5,L*.78,1,'NH   동해삼척태백축협','#087d87',white,.29);
      break;
    case 66: {
      const mall=face(19), corner=face(18);
      mall.text(-mall.L*.41,3.26,mall.L*.18,.94,'Castelbajac','#32394c',white);
      mall.text(-mall.L*.05,3.26,6,.94,'태백영플라자',white,ink);
      mall.text(0,top+.22,7,1.18,'태백 영플라자','#535157',white);
      corner.text(corner.L*.4,base+.76,5.3,1.43,'하늘도 한의원',ink,'#f6d451',.32);
      for(const i of [7,8,18,19]){
        const f=face(i);
        curtain(f,sill,top,0,f.L,'#204466','#253646');
      }
      break;
    }
    case 181: { // 카스텔로 리젠시
      const plinth=sill+1.7, step=(top-plinth)/11;
      for(let j=0;j<11;j++){
        const arch=j===0||j===10, n=j===0?4:6, pitch=(L-2.1)/n;
        for(let k=0;k<n;k++){
          const s=(k-(n-1)/2)*pitch, y=plinth+step*(j+.48), w=pitch*.64;
          pane(s,y,w,step*.63,2,'#24394b',silver,.74);
          if(arch)arc(s,y+step*.315-.06,w/2,.64,'#233747',true);
          box(s,y-step*.33,w+.18,.13,white,.31,.25);
        }
      }
      band(plinth-.12,.23,silver,.31);
      text(0,sill+.78,15,1,'HOTEL CASTELLO  REGENCY',null,'#d2aa66');
      break;
    }
    case 287: case 430: { // 서로 다른 유리 계단실과 객실 창
      const x=id===287?.21*L:0, w=id===287?L*.28:L*.18;
      rows(id===287?3:6,.54,.51,glass);
      for(let k=0;k<3;k++){
        const s=x+w*(k-1)/3, out=k===1?.43:.35;
        pane(s,sill+h/2,w/3,h,1,id===287?pool:'#28659b',silver,0,out);
      }
      for(let j=1;j<(b.tf||b.f);j++){
        const y=base+(j-.5)*b.fh;
        if(id===287){
          const s=-.33*L;
          box(s,y,b.fh*.74,b.fh*.72,tint,.30,.21);
          arc(s,y,.77,.77,silver,false,.32);
          arc(s,y,.66,.66,glass,false,.35);
        }
        box(x,y+b.fh/2-.045,w,.08,silver,.49,.17);
      }
      text(L*.29,top-.43,Math.min(5,L*.36),.73,b.n,ink,white,.36);
      break;
    }
    case 473: case 118:
      rows(id===473?4:2,.66,.49,glass,silver,true);
      band(top-.08,.2,id===473?'#7e3932':silver);
      break;
    case 321:
      rows(6,.69,.37,pool);
      for(const y of [sill+.23,top-.33]) band(y,.32,'#985260');
      canopy(-L*.31,L*.29,3.06,'#26675a');
      text(.22*L,top-.4,6,.65,'청솔사우나',null,white,.24);
      break;
    case 246:
      rows(15,.54,.59,glass,ink);
      band(top-.48,.97,'#41454a',.27);
      text(L*.29,top-.48,6,.8,'아센 PC',null,white,.31);
      break;
    case 62: case 557: case 139: case 1267: case 786:
      for(let j=1;j<(b.tf||b.f);j++){
        const y=base+(j-.5)*b.fh;
        pane(0,y,L*(id===786?.79:.94),b.fh*.59,Math.ceil(L/1.65),id===786?glass:pool,id===786?white:silver,.7);
        if(id===139) pane(0,y,1.8,b.fh,1,'#225982',ink,0,.33);
      }
      if(id===139)text(0,top-.42,L*.84,.76,'진 의 원','#163572','#ffe051',.42);
      if(id===557)text(0,top-.42,L*.91,.79,'황지치과의원','#e4e7e0','#18427a',.33);
      if(id===786)band(sill+.15,.3,'#274683');
      if(id===62)text(0,top-.63,9,.92,'JM 휘트니스',ink,white);
      break;
    case 1730: case 959: case 282:
      band(top-.27,.52,id===282?white:tint);
      if(id===1730)box(-L/2+.12,2,.2,4,'#eab327',.23,.18);
      if(id===282){
        tiles(0,top-.67,L,1.42,white,2,.7);
        text(-3,top-.67,13,.94,'LOTTE HIMART   태백점',white,'#b42328',.28);
      }
      break;
    case 16: case 83: {
      const mart=id===83;
      const h=mart?2.6:3.2;
      pane(0,h/2,L*.78,h,Math.ceil(L/1.6),pool,ink,.77);
      pane(0,h/2,3.3,h,2,'#224453',silver,0,.31);
      band(h+.55,1.1,mart?'#b22324':'#e0d9c9',.27);
      text(0,h+.57,Math.min(L*.62,11),1,mart?'태 백 마 트':'LOTTE Super',mart?null:white,mart?white:'#b8262d',.31);
      if(!mart)text(L*.31,h+.53,4.6,.85,'다이소','#b51e2b',white,.32);
      else {
        // Red fascia, yellow edge trims and the metal entrance frame.
        const yellow='#efb728';
        band(h+1.17,.22,yellow,.30);
        for(const j of [-1,1]){
          box(1.93*j,1.16,.09,2.32,yellow,.46,.13);
          const r=1.97;
          face(b.front).trim(j<0?-r:0,j<0?2.27:2.72,j<0?0:r,j<0?2.72:2.27,.087,.462,yellow);
        }
        const side=face(4);
        side.pane(0,1.33,side.L-.65,2.58,18,'#3e6973','#8b9a91',.72);
        side.box(0,3.26,side.L,1.21,'#b72c2c',.22,.18);
        side.box(0,3.93,side.L,.13,yellow,.26,.21);
        side.text(0,3.29,7.58,.86,'태 백 마 트','#b72c2c',white,.26);
      }
      break;
    }
    case 28: case 33: case 8: case 14: case 324:
      b.p.forEach(([x,z],i)=>{
        const f=face(i);
        if(f.L<19)return;
        f.box(0,top-.14,f.L,.28,id===33?'#3b6793':id===324?'#8a4d34':white);
        if(id===28){
          const colors=['#dc793d','#317eaa','#f2c145','#ba4a3b'];
          for(let k=0;k<8;k++) f.box((k-3.5)*f.L/8,top-.74,f.L/8-.14,.79,colors[k%4],.18);
        }
        if(id===8||id===14)f.box(0,base-.06,f.L,.27,id===8?'#d8be93':silver);
      });
      break;
    case 32:
      for(let k=-2;k<=2;k++) box(k*L*.194,top-.79,L*.185,1.48,k%2?'#e68638':'#e6b646',.22,.19);
      canopy(0,6.8,3.2,'#2975ad');
      break;
    case 530:
      curtain(face(b.front),base+.5,top,L*.34,L*.23,glass,silver);
      break;
    case 121: { // 산소드림도서관
      b.p.forEach(([x,z],i)=>{
        const f=face(i);
        if(f.L<5)return;
        f.box(0,top-.3,f.L,.61,'#dfdfdc',.17);
        if(f.L>10)f.box(0,base+.12,f.L,.28,'#dfa933',.18);
      });
      break;
    }
    case 57: case 444: case 228: case 35: case 105: case 60: case 793: case 591:
      band(top-.18,.35,({57:'#d35428',444:'#398b92',228:'#edc44d',35:'#2a68a1',105:'#c08c4d',60:white,793:'#ad4939',591:'#889947'})[id],.04);
      break;
  }
}
