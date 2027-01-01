"""Chromium WebGL -> WebGPU integration test. No physical HDR display required."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from threading import Thread
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT

RUN = """async () => {
 const {THREE:T}=await import('./js/core.js');
 const {Render,PRESETS}=await import('./js/render.js');
 const canvas=document.createElement('canvas');
 document.body.append(canvas);
 const app=new Render(canvas,{...PRESETS.mobile}), u=app.final.uniforms;
 const gl=app.r.getContext();
 const media=new EventTarget();
 media.matches=false;
 await app.startDisplay(media);
 const display=app.display;
 if(display.active || document.getElementById('hdr-screen'))throw Error('SDR started WebGPU');
 const chart=new T.ShaderMaterial({
   vertexShader:'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
   fragmentShader:`void main(){
     float x=gl_FragCoord.x;
     float l=x<32. ? .16 : x<64. ? 1. : x<96. ? 4. : 32.;
     gl_FragColor=vec4(vec3(l)*(gl_FragCoord.y>32.? vec3(1.,.32,.1):vec3(1.)),1.);
   }`
 });
 const e=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
 e.needsUpdate=true;
 function draw(){
   app.pass(chart,app.rt);
   u.tDiffuse.value=app.rt.texture;
   u.tE.value=e;
   u.tD.value=app.rt.depthTexture;
   u.uVig.value=0;
   u.uSat.value=1;
   app.present();
 }
 function row(){
   const data=new Uint8Array(128*4);
   gl.readPixels(0,16,128,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
   return [16,48,80,112].map(i=>data[i*4]);
 }
 draw();
 const sdr=row();
 media.matches=true;
 await display.configure();
 if(!display.active) throw Error(display.status);
 const {ctx,device}=display.session;
 const config=ctx.getConfiguration();
 async function read(){
   const image=ctx.getCurrentTexture(), size=128*64*8;
   const buf=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
   const enc=device.createCommandEncoder();
   enc.copyTextureToBuffer({texture:image},{buffer:buf,bytesPerRow:1024},[128,64]);
   device.queue.submit([enc.finish()]);
   await buf.mapAsync(GPUMapMode.READ);
   const data=new Uint16Array(buf.getMappedRange());
   const value=(x,y,c=0)=>{
     const v=data[(128*y+x)*4+c], exp=(v>>10)&31;
     const f=exp? (1+(v&1023)/1024)*2**(exp-15) : (v&1023)*2**(-24);
     return config.colorSpace==='srgb-linear'? f : f<=.04045?f/12.92:((f+.055)/1.055)**2.4;
   };
   const levels=[16,48,80,112].map(x=>value(x,47));
   const warm=[0,1,2].map(i=>value(112,16,i));
   buf.unmap();buf.destroy();
   return {levels,warm};
 }
 draw();
 const full=await read();
 app.captureSDR();
 const capture=row();
 display.select('soft');
 draw();
 const soft=await read();
 app.r.setSize(160,80,false);
 draw();
 const resize=[display.canvas.width,display.canvas.height];
 await display.select('off');
 const cleared= !display.active && !document.getElementById('hdr-screen') &&
    !canvas.classList.contains('hdr-source') && u.uHeadroom.value===1;
 const pending=display.select('auto');
 media.matches=false;
 media.dispatchEvent(new Event('change'));
 await pending;
 const stopped=!display.active;
 media.matches=true;
 await display.configure();
 if(!display.active)throw Error(display.status);
 const lost=display.session.device;
 draw();
 lost.destroy();
 await lost.lost;
 const recovered=!display.active && !canvas.classList.contains('hdr-source')
    && u.uHeadroom.value===1 && display.status.startsWith('SDR');
 display.dispose();
 return {sdr,full,soft,capture,resize,cleared,stopped,recovered,format:config.format,
   space:config.colorSpace,tone:config.toneMapping.mode,glError:gl.getError()};
}"""

if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=ROOT)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=[
                '--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-features=Vulkan',
                '--enable-unsafe-webgpu','--use-vulkan=swiftshader','--disable-vulkan-surface'])
            page=browser.new_page(viewport={'width':128,'height':64})
            errors=[]
            page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{server.server_port}/README.md')
            page.set_content('''<!doctype html><script type="importmap">{"imports":{
              "three":"./vendor/three/build/three.module.js",
              "three/addons/":"./vendor/three/examples/jsm/"}}</script>''')
            if os.getenv('HDR_TEST_SRGB'):
                # Simulate an older implementation without the srgb-linear enum.
                page.evaluate('''()=>{
                  const proto=GPUCanvasContext.prototype, configure=proto.configure;
                  proto.configure=function(opts){
                    if(opts.colorSpace==='srgb-linear')throw TypeError('legacy canvas');
                    return configure.call(this,opts);
                  };
                }''')
            result=page.evaluate(RUN)
            print(result)
            assert not errors,errors
            assert result['format']=='rgba16float' and result['tone']=='extended'
            assert result['sdr']==result['capture']
            assert result['resize']==[160,80] and result['stopped'] and result['cleared'] and result['recovered']
            assert result['glError']==0
            for mode in ['full','soft']:
                a,b,c,d=result[mode]['levels']
                assert 0<a<b<c<d and c>1
                assert abs(a-((result['sdr'][0]/255+.055)/1.055)**2.4)<.015
                r,g,b=result[mode]['warm']
                assert r>g>b
            assert 3<result['full']['levels'][-1]<=4.02
            assert 1.5<result['soft']['levels'][-1]<=2.02
            browser.close()
        server.shutdown()
