// Dimensions in metres in the local pole frame. The +Z arm faces the road.
import {Geo} from './core.js';

export function lampHead(g,h) {
  // Tapered die-cast housing, stepped rim, mount, recessed lens banks.
  g.tube([0,8.9,1.76],[0,8.9,2.04],.065,.085,8,true);
  g.box(0,8.918,2.24,.174,.043,.424);
  g.box(0,8.981,2.21,.137,.023,.35);
  g.box(0,8.87,2.28,.181,.013,.381);
  for(const x of [-.076,.076]) h.box(x,8.851,2.31,.063,.012,.291);
  for(let i=0;i<5;i++) g.box(0,9.013,2.02+.103*i,.112,.013,.012);
}

export function transformer() {
  const g=new Geo();
  g.tube([.42,7.3,0],[.42,8.32,0],.265,.265,12,true);
  for(const y of [7.34,8.31]) g.tube([.42,y,0],[.42,y+.044,0],.289,.289,12,true);
  g.tube([.42,8.35,0],[.42,8.405,0],.29,.217,12,true);
  for(const z of [-.116,.116]) {
    g.tube([.42,8.4,z],[.42,8.61,z],.037,.026,6,true);
    for(let i=0;i<3;i++) g.tube([.42,8.42+i*.048,z],[.42,8.45+i*.048,z],.059,.035,6);
  }
  for(const y of [7.48,8.16]) g.box(.18,y,0,.125,.036,.08);
  for(let i=-3;i<=3;i++) {
    const a=i*.4;
    g.box(.42+.274*Math.cos(a),7.83,.274*Math.sin(a),.038,.34,.008,-a);
  }
  return g;
}

export function signalHead(g) {
  g.box(0,6.42,4.7,.098,.206,.663);
  g.box(0,2.5,.2,.12,.25,.1);
  // The existing dynamic, colour-changing disks sit at x=.115.
  for(const z of [5.13,4.7,4.27]) {
    g.tube([.098,6.42,z],[.112,6.42,z],.182,.174,12,true);
    const rim=(i,x)=>{
      const a=(i/8-.5)*Math.PI;
      return [x,6.42+.174*Math.cos(a),z+.174*Math.sin(a)];
    };
    for(let i=0;i<8;i++) {
      const t=((i+.5)/8-.5)*Math.PI;
      const far=j=>rim(j,.163+.165*Math.sin(j*Math.PI/8));
      const a=rim(i,.108),b=rim(i+1,.108),c=far(i+1),d=far(i);
      const n=[0,Math.cos(t),Math.sin(t)];
      g.face(a,b,c,d,n);
      g.face(a,b,c,d,n.map(v=>-v));
    }
  }
  g.tube([0,5.65,0],[0,6.30,2.35],.035,.035,6);
}
