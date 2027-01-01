// Native 3D renderer. Keep Three.js for simulation, culling and source assets.
// No WebGL colour buffer or pixel readback is used to render this view.
import {mat4} from '../vendor/wgpu-matrix/wgpu-matrix-3.4.0.js';
import {THREE as T,G} from './core.js';
import {W} from './world.js';
import {shader} from './worldWGSL.js';

const stride=44, itemSize=24, MAX=128*1024;
const layout={arrayStride:stride,attributes:[
  {shaderLocation:0,offset:0,format:'float32x3'},
  {shaderLocation:1,offset:12,format:'snorm8x4'},
  {shaderLocation:2,offset:16,format:'unorm8x4'},
  {shaderLocation:3,offset:20,format:'float32x2'},
  {shaderLocation:4,offset:28,format:'float32x4'}
]};
const blend={color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
  alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
const vec=new T.Vector3(),normal=new T.Vector3();
const kinds={terrain:1,far:2,farS:2,facade:3,carbody:4,carwheel:5,walk:6,fern:7,rsign2:9,imp:10};
const skip=new Set(['grass','blob','shadow']);
const colours={soil:0x706454,gutter:0x756f66,rwall:0x958e83,redkerb:0xa24c41,
  turf:0x55742a,polec:0x9c9996,wall1:0xa19383,weldmesh:0x475054,lotpath:0x84786d};
const tint=new T.Color();
function kind(k){
  return kinds[k]??(k.startsWith('fol')?7:k.startsWith('water')?8:0);
}

// Attribute packing in mem.js stores sqrt(colour) and four-component normals.
export function vertices(o,k){
  const a=o.geometry.attributes,p=a.position,n=a.normal,uv=k===3?a.aU:k===9?a.aQ:a.uv;
  const buf=new ArrayBuffer(p.count*stride),u=new Uint8Array(buf),f=new Float32Array(buf);
  const c=k===9?a.aC:a.color||a.aCo,square=c?.normalized&&c.itemSize===4;
  if(o.isSkinnedMesh)o.skeleton.update();
  for(let i=0,j=0,b=0;i<p.count;i++,j+=11,b+=stride){
    vec.fromBufferAttribute(p,i);
    if(o.isSkinnedMesh)o.applyBoneTransform(i,vec);
    vec.toArray(f,j);
    if(n)normal.fromBufferAttribute(n,i).normalize();else normal.set(0,1,0);
    u[b+12]=Math.round(normal.x*127);
    u[b+13]=Math.round(normal.y*127);
    u[b+14]=Math.round(normal.z*127);
    if(c && c.count===p.count){
      const r=c.getX(i),g=c.getY(i),v=c.getZ(i);
      u[b+16]=Math.min(255,Math.round(255*(square?r*r:r)));
      u[b+17]=Math.min(255,Math.round(255*(square?g*g:g)));
      u[b+18]=Math.min(255,Math.round(255*(square?v*v:v)));
    }else u[b+16]=u[b+17]=u[b+18]=255;
    u[b+19]=255;
    if(uv){f[j+5]=uv.getX(i);f[j+6]=uv.getY(i);}
    if(k===9)f[j+7]=a.aT.getX(i);
    else if(k===3 && a.aS && a.aV){
      f[j+7]=a.aS.getX(i);f[j+8]=a.aV.getX(i)/256;
      f[j+9]=a.aV.getY(i)/256;f[j+10]=Math.floor(a.aS.getZ(i)/1000+.004);
    }else if(k===4||k===5){
      f[j+7]=a.aPt.getX(i);f[j+8]=a.aAo?.getX(i)??1;
    }
  }
  return buf;
}
function streetMap(d){
  const size=Math.min(4096,d.limits.maxTextureDimension2D);
  const surface=document.createElement('canvas');
  surface.width=surface.height=size;
  const c=surface.getContext('2d',{alpha:false});
  c.scale(size/(W.x1-W.x0),size/(W.z1-W.z0));c.translate(-W.x0,-W.z0);
  c.lineCap=c.lineJoin='round';
  const draw=(p,w,color)=>{
    if(!p?.length)return;
    c.strokeStyle=color;c.lineWidth=w*2;c.beginPath();c.moveTo(...p[0]);
    for(let i=1;i<p.length;i++)c.lineTo(...p[i]);
    c.stroke();
  };
  for(const t of W.trails)draw(t.p,.75,'#0f0');
  for(const v of W.rivers)draw(v.q,v.hw,'#00f');
  for(const r of W.roads)draw(r.p,r.w,r.trail||r.dirt?'#0f0':'#f00');
  for(const [x,z,a,b,w] of [...W.aprons||[],...W.lotA||[]])draw([[x,z],[a,b]],w,'#f00');
  return surface;
}
const imageUsage=()=>GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT;
export class GpuWorld{
  static async create(app){
    const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
    if(!adapter)throw Error('No WebGPU adapter');
    const device=await adapter.requestDevice();
    try{
      const g=new GpuWorld(app,device);
      device.lost.then(info=>g.fail(info.message));
      device.addEventListener('uncapturederror',e=>g.fail(e.error.message));
      await g.init();
      if(g.error)throw g.error;
      return g;
    }catch(e){device.destroy();throw e;}
  }
  constructor(app,d){
    this.app=app;this.d=d;
    this.canvas=document.createElement('canvas');
    this.canvas.id='gpu-world';
    this.canvas.setAttribute('aria-hidden','true');
    this.ctx=this.canvas.getContext('webgpu');
    this.format=navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({device:d,format:this.format,alphaMode:'opaque'});
    this.cache=new Map();this.textures=new Map();
    this.data=new Float32Array(MAX*itemSize);
    this.uniforms=new Float32Array(80);
    this.sun=new T.OrthographicCamera(-40,40,40,-40,.2,280);
    this.focus=new T.Vector3();
    this.frustum=new T.Frustum();this.matrix=new T.Matrix4();
    this.clock=0;
  }
  fail(message){
    if(this.stopped||this.error)return;
    this.error=Error(message);
    this.onFailure?.(this.error);
  }
  dispose(){
    if(this.stopped)return;
    this.stopped=true;
    this.canvas.remove();this.ctx.unconfigure();
    this.app.r.domElement.classList.remove('gpu-source');
    this.d.destroy();this.cache.clear();this.textures.clear();
  }
  async init(){
    const d=this.d,V=GPUShaderStage.VERTEX,F=GPUShaderStage.FRAGMENT;
    const code=d.createShaderModule({label:'Taebaek world',code:shader});
    const errors=(await code.getCompilationInfo()).messages.filter(m=>m.type==='error');
    if(errors.length)throw Error(errors.map(m=>m.lineNum+' '+m.message).join('\n'));
    const common=this.common=d.createBindGroupLayout({entries:[
      {binding:0,visibility:V|F,buffer:{}},
      {binding:1,visibility:V,buffer:{type:'read-only-storage'}},
      {binding:2,visibility:V,texture:{sampleType:'unfilterable-float'}},
      {binding:3,visibility:F,sampler:{}},{binding:4,visibility:F,texture:{}},{binding:5,visibility:F,texture:{}}
    ]});
    const tex=this.tex=d.createBindGroupLayout({entries:[{binding:0,visibility:F,texture:{}}]});
    const lighting=d.createBindGroupLayout({entries:[
      {binding:0,visibility:F,texture:{sampleType:'depth'}},
      {binding:1,visibility:F,sampler:{type:'comparison'}}
    ]});
    const size=this.app.q.pixels?1024:2048;
    this.shadow=d.createTexture({size:[size,size],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
    this.lighting=d.createBindGroup({layout:lighting,entries:[
      {binding:0,resource:this.shadow.createView()},
      {binding:1,resource:d.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})}
    ]});
    this.shadowPipeline=await d.createRenderPipelineAsync({
      layout:d.createPipelineLayout({bindGroupLayouts:[common]}),
      vertex:{module:code,entryPoint:'depth',buffers:[layout]},
      depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:true,depthBias:2,depthBiasSlopeScale:1.6}
    });
    const pipelineLayout=d.createPipelineLayout({bindGroupLayouts:[common,tex,lighting]});
    this.weather=await d.createRenderPipelineAsync({
      layout:pipelineLayout,vertex:{module:code,entryPoint:'drops'},
      fragment:{module:code,entryPoint:'flake',targets:[{format:this.format,blend}]},
      depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:false}
    });
    const make=(sky,alpha)=>d.createRenderPipelineAsync({
      layout:pipelineLayout,
      vertex:{module:code,entryPoint:sky?'background':'vertex',buffers:sky?[]:[layout]},
      fragment:{module:code,entryPoint:sky?'atmosphere':'surface',targets:[{format:this.format,blend:alpha?blend:undefined}]},
      primitive:{topology:'triangle-list',cullMode:'none'},
      depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:!sky&&!alpha}
    });
    [this.sky,this.solid,this.alpha]=await Promise.all([make(true,false),make(false,false),make(false,true)]);
  }
  setup(){
    const d=this.d;
    this.scene=d.createBuffer({size:this.uniforms.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    this.items=d.createBuffer({size:this.data.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    const h=d.createTexture({size:[W.nx,W.nz],format:'r32float',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    d.queue.writeTexture({texture:h},W.H,{bytesPerRow:W.nx*4},[W.nx,W.nz]);
    const map=streetMap(d),roads=this.upload(map,false);
    map.width=map.height=1;
    const urban=W.urban;
    const cover=d.createTexture({size:[urban.w,urban.h],format:'rgba8unorm',usage:imageUsage()});
    d.queue.writeTexture({texture:cover},urban.d,{bytesPerRow:urban.w*4},[urban.w,urban.h]);
    this.group=d.createBindGroup({layout:this.common,entries:[
      {binding:0,resource:{buffer:this.scene}},{binding:1,resource:{buffer:this.items}},
      {binding:2,resource:h.createView()},
      {binding:3,resource:d.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})},
      {binding:4,resource:roads.createView()},{binding:5,resource:cover.createView()}
    ]});
    const blank=d.createTexture({size:[1,1],format:'rgba8unorm',usage:imageUsage()});
    d.queue.writeTexture({texture:blank},new Uint8Array([255,255,255,255]),{},[1,1]);
    this.blank=this.bind(blank);
  }
  upload(source,flipY){
    const size=[source.width,source.height];
    const texture=this.d.createTexture({size,format:'rgba8unorm',usage:imageUsage()});
    this.d.queue.copyExternalImageToTexture({source,flipY},{texture},size);
    return texture;
  }
  bind(texture){
    return this.d.createBindGroup({layout:this.tex,entries:[{binding:0,resource:texture.createView()}]});
  }
  texture(map){
    const img=map?.image;
    if(!img?.width||!img.height||img.data||map.isRenderTargetTexture||Array.isArray(img)
      ||Math.max(img.width,img.height)>this.d.limits.maxTextureDimension2D)return this.blank;
    let t=this.textures.get(map);
    if(t?.version!==map.version){
      t?.texture.destroy();
      const texture=this.upload(img,map.flipY && !(img instanceof ImageBitmap));
      t={texture,group:this.bind(texture),version:map.version};
      this.textures.set(map,t);
    }
    t.last=this.clock;
    return t.group;
  }
  buffer(data,usage){
    const size=(data.byteLength+3)&~3;
    const b=this.d.createBuffer({size,usage:usage|GPUBufferUsage.COPY_DST,mappedAtCreation:true});
    new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer??data,data.byteOffset??0,data.byteLength));
    b.unmap();return b;
  }
  geometry(o,k){
    const g=o.geometry,a=g.attributes;
    let entry=this.cache.get(g);
    const version=a.position.version+':'+a.uv?.version+':'+a.normal?.version+':'+a.color?.version;
    if(!entry){
      entry={v:this.buffer(vertices(o,k),GPUBufferUsage.VERTEX),version};
      this.cache.set(g,entry);
    }else if(version!==entry.version || o.isSkinnedMesh){
      this.d.queue.writeBuffer(entry.v,0,vertices(o,k));
      entry.version=version;
    }
    if(g.index && (entry.index!==g.index||entry.iv!==g.index.version)){
      entry.i?.destroy();
      const data=g.index.array;
      entry.i=this.buffer(data,GPUBufferUsage.INDEX);
      entry.type=data.BYTES_PER_ELEMENT===4?'uint32':'uint16';
      entry.index=g.index;entry.iv=g.index.version;
    }
    entry.last=this.clock;
    return entry;
  }
  sweep(){
    for(const [g,e] of this.cache)if(this.clock-e.last>150){
      e.v.destroy();e.i?.destroy();this.cache.delete(g);
    }
    for(const [m,e] of this.textures)if(this.clock-e.last>150){
      e.texture.destroy();this.textures.delete(m);
    }
  }
  collect(scene,camera){
    const list=[],a=this.data,model=new T.Matrix4();
    let offset=0;
    scene.traverseVisible(o=>{
      if(!o.isMesh||!camera.layers.test(o.layers)||!o.material?.visible||Array.isArray(o.material))return;
      const m=o.material,g=o.geometry,attr=g.attributes;
      if(!attr.position?.array || !attr.position.count || m.isShaderMaterial || !m.colorWrite)return;
      const key=m.customProgramCacheKey?.()||'',k=kind(key);
      if(skip.has(key)||g.isInstancedBufferGeometry&&k!==1&&k!==10)return;
      const count=o.isInstancedMesh?o.count:k===1?g.instanceCount:k===10?Math.min(g.instanceCount,attr.a0.count):1;
      if(!count || o.frustumCulled&&!this.frustum.intersectsObject(o))return;
      if(k===10 && offset+count>MAX/2)return;
      if(offset+count>MAX)throw Error('WebGPU instance budget exceeded');
      const start=g.drawRange.start;
      const size=Math.min(g.drawRange.count,(g.index?.count??attr.position.count)-start);
      if(size<3)return;
      const mesh=this.geometry(o,k),map=this.texture(o.userData.signTexture?.value??m.map);
      const col=colours[key]?tint.setHex(colours[key]):m.color;
      const color=o.instanceColor,matrices=o.instanceMatrix?.array;
      for(let i=0;i<count;i++){
        const j=(offset+i)*itemSize;
        if(k===1){
          model.identity();model.setPosition(attr.iOff.getX(i),attr.iOff.getY(i),attr.iOff.getZ(i));
          model.toArray(a,j);
        }else if(k===10){
          const tree=attr.a0,h=tree.getW(i);
          model.makeScale(h*attr.a1.getY(i),h,1);
          model.setPosition(tree.getX(i),tree.getY(i),tree.getZ(i)).toArray(a,j);
        }else if(matrices){
          model.fromArray(matrices,i*16).premultiply(o.matrixWorld).toArray(a,j);
        }else o.matrixWorld.toArray(a,j);
        a[j+16]=(col?.r??1)*(color?.getX(i)??1);
        a[j+17]=(col?.g??1)*(color?.getY(i)??1);
        a[j+18]=(col?.b??1)*(color?.getZ(i)??1);
        if(k===10){
          const pine=attr.a1.getW(i)<2;
          a[j+16]=pine?.044:.22;a[j+17]=pine?.084:.112;a[j+18]=pine?.038:.025;
        }
        a[j+19]=m.opacity;
        a[j+20]=k;a[j+21]=k===9?(map===this.blank?0:.02):m.alphaTest||0;
        a[j+22]=k===4?.45:(1-(m.roughness??1))*.34;
        a[j+23]=/^(glow|bulb|sign|board|rsign2)/.test(key)?G.uNight.value*.9:0;
      }
      list.push({shadow:k!==10 && k!==1 && k!==2 && k!==7 && !m.transparent && (o.castShadow || k===3 || k===4 || k===5 || o.isSkinnedMesh),mesh,map,size,start,count,offset,alpha:m.transparent,order:o.renderOrder});
      offset+=count;
    });
    if(offset)this.d.queue.writeBuffer(this.items,0,a.buffer,0,offset*itemSize*4);
    return list.sort((a,b)=>Number(a.alpha)-Number(b.alpha)||a.order-b.order);
  }
  draw(){
    if(this.error)throw this.error;
    if(!this.group)this.setup();
    const {app,d,canvas}=this,c=app.cam,r=app.r.domElement;
    if(!this.depth || canvas.width!==r.width || canvas.height!==r.height){
      canvas.width=r.width;canvas.height=r.height;
      this.depth?.destroy();
      this.depth=d.createTexture({size:[r.width,r.height],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT});
    }
    this.clock++;
    c.updateMatrixWorld();
    app.scene.updateMatrixWorld();
    const u=this.uniforms,vp=this.matrix.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(vp);
    u.set(vp.elements,0);mat4.inverse(vp.elements,u.subarray(16,32));
    c.position.toArray(u,32);u[35]=G.uNight.value;
    G.uSunDir.value.toArray(u,36);u[39]=G.uTime.value;
    G.uFogA.value.toArray(u,40);u[43]=G.uFogD.value.x;
    u.set([W.x0,W.z0,W.x1-W.x0,W.z1-W.z0,W.g,app.final.uniforms.uFade.value,G.uRain.value,(app.q.near||70)*.86,
      G.uWet.value,G.uSnow.value,G.uCloud.value,G.uSeason.value.y],44);
    G.uHdP.value.toArray(u,56);G.uHdD.value.toArray(u,60);
    const focus=c.getWorldDirection(this.focus).multiplyScalar(15).add(c.position);
    this.sun.position.copy(focus).addScaledVector(G.uSunDir.value,130);
    this.sun.lookAt(focus);this.sun.updateMatrixWorld();
    mat4.multiply(this.sun.projectionMatrix.elements,this.sun.matrixWorldInverse.elements,u.subarray(64,80));
    d.queue.writeBuffer(this.scene,0,u);
    const list=this.collect(app.scene,c);
    const encoder=d.createCommandEncoder();
    const shadows=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
      view:this.shadow.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'
    }});
    shadows.setPipeline(this.shadowPipeline);shadows.setBindGroup(0,this.group);
    let draws=0,shadowTriangles=0;
    if(G.uSunDir.value.y>0)for(const {shadow,mesh,size,start,count,offset} of list){
      if(!shadow)continue;
      shadows.setVertexBuffer(0,mesh.v);
      if(mesh.i){
        shadows.setIndexBuffer(mesh.i,mesh.type);
        shadows.drawIndexed(size,count,start,0,offset);
      }else shadows.draw(size,count,start,offset);
      draws++;shadowTriangles+=size*count/3;
    }
    shadows.end();
    const pass=encoder.beginRenderPass({
      colorAttachments:[{view:this.ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],
      depthStencilAttachment:{view:this.depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}
    });
    pass.setPipeline(this.sky);pass.setBindGroup(0,this.group);pass.setBindGroup(1,this.blank);pass.setBindGroup(2,this.lighting);
    pass.draw(3);
    let last,material,triangles=0;
    for(const {mesh,map,size,start,count,offset,alpha} of list){
      const pipeline=alpha?this.alpha:this.solid;
      if(last!==pipeline){last=pipeline;pass.setPipeline(pipeline);}
      if(material!==map){material=map;pass.setBindGroup(1,map);}
      pass.setVertexBuffer(0,mesh.v);
      if(mesh.i){
        pass.setIndexBuffer(mesh.i,mesh.type);
        pass.drawIndexed(size,count,start,0,offset);
      }else pass.draw(size,count,start,offset);
      triangles+=size*count/3;
    }
    const drops=Math.floor(Math.max(G.uRain.value,G.uSnow.value)*(app.q.pixels?3500:7400));
    if(drops>0){
      pass.setPipeline(this.weather);pass.draw(6,drops);
      draws++;triangles+=drops*2;
    }
    pass.end();d.queue.submit([encoder.finish()]);
    this.stats={calls:list.length+1+draws,triangles:triangles+shadowTriangles};
    Object.assign(app.r.info.render,this.stats);
    if(!canvas.isConnected){
      r.after(canvas);r.classList.add('gpu-source');
    }
    if(this.clock%90===0)this.sweep();
  }
}
