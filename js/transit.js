import { G, clamp, lerp, angDiff } from './core.js';
import { W, groundAt, heightAt, polyAt, roadD } from './world.js';
import { makeVehicle, settle } from './vehicles.js';
import { free } from './access.js';
import { routes } from './busRoutes.js';

const fare=1500, dwell=8, speed=11.1;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clock=(t,cycle)=>((t%cycle)+cycle)%cycle;
const label=s=>s.name.replace(/ 정류장$/,'');

// Every stop is on the right of the forward carriageway. A leg runs from
// the centre of the first shelter to the next, via connected road nodes.
function leg(from,to,via) {
  const a=W.roads[from.roadId], b=W.roads[to.roadId], points=[];
  function stretch(r,dir,start,end) {
    if(r.campus) throw Error('Campus drive on a scheduled bus route');
    if(r.oneWay && r.oneWay!==dir) throw Error('Wrong-way bus link '+r.i);
    const steps=Math.max(1,Math.ceil(Math.abs(end-start)/3));
    const exit=dir>0?1:0;
    const signal=W.signalAt?.get(exit?r.b:r.a);
    const setback=(exit?r.tb:r.ta)+(r.zeb?.[exit]?5.9:.7)+5.5;
    for (let i=0;i<=steps;i++) {
      const d=lerp(start,end,i/steps);
      const [x,z,tx,tz]=polyAt(r,d);
      const offset=dir*Math.max(0,Math.min(r.w-1.72,r.w*(r.lanes>1?.72:.49)));
      const p={x:x-tz*offset,z:z+tx*offset,road:r.i};
      if(signal) {
        p.light=signal;
        p.before=(exit?r.len-d:d)-setback;
      }
      if (!points.length || distance(points.at(-1),p)>.25) points.push(p);
    }
  }
  stretch(a,1,from.distance,a.len);
  let node=a.b;
  for (const link of via) {
    const r=W.roads[Math.abs(link)-1];
    if (node!==(link>0?r.a:r.b)) throw Error('Bus link '+link);
    stretch(r,Math.sign(link),link>0?0:r.len,link>0?r.len:0);
    node=link>0?r.b:r.a;
  }
  if (node!==b.a) throw Error('Bus approach '+b.i);
  stretch(b,1,0,to.distance);
  // Ease the path at junctions, keeping the wheels inside the road.
  for (let j=0;j<4;j++) {
    const copy=points.slice();
    for (let i=1;i<points.length-1;i++) {
      const p=copy[i],u=copy[i-1],v=copy[i+1];
      const x=(2*p.x+u.x+v.x)/4, z=(2*p.z+u.z+v.z)/4;
      if (roadD(x,z)<-1.38) points[i]={...p,x,z};
    }
  }
  const last=points.length-1;
  for (let i=0;i<=last;i++) {
    const p=points[i],u=points[Math.max(0,i-1)];
    // Use the axle span for the heading so short junction links cannot
    // turn a full-length bus on the spot.
    let left=i,right=i;
    while(left>0 && distance(points[left],p)<3.4) --left;
    while(right<last && distance(points[right],p)<3.4) ++right;
    const a=points[left],b=points[right];
    p.yaw=Math.atan2(b.x-a.x,b.z-a.z);
    p.ds=i?distance(u,p):0;
    p.speed=i&&i<last?Math.min(speed,Math.sqrt(1.55*p.ds/Math.max(.001,Math.abs(angDiff(u.yaw,p.yaw))))):0;
  }
  for (let i=last-1;i>=0;i--) {
    const p=points[i],v=points[i+1];
    p.speed=Math.min(p.speed,Math.sqrt(v.speed**2+4.6*v.ds));
  }
  let duration=dwell;
  points[0].time=dwell;
  for (let i=1;i<=last;i++) {
    const p=points[i],u=points[i-1];
    p.speed=Math.min(p.speed,Math.sqrt(u.speed**2+3.2*p.ds));
    duration+=2*p.ds/Math.max(.1,p.speed+u.speed);
    p.time=duration;
  }
  return {from,to,points,duration};
}

function sample(line,time) {
  const t=clock(time,line.period);
  const part=line.legs.find(l=>t<l.start+l.duration) || line.legs.at(-1);
  const elapsed=t-part.start, p=part.points;
  let lo=0, hi=p.length-1;
  while (hi-lo>1) {
    const j=(hi+lo)>>1;
    if (p[j].time>elapsed) hi=j; else lo=j;
  }
  const a=p[lo],b=p[hi],dt=Math.max(0,elapsed-a.time),f=clamp(dt/(b.time-a.time));
  const sp=lerp(a.speed,b.speed,f), u=clamp((a.speed+sp)*dt/(2*b.ds));
  return {part,elapsed,x:lerp(a.x,b.x,u),z:lerp(a.z,b.z,u),sp,
    light:a.light,road:a.road,before:a.before-u*b.ds,
    yaw:a.yaw+angDiff(a.yaw,b.yaw)*u,stop:elapsed<dwell?part.from:null};
}

export class Transit {
  constructor() {
    const stops=new Map(W.spots.filter(s=>s.type==='bus').map(s=>[s.roadId,s]));
    this.visible=[];
    this.lines=routes.map((r,index)=>{
      const list=r.stops.map(id=>stops.get(id));
      let period=0;
      const legs=list.map((s,i)=>{
        const p=leg(s,list[(i+1)%list.length],r.via[i]);
        p.start=period; period+=p.duration;
        return p;
      });
      const count=Math.max(1,Math.round(period/90)),interval=period/count;
      const runs=Array.from({length:count},(_,i)=>({time:i*interval-index*14}));
      return {index,number:index+1,name:r.name,legs,period,interval,runs};
    });
  }
  arrivals(s) {
    return this.lines.filter(l=>l.legs.some(p=>p.from===s)).map(line=>{
      const part=line.legs.find(p=>p.from===s);
      let eta=Infinity,run;
      for (const candidate of line.runs) {
        const elapsed=clock(candidate.time-part.start,line.period);
        const due=elapsed<dwell?0:line.period-elapsed;
        if (due<eta) { eta=due; run=candidate; }
      }
      return {line,run,part,eta:Math.ceil(eta)};
    });
  }
  wait(g,from,line,to) {
    const reason=g.noTravel();
    if (reason || g.mode!=='foot' || distance(g.pl,from)>3.6)
      return g.ui.say(reason || '정류장에서 기다려 주세요.');
    if (g.money<fare) return g.ui.say('버스비가 모자랍니다.');
    this.waiting={from,line,to};
    g.ui.close();
  }
  request(g) {
    if (this.waiting) { this.waiting=null; return g.ui.say('승차 대기를 취소했습니다.'); }
    if (!this.rider) return;
    const {run,from}=this.rider;
    if (run.at.stop && run.at.stop!==from) return this.leave(g,run.at.stop);
    this.rider.to=run.at.part.to;
    g.au.doorChime();
    g.ui.say(label(this.rider.to)+' 하차 요청');
  }
  prompt() {
    if (this.waiting) {
      const {from,line}=this.waiting;
      const next=this.arrivals(from).find(a=>a.line===line);
      return ['F',line.number+'번 · 약 '+next.eta+'초 후 승차 · 대기 취소'];
    }
    const {line,run,to}=this.rider;
    return ['F',line.number+'번 · 다음 '+label(run.at.part.to)+' · '+label(to)+' 하차 예정 · 다음 정류장 하차 요청'];
  }
  leave(g,s) {
    const {run}=this.rider, v=run.vehicle;
    const cars=[...g.traffic.near(s.x,s.z,12),...g.traffic.cars,...this.visible];
    for (const d of [0,1,-1,2,-2,3,-3,4,-4,5,-5]) {
      const x=s.x+d*Math.sin(v.yaw), z=s.z+d*Math.cos(v.yaw), y=groundAt(x,z,heightAt(x,z)+.9);
      if (roadD(x,z)<.34 || !free(x,z,y,cars,.36)) continue;
      this.rider=null; g.mode='foot'; g.pl.inCar=false;
      g.pl.tp(x,z,v.yaw); g.pl.b.o.visible=true;
      g.snapCam(); g.au.door(); g.ui.say(label(s)+'에 내렸습니다.');
      return true;
    }
    return false;
  }
  update(g,dt) {
    const p=g.pl;
    if (this.waiting && (g.mode!=='foot' || p.down>0 || g.noTravel() || distance(p,this.waiting.from)>4))
      this.waiting=null;
    this.visible.length=0;
    for (const line of this.lines) for (const run of line.runs) {
      const aboard=this.rider?.run===run;
      run.time+=dt;
      let at=sample(line,run.time);
      if (!aboard && distance(at,p)>340) continue;
      const v=run.vehicle ??= makeVehicle('bus',at.x,at.z,at.yaw,{id:(line.index+.5)/8,service:true});
      const gap=distance(v,at);
      if (gap<3 && at.sp>0) {
        // Do not run through a queue or a person crossing the lane.
        const sx=Math.sin(at.yaw),sz=Math.cos(at.yaw);
        let limit=at.sp;
        if(at.light && at.before>=-.3 && at.before<35) {
          const phase=g.roads.light(at.light,at.road,G.uTime.value);
          if(phase===2 || phase===1 && at.before>v.sp*v.sp/7)
            limit=Math.min(limit,Math.sqrt(5.2*Math.max(0,at.before)));
        }
        const blocks=o=>{
          if (!o || Math.abs(o.y-v.y)>2.6) return false;
          const x=o.x-at.x,z=o.z-at.z,f=x*sx+z*sz;
          if(f<=0 || f>32 || Math.abs(x*sz-z*sx)>=v.T.W+(o.T?.W || .32)-.05) return false;
          const room=f-v.T.L-(o.T?.L || .35)-.55;
          if(room<0) return true;
          const ahead=Math.max(0,(o.vx||0)*sx+(o.vz||0)*sz);
          limit=Math.min(limit,Math.sqrt(ahead*ahead+5.2*room));
          return false;
        };
        if (blocks(g.car) || g.mode==='foot' && blocks(p) || g.traffic.cars.some(blocks) ||
            g.crowd.p.some(blocks) || this.visible.some(blocks)) limit=0;
        limit=Math.min(limit,v.sp+dt*1.6);
        if(limit<at.sp) {
          run.time-=dt*(1-limit/at.sp);
          at=sample(line,run.time); at.sp=limit;
        }
      }
      // Publish the actual dwell window for pedestrians at this stop.
      v.atStop=at.stop;
      v.dwell=at.stop ? Math.max(0,dwell-at.elapsed) : 0;
      v.doorOpen=at.stop ? clamp(Math.min(at.elapsed,v.dwell)/.64) : 0;
      run.at=at;
      if (gap>=3) v.y=groundAt(at.x,at.z,heightAt(at.x,at.z)+.9);
      const turn=angDiff(v.yaw,at.yaw);
      v.steer=lerp(v.steer,clamp(turn*5/Math.max(.1,gap),-.55,.55),1-Math.exp(-dt*7));
      v.brake=at.sp<.1 || at.sp<v.sp-.02?1:0;
      v.x=at.x; v.z=at.z;
      v.yaw=gap>=3?at.yaw:v.yaw+clamp(turn,-dt*.69,dt*.69);
      v.sp=v.fw=at.sp;
      v.vx=Math.sin(v.yaw)*v.sp; v.vz=Math.cos(v.yaw)*v.sp;
      v.spin+=dt*v.sp/v.T.wr; v.lights=G.uNight.value>.25;
      settle(v); this.visible.push(v);
      const w=this.waiting;
      if (w && w.line===line && at.stop===w.from && g.money>=fare) {
        this.rider={...w,run}; this.waiting=null;
        g.money-=fare; g.mode='bus'; p.b.o.visible=false; g.cy=v.yaw; g.camSnap=1;
        g.au.doorChime(); g.ui.say(line.number+'번 승차 · 1,500원');
      }
      if (this.rider?.run===run) {
        if (at.stop===this.rider.to) {
          if (this.leave(g,at.stop)) continue;
          run.time-=dt;
        }
        p.x=v.x; p.y=v.y; p.z=v.z; p.yaw=v.yaw; p.vx=v.vx; p.vz=v.vz; p.sp=v.sp;
      }
    }
  }
}
