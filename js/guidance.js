// The planner emits snapped XZ polylines. Cache arc lengths across HUD frames.
export function prepareRoute(path) {
  const points=[];
  let length=0;
  for(const [x,z] of path||[]) {
    if(!Number.isFinite(x+z)) continue;
    const last=points[points.length-1];
    if(last) {
      const d=Math.hypot(x-last.x,z-last.z);
      if(d<.05) continue;
      length+=d;
    }
    points.push({x,z,d:length});
  }
  if(points.length<2) return null;
  const at=d=>{
    if(d<=0) return points[0];
    if(d>=length) return points[points.length-1];
    let lo=0,hi=points.length-1;
    while(hi-lo>1) {
      const mid=(lo+hi)>>1;
      if(points[mid].d<d) lo=mid; else hi=mid;
    }
    const a=points[lo],b=points[hi],t=(d-a.d)/(b.d-a.d);
    return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
  };
  const turns=[];
  for(let i=1;i<points.length-1;i++) {
    const p=points[i],a=at(p.d-8),b=at(p.d+8);
    const dx=p.x-a.x,dz=p.z-a.z,ex=b.x-p.x,ez=b.z-p.z;
    const angle=Math.atan2(dz*ex-dx*ez,dx*ex+dz*ez);
    if(Math.abs(angle)<.76 || p.d>length-2) continue;
    const prev=turns[turns.length-1];
    if(prev && p.d-prev.d<8 && angle*prev.angle>0) {
      if(Math.abs(prev.angle)>=Math.abs(angle)) continue;
      turns.pop();
    }
    turns.push({d:p.d,angle});
  }
  return {points,length,at,turns};
}

export function directions(route,pos,pin,speed=0,driving=false) {
  const dx=pin.x-pos.x,dz=pin.z-pos.z,direct=Math.hypot(dx,dz);
  const simple={angle:Math.atan2(dx,dz),distance:direct,hint:''};
  if(!route || direct<9) return simple;
  const {points,length,at,turns}=route;
  // The planner refreshes every 1.2s. Only project onto the reachable prefix
  // so a nearby hairpin or a returning lane cannot skip the entire route.
  let offset=Infinity,d=0;
  const reach=12+speed*1.6;
  for(let i=1;i<points.length && points[i-1].d<reach;i++) {
    const a=points[i-1],b=points[i],vx=b.x-a.x,vz=b.z-a.z;
    const t=Math.max(0,Math.min(1,(reach-a.d)/(b.d-a.d),
      ((pos.x-a.x)*vx+(pos.z-a.z)*vz)/(vx*vx+vz*vz)));
    const lateral=Math.hypot(pos.x-a.x-t*vx,pos.z-a.z-t*vz);
    if(lateral<offset-.15) { offset=lateral; d=a.d+t*(b.d-a.d); }
  }
  if(offset>24 || length-d<2) return simple;
  const end=points[points.length-1];
  const distance=offset+length-d+Math.hypot(pin.x-end.x,pin.z-end.z);
  const next=turns.find(t=>t.d>d+.6);
  let hint='';
  if(offset>10) hint='경로 합류';
  else if(next && next.d-d<Math.max(driving?100:32,speed*6)) {
    const turn=Math.abs(next.angle)>2.62?'유턴':next.angle>0?'좌회전':'우회전';
    const gap=Math.round(next.d-d);
    hint=(gap<Math.max(4,speed*.55)?'곧 ':gap+' m 앞 ')+turn;
  } else if(distance<30) hint='목적지 근처';
  const look=offset>10?0:Math.min(26,(driving?9:4)+speed*.6);
  const target=at(d+look);
  return {angle:Math.atan2(target.x-pos.x,target.z-pos.z),distance,hint};
}
