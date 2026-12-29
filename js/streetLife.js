// Time is in seconds. Use individual clocks rather than the spawn RNG:
// incidental gestures must not change the next pedestrian or traffic seed.
import { G, rng, clamp, angDiff, lerp } from './core.js';
import { roadD, heightAt } from './world.js';

export function resident(v) {
  const seed=((v.x*137|0)*65537 ^ (v.z*139|0) ^ (v.b.st.x*1e7|0))>>>0;
  const r=rng(seed);
  return {r,delay:1+r()*6,attention:.32+r()*.55,turn:3.1+r()*1.15,
    response:4.5+r()*2.6,pace:1,target:1,until:0,check:0,rise:0};
}

function gaze(v,o) {
  return angDiff(v.yaw,Math.atan2(o.x-v.x,o.z-v.z));
}
function event(v,type,duration,subject,delay=0) {
  v.activity={type,duration,subject,time:-delay};
  v.life.delay=duration+delay+5+v.life.r()*11;
}

// Two people take turns speaking. Their clocks share each utterance but
// each pair has its own cadence. The listener occasionally nods in reply.
export function chat(a,b) {
  const exchange={speaker:0,age:0,duration:1+a.life.r()*2,turn:0};
  a.dialogue=b.dialogue=exchange;
  a.role=0; b.role=1;
}
export function converse(v,st,dt) {
  const c=v.dialogue;
  if(!c) return;
  if(!v.role) {
    c.age+=dt;
    if(c.age>c.duration) {
      c.age-=c.duration;
      c.speaker=1-c.speaker;
      c.duration=1.3+v.life.r()*3.6; c.turn++;
    }
  }
  const speaking=c.speaker===v.role;
  const nod=clamp((c.duration-c.age-.16)/.45);
  st.talk=speaking && c.age>.18 && c.age<c.duration-.28;
  st.smile=speaking?.25:.43;
  st.look=[.07*Math.sin(v.age*1.7+v.role),speaking?-.04:.12*Math.sin(nod*Math.PI)];
}

// Read the street on a staggered schedule. Only match pedestrians who
// can see one another on the same pavement, never across a carriageway.
function choose(C,v,p,cars) {
  const l=v.life, r=l.r;
  if(v.stop) {
    const bus=cars.find(c=>c.service && c.sp>0 && Math.hypot(v.x-c.x,v.z-c.z)<22 &&
      (v.x-c.x)*Math.sin(c.yaw)+(v.z-c.z)*Math.cos(c.yaw)>0);
    if(bus) return event(v,'arrival',2,bus);
  }
  if(l.delay>0) return;
  l.delay=1.2+r()*2;
  if (v.stand) {
    if (!v.kid && r()<.45 && G.uRain.value<.35) return event(v,'phone',2+r()*4);
    return event(v,'watch',1.6+r()*2,{x:v.x+Math.sin(v.yaw+(r()-.5)*2.1),z:v.z+Math.cos(v.yaw)});
  }
  if(v.go || v.q || v.lead || v.mate || v.pal || v.sp<.6 || roadD(v.x,v.z)<.3) return;
  for(const q of C.p) {
    if(q===v || !q.life || q.activity || q.life.delay>3.5 || q.chat || q.fest || q.sit ||
       q.stand || q.go || q.q || q.mate || q.pal || q.lead || q.down>0 || q.talk>0 ||
       q.flee>0 || q.R!==v.R || q.s!==v.s || q.dir===v.dir || Math.abs(q.y-v.y)>1) continue;
    const d=Math.hypot(q.x-v.x,q.z-v.z);
    if(d<2.4 || d>5.8 || Math.abs(gaze(v,q))>.92 || Math.abs(gaze(q,v))>.92) continue;
    if(r()<.38) {
      event(v,'greet',1.05,q);
      event(q,'reply',.93,v,.26+.2*r());
      return;
    }
  }
  let target, best=9;
  for(const o of p.doors || []) {
    const dx=o.x-v.x,dz=o.z-v.z, d=Math.hypot(dx,dz);
    if(d>best || d<1.5 || Math.abs(gaze(v,o))>1.2 || roadD(v.x+dx*.5,v.z+dz*.5)<0) continue;
    target=o; best=d;
  }
  if(target && r()<l.attention) return event(v,'window',1.4+1.3*r(),target);
  if(r()<.35) return event(v,'orient',1.1+1.2*r());
}

export function behaviour(C,v,st,dt,want,cars) {
  const l=v.life;
  if (!l || v.down>0 || v.flee>0 || v.fest || v.talk>0 || v.chat || v.err || v.thru) {
    v.activity=null;
    return want;
  }
  l.delay-=dt; l.check-=dt; l.until-=dt;
  if(v.kerb>0 || v.go) {
    v.activity=null; st.phone=0;
    if(v.kerb>0) st.look=[Math.sin(v.kerb*2.6+l.attention)*.97,-.04];
    return want;
  }
  if(l.until<=0) {
    l.until=3+l.r()*5;
    l.target=.94+l.r()*.12;
  }
  if(l.check<=0){
    l.check=.32+l.r()*.21;
    if(!v.stand) {
      const y=heightAt(v.x,v.z);
      l.rise=clamp((heightAt(v.x+Math.sin(v.yaw)*1.7,v.z+Math.cos(v.yaw)*1.7)-y)/1.7,-.18,.18);
    }
    if(!v.activity && C.pl) choose(C,v,C.pl,cars);
  }
  const a=v.activity;
  let speed=1;
  if(a) {
    a.time+=dt;
    const q=a.subject;
    if(a.time>=a.duration || q?.life && (q.down>0 || q.flee>0 || !C.p.includes(q))) v.activity=null;
    else if(a.time>=0) {
      const u=a.time/a.duration, f=Math.sin(Math.PI*u);
      const dir=q ? clamp(gaze(v,q),-1.06,1.06) : Math.sin(u*5.5)*.72;
      st.look=[dir*f,-.08*f];
      if(a.type==='phone') { st.phone=true; st.look=[.12,.44]; }
      if(a.type==='window') speed=1-.31*f;
      if(a.type==='orient') speed=1-.16*f;
      if(a.type==='greet'||a.type==='reply') {
        st.smile=.62*f;
        st.wave=u<.76 && G.uRain.value<.3 && !['cane','bagr'].includes(v.b.habit?.[1]);
        st.look[1]=a.type==='reply' ? .17*f : -.05;
        speed=1-.12*f;
      }
    }
  }
  if(!want || v.mate || v.lead || v.q) return want;
  const slope=1-Math.max(0,l.rise)*1.15-Math.max(0,-l.rise-.07)*.6;
  const weather=1-.06*G.uWet.value-.10*G.uSnow.value;
  l.pace=lerp(l.pace,slope*weather*l.target*speed,1-Math.exp(-dt*3.7));
  st.lean=(st.lean||0)+Math.max(0,l.rise)*.26;
  return want*l.pace;
}

// Rate-limit changes of angular velocity as well as the angle. A stationary
// pivot can reverse quickly. A walking body has to transfer weight first.
export function turnBody(v,turn,dt) {
  if(v.flee>0 || v.down>0) {
    v.spinRate=0;
    return clamp(turn*(1-Math.exp(-dt*9)),-9*dt,9*dt);
  }
  const rate=v.life?.turn||3.8;
  const desired=clamp(turn*7,-rate,rate);
  const k=1-Math.exp(-dt*(v.sp>.3 ? 12 : 18));
  const previous=v.spinRate||0;
  v.spinRate=lerp(previous,desired,k);
  // Brake through zero when a moving pedestrian's steering target switches
  // sides. Bound acceleration in seconds, independent of the render rate.
  if(v.sp>.3 && previous*desired<0) {
    const maxChange=20*dt;
    v.spinRate=clamp(v.spinRate,previous-maxChange,previous+maxChange);
  }
  if(Math.abs(turn)<.012 && Math.abs(v.spinRate)<.15) v.spinRate=0;
  return clamp(v.spinRate*dt,-Math.abs(turn),Math.abs(turn));
}
