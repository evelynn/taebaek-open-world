// All processing is on the device which rendered the world. No copy through a
// WebGL or 2D canvas, no CPU readback, and no intermediate SDR film curve.
import { G } from './core.js';
const shader=`
struct View {
  inverse:mat4x4f, previous:mat4x4f, vp:mat4x4f,
  size:vec4f, camera:vec4f, light:vec4f, weather:vec4f, fx:vec4f,
  options:vec4f, lens:vec4f, eye:vec4f
}
@group(0) @binding(0) var<uniform> v:View;
@group(0) @binding(1) var src:texture_2d<f32>;
@group(0) @binding(2) var zbuf:texture_depth_2d;
@group(0) @binding(3) var linearS:sampler;
@group(0) @binding(4) var glow:texture_2d<f32>;
@group(0) @binding(5) var history:texture_2d<f32>;
@vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  let p=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
  return vec4f(p[i],0.,1.);
}
fn color(uv:vec2f)->vec3f{return textureSampleLevel(src,linearS,uv,0.).rgb;}
fn depth(uv:vec2f)->f32{
  return textureLoad(zbuf,vec2i(clamp(uv*v.size.xy,vec2f(0.),v.size.xy-1.)),0);
}
fn distanceZ(z:f32)->f32{return v.camera.x/(1.-z*(1.-v.camera.x/v.camera.y));}
fn position(uv:vec2f,z:f32)->vec3f{
  let p=v.inverse*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),z*2.-1.,1.);
  return p.xyz/p.w;
}
fn project(p:vec4f)->vec2f{
  return p.xy/max(.00001,p.w)*vec2f(.5,-.5)+.5;
}
fn inside(p:vec2f)->bool{return all(p>=vec2f(0.)) && all(p<=vec2f(1.));}
fn hash(p:vec2f)->f32{
  let a=fract(vec3f(p.xyx)*vec3f(.1031,.11369,.13787));
  let b=a+dot(a,a.yzx+19.19);
  return fract((b.x+b.y)*b.z);
}
@fragment fn bloom(@builtin(position) p:vec4f)->@location(0) vec4f{
  let uv=p.xy/ceil(v.size.xy*.25);
  let d=v.size.zw*1.35;
  var sum=vec3f(0.);
  for(var i=-1;i<=1;i++){for(var j=-1;j<=1;j++){
    let a=color(uv+vec2f(f32(i),f32(j))*d);
    let l=max(a.r,max(a.g,a.b));
    sum+=a*smoothstep(.67-.26*v.light.w,1.5,l);
  }}
  return vec4f(sum/9.,1.);
}
fn film(c:vec3f)->vec3f{
  let x=max(c,vec3f(0.));
  let lum=dot(x,vec3f(.2126,.7152,.0722));
  let y=pow(x/.1345,vec3f(1.35));
  let curve=1.105*y/(y+4.86);
  let l=pow(lum/.1345,1.35);
  let mapped=1.105*l/(l+4.86);
  let hue=x*(mapped/max(lum,.00001));
  var result=mix(curve,hue,.29*(1.-smoothstep(.48,1.,mapped)));
  result*=1.+(mapped-.39)*(1.-smoothstep(.45,.96,mapped))*(.52-.17*v.weather.x);
  result+=vec3f(.0017,.0023,.0031)*(1.-smoothstep(.04,.31,mapped))*smoothstep(0.,.009,mapped);
  result=mix(vec3f(dot(result,vec3f(.2126,.7152,.0722))),result,1.03-.075*v.weather.x);
  return clamp(result,vec3f(0.),vec3f(1.));
}
fn lensOffset(uv:vec2f)->vec2f{
  let grid=vec2f(22.,13.);
  let q=uv*grid;
  let seed=hash(floor(q));
  let drift=.17*sin(v.lens.y*(.5+seed)+seed*32.);
  let f=(fract(q)-vec2f(.34+seed*.32,.5+drift))*vec2f(1.,.78);
  return f*(1.-smoothstep(.008,.045,dot(f,f)))*step(seed, .52*v.lens.x)*.061;
}
fn reflected(uv:vec2f,p:vec3f,z:f32,c:vec3f,strength:f32)->vec3f{
  let dx=uv+vec2f(2.*v.size.z,0.);
  let dy=uv+vec2f(0.,2.*v.size.w);
  let a=position(dx,depth(dx))-p;
  let b=position(dy,depth(dy))-p;
  // Avoid rays leaving silhouettes. A wider footprint reduces depth
  // quantisation on oblique panes without blurring the scene colour.
  let limit=.08+.015*z;
  if(max(length(a),length(b))>limit){return c;}
  let n=normalize(cross(b,a)+vec3f(.00000001));
  let r=reflect(normalize(p-v.eye.xyz),n);
  let floorWeight=smoothstep(.46,.88,abs(n.y));
  let weight=strength*mix(.31,1.,floorWeight);
  if(weight<.048){return c;}
  let taps=select(7,11,floorWeight>.5);
  var stepSize=.17+.012*z;
  var travel=stepSize;
  for(var i=0;i<taps;i++){
    let h=v.vp*vec4f(p+r*travel,1.);
    let t=project(h);
    if(h.w<=0. || !inside(t)){break;}
    let dz=h.w-distanceZ(depth(t));
    if(dz>.012 && dz<stepSize*1.6 && distance(t,uv)>.005){
      let fade=smoothstep(0.,.115,min(min(t.x,t.y),min(1.-t.x,1.-t.y)));
      let confidence=(1.-smoothstep(.24,1.6,dz/stepSize))*smoothstep(.004,.035,distance(t,uv));
      let hit=min(color(t),c*3.+vec3f(.52));
      return mix(c,hit,fade*weight*confidence*(1.-f32(i)*.055));
    }
    stepSize*=1.45;travel+=stepSize;
  }
  return c;
}
struct Output{@location(0) display:vec4f,@location(1) memory:vec4f}
@fragment fn composite(@builtin(position) coord:vec4f)->Output{
  let uv=coord.xy*v.size.zw;
  var tc=uv;
  if(v.lens.x>.008){tc+=lensOffset(uv);}
  let raw=textureSampleLevel(src,linearS,tc,0.);
  let z=depth(tc);
  let dist=distanceZ(z);
  let point=position(tc,z);
  let prev=v.previous*vec4f(point,1.);
  let old=project(prev);
  let vel=old-tc;
  var scene=raw.rgb;
  if(v.options.x>.5 && z<.99999 && dist<100.){
    var occlusion=0.;
    var indirect=vec3f(0.);
    let radius=clamp(v.size.y*.53/max(dist,.1),2.,14.);
    for(var i=0;i<6;i++){
      let angle=f32(i)*2.39996;
      let t=tc+vec2f(cos(angle),sin(angle))*v.size.zw*(radius*(.28+.14*f32(i)));
      let d=dist-distanceZ(depth(t));
      let nearby=smoothstep(.035,.19,d)*(1.-smoothstep(.3,1.5,d));
      occlusion+=nearby;
      if(v.options.x>1.5){indirect+=color(t)*nearby;}
    }
    scene=scene*(1.-.071*occlusion)+indirect*.014;
  }
  if(v.options.y>.5 && raw.a>.09 && raw.a<.99 && dist<95.){
    scene=reflected(tc,point,dist,scene,min(.56,raw.a*.68));
  }
  if(v.options.z>.5 && prev.w>0. && inside(old) && v.lens.x<.01){
    let h=textureSampleLevel(history,linearS,old,0.);
    let dx=vec2f(v.size.z,0.);let dy=vec2f(0.,v.size.w);
    let a=color(tc+dx);let b=color(tc-dx);let c=color(tc+dy);let d=color(tc-dy);
    let lo=min(scene,min(min(a,b),min(c,d)))-.006;
    let hi=max(scene,max(max(a,b),max(c,d)))+.006;
    let agreement=1.-smoothstep(.008,.04,abs(h.a-prev.w)/max(1.,prev.w));
    scene=mix(scene,clamp(h.rgb,lo,hi),agreement*(.84-.54*smoothstep(.002,.06,length(vel))));
  }
  var out:Output;
  out.memory=vec4f(scene,dist);
  if(v.lens.z!=0. || (v.lens.w>.05 && v.camera.w>.5)){
    let focus=select(v.lens.z,distanceZ(depth(vec2f(.5))),v.lens.z<0.);
    let r=select(0.,min(9.,abs(1./max(dist,.3)-1./max(focus,.3))*v.size.y*.022),v.lens.z!=0.);
    let motion=vel*min(.52,14./max(1.,length(vel*v.size.xy)))*v.lens.w;
    if(r>.5 || length(motion*v.size.xy)>.65){
      var sum=scene;var count=1.;
      for(var i=0;i<8;i++){
        let f=f32(i);
        let tap=tc+vec2f(cos(f*2.4),sin(f*2.4))*v.size.zw*r*sqrt((f+1.)/8.)+motion*(f/7.-.5);
        if(distanceZ(depth(tap))>dist*.77){sum+=color(tap);count+=1.;}
      }
      scene=sum/count;
    }
  }
  if(v.options.w>.5){
    var halo=textureSampleLevel(glow,linearS,tc,0.).rgb*2.;
    for(var i=0;i<8;i++){
      let a=f32(i)*2.4;
      let t=tc+vec2f(cos(a),sin(a))*v.size.zw*(4.+f32(i)*1.9);
      halo+=textureSampleLevel(glow,linearS,t,0.).rgb;
    }
    scene+=halo*(.014+.019*v.light.w);
    if(v.light.z>.01){
      var vis=0.;
      for(var i=0;i<6;i++){vis+=smoothstep(.9997,1.,depth(mix(tc,v.light.xy,f32(i)/6.)));}
      scene+=vec3f(1.,.84,.62)*vis*.016*v.light.z*exp(-distance(tc,v.light.xy)*4.);
    }
  }
  let balance=vec3f(1.008,1.,.994)+v.weather.z*vec3f(.049,.004,-.064)+v.weather.x*vec3f(-.036,.004,.048);
  let rgb=max(vec3f(0.),scene*balance*v.camera.z);
  var display=film(rgb);
  if(v.fx.x>1.){
    let peak=max(rgb.r,max(rgb.g,rgb.b));
    let x=max(0.,peak-.72);
    display+=(v.fx.x-1.)*(x*x/(x*x+3.*x+7.))*rgb/max(peak,.0001);
  }
  let d=dot(uv-.5,uv-.5);
  display=mix(display*(1.-.25*d),vec3f(.45,.02,.01),v.fx.z*smoothstep(.05,.45,d));
  if(v.fx.y<.5){
    display=select(1.055*pow(display,vec3f(1./2.4))-.055,display*12.92,display<=vec3f(.0031308));
  }
  out.display=vec4f(display*(1.-v.fx.w),1.);
  return out;
}`;

export class GpuPost {
  constructor(gpu){
    this.gpu=gpu;this.d=gpu.d;
    this.values=new Float32Array(80);
    this.previous=new Float32Array(16);
    this.index=0;this.valid=false;
    // The title frame runs before start() detects the display. The initial
    // canvas was configured for SDR, including on an HDR-capable monitor.
    this.active=false;
    this.linear=false;
    this.mode='auto';
    this.media=matchMedia('(dynamic-range: high)');
    this.refresh=()=>this.configure();
    this.status='SDR';
    this.canvas=gpu.canvas;
  }
  async init(){
    const d=this.d;
    this.buffer=d.createBuffer({size:this.values.byteLength,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM});
    this.sampler=d.createSampler({magFilter:'linear',minFilter:'linear'});
    const code=d.createShaderModule({code:shader,label:'Taebaek resolve'});
    const errors=(await code.getCompilationInfo()).messages.filter(m=>m.type==='error');
    if(errors.length)throw Error(errors.map(m=>m.lineNum+' '+m.message).join('\n'));
    const make=(entryPoint,targets)=>d.createRenderPipelineAsync({layout:'auto',
      vertex:{module:code,entryPoint:'screen'},fragment:{module:code,entryPoint,targets:targets.map(format=>({format}))}});
    const half='rgba16float';
    [this.blur,this.sdr,this.hdr]=await Promise.all([make('bloom',[half]),make('composite',[this.gpu.format,half]),make('composite',[half,half])]);
  }
  start(media){
    if(media)this.media=media;
    try{
      const saved=localStorage.getItem('taebaek-hdr');
      if(['auto','soft','off'].includes(saved))this.mode=saved;
    }catch{}
    this.media.addEventListener('change',this.refresh);
    this.configure();
  }
  get peak(){return this.active?(this.mode==='soft'?2:4):1;}
  select(mode){
    if(!['auto','soft','off'].includes(mode))return;
    this.mode=mode;
    try{localStorage.setItem('taebaek-hdr',mode);}catch{}
    this.configure();
  }
  configure(){
    const {ctx,d:device,format}=this.gpu;
    const want=this.media.matches && this.mode!=='off';
    this.active=false;
    this.linear=false;
    if(want){
      const cfg={device,format:'rgba16float',alphaMode:'opaque',toneMapping:{mode:'extended'},
        usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC};
      try{
        try{ctx.configure({...cfg,colorSpace:'srgb-linear'});}
        catch{ctx.configure({...cfg,colorSpace:'srgb'});}
        const actual=ctx.getConfiguration?.();
        this.active=actual?.toneMapping?.mode==='extended' && actual.format===cfg.format;
        this.linear=this.active && actual.colorSpace==='srgb-linear';
      }catch{}
    }
    if(!this.active)ctx.configure({device,format,alphaMode:'opaque'});
    this.status=this.active?'WebGPU HDR · 최대 '+this.peak+'배':
      'WebGPU SDR · '+(want?'HDR 출력 미지원':this.mode==='off'?'HDR 꺼짐':'화면에서 HDR이 감지되지 않았습니다.');
    const label=document.getElementById('hdr-state');
    if(label)label.textContent=this.status;
  }
  needsPass(app){
    const q=app.q,u=app.final.uniforms;
    return !!(this.active||q.bloom||q.ao||q.taa||q.contact||app.lens.amount>.008||u.uFocus.value||u.uSpeed.value>.05);
  }
  release(){
    for(const t of this.targets||[])t.destroy();
    this.targets=null;this.valid=false;
  }
  dispose(){
    this.media.removeEventListener('change',this.refresh);
    this.release();
    this.photo?.unconfigure();
  }
  capture(){
    if(!this.active){this.gpu.draw(0,this.exposure);return this.canvas;}
    if(!this.photo){
      this.photoCanvas=document.createElement('canvas');
      this.photo=this.photoCanvas.getContext('webgpu');
      this.photo.configure({device:this.d,format:this.gpu.format,alphaMode:'opaque'});
    }
    this.photoCanvas.width=this.canvas.width;this.photoCanvas.height=this.canvas.height;
    this.gpu.draw(0,this.exposure,true);
    return this.photoCanvas;
  }
  resize(width,height,depth){
    if(this.targets&&this.depth===depth)return;
    this.release();
    this.depth=depth;
    const d=this.d;
    const make=(w=width,h=height)=>d.createTexture({size:[w,h],format:'rgba16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    this.targets=[make(),make(Math.ceil(width/4),Math.ceil(height/4)),make(),make()];
    const [src,glow,a,b]=this.targets.map(t=>t.createView());
    this.src=src;this.glow=glow;this.memory=[a,b];
    const resources=[{buffer:this.buffer},src,depth.createView(),this.sampler,glow];
    const bind=(pipeline,indices)=>d.createBindGroup({layout:pipeline.getBindGroupLayout(0),
      entries:indices.map(binding=>({binding,resource:resources[binding]}))});
    this.prefilter=bind(this.blur,[0,1,3]);
    this.groups=[this.sdr,this.hdr].map(p=>this.memory.map(view=>{
      resources[5]=view;return bind(p,[0,1,2,3,4,5]);
    }));
  }
  finish(encoder,exposure,photo){
    const {app,uniforms,canvas}=this.gpu;
    const q=app.q,u=app.final.uniforms,values=this.values,c=app.cam;
    const hdr=this.active&&!photo;
    const w=canvas.width,h=canvas.height;
    const sun=u.uSunS.value;
    this.exposure=exposure;
    values.set(uniforms.subarray(16,32));
    values.set(this.previous,16);values.set(uniforms.subarray(0,16),32);
    values.set([w,h,1/w,1/h,c.near,c.far,exposure,+this.valid,sun.x,1-sun.y,sun.z,G.uNight.value,
      G.uWet.value,G.uSnow.value,u.uWarm.value,G.uTime.value,hdr?this.peak:1,+(hdr&&this.linear),
      u.uHurt.value,u.uFade.value,q.ao?2:+!!q.contact,+!!q.mir,+(this.valid&&q.taa),+!!q.bloom,
      app.lens.amount,app.lens.clock,u.uFocus.value,this.valid?u.uSpeed.value:0,c.position.x,c.position.y,c.position.z,1],48);
    this.d.queue.writeBuffer(this.buffer,0,values);
    const pass=(pipeline,group,views)=>{
      const r=encoder.beginRenderPass({colorAttachments:views.map(view=>({view,loadOp:'clear',storeOp:'store'}))});
      r.setPipeline(pipeline);r.setBindGroup(0,group);r.draw(3);r.end();
    };
    if(q.bloom)pass(this.blur,this.prefilter,[this.glow]);
    const target=photo?this.photo:this.gpu.ctx;
    pass(hdr?this.hdr:this.sdr,this.groups[hdr?1:0][this.index],
      [target.getCurrentTexture().createView(),this.memory[1-this.index]]);
    if(!photo){
      this.previous.set(uniforms.subarray(0,16));
      this.index=1-this.index;this.valid=true;
    }
  }
}
