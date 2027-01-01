"""Native scene, resize, gameplay and device-loss smoke test on Chromium."""
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=[
            '--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-features=Vulkan',
            '--enable-unsafe-webgpu','--use-vulkan=swiftshader','--disable-vulkan-surface'])
        page=browser.new_page(viewport={'width':720,'height':408},has_touch=True)
        page.set_default_timeout(360000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else print(m.text[:650],flush=True) if m.type=='warning' else None)
        page.add_init_script("""
          const original=HTMLCanvasElement.prototype.getContext;
          self.glAttempts=0;
          HTMLCanvasElement.prototype.getContext=function(kind,...options){
            if(kind.startsWith('webgl') && !self.allowRecovery){self.glAttempts++;return null;}
            return original.call(this,kind,...options);
          };
          localStorage.setItem('taebaek-q','mobile');
          localStorage.setItem('taebaek-v1',JSON.stringify({x:0,z:-1220,s:[],l:[],m:50000,
              avatar:'f',se:'autumn',car:{t:'sedan'}}));""")
        page.goto(f'http://127.0.0.1:{server.server_port}/?renderer=webgpu',wait_until='domcontentloaded')
        page.wait_for_function('self.ready || self.bootFailed',polling=500)
        assert page.evaluate('!!self.ready && !!GAME.R.gpu'),errors
        data=page.evaluate("""async()=>{
          self.GLLOST=true;
          const g=GAME, R=g.R, gpu=R.gpu, canvas=gpu.canvas;
          document.getElementById('b-cont').click();
          g.frame(.016);
          if(g.mode!=='car'||!gpu.stats.triangles)throw Error('car');
          g.ui.show('set');
          if(!document.querySelector('[aria-label="3D 렌더러"]')||
            !document.getElementById('renderer-state').textContent.includes('WebGPU'))throw Error('menu');
          g.ui.close(1);
          g.apply({...g.snap(),car:null});
          g.frame(.016);
          const data=R.captureSDR().toDataURL('image/png');
          if(data.length<4096||g.mode!=='foot')throw Error('photo');
          R.r.setSize(512,288,false);
          R.draw(.016,g.sky.exposure);
          await gpu.d.queue.onSubmittedWorkDone();
          if(!R.gpu||canvas.width!==512||canvas.height!==288)throw Error('resize');
          if(self.glAttempts)throw Error('unexpected legacy canvas initialization');
          const direct=gpu.stats;
          R.setQuality({...R.q,taa:true,bloom:true,ao:true,mir:128});
          R.r.setSize(512,288);
          g.sky.setWeather('rain');Object.assign(g.sky.w,g.sky.tw);
          g.sky.hour=21;g.sky.force=2;g.frame(.016);g.frame(.016);
          await gpu.d.queue.onSubmittedWorkDone();
          if(!R.gpu||!gpu.post.valid || !R.lens.amount)throw Error('post processing');
          R.lens.wipe();
          if(R.lens.amount!==0)throw Error('wet lens');
          const mode=new EventTarget();mode.matches=true;
          gpu.post.media.removeEventListener('change',gpu.post.refresh);
          R.startDisplay(mode);R.display.select('soft');
          g.frame(.016);
          await gpu.d.queue.onSubmittedWorkDone();
          if(!R.display.active || R.display.peak!==2)throw Error('extended output not enabled');
          const sdr=R.captureSDR();
          if(sdr===gpu.canvas||sdr.toDataURL().length<4096)throw Error('HDR photograph');
          mode.matches=false;mode.dispatchEvent(new Event('change'));
          if(R.display.active)throw Error('HDR disconnect');
          if(self.glAttempts)throw Error('WebGL called during gameplay');
          self.allowRecovery=true;
          gpu.d.destroy();
          return {direct,effects:gpu.stats,webglRequests:self.glAttempts};
        }""")
        print('WebGPU draw',data,flush=True)
        page.wait_for_function('!GAME.R.gpu && !document.getElementById("gpu-world")')
        assert page.evaluate("""()=>{
          const R=GAME.R;GAME.frame(.016);
          return !!R.display && !R.r.getContext().isContextLost() &&
            R.captureSDR().toDataURL().length>4096;
        }""")
        assert not errors,errors
        print('WebGL recovery passed')
        browser.close()
    server.shutdown()

if __name__=='__main__':
    main()
