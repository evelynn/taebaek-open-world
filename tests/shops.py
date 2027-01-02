"""Check shop lighting and submitted geometry from fixed camera positions.
Set SHOP_PREVIEW_DIR to save unedited JPEG frames."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
from base64 import b64decode
from threading import Thread
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT

def main():
    http=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT)))
    Thread(target=http.serve_forever,daemon=True).start()
    tag='webgpu'
    errors=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--enable-features=Vulkan','--enable-unsafe-webgpu','--use-vulkan=swiftshader','--disable-vulkan-surface'])
        page=browser.new_page(viewport={'width':1060,'height':606},has_touch=True,reduced_motion='reduce')
        page.set_default_timeout(500000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text[:950]) if m.type=='error' else None)
        page.add_init_script("self.__TEST=true;self.__Q='mobile';localStorage.setItem('taebaek-q','mobile')")
        page.goto('http://127.0.0.1:%d/?renderer=%s'%(http.server_port,tag),wait_until='domcontentloaded')
        page.wait_for_function('self.ready||self.bootFailed',polling=500)
        assert page.evaluate('()=>{self.GLLOST=true;return !!self.ready}')

        page.evaluate("""async()=>{
            const g=GAME,c=g.cam,R=g.R,sky=g.sky,b=g.W.b[206],{x,z,nx,nz}=b.ten[0].door;
            if(!R.gpu)throw Error('Benchmark requires an active WebGPU renderer');
            const {makeVehicle,settle}=await import('./js/vehicles.js');
            const X=x+nx*5,Z=z+nz*5,h=g.hAt(X,Z);
            sky.hour=14;sky.setWeather('clear');Object.assign(sky.w,sky.tw);sky.force=2;
            g.traffic.parked.length=0;g.traffic.cars.length=0;
            const v=makeVehicle('sedan',X,Z,Math.atan2(-nz,nx),{color:'#587795',id:.34});settle(v);g.near=[v];
            c.fov=54;
            const {G}=await import('./js/core.js');

            window.sample=async(k)=>{
            // The first view starts lazy asset loading.
            await Promise.all([R.gpu.materials.done,R.gpu.forestReady,R.gpu.rooms?.ready]);
            const [u,v1,Y,a,b1,B,T]=[
                [10,9,1.63,9,-15,2.1,15], [12,7,2,1,-4,5,14], null,
                [3.35,1.6,1.58,0,-1.2,1.57,14], [3.35,1.6,1.58,0,-1.2,1.57,19.6],
                [10,9,1.63,9,-15,2.1,19.6], [3,6,1.75,0,-6,2.2,18.3]
            ][k];
            c.position.set(x+nx*u+nz*v1,h+Y,z+nz*u-nx*v1);c.lookAt(x+nx*a+nz*b1,h+B,z+nz*a-nx*b1);c.updateProjectionMatrix();
            sky.hour=T;sky.force=2;
            g.world(.016,{x:X,y:h,z:Z});G.uTime.value=8;R.draw(.016,sky.exposure);
            const src=R.gpu.canvas,cv=document.createElement('canvas');cv.width=src.width;cv.height=src.height;cv.getContext('2d').drawImage(src,0,0);
            return [cv.toDataURL('image/jpeg',.96),R.gpu.stats,R.gpu.rooms?.mask,R.gpu.grassCount,G.uNight.value,R.gpu.uniforms[170]];
            }
        }""")
        directory=os.getenv('SHOP_PREVIEW_DIR')
        if directory:
            Path(directory).mkdir(parents=True,exist_ok=True)
        for k,name in [(0,'warmup'),(3,'noon'),(4,'window'),(6,'evening'),(1,'street'),(5,'wide')]:
            jpg,stats,mask,grass,night,lights=page.evaluate('k=>sample(k)',k)
            print(name,stats,'layers',mask,'tufts',grass,'lights',lights,flush=True)
            assert stats['triangles']>0 and stats['calls']>0,stats
            if k:
                assert mask==31 and grass>0,(mask,grass)
                assert (0<lights<=4 if night>.5 else lights==0),(night,lights)
                if directory:
                    (Path(directory)/(name+'.jpg')).write_bytes(b64decode(jpg.split(',')[1]))
        assert not errors,errors
        browser.close()
    http.shutdown()


if __name__ == "__main__":
    main()
