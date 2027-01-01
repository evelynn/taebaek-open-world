"""Small offscreen WebGL checks. Run with Python Playwright, optionally setting CHROMIUM."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from threading import Thread
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT


WEATHER = '''async mode=>{
 const {THREE:T,G,makeNoise}=await import('./js/core.js');
 const r=new T.WebGLRenderer({preserveDrawingBuffer:true}), s=new T.Scene(),cam=new T.PerspectiveCamera(52,2,.1,5000);
 r.setSize(360,180);G.uNoise.value=makeNoise();
 const {Sky}=await import('./js/sky.js');Sky.prototype.initTerrainShadow=function(){};
 const sky=new Sky(s,r,{pixels:1});
 cam.lookAt(0,.35,-1);
 sky.U.uCloudCol.value.setRGB(.45,.46,.49);sky.U.uCloudSh.value.setRGB(.3,.30,.34);
 G.uCloud.value=1;G.uRain.value=1;G.uFogA.value.setRGB(.38,.39,.43);
 G.uSunDir.value.set(.5,.8,.1).normalize();
 if(mode==='water'){
 sky.dome.visible=false;
 const {waterMat}=await import('./js/infra.js');
 for(let k=0;k<2;k++){
 const g=new T.PlaneGeometry(2,3,6,6);g.rotateX(-Math.PI/2);
 g.setAttribute('aD',new T.Float32BufferAttribute(Array.from({length:g.attributes.position.count},(_,i)=>[(i%7)/6,k ? .35 : 1.3]).flat(),2));
 const m=new T.Mesh(g,waterMat(k?{pond:1,k:'p'}:{}));m.position.set(k?1:-1,0,0);s.add(m);}
 cam.position.set(0,.9,1.25);cam.lookAt(0,0,0);
 s.add(new T.HemisphereLight(0xffffec,0x525232,1.4));}
 if(mode==='fog') {
   const scene=new T.Scene();
   const material=new T.ShaderMaterial({uniforms:G,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
     fragmentShader:T.ShaderChunk.fog_pars_fragment+'\\nvoid main(){float L=gl_FragCoord.x<120.?10.:gl_FragCoord.x<240.?750.:1800.;gl_FragColor=vec4(aerial(vec3(0.),cameraPosition+vec3(L,0.,0.)),1.);}'});
   G.uFogD.value.set(.00027,.005,0,0);G.uFogA.value.setRGB(1,1,1);G.uSunDir.value.set(0,1,0);
   scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material));r.render(scene,cam);
   const gl=r.getContext(),d=new Uint8Array(4);
   return [20,140,260].map(x=>{gl.readPixels(x,80,1,1,gl.RGBA,gl.UNSIGNED_BYTE,d);return d[1]});
 }
 if(mode==='spray'){
   cam.position.set(0,1.6,1);cam.lookAt(0,0,-3);
   sky.impacts.update(cam.position,{rain:1,snowfall:0},3200,()=>0);
   sky.precip.update({rain:1,snowfall:0},3200);
 }
 if(mode==='snow'){
   cam.position.set(0,1.65,1);cam.lookAt(0,1.2,-3);
   sky.precip.update({rain:0,snowfall:1},16384);
 }
 if(mode==='tyres'){
   const {WheelSpray}=await import('./js/wheelSpray.js');
   const spray=new WheelSpray();
   G.uWet.value=1;
   cam.position.set(0,.68,-5);cam.lookAt(0,.21,-1.2);
   s.add(spray);
   spray.update([{sp:16,id:.4,gy:0,x:0,y:0,z:0,p:new T.Vector3(),q:new T.Quaternion(),
     yaw:0,T:{tr:1.6,wbz:[1.4,-1.3]}}],cam.position);
 }
 if(mode==='lamp') {
   const {std}=await import('./js/core.js');
   const plane=new T.PlaneGeometry(16,10);plane.rotateX(-Math.PI/2);
   s.add(new T.Mesh(plane,std({color:0x78726b,roughness:.41},{grime:false,snow:false})));
   cam.position.set(0,6,1);cam.lookAt(0,0,0);sky.sun.intensity=0;sky.hemi.intensity=0;G.uNight.value=1;G.uRain.value=0;
 }
 const frame=t=>{if(mode==='lamp') G.uLan.value.set(0,.75,0,t===12?0:1);G.uTime.value=mode==='lamp'?12:t;r.render(s,cam);let out=new Uint8Array(360*180*4);const gl=r.getContext();gl.readPixels(0,0,360,180,gl.RGBA,gl.UNSIGNED_BYTE,out);return out;};
 const a=frame(12),b=frame(18),diff=a.reduce((v,x,i)=>v+Math.abs(x-b[i]),0)/a.length*4/3;
 return {diff,center:Array.from(b.slice(4*(90*360+180),4*(90*360+180)+3)),calls:r.info.render.calls,programs:r.info.programs.length,errors:r.getContext().getError()};
 }'''

POST = '''async mode=>{
 const {THREE:T,G,makeNoise}=await import('./js/core.js');
 self.__TEST=true;
 const {Render,PRESETS}=await import('./js/render.js');
 const app=new Render(document.createElement('canvas'),{...PRESETS[mode]});
 const r=app.r,u=app.final.uniforms;
 const m=new T.ShaderMaterial({vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
 void main(){
 vec2 p=gl_FragCoord.xy;
 float v=length(p-vec2(192.,96.))<6.?4.:.004;
 vec3 c=vec3(v,v*.7,v*.4);
 if(p.y<30.) c=vec3(p.x/384.)*vec3(1.2,.96,.81);
 gl_FragColor=vec4(c,1.);}`});
 app.pass(m,app.rt);
 let B=app.bloom;
 if(B){B.threshold=1.1;B.strength=.4;B.render(r,null,app.rt,.016,false);}
 let e=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);e.needsUpdate=true;
 u.tE.value=e;u.tDiffuse.value=app.rt.texture;u.uNt.value=1;u.uSat.value=.98;
 app.pass(app.final,null);
 const gl=r.getContext(),d=new Uint8Array(4);
 const pixel=(x,y)=>{gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,d);return Array.from(d.slice(0,3))};
 const glow=[192,198,202,210,250].map(x=>pixel(x,96)[0]);
 u.uNt.value=0;app.pass(app.final,null);
 // A distant board and a wall 0.6 m from the lens. Check the optical effects
 // against exactly the same HDR colour/depth buffer, including mobile depth.
 const ramp=[8,64,128,200,350].map(x=>pixel(x,15));
 const chart=new T.ShaderMaterial({vertexShader:m.vertexShader,fragmentShader:`
 void main(){
   vec2 p=gl_FragCoord.xy;
   float z=p.y<54.?.6:20.;
   gl_FragDepth=(1.-.3/z)/(1.-.3/16000.);
   gl_FragColor=vec4(vec3(p.y>122. ? .02+mod(floor(p.x/3.),2.)*.65 : .006),1.);
 }`});
 app.pass(chart,app.rt);
 u.tD.value=app.rt.depthTexture;
 u.uLite.value=+(mode==="mobile");
 const frame=()=>{
   app.pass(app.final,null);
   const data=new Uint8Array(384*192*4);
   gl.readPixels(0,0,384,192,gl.RGBA,gl.UNSIGNED_BYTE,data);
   return (x,y)=>data[4*(y*384+x)];
 };
 const baseline=frame();
 u.uFilm.value=1;u.uClock.value=5;
 const wet=frame();
 u.uClock.value+=1;
 const later=frame();
 let changed=0;
 let center=0,beads=0;
 for(let y=0;y<192;y++) for(let x=0;x<384;x++) {
   const diff=Math.abs(wet(x,y)-baseline(x,y));
   if(Math.hypot(x-192,y-96)<22)center=Math.max(center,diff);
   if(diff>4)beads++;
   if(Math.abs(later(x,y)-wet(x,y))>4)changed++;
 }
 u.uFilm.value=0; u.uFocus.value=-1;u.uAperture.value=12;
 const auto=frame();
 u.uFocus.value=2;
 const manual=frame();
 const contrast=f=>Math.abs(f(160,150)-f(163,150));
 u.uFocus.value=0;
 u.uAir.value=1;
 u.uViewRays.value.set(1,0,0,0,.5,0,0,0,-1);
 G.uHdP.value.set(0,0,-1,.42);
 G.uHdD.value.set(0,0,-1);G.uHdS.value.set(0,0,0);
 const broad=frame();G.uSpot.value=1;
 const spot=frame();
 G.uHdRange.value.set(.4,.4,.4);
 const blocked=frame();
 G.uHdRange.value.set(46,46,46);
 G.uHdS.value.set(1,0,0);
 const dipped=frame();
 const headlamp=[dipped(192,82)-baseline(192,82),dipped(192,110)-baseline(192,110)];
 const cones=[baseline,broad,spot,blocked].map(f=>f(192,96));
 const side=[baseline,broad,spot].map(f=>f(245,96));
 const wall=spot(192,49)-baseline(192,49);
 return {mode,glow,ramp,glError:gl.getError(),beads,center,cones,side,wall,changed,headlamp,
   contrast:[baseline,auto,manual].map(contrast)};
 }'''


def check(browser, url, mode):
    page = browser.new_page(viewport={"width": 384, "height": 192})
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url + "README.md")
    page.set_content('''<!doctype html><script type="importmap">{"imports":{
      "three":"./vendor/three/build/three.module.js",
      "three/addons/":"./vendor/three/examples/jsm/"}}</script>''')
    post = mode in ("mobile", "mid")
    result = page.evaluate(POST if post else WEATHER, mode)
    print(mode, result, flush=True)
    assert not errors, errors
    if post:
        assert result["glError"] == 0
        assert result['center']==0 and 50 < result['beads'] < 4000
        assert result['changed']>50 and result['headlamp'][0]>result['headlamp'][1]==0
        dark, wide, spot, blocked = result['cones']
        assert dark < wide < spot and blocked < spot and result['wall']==0
        dark, wide, spot = result['side']
        assert wide > dark and wide > spot
        raw, auto, manual = result['contrast']
        assert raw==auto and manual<raw*.7
        core, edge, outer, _, floor = result["glow"]
        assert core > edge > floor and edge >= outer
        assert result["ramp"] == sorted(result["ramp"])
    elif mode == "fog":
        assert 0 <= result[0] < result[1] < result[2] < 255
    else:
        assert result["errors"] == 0 and result["diff"] > 0
        if mode == "lamp":
            r, g, b = result["center"]
            assert 255 > r > g > b > 0
        if mode in ("snow","tyres"):
            assert result["calls"] == 2
        if mode == "spray":
            assert result["calls"] == 3
    page.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            for mode in ["sky", "water", "lamp", "spray", "snow", "tyres", "fog", "mobile", "mid"]:
                check(browser, f"http://127.0.0.1:{server.server_port}/", mode)
            browser.close()
        server.shutdown()
