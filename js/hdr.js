// Preserve highlight energy measured *before* the SDR film curve. Keep the
// existing grade below the knee and roll bright colours towards the peak
// without driving a coloured lamp towards white.
export const hdrShader = `
uniform float uHeadroom;
vec3 extendLight(vec3 grade, vec3 source) {
  float peak=max(max(source.r,source.g),source.b);
  float x=max(0.,peak-.72);
  float h=x*x/(x*x+3.*x+7.);
  vec3 hue=source/max(peak,.0001);
  return grade+(uHeadroom-1.)*h*hue;
}
// Interop only. A WebGL canvas copy generally uses premultiplied RGBA8.
// Each channel gets 192 high codes and two extra bits in alpha. RGB never
// exceeds alpha. Keep the 0..4 range in a perceptual (sqrt) encoding.
vec4 packLight(vec3 linearRGB,float noise){
  vec3 code=floor(sqrt(clamp(linearRGB,0.,4.)) * 383.5 + noise);
  vec3 lo=mod(code,4.);
  return vec4(floor(code*.25),192.+dot(lo,vec3(1.,4.,16.)))/255.;
}`;

const shader = `
@group(0) @binding(0) var packedFrame: texture_2d<f32>;
@vertex fn vertex(@builtin(vertex_index) id:u32) -> @builtin(position) vec4f {
  let p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(p[id],0,1);
}
fn encode(c:vec3f)->vec3f {
  return select(1.055*pow(c,vec3f(1./2.4))-.055,12.92*c,c<=vec3f(.0031308));
}
@fragment fn pixel(@builtin(position) pos:vec4f) -> @location(0) vec4f {
  let p=vec4u(round(textureLoad(packedFrame,vec2i(pos.xy),0)*255.));
  let low=vec3u(p.a,p.a>>2u,p.a>>4u)&vec3u(3u);
  let root=vec3f(p.rgb*4u+low)/383.5;
  let light=root*root;
  return vec4f(OUTPUT,1.);
}`;

export const modes={auto:'자동',soft:'은은하게',off:'끄기'};
const key='taebaek-hdr';

// Keep WebGL in charge of the world and all input. WebGPU only presents
// the final image. No readPixels, CPU texture upload or device on SDR.
export class HDRDisplay {
  constructor(source,media=matchMedia('(dynamic-range: high)')){
    this.source=source;
    this.media=media;
    this.mode='auto';
    this.status='SDR';
    this.generation=0;
    try {
      const value=localStorage.getItem(key);
      if(Object.hasOwn(modes,value)) this.mode=value;
    } catch {}
    this.refresh=()=>this.configure();
    media.addEventListener('change',this.refresh);
    this.ready=this.configure();
  }
  get active(){return !!this.session;}
  get peak(){return !this.active ? 1 : this.mode==='soft' ? 2 : 4;}
  get canvas(){return this.session?.canvas || this.source;}
  report(status){
    this.status=status;
    const label=document.getElementById('hdr-state');
    if(label) label.textContent=status;
  }
  select(mode){
    if(!Object.hasOwn(modes,mode))return;
    this.mode=mode;
    try {localStorage.setItem(key,mode);}catch{}
    if(this.active && mode!=='off') return this.reportActive();
    this.ready=this.configure();
    return this.ready;
  }
  reportActive(){
    this.report('HDR 출력 중 · 최대 '+this.peak+'배 · 화면 밝기에 따라 달라집니다.');
  }
  stop(){
    const session=this.session;
    this.session=null;
    if(session){
      session.canvas.remove();
      session.ctx.unconfigure();
      session.input?.destroy();
      session.device.destroy();
      // Never show the packed transport frame, even during a mode switch.
      this.source.classList.remove('hdr-source');
      this.onStop?.();
    }
  }
  fail(gen){
    if(gen!==this.generation)return;
    this.generation++;
    this.stop();
    this.report('SDR 출력 중 · HDR을 시작할 수 없습니다. 끈 뒤 다시 시도할 수 있습니다.');
  }
  async configure(){
    const gen=++this.generation;
    this.stop();
    if(this.mode==='off') return this.report('SDR 출력 중 · HDR을 껐습니다.');
    if(!this.media.matches) return this.report('SDR 출력 중 · 화면이나 운영체제에서 HDR이 감지되지 않았습니다.');
    if(!navigator.gpu) return this.report('SDR 출력 중 · 이 브라우저에서 WebGPU를 사용할 수 없습니다.');
    this.report('HDR 지원 확인 중…');
    let device;
    try {
      const adapter=await navigator.gpu.requestAdapter();
      if(gen!==this.generation)return;
      if(!adapter)throw Error('adapter');
      device=await adapter.requestDevice();
      if(gen!==this.generation){device.destroy();return;}
      device.lost.then(()=>this.fail(gen));
      device.addEventListener('uncapturederror',()=>this.fail(gen));
      const canvas=document.createElement('canvas');
      canvas.id='hdr-screen';
      canvas.setAttribute('aria-hidden','true');
      canvas.width=this.source.width;
      canvas.height=this.source.height;
      const ctx=canvas.getContext('webgpu');
      const config={device,format:'rgba16float',alphaMode:'opaque',
        usage:GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        toneMapping:{mode:'extended'}};
      // Older implementations only accept the nonlinear sRGB colour space.
      try {ctx.configure({...config,colorSpace:'srgb-linear'});}
      catch {ctx.configure({...config,colorSpace:'srgb'});}
      const actual=ctx.getConfiguration?.();
      if(actual?.toneMapping?.mode!=='extended' || actual.format!=='rgba16float')
        throw Error('extended output unavailable');
      const code=shader.replace('OUTPUT',actual.colorSpace==='srgb-linear'?'light':'encode(light)');
      const module=device.createShaderModule({code});
      const pipeline=await device.createRenderPipelineAsync({layout:'auto',
        vertex:{module,entryPoint:'vertex'},
        fragment:{module,entryPoint:'pixel',targets:[{format:config.format}]}});
      if(gen!==this.generation){device.destroy();return;}
      this.session={device,canvas,ctx,pipeline};
      this.reportActive();
    } catch {
      device?.destroy();
      this.fail(gen);
    }
  }
  present(){
    const s=this.session;
    if(!s)return;
    try {
      const {device,canvas,ctx,pipeline}=s;
      const {width,height}=this.source;
      if(!s.input || canvas.width!==width || canvas.height!==height){
        if(Math.max(width,height)>device.limits.maxTextureDimension2D)throw Error('size');
        if(canvas.width!==width)canvas.width=width;
        if(canvas.height!==height)canvas.height=height;
        s.input?.destroy();
        s.input=device.createTexture({size:[width,height],format:'rgba8unorm',
          usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
        s.group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
          entries:[{binding:0,resource:s.input.createView()}]});
      }
      device.queue.copyExternalImageToTexture({source:this.source},
        {texture:s.input,premultipliedAlpha:true,colorSpace:'srgb'},[width,height]);
      const cmd=device.createCommandEncoder();
      const pass=cmd.beginRenderPass({colorAttachments:[{
        view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',
        clearValue:{r:0,g:0,b:0,a:1}}]});
      pass.setPipeline(pipeline);
      pass.setBindGroup(0,s.group);
      pass.draw(3);
      pass.end();
      device.queue.submit([cmd.finish()]);
      if(!canvas.isConnected){
        this.source.after(canvas);
        this.source.classList.add('hdr-source');
      }
    } catch {this.fail(this.generation);}
  }
  dispose(){
    this.generation++;
    this.media.removeEventListener('change',this.refresh);
    this.stop();
  }
}
