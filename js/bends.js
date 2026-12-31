// Corrections in game metres. Keep link order, directions and shared node IDs.
// Only these pairs carry the through movement. A street name alone can't
// distinguish a turn pocket, fork or traffic island from a continuous lane.
const links = [
  [1031,51,738], // 태백로 at 고원로
  [482,7,803],   // 태백로 at 번영로
  [324,32,498],  // 연지로
  [205,50,120],  // 백두대간로
  [61,74,80]     // 태백로 at 백두대간로
];
const bends = [
  [134,334,182,10], [193,1789,1573,8], [212,626,545,6],
  [715,860,534,6], [170,338,439,10], [170,176,440,9],
  [398,1986,1782,15], [41,352,255,7], [697,1817,431,18],
  [851,1124,876,18], [95,97,1887,8], [64,642,218,9],
  [156,384,201,14], [100,175,280,10], [363,1567,1340,6],
  [1101,1827,1611,5], [938,1439,446,16], [865,1861,1646,5],
  [168,267,483,12], [95,211,548,4], [96,97,546,6]
];
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const length=([x,z])=>Math.hypot(x,z);
const diff=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const unit=v=>v.map(x=>x/length(v));
const end=(r,n)=>r.a===n?0:r.p.length-2;
function next(r,n) {
  const k=r.a===n?2:r.p.length-4;
  return r.p.slice(k,k+2);
}

export function correctBends(w) {
  const roads=w.roads.filter(r=>!r.dk);
  const arms=w.nodes.map(()=>[]);
  for(const r of w.roads) {arms[r.a].push(r); arms[r.b].push(r);}
  function move(n,p) {
    w.nodes[n]=p;
    for(const r of arms[n]) r.p.splice(end(r,n),2,...p);
  }
  // A short cross street split the main carriageway at two offset nodes.
  // Rotate the little connector around its midpoint, keeping its length.
  for(const [i,k,j] of links) {
    const left=roads[i], mid=roads[k], right=roads[j];
    const a=[left.a,left.b].includes(mid.a)?mid.a:mid.b, b=a===mid.a?mid.b:mid.a;
    const A=w.nodes[a], B=w.nodes[b], centre=mix(A,B,.5);
    const inDir=unit(diff(A,next(left,a))), outDir=unit(diff(next(right,b),B));
    const axis=unit(mix(inDir,outDir,.5)), half=length(diff(A,B))*.5;
    move(a,centre.map((v,k)=>v-axis[k]*half));
    move(b,centre.map((v,k)=>v+axis[k]*half));
    if(k===7) mid.w=7; // continue the four-lane pavement through the split
    bendsAt(left,mid,a,Math.min(half*.96,10));
    bendsAt(mid,right,b,Math.min(half*.96,10));
  }

  function bendsAt(left,right,n,reach) {
    const a=w.nodes[n], b=next(left,n), c=next(right,n);
    const u=diff(b,a), v=diff(c,a);
    const trim=Math.min(reach,.94*length(u),.94*length(v));
    if(trim<.35) return;
    const p=mix(a,b,trim/length(u)), q=mix(a,c,trim/length(v));
    // Split a quadratic at its midpoint. Both halves meet with the same
    // tangent, even if the two incoming road records face opposite ways.
    const first=mix(p,a,.5), last=mix(q,a,.5);
    move(n,mix(first,last,.5));
    for(const [r,ctrl,t] of [[left,first,p],[right,last,q]]) {
      if(r.a===n) r.p.splice(2,0,...ctrl,...t);
      else r.p.splice(-2,0,...t,...ctrl);
    }
  }
  for(const [i,j,n,reach] of bends) bendsAt(roads[i],roads[j],n,reach);
  // Keep the original alignment past the corner of the 황지로 shop.
  roads[593].p.splice(-2,0,425.52,605.69);
  // 태백골1길 doubled back by 16 cm just before 전나무길.
  roads[457].p.splice(-4,2);
  // Preserve the turning pocket on 오투로 and ease the return instead
  // of steering around a sub-metre point inside a 9 m wide carriageway.
  roads[814].p=[...w.nodes[145],-315.3,-1409.3,-315.05,-1406.98,
    -313.91,-1405.03,-312.1,-1403.69,-309.83,-1403.25,-307.55,-1403.68,
    -305.62,-1404.97,-304.31,-1406.85,...w.nodes[599]];
  // Widen the inside radius of the northern map entrance and the
  // southbound slip at 상장삼거리 without joining the divided lanes.
  roads[722].p.splice(2,10,-1541,-2067.8,-1544.7,-2064.2,-1546.2,-2059.5,
    -1545.7,-2054.8,-1543.1,-2050.1);
  move(544,mix(w.nodes[544],w.nodes[542],.32));
  roads[47].p=[...w.nodes[544],792.45,2000.6,792.55,2002.55,791.84,2004.48,
    790.55,2006.13,...w.nodes[547]];
}

// Interpolate the direction on both sides of a sample. Otherwise a 5 m
// kerb offset jumps laterally each time the centreline changes segment.
export function tangentField(r) {
  const T=new Float32Array(2*r.p.length);
  for(let i=1;i<r.p.length;i++) {
    const dx=r.p[i][0]-r.p[i-1][0], dz=r.p[i][1]-r.p[i-1][1];
    const inv=1/(r.s[i]-r.s[i-1]||1);
    T[2*i-2]+=dx*inv; T[2*i-1]+=dz*inv;
    T[2*i]=dx*inv; T[2*i+1]=dz*inv;
  }
  for(let i=2;i<T.length-2;i+=2) {
    const l=Math.hypot(T[i],T[i+1])||1;
    T[i]/=l; T[i+1]/=l;
  }
  return T;
}
