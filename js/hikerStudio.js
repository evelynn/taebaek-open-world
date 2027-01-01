// Isolated turntable. Reuse the actual skinned traveller and motion clips,
// without booting the city, its atmosphere, or the saved game.
import * as T from 'three';
const canvas=document.querySelector('#stage'), status=document.querySelector('#status');
async function studio(){
  const chunks={...T.ShaderChunk};
  const [{traveller,portraits},{projectMaterial},{Locomotion},{PAR},data]=await Promise.all([
    import('./traveller.js'),import('./hikerMesh.js'),import('./locomotion.js'),
    import('./people_gait.js'),fetch('./data/people.json').then(r=>r.json())
  ]);
  Object.assign(T.ShaderChunk,chunks);
  const {takeoff,sampleAction}=await import('./traversal.js');
  const atlas=portraits();
  if(!atlas.image) await new Promise((resolve,reject)=>{
    const deadline=performance.now()+30000;
    const wait=()=>{
      if(atlas.image)resolve();
      else if(performance.now()>deadline)reject(Error('atlas'));
      else setTimeout(wait,50);
    };
    wait();
  });
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(28,1,.01,18);
  const key=new T.DirectionalLight(0xfff1df,2.2), rim=new T.DirectionalLight(0xfff9ed,1.65);
  key.position.set(-4,5,6); rim.position.set(2,3,-4);
  scene.add(key,rim,new T.HemisphereLight(0xeaf2ff,0xd8c8ab,1.65));
  const shadow=new T.Mesh(new T.PlaneGeometry(1.7,.95),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p;void main(){gl_FragColor=vec4(.1,.16,.15,.32*exp(-dot(p,p)*21.));}'
  }));
  shadow.rotation.x=-Math.PI/2; scene.add(shadow);
  const cast=new Map();
  function make(fem){
    const bones=data.o[fem?'f2':'m9'].bones,b={},pos={},o=new T.Group();
    const rig=bones.map(([name,...p])=>{pos[name]=p;return b[name]=new T.Bone();});
    for(const [id,...p] of bones){
      const parent=PAR[id];
      b[id].position.fromArray(p);
      if(parent)b[id].position.sub(new T.Vector3(...pos[parent]));
      (b[parent]||o).add(b[id]);
    }
    scene.add(o);o.updateMatrixWorld(true);
    const body={fem,bones,b,pos,o,sk:new T.Skeleton(rig),face:new T.Vector3(),
      g:{ft:{}},a:{air:0,wave:0,walk:0,run:0},hy:pos.hips[1],ph:0,k:1};
    const hero=traveller(body);
    for(const mesh of o.children)if(mesh.isSkinnedMesh){
      mesh.material.onBeforeCompile=projectMaterial;
    }
    return {o,hero,motion:new Locomotion(body)};
  }
  const block=new T.Group(), box=new T.BoxGeometry();
  scene.add(block);
  function beam(w,h,d,x,y,z,color){
    const m=new T.Mesh(box,new T.MeshStandardMaterial({color,roughness:.81}));
    m.scale.set(w,h,d);m.position.set(x,y,z);block.add(m);
  }
  const plans={
    climb:{kind:'climb',rise:1.2,edge:1,end:1.63,dy:1.2,duration:1.164},
    vault:{kind:'vault',rise:1.2,edge:1,end:2.29,dy:0,duration:.696}
  };
  function scenery(){
    for(const m of block.children)m.material.dispose();
    block.clear();
    if(!plans[move])return;
    const deep=move==='climb', depth=deep?1.85:.14, mid=deep?1+depth/2:1;
    beam(1.68,1.16,depth,0,.58,mid,0x374c4c);
    for(let i=0;i<7;i++){
      beam(1.59,.139,depth+.012,0,.10+i*.16,mid,i%2?0xa77d55:0xb98e66);
    }
    beam(1.74,.052,depth+.04,0,1.174,mid,0xdeb68c);
    for(const side of [-1,1])beam(.06,1.153,depth+.03,.815*side,.577,mid,0x486461);
  }
  const pause=document.querySelector('#pause'), seek=document.querySelector('#seek');
  let paused=false;
  function setPause(v){paused=v;pause.textContent=v?'재생':'일시정지';}
  pause.onclick=()=>setPause(!paused);
  seek.oninput=()=>{setPause(true);dirty=true;};
  let current,angle=.22,pitch=.033,zoom=0,move='idle',jump=0;
  const select=(group,item)=>document.querySelectorAll('[data-'+group+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[group]===item));
  function choose(id){
    if(current)current.o.visible=false;
    if(!cast.has(id))cast.set(id,make(id==='f'));
    current=cast.get(id);current.o.visible=true;select('person',id);
  }
  choose('m');
  document.querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>choose(b.dataset.person));
  document.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{
    move=b.dataset.move;select('move',move);jump=0;
    scenery();setPause(false);seek.value=0;
    document.querySelector('#playback').hidden=!['jump','leap','vault','climb'].includes(move);
    if(plans[move] || move==='leap'){
      zoom=0;angle=1.92;pitch=.11;select('view',null);
    }
  });
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
    const v=b.dataset.view;
    select('view',v);zoom=v==='face'?1:0;pitch=.03;angle=v==='back'?Math.PI:0;
  });
  const pointers=new Map(), clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const span=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);};
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
  canvas.onpointermove=e=>{
    const last=pointers.get(e.pointerId);
    if(!last)return;
    const before=pointers.size===2?span():0;
    pointers.set(e.pointerId,e);
    if(before)zoom=clamp(zoom+(span()-before)/210,0,1);
    else {angle-=(e.x-last.x)*.011;pitch=clamp(pitch+(e.y-last.y)*.006,-.29,.48);}
  };
  canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom-e.deltaY*.0016,0,1);};
  canvas.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();angle+=e.key==='ArrowRight'?.24:-.24;}};
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt(2100000/(w*h))));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  resize();window.addEventListener('resize',resize);
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let last=0,dirty=true;
  document.addEventListener('pointerdown',()=>dirty=true);
  document.addEventListener('pointermove',()=>{if(pointers.size)dirty=true;});
  for(const e of ['wheel','keydown','click','resize'])window.addEventListener(e,()=>dirty=true);
  function frame(now){
    requestAnimationFrame(frame);
    if(now-last<32||document.hidden)return;
    const dt=Math.min(.06,(now-last)/1000);last=now;
    if((paused || reduced.matches&&move==='idle')&&!dirty)return;
    dirty=false;
    const plan=plans[move], leap=move==='leap', flight=takeoff(leap?6.4:0);
    const jumping=!!plan || move==='jump' || leap;
    const duration=plan?.duration??(2*flight.launch/9.81), cycle=duration+.8;
    jump=!jumping?0:paused?cycle*Number(seek.value)/1000:(jump+dt)%cycle;
    if(!paused)seek.value=1000*jump/cycle;
    const elapsed=jump-.34, t=clamp(elapsed/duration,0,1), after=elapsed-duration;
    const action=plan && sampleAction(plan,t);
    const height=action?action.y:flight.launch*t*duration*(1-t);
    const travel=action?action.d:0;
    const air=t>0 && t<1;
    if(plan)block.position.z=-travel;
    shadow.position.y=plan && travel>plan.edge && plan.dy?plan.dy+.006:0;
    shadow.visible=!(plan?.dy && travel<plan.edge && travel>plan.edge-.28);
    current.o.position.y=height;
    const still=reduced.matches&&move==='idle';
    if(plan && !air) current.motion.body.a.air=0;
    const speed=move==='walk'?1.55:move==='run'||leap?6.4:plan&&air?plan.end/duration:0;
    if(!still || current.motion.body.a.walk>.001 || current.motion.body.a.air>.001 || !current.motion.raw)
      current.motion.play(still||paused?1:dt,{sp:speed,air,
        motion:{...flight,lead:1,vy:flight.launch-9.81*t*duration,action:air?action:null,
          compression:jumping&&after>0&&after<.32?.68*Math.sin(Math.PI*after/.32):0}});
    if(still)current.motion.body.face.setScalar(0);
    current.hero.update();
    const narrow=Math.max(1,(.424+.21*zoom)/camera.aspect);
    const compact=canvas.clientHeight<550;
    const extent=(jumping?(compact?4.44:4.05):compact?2.68:2.38)*Math.pow(.204,zoom)*narrow;
    const dist=extent/(2*Math.tan(14*Math.PI/180));
    const target=.73+zoom*(.824+height)+(jumping?(compact?.32:.43)*(1-zoom):0);
    camera.position.set(Math.sin(angle)*dist*Math.cos(pitch),target+dist*Math.sin(pitch),Math.cos(angle)*dist*Math.cos(pitch));
    camera.lookAt(0,target,0);
    renderer.render(scene,camera);
    status.hidden=true;
  }
  requestAnimationFrame(frame);
}
studio().catch(e=>{console.error(e);status.textContent='모델을 불러오지 못했습니다. 새로고침해 주세요.';});
