"""Fixed-view rendering costs with GPU completion included, not live FPS."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from statistics import median, mean
from threading import Thread
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT

http=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT)))
Thread(target=http.serve_forever,daemon=True).start()
tag='webgpu'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--enable-features=Vulkan','--enable-unsafe-webgpu','--use-vulkan=swiftshader','--disable-vulkan-surface'])
 page=browser.new_page(viewport={'width':640,'height':360},has_touch=True,reduced_motion='reduce')
 page.set_default_timeout(500000)
 page.on('pageerror',lambda e:print('error',str(e)[:520]))
 page.on('console',lambda m:print('error',m.text[:950]) if m.type in ['warning','error'] else None)
 page.add_init_script("localStorage.setItem('taebaek-q','mobile')")
 page.goto('http://127.0.0.1:%d/?renderer=%s'%(http.server_port,tag),wait_until='domcontentloaded')
 page.wait_for_function('self.ready||self.bootFailed',polling=500)
 print(page.evaluate("()=>{self.GLLOST=true;const g=GAME;return [self.ready,performance.now(),g.W.b.length,Object.keys(g.fleet.K),g.R.backendStatus]}"))

 page.evaluate("""async()=>{
  const g=GAME,c=g.cam,R=g.R,sky=g.sky,b=g.W.b[206],{x,z,nx,nz}=b.ten[0].door;
  if(!R.gpu)throw Error('Benchmark requires an active WebGPU renderer');
  const {makeVehicle,settle}=await import('./js/vehicles.js');
  const X=x+nx*5,Z=z+nz*5,h=g.hAt(X,Z);
  sky.hour=14;sky.setWeather('clear');Object.assign(sky.w,sky.tw);sky.force=2;
  g.traffic.parked.length=0;g.traffic.cars.length=0;
  const v=makeVehicle('sedan',X,Z,Math.atan2(-nz,nx),{color:'#587795',id:.34});settle(v);g.near=[v];
  c.position.set(X+nx*3.43+nz*3.6,h+1.16,Z+nz*3.43-nx*3.6);c.lookAt(X,h+.72,Z);c.fov=54;c.updateProjectionMatrix();
  window.tick=async()=>{
   const t0=performance.now();g.world(.016,{x:X,y:h,z:Z});const t1=performance.now();
   R.draw(.016,sky.exposure);const t2=performance.now();
   if(!R.gpu)throw Error('Lost WebGPU during measurement');
   await R.gpu.d.queue.onSubmittedWorkDone();
   return {world:t1-t0,submit:t2-t1,total:performance.now()-t0,...R.gpu.stats};
  };
 }""")
 print('Warmup',page.evaluate('tick()'))
 samples=[page.evaluate('tick()') for _ in range(7)]
 for s in samples:
  print(s)
 print('Median ms', {k:median(s[k] for s in samples) for k in ('world','submit','total')})
 print('Mean work', {k:mean(s[k] for s in samples) for k in ('triangles','calls')})
 browser.close()
http.shutdown()
