export const isTouch=()=>matchMedia('(pointer:coarse)').matches ||
  (navigator.maxTouchPoints>0 && matchMedia('(any-pointer:coarse)').matches);

export function pixelRatio(q,w,h,dpr) {
  const limit=q.pixels ? Math.sqrt(q.pixels/(w*h)) : Infinity;
  return Math.min(dpr || 1,q.px,limit);
}

// Pace drawing without freezing simulation time. Skip RAF callbacks, never
// run catch-up frames. Measure real elapsed time before the game clamps dt.
export function phonePacer() {
  let due=0,start=0,count=0,slow=0,steady=0;
  let active,ceiling,budget,retry=0;
  return (now,q,resize)=>{
    const changed=q!==active;
    if(changed) {
      active=q; ceiling=q.px; budget=q.pixels; retry=0;
    }
    if(changed || !q.pixels || now-due>500) {
      start=now;
      due=now+1000/30;
      count=slow=steady=0;
      return true;
    }
    if(now+1<due) return false;
    due=Math.max(now+1,due+1000/30);
    count++;
    if(now-start>=2400) {
      const fps=count*1000/(now-start);
      slow=fps<23 ? slow+1 : 0;
      steady=fps>=29 ? steady+1 : 0;
      let px=q.px;
      if(slow>=2 && px>.76) {
        px=Math.max(.76,px-.17);
        retry=now+18000;
      } else if(steady>=6 && now>=retry && px<ceiling) {
        px=Math.min(ceiling,px+.085);
      }
      if(px!==q.px) {
        slow=steady=0;
        resize(px,Math.round(budget*(px/ceiling)**2));
      }
      start=now;
      count=0;
    }
    return true;
  };
}

export function touchControls(g) {
  if(!isTouch()) return;
  const $=id=>document.getElementById(id);
  const panel=$('touch'), stick=$('stick'), knob=$('knob'), state=g.touch;
  panel.hidden=false;
  document.body.dataset.touch='1';
  $('mini').width=$('mini').height=224;
  let steer=null, center;
  const held=new Map();
  const releaseStick=()=>{
    steer=null;
    knob.style.transform='';
    state.x=state.z=0;
  };
  const reset=g.resetTouch=()=>{
    releaseStick();
    for(const [button,{key}] of held) {
      state[key]=0;
      button.classList.remove('held');
    }
    held.clear();
    state.gas=state.brake=state.jump=0;
    g.jumpTap=0;
  };
  const move=e=>{
    if(e.pointerId!==steer) return;
    const x=e.clientX-center.x, y=e.clientY-center.y;
    const length=Math.hypot(x,y), radius=center.r;
    const strength=Math.min(1,Math.max(0,(length/radius-.11)/.89));
    const k=strength/Math.max(1,length);
    state.x=x*k;
    state.z=-y*k;
    knob.style.transform='translate('+x*k*radius+'px,'+y*k*radius+'px)';
  };
  stick.addEventListener('pointerdown',e=>{
    if(steer!==null || g.ui.open) return;
    const rect=stick.getBoundingClientRect();
    center={x:rect.left+rect.width/2,y:rect.top+rect.height/2,r:rect.width*.345};
    steer=e.pointerId;
    stick.setPointerCapture(steer);
    move(e);
  });
  stick.addEventListener('pointermove',move);
  const ends=['pointerup','pointercancel','lostpointercapture'];
  for(const name of ends) stick.addEventListener(name,e=>{
    if(e.pointerId===steer) releaseStick();
  });
  for(const [id,key] of [['tj','jump'],['gas','gas'],['brake','brake']]) {
    const b=$(id);
    b.addEventListener('pointerdown',e=>{
      if(held.has(b) || g.ui.open) return;
      b.setPointerCapture(e.pointerId);
      held.set(b,{id:e.pointerId,key});
      b.classList.add('held');
      if(key==='jump' && g.mode==='foot' && !g.free) g.jumpTap=performance.now()+120;
      state[key]=1;
    });
    for(const name of ends) b.addEventListener(name,e=>{
      if(held.get(b)?.id!==e.pointerId) return;
      held.delete(b);
      b.classList.remove('held');
      state[key]=0;
    });
  }
  function tap(code) {
    g.key(code,true);
    g.keys[code]=false;
  }
  const actions={
    te:()=>g.stuckT>2.5 && g.prompt()?.[3]==='unstick'?g.unstick():tap('KeyE'),
    tf:()=>tap('KeyF'),tm:()=>g.ui.show('map'),tv:()=>tap('KeyV'),
    th:()=>tap('KeyH'),tg:()=>g.ui.show('menu')
  };
  for(const [id,fn] of Object.entries(actions)) $(id).onclick=()=>{if(!g.ui.open)fn();};
  let driving,label;
  g.syncTouch=()=>{
    const car=!!g.car;
    const hint=g.mode==='foot' && !g.story.lock && !g.story.slow && !g.free && g.pl.actionHint;
    const text=car?'주차':hint==='vault'?'넘기':hint==='climb'?'오르기':'점프';
    if(label!==text) {
      label=text;
      $('tj').textContent=text;
      $('tj').setAttribute('aria-label',car?'주차 브레이크':text);
    }
    if(car===driving) return;
    driving=car;
    reset();
    panel.dataset.car=car?'1':'0';
    $('th').textContent=car?'경적':'인사';
    $('tf').textContent=car?'하차':'승차';
    $('gas').hidden=$('brake').hidden=!car;
  };
  g.syncTouch();
  for(const name of ['blur','pagehide','resize']) window.addEventListener(name,reset);
  document.addEventListener('visibilitychange',reset);
}

export function mapGestures(ui,canvas) {
  const points=new Map();
  let moved=false,frame=0;
  function measure(){
    const [a,b]=points.values();
    return b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)} : a;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(points.size>=2) return;
    const x=e.clientX,y=e.clientY;
    points.set(e.pointerId,{x,y,x0:x,y0:y});
    moved=points.size>1;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    const p=points.get(e.pointerId);
    if(!p) return;
    const before={...measure()},m=ui.mv;
    p.x=e.clientX;p.y=e.clientY;
    if(Math.hypot(p.x-p.x0,p.y-p.y0)>5) moved=true;
    const after=measure();
    const box=canvas.getBoundingClientRect();
    const x=box.left+box.width/2,y=box.top+box.height/2;
    const k=before.d>1 ? Math.min(5.2,Math.max(.15,m.k*after.d/before.d)) : m.k;
    m.x+=(before.x-x)/m.k-(after.x-x)/k;
    m.z+=(before.y-y)/m.k-(after.y-y)/k;
    m.k=k;
    if(!frame) frame=requestAnimationFrame(()=>{frame=0;if(ui.open==='map')ui.drawBig();});
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(name,e=>{
      if(!points.delete(e.pointerId)) return;
      if(!points.size && !moved && name==='pointerup') ui.pickMap(e);
    });
}
