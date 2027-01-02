"""Rebuild the WebGPU tree data from the same local 3D trees used by WebGL."""
from base64 import b64decode
from functools import partial
from http.server import ThreadingHTTPServer
import os
from threading import Thread
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT

# Load only the module import map, no simulation, world generation or distant forest.
def bake(page, url):
    page.route(url, lambda route: route.fulfill(content_type='text/html',
        body='<script type="importmap">'+(ROOT / 'index.html').read_text().split('<script type="importmap">')[1].split('</script>')[0]+'</script>'))
    page.goto(url)
    return page.evaluate("""async()=>{
      const T=await import('three');
      const {Trees}=await import('./js/trees.js');
      class Nursery extends Trees {
        plant(){}
        farField(){this.iA={};this.iB={};}
        grass(){}
        shrubs(){}
        floor(){}
      }
      const r=new T.WebGLRenderer();
      const trees=new Nursery(new T.Scene(),r,{near:70,trees:1,pixels:true,msaa:0});
      const targets=new Set(),bind=r.setRenderTarget.bind(r);
      r.setRenderTarget=(target,...args)=>{
        if(target && !target.depthBuffer && target.width===1280)targets.add(target);
        bind(target,...args);
      };
      trees.late(r);
      const [target]=targets;
      const w=target.width,h=target.height,buf=new Uint8Array(w*h*4);
      r.readRenderTargetPixels(target,0,0,w,h,buf);
      // Red stores luminance, green leaf phase, blue the wood mask, alpha coverage.
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d');
      ctx.putImageData(new ImageData(new Uint8ClampedArray(buf.buffer),w,h),0,0);
      if(!buf.some(x=>x))throw Error('Empty canopy');
      return canvas.toDataURL('image/png').split(',')[1];
    }""")

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=[
                '--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page()
            page.on('console',lambda msg:print(msg.text[:500]) if msg.type=='error' else None)
            data=bake(page,'http://127.0.0.1:%d/' % server.server_port)
            (ROOT/'data'/'canopy.png').write_bytes(b64decode(data))
            browser.close()
        server.shutdown()
