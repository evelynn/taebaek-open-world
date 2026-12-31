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
    if(reduced.matches&&move==='idle'&&!dirty)return;
    dirty=false;
    const jumping=move==='jump';
    jump=jumping?(jump+dt)%1.5:0;
    const t=Math.min(1,jump/.64),height=1.14*t*(1-t);
    current.o.position.y=height;
    const still=reduced.matches&&move==='idle';
    // Settle from the previous clip once, then keep the same pose while orbiting.
    if(!still || current.motion.body.a.walk>.001 || current.motion.body.a.air>.001 || !current.motion.raw)
      current.motion.play(still?1:dt,{sp:move==='walk'?1.55:move==='run'?4.35:0,air:height>0,
      motion:{compression:jump>.64&&jump<.9?.55*Math.sin((jump-.64)*12.08):0}});
    if(still)current.motion.body.face.setScalar(0);
    current.hero.update();
    const narrow=Math.max(1,(.424+.21*zoom)/camera.aspect);
    const compact=canvas.clientHeight<550;
    const extent=(jumping?2.72:compact?2.68:2.38)*Math.pow(.204,zoom)*narrow;
    const dist=extent/(2*Math.tan(14*Math.PI/180));
    const target=.73+zoom*(.824+height)+(jumping?.14*(1-zoom):0);
    camera.position.set(Math.sin(angle)*dist*Math.cos(pitch),target+dist*Math.sin(pitch),Math.cos(angle)*dist*Math.cos(pitch));
    camera.lookAt(0,target,0);
    renderer.render(scene,camera);
    status.hidden=true;
  }
  requestAnimationFrame(frame);
}
studio().catch(e=>{console.error(e);status.textContent='모델을 불러오지 못했습니다. 새로고침해 주세요.';});
