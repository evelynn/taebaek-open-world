"""Rebuild shop colour and depth sheets from the local WebGL room models."""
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
      const {Rooms}=await import('./js/rooms.js');
      const renderer=new T.WebGLRenderer();
      const rooms=new Rooms({pixels:true});
      rooms.bake(renderer,null,true);
      const gl=renderer.getContext(),w=rooms.w,h=rooms.h;
      const bytes=new Uint8Array(4*w*h),frame=gl.createFramebuffer();
      const tex=renderer.properties.get(rooms.rt.texture).__webglTexture;
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      const cv=document.createElement('canvas');
      cv.width=w*4;cv.height=h*8;
      const ctx=cv.getContext('2d',{alpha:false}),result=[];
      for(let i=0;i<rooms.n;i++){
        gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,0,i);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        if(gl.getError()||!bytes.some(x=>x))throw Error('Missing layer '+i);
        const color=ctx.createImageData(w,h),depth=ctx.createImageData(w,h);
        for(let j=0;j<bytes.length;j+=4){
          color.data.set(bytes.subarray(j,j+3),j);
          depth.data.fill(bytes[j+3],j,j+3);
          color.data[j+3]=depth.data[j+3]=255;
        }
        const x=i%4*w,y=(i%16>>2)*h;
        ctx.putImageData(color,x,y);
        ctx.putImageData(depth,x,y+4*h);
        if(i%16===15||i===rooms.n-1){
          result.push(cv.toDataURL('image/webp',.95).split(',')[1]);
          ctx.clearRect(0,0,cv.width,cv.height);
        }
      }
      gl.deleteFramebuffer(frame);
      return result;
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
            for i,sheet in enumerate(data):
                (ROOT/'data'/f'rooms-{i}.webp').write_bytes(b64decode(sheet))
            browser.close()
        server.shutdown()
