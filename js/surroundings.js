// April 2025 street panoramas 1194921163, 1194917076 and 1194973290.
// Public-space details use the same collision and terrace model as civic.js.
import { THREE, TAU, canvasTex } from './core.js';
import { W, heightAt, roadD, polyD } from './world.js';

export function cheongsolPark(K,{g,bx,frame,plat,steps,rail,text},x,z,y) {
  // Stone skirt under the mound on sloping ground.
  g.c('#aaa59c').tube([x,y-.93,z],[x,y,z],3.56,3.52,48,true);
  const leaf=new THREE.IcosahedronGeometry(1,0);
  const shrub=(a,b,r)=>{
    const Y=heightAt(a,b), seed=Math.sin(a*37+b);
    g.c(seed>0?'#495b37':'#344b30');
    for(let j=0;j<4;j++) {
      const A=j*2.1+seed, k=j===0?0:r*.38;
      g.add(new THREE.IcosahedronGeometry(1,1),new THREE.Matrix4()
        .makeScale(r*.71,r*(j===0?.68:.53),r*.69)
        .setPosition(a+k*Math.cos(A),Y+r*.24,b+k*Math.sin(A)));
    }
    for(let j=0;j<23;j++) {
      const t=j/23, a0=j*2.4+seed, k=r*.88*Math.sqrt(1-t*t);
      g.c(['#435834','#566a37','#354b30'][j%3]).add(leaf,new THREE.Matrix4()
        .makeScale(r*.23,r*.18,r*.25)
        .setPosition(a+k*Math.cos(a0),Y+r*(.21+.63*t),b+k*Math.sin(a0)));
    }
    if(r>.65) W.addSolid(a,b,.72*r,.8*r,'bed');
  };
  for(const [dx,dz,r] of [[-6,4,1.06],[-4.65,5.52,.73],[-3.2,6.3,.9],
    [.45,7.6,1.25],[2.35,7.53,.92],[4.1,7,.75],[6,4.8,.77],
    [5.8,-4.7,.87],[4,-6,1.18],[2,-6.8,.78],[-.3,-7.2,.97]]) shrub(x+dx,z+dz,r);

  // Hexagonal wooden shelter with a street-facing opening, timber rails and benches.
  const X=-31.65,Z=157.35,Y=heightAt(X,Z);
  const Q=(i,r,h)=>[X+r*Math.cos(i*TAU/6),Y+h,Z+r*Math.sin(i*TAU/6)];
  const base=[X,Y+.21,Z];
  g.c('#948374').tube([X,Y-.45,Z],base,2.15,2.15,6,true);
  g.c('#705039').tube(base,[X,Y+.32,Z],2.13,2.13,6,true);
  for(let i=0;i<6;i++){
    const a=Q(i,1.91,.22), b=Q(i,1.91,2.48);
    g.c('#68422c').tube(a,b,.096,.09,8,true);
    W.addSolid(a[0],a[2],.12,2.5,'pole');
    g.tube(b,Q(i+1,1.91,2.48),.096,.096,7);
    g.c('#433c36').tube(Q(i,2.67,2.49),Q(i,.04,3.67),.06,.06,8);
    if(i===0||i===3) continue;
    const m=Q(i+.5,1.42,.69), angle=-(i+.5)*TAU/6;
    g.c('#855e41').box(...m,.235,.085,.91,angle);
    W.addSolid(m[0],m[2],.45,.72,'bench');
    for(const h of [.68,1.26])g.tube(Q(i,1.91,h),Q(i+1,1.91,h),.05,.05,6);
    for(let j=1;j<9;j++){
      const a=Q(i,1.91,0), b=Q(i+1,1.91,0);
      g.box(a[0]+(b[0]-a[0])*j/9,Y+.97,a[2]+(b[2]-a[2])*j/9,.024,.29,.024);
    }
  }
  g.c('#463832').tube(Q(0,0,2.38),Q(0,0,2.5),2.7,2.7,6,true);
  g.c('#514741').tube(Q(0,0,2.49),Q(0,0,3.64),2.72,.1,6,true);
  const deck=Array.from({length:6},(_,i)=>[X+2.13*Math.sin(i*TAU/6),Z+2.13*Math.cos(i*TAU/6)]);
  W.platforms.push({p:deck,y:Y+.32});
  W.clearC.push([X,Z,3.1]);
  W.bareC.push([X,Z,2.55]);

  // Low landscaped terrace between the two approaches, with a grey stone edge.
  for(let i=0;i<16;i++) {
    const a=-43.9-i*.36,b=169-i*1.64;
    if(roadD(a,b)<1.2) continue;
    const top=heightAt(a,b)+.36;
    g.c(i%2?'#86837c':'#928f87').box(a,top-.36,b,.16,.36,.827,.216);
    g.c('#b0aea7').box(a,top,b,.18,.049,.842,.216);
    if(i%3===0)shrub(a-1.42,b,.86);
  }
  // Upper Cheongsol terrace, parallel to the straight section of 청솔길.
  // Keep the entrances to the service court and the southern driveway open.
  const angle=Math.atan2(13.16,57.99), ux=Math.sin(angle), uz=Math.cos(angle);
  const wall=(s,h=0)=>{
    const a=-63.39+ux*s-4.55*uz, b=127.54+uz*s+4.55*ux;
    return [a,heightAt(a,b)+h,b];
  };
  for(let i=0;i<24;i++) {
    const s=1+i*2, [a,H,b]=wall(s);
    if(roadD(a,b)<.46 || W.nearDoor(a,b,2.3) ||
      W.cellOf(W.bg,a,b).some(q=>polyD(q.p,a,b)<.7)) continue;
    const h= i<16 ? 2.8 : 2.8-(i-15)*.24;
    g.c(['#969690','#97938c','#90908c'][i%3]).box(a,H+h/2-.24,b,.21,h/2+.24,.995,angle);
    g.c('#c1bfb7').box(a,H+h,b,.25,.085,1,angle);
    for(const t of [-.66,0,.66]){
      const [X,,Z]=wall(s+t);
      W.addSolid(X,Z,.35,h,'wall');
    }
    g.c('#36564f');
    for(let j=-4;j<=4;j++) {
      const [X,,Z]=wall(s+j*.25);
      g.box(X,H+h+.49,Z,.018,.45,.018,angle);
    }
    for(const f of [.19,.94])g.box(a,H+h+f,b,.032,.032,1,angle);
  }
  // Stairs from the public pavement to the family centre door.
  const b=W.b.find(q=>q.familyCentre);
  const F=frame(b.p[0],b.p[1],b.y), mid=F.L*.5;
  const lo=heightAt(...F.X(mid,5.65));
  bx(F,'#9e9992',mid,-.7,.57,3.12,.7,.59);
  plat(F,mid-3.12,mid+3.12,0,1.16,b.y+.01);
  const n=Math.max(1,Math.round((b.y-lo)/.165));
  const end=steps(F,'#bbb8ae',mid-3.12,mid+3.12,1.16,b.y,lo,4.49/n);
  for(const s of [-1,1]) {
    const u=mid+3.02*s;
    rail(F,[[u,0,.2],[u,0,1.16],[u,lo-b.y,end]],.94);
  }
  // Local notice rack, set back from the sidewalk.
  const a=-13.8, d=135, H=heightAt(a,d);
  for(const dz of [-3.5,3.5]) {
    g.c('#767879').tube([a,H-.4,d+dz],[a,H+4.6,d+dz],.071,.071,8,true);
    W.addSolid(a,d+dz,.09,4.6,'pole');
  }
  for(let j=-5;j<=5;j++) W.addSolid(a,d+j*.61,.31,4.4,'notice');
  const notices=['태백시 문화 소식','시민 체육교실','황지동 주민센터','우리 동네 장터','태백산 눈축제'];
  const colours=['#f3e7ca','#f1f5f2','#e6cc65','#f1d8cb','#cadfdc'];
  for(let j=0;j<5;j++) {
    g.c('#938c80').box(a,H+1.31+j*.67,d,.045,.319,3.52);
    K.board(text([[notices[j],46,.5,.5,800]],640,70,colours[j],j%2?'#175273':'#813e30'),a+.06,H+1.31+j*.67,d,6.88,.61,Math.PI/2,{g:.08});
  }
}

export function hallClock(K,{g}) {
  // The four-faced clock stands beyond the turning circle, beside the parking bays.
  const x=130,z=148, y=heightAt(x,z);
  const tube=(h0,h1,r0,r1,col)=>g.c(col).tube([x,y+h0,z],[x,y+h1,z],r0,r1,12,true);
  tube(-.35,.54,1.22,1.08,'#928981');
  tube(.54,4.45,.64,.55,'#9c6334');
  tube(4.45,4.74,.85,.81,'#464b50');
  for(let j=0;j<8;j++) {
    const a=TAU*j/8, pt=(r,h)=>[x+r*Math.cos(a),y+h,z+r*Math.sin(a)];
    g.c('#a8afb2').tube(pt(.47,4.71),pt(1.47,6.72),.1,.12,8);
  }
  tube(6.65,7.07,1.65,1.65,'#44474b');
  tube(7.07,7.54,1.08,.66,'#b8c3c4');
  g.c('#697977').box(x,y+8.28,z,.774,.774,.774);
  tube(9.05,9.72,.22,.028,'#e6e4dd');
  const plate=canvasTex(256,256,c=>{
    c.fillStyle='#e9ece6';c.fillRect(0,0,256,256);c.translate(128,128);
    c.fillStyle='#1a2e38';
    for(let j=0;j<60;j++){c.rotate(TAU/60);c.fillRect(-2,-119,4,j%5===4?18:6);}
    for(const a of [-1.04,1.05]){c.save();c.rotate(a);c.fillRect(-4,-96,8,103);c.restore();}
  });
  for(let j=0;j<4;j++){
    const a=j*TAU/4;
    K.board(plate,x+.782*Math.sin(a),y+8.28,z+.782*Math.cos(a),1.44,1.44,a,{g:.22});
  }
  W.addSolid(x,z,1.22,9.7,'clock');
  W.clearC.push([x,z,2.2]);
}
