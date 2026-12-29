// Site-specific plates at the Taebaek-ro junctions. Coordinates are distances
// along the road, measured from r.a, independent of the travel direction.
import { Geo, canvasTex, std } from './core.js';
import { W, heightAt, roadD } from './world.js';
import { Chunks } from './infra.js';

const sites=[
  // pano, road, direction, chainage, junction, layout
  [1195115086,680, 1,77,576,'station'],
  [1194956663,443,-1,39,576,'national'],
  [1195114949,615,-1,49,576,'terminal'],
  [1195115754,570,-1,38,32,'west'],
  [1194866922,205, 1,21,31,'south']
];

export function fieldGuides(korea) {
  const result=[];
  for(const [pano,id,dir,d,node,layout] of sites) {
    const r=W.roads[id];
    for(const delta of [0,1,-1,2,-2,3,-3,5,-5,7,-7,9,-9]) {
      if(d+delta<3 || d+delta>r.len-3) continue;
      const sp=korea.spot(r,d+delta,dir,r.w+.86);
      if(!sp || roadD(sp.a,sp.b)<.48) continue;
      result.push({pano,r,dir,sp,node,layout});
      break;
    }
  }
  return result;
}

const green='#006052', blue='#174592', white='#f8fcfa';
function lettering(c,t,x,y,size,width,weight=800) {
  c.fillStyle=white;
  c.font=weight+' '+size+'px "Noto Sans KR","Malgun Gothic",sans-serif';
  c.textAlign='center';
  c.textBaseline='middle';
  c.fillText(t,x,y,width);
}

function arrow(c,x,y,angle) {
  c.save();
  c.translate(x,y); c.rotate(angle);
  c.fillStyle=white;
  c.beginPath();
  c.moveTo(-5,13); c.lineTo(5,13); c.lineTo(5,-1); c.lineTo(13,-1);
  c.lineTo(0,-16); c.lineTo(-13,-1); c.lineTo(-5,-1);
  c.closePath(); c.fill(); c.restore();
}

function shield(c,x,y,id) {
  c.fillStyle=blue;
  c.strokeStyle=white; c.lineWidth=1.8;
  c.beginPath(); c.ellipse(x,y,19,14,0,0,Math.PI*2); c.fill(); c.stroke();
  lettering(c,id,x,y+1,22,31);
}

function panel(c,x,y,w,h,colour) {
  c.fillStyle=colour; c.strokeStyle=white; c.lineWidth=2.5;
  c.beginPath(); c.roundRect(x+1.5,y+1.5,w-3,h-3,6); c.fill(); c.stroke();
}

function drawSite(c,layout) {
  const text=(...a)=>lettering(c,...a);
  if(layout==='national') {
    for(const x of [0,171]) panel(c,x,0,169,170,green);
    for(const [x,a,b,enA,enB] of [[14,'영월','임계','Yeongwol','Imgye'],[185,'봉화','시청','Bonghwa','City Hall']]) {
      text(a,x+27,31,30,58); text(enA,x+103,33,19,82);
      text(b,x+27,81,30,58); text(enB,x+103,83,19,82);
    }
    arrow(c,25,135,-Math.PI/2); shield(c,69,135,35); shield(c,109,135,38);
    shield(c,198,135,35); shield(c,238,135,38); arrow(c,271,135,Math.PI/2); shield(c,308,135,31);
  } else if(layout==='station') {
    for(const x of [0,171]) panel(c,x,0,169,170,green);
    shield(c,29,26,31); arrow(c,29,65,0); shield(c,29,104,35); shield(c,29,139,38);
    text('봉화',104,28,32,105); text('Bonghwa',104,63,18,105);
    text('시청',104,106,32,105); text('City Hall',104,141,18,105);
    panel(c,181,10,149,116,blue);
    text('태백역',255,32,25,129); text('Taebaek Stn.',255,58,15,128);
    text('버스터미널',255,85,24,135); text('Bus Terminal',255,110,15,130);
    arrow(c,255,147,Math.PI/2);
  } else {
    const hw=layout==='south', west=layout==='west';
    const labels=hw ? ['← 봉화·시청','↑ 시내','영월·정선 →'] :
      west ? ['← 시내','↑ 영월·정선','하장·임계 →'] : ['← 태백역·버스터미널','↑ 영월·하장'];
    const roads=hw ? [['태백로','Taebaek-ro']] :
      west ? [['황지로','Hwangji-ro'],['백두대간로','Baekdudaegan-ro']] :
      [['광장로','Gwangjang-ro'],['태백로','Taebaek-ro']];
    const h=340/labels.length, w=340/roads.length;
    labels.forEach((t,i)=>{
      panel(c,h*i,0,h,50,green);
      text(t,h*(i+.5),25,21,h-13);
    });
    roads.forEach(([ko,en],i)=>{
      panel(c,w*i,49,w,121,blue);
      const x=w*(i+.5)+(hw?0:i===0?11:west?-11:0);
      text(ko,x,90,34,w-39); text(en,x,133,18,w-35);
    });
    text('❮',17,112,34,17);
    if(hw || west) text('❯',323,112,34,17);
  }
}

// Top blade and lower panels share a texture. Leave a gutter round each cell.
function blade(c,o) {
  const place=o.layout==='south'||o.layout==='west';
  c.beginPath(); c.moveTo(15,1); c.lineTo(154,1); c.lineTo(169,27);
  c.lineTo(154,53); c.lineTo(15,53); c.lineTo(1,27); c.closePath();
  c.fillStyle=green; c.fill(); c.lineWidth=2.5; c.strokeStyle=white; c.stroke();
  lettering(c,place?'화전사거리':o.r.n,85,16,22,133);
  lettering(c,place?'Hwajeon Jct.':o.english,85,40,14,135);
}

export function buildGuides(korea,use,automatic) {
  const cols=5, tw=400, th=280, width=cols*tw, height=th*Math.ceil(use.length/cols);
  const sheet=canvasTex(width,height,c=>use.forEach((o,i)=>{
    c.save();
    c.translate(i%cols*tw+13,Math.floor(i/cols)*th+10);
    c.scale(1.1,1.1);
    if(o.r.n) blade(c,o);
    c.translate(0,64);
    if(o.layout) drawSite(c,o.layout);
    else automatic(c,o);
    c.restore();
  }));
  const face=std({map:sheet,roughness:.48,alphaTest:.45,emissiveMap:sheet,
    emissive:0xffffff,emissiveIntensity:.16},{key:'guideFace'});
  const front=new Chunks(korea.scene,face,200);
  const steel=new Chunks(korea.scene,std({color:0x9ca6aa,roughness:.51,metalness:.42}),200,undefined,true);
  for(const [i,o] of use.entries()) {
    const {sp,dir}=o, {a,b,tx,tz}=sp;
    const nx=-tx*dir, nz=-tz*dir, yaw=Math.atan2(-nz,nx);
    const clearance=Math.max(sp.y,...[1,2,3,4,5].map(k=>heightAt(a-nz*k,b+nx*k)));
    const P=(k,h,t=0)=>[a-nz*k+nx*t,clearance+h,b+nx*k+nz*t];
    const g=steel.at(a,b), f=front.at(a,b);
    const tube=(p,q,r)=>g.tube(p,q,r,r,10,true);
    const box=(k,y,t,depth,h,w)=>g.box(...P(k,y,t),depth/2,h/2,w/2,yaw);
    const base=sp.y-clearance;
    tube(P(0,base-.24),P(0,7.83),.133);
    tube(P(0,base-.12),P(0,base+.36),.192);
    tube(P(-.19,7.57),P(5.37,7.57),.112);
    tube(P(.08,6.43),P(1.57,7.53),.054);
    // A solid galvanized back avoids reversed lettering from the far approach.
    box(2.9,6.22,.16,.075,2.18,4.58);
    for(const k of [1,2.9,4.8]) {
      box(k,6.42,.068,.10,2.48,.08);
      tube(P(k,7.57),P(k,7.57,.18),.065);
    }
    for(const h of [5.38,6.23,7.06]) box(2.9,h,.04,.065,.075,4.5);
    const panelFace=(l,r,low,high,y,w,h)=>{
      const u=(i%cols*tw+13)/width, v=1-(Math.floor(i/cols)*th+10+y*1.1)/height;
      const U=u+w*1.1/width, V=v-h*1.1/height;
      f.quad(P(l,low,.21),P(r,low,.21),P(r,high,.21),P(l,high,.21),
        [nx,0,nz],[[u,V],[U,V],[U,v],[u,v]]);
    };
    panelFace(5.2,.6,5.10,7.34,64,340,170);
    if(o.r.n) {
      for(const k of [3.42,4.63]) box(k,7.99,.086,.085,.85,.07);
      panelFace(5.2,2.9,7.76,8.48,0,170,54);
    }
    W.addSolid(a,b,.2,7.83-base,'pole');
  }
  steel.finish();
  front.finish();
  return front;
}
