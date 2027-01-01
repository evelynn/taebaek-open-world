// Decide before any WebGL upload releases the CPU copy of a static mesh.
export const preferences={webgpu:'WebGPU 시험판',webgl:'WebGL 2'};
export const backendKey='taebaek-renderer';
export function preference(query,stored){
  const requested=new URLSearchParams(query).get('renderer');
  return [requested,stored,'webgl'].find(v=>Object.hasOwn(preferences,v));
}
export function selected(){
  let stored;
  try{stored=localStorage.getItem(backendKey);}catch{}
  return preference(location.search,stored);
}
export function changeRenderer(mode){
  if(!Object.hasOwn(preferences,mode))return;
  const url=new URL(location.href);
  try{localStorage.setItem(backendKey,mode);}catch{}
  url.searchParams.set('renderer',mode);
  location.assign(url);
}
export function shouldTry(mode,available){
  return !!available && mode==='webgpu';
}
export async function setupRenderer(app){
  const mode=selected();
  app.backendMode=mode;
  app.backendStatus='WebGL 2';
  if(!shouldTry(mode,navigator.gpu)){
    if(mode==='webgpu')app.backendStatus='WebGL 2 · WebGPU 미지원';
    return;
  }
  let pending,timer;
  try{
    pending=import('./webgpu.js').then(m=>m.GpuWorld.create(app));
    app.gpu=await Promise.race([pending,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('WebGPU timeout')),7000);
    })]);
    app.backendStatus='WebGPU · 3D 장면';

  }catch(error){
    pending?.then(g=>g.dispose(),()=>{});
    fallback(app,error);
  }finally{clearTimeout(timer);}
}
export function fallback(app,error){
  console.warn('WebGPU unavailable, restoring WebGL 2',error);
  const wasNative=!!app.gpu;
  app.gpu?.dispose();
  app.gpu=null;
  app.backendStatus='WebGL 2 · WebGPU 초기화 또는 실행 실패';
  const status=document.getElementById('renderer-state');
  if(status)status.textContent=app.backendStatus;
  if(wasNative){app.display=null;app.restoreGL?.();}
  if(app.displayStarted&&!app.display)app.startDisplay();
}
