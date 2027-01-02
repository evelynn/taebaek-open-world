import {shopMaps,roomTenants} from './shopMaps.js';
import { surfaceMaps } from './surfaceMaps.js';
import { GpuPost } from './gpuPost.js';
// Native 3D renderer. Keep Three.js for simulation, culling and source assets.
// No WebGL colour buffer or pixel readback is used to render this view.
import {mat4} from '../vendor/wgpu-matrix/wgpu-matrix-3.4.0.js';
import {THREE as T,G,SHADE} from './core.js';
import {W} from './world.js';
import {DEF,NAMES} from './rooms.js';
import {h11} from './trim.js';
import {shader} from './worldWGSL.js';

const stride=44, itemSize=24, MAX=65536;
const layout={arrayStride:stride,attributes:[
  {shaderLocation:0,offset:0,format:'float32x3'},
  {shaderLocation:1,offset:12,format:'snorm8x4'},
  {shaderLocation:2,offset:16,format:'unorm8x4'},
  {shaderLocation:3,offset:20,format:'float32x2'},
  {shaderLocation:4,offset:28,format:'float32x4'}
]};
// Joints and blend weights never change when a pose changes. The last
// two attributes are the calibrated side and rear projections of the hiker.
const skinLayout={arrayStride:32,attributes:[
  {shaderLocation:5,offset:0,format:'uint8x4'},
  {shaderLocation:6,offset:4,format:'unorm8x4'},
  {shaderLocation:7,offset:8,format:'float32x4'},
  {shaderLocation:8,offset:24,format:'float32x2'}
]};
export function snapShadow(matrix,size){
  // Round the world origin in projected texels, keeping depth untouched.
  const step=2/size;
  matrix[12]=Math.round(matrix[12]/step)*step;
  matrix[13]=Math.round(matrix[13]/step)*step;
  return matrix;
}

export function rigData(a){
  const data=new ArrayBuffer(a.position.count*32);
  const b=new Uint8Array(data),f=new Float32Array(data);
  for(let i=0;i<a.position.count;i++){
    const j=i*32;
    for(let k=0;k<4;k++){
      b[j+k]=a.skinIndex.getComponent(i,k);
      b[j+4+k]=Math.round(a.skinWeight.getComponent(i,k)*255);
      if(a.tailUV)f[8*i+2+k]=a.tailUV.getComponent(i,k);
    }
    if(a.viewMix){f[8*i+6]=a.viewMix.getX(i);f[8*i+7]=a.viewMix.getY(i);}
  }
  return data;
}
const blend={color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
  // Alpha stores the opaque reflection mask. Blended shadows and rain
  // should attenuate it, not introduce shiny patches on dry ground.
  alpha:{srcFactor:'zero',dstFactor:'one-minus-src-alpha'}};
const vec=new T.Vector3(),normal=new T.Vector3();
const kinds={terrain:1,trunk:16,trunkP:16,far:2,farS:2,facade:3,carbody:4,carwheel:5,walk:6,yard:15,fern:7,rsign2:9,imp:10};
// farS shares the mountain surface. Its displacement is WebGL-only.
const skip=new Set(['blob','shadow','farS']);
const colours={soil:0x706454,gutter:0x756f66,rwall:0x958e83,redkerb:0xa24c41,
  turf:0x55742a,polec:0x9c9996,wall1:0xa19383,weldmesh:0x475054,lotpath:0x84786d};
const tint=new T.Color(),identityMatrix=new T.Matrix4();
function kind(k){
  return kinds[k]??(k.startsWith('fol')?7:k.startsWith('water')?8:0);
}

// Attribute packing in mem.js stores sqrt(colour) and four-component normals.
// Integer fields stay below 2^24. Keep the existing vertex stride and decode
// once per vertex. The lower seven bits always carry the storey count.
export function facadeProfile(length,seed,floors){
  const ribbon=seed>.585 && seed<.655 && floors>2;
  const pitch=ribbon?1.62:2.7*(.86+.42*h11(seed*51));
  const bays=Math.min(255,Math.max(1,Math.floor(length/pitch+.15)));
  const half=Math.max(0,Math.min(length/(2*bays)-.22,ribbon?.76:1.05*(.82+.38*h11(seed*53))));
  return (floors & 127)+(ribbon?128:0)+256*bays+65536*Math.round(half*100);
}
export function vertices(o,k){
  const a=o.geometry.attributes,p=a.position,n=a.normal,uv=k===3?a.aU:k===9?a.aQ:a.uv;
  const buf=new ArrayBuffer(p.count*stride),u=new Uint8Array(buf),f=new Float32Array(buf);
  const c=k===9?a.aC:k===15?a.aK:a.color||a.aCo,square=c?.normalized&&c.itemSize===4;

  for(let i=0,j=0,b=0;i<p.count;i++,j+=11,b+=stride){
    vec.fromBufferAttribute(p,i);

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
    if(k===7 && a.aW){
      f[j+7]=a.aW.getX(i);f[j+8]=a.aW.getY(i);
    }
    if(k===15){
      f[j+5]=a.aT.getX(i);f[j+6]=a.aT.getY(i);
      f[j+7]=a.aT.getZ(i);f[j+8]=a.aT.getW(i);
    }else if(k===6 && a.aK){
      f[j+7]=a.aK.getX(i);f[j+8]=a.aK.getY(i);
    }else if(k===9)f[j+7]=a.aT.getX(i);
    else if(k===3 && a.aS && a.aV){
      const style=a.aS.getX(i),face=a.aS.getW(i),floors=Math.floor(a.aS.getZ(i)/1000+.004);
      f[j+7]=style;f[j+8]=a.aV.getX(i)/256;
      f[j+9]=a.aV.getY(i)/256;f[j+10]=floors;
      if(style===25 || style===26){
        f[j+8]=a.aU.getZ(i);f[j+9]=face/1000;
      }
      if(style===2){
        if(face>=40100 && face<44196)f[j+7]+=64*(face-40099);
        f[j+10]=facadeProfile(f[j+8],a.aU.getZ(i),floors);
      }
    }else if(k===4||k===5){
      f[j+7]=a.aPt.getX(i);f[j+8]=a.aAo?.getX(i)??1;
      if(k===4){
        f[j+9]=vec.y;f[j+10]=vec.z;
        if(Math.round(f[j+7])===12){
          const rear=vec.z<0;
          f[j+5]=.5+(rear?-1:1)*vec.x/.52;
          f[j+6]=.5+(vec.y-o.material.userData.plateHeight[+rear])/.11;
        }
      }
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
// Reuse the terrain generator's road and building exclusions. Select tufts
// in near-to-far rings so a full budget never cuts a bare stripe across the view.
export function visibleGrass(src,count,eye,radius,frustum,probe,out,buckets){
  for(const b of buckets)b.length=0;
  const r2=radius*radius;
  probe.radius=.56;
  for(let i=0;i<count*4;i+=4){
    const d=(src[i]-eye.x)**2+(src[i+2]-eye.z)**2+(src[i+1]-eye.y)**2;
    if(d>=r2)continue;
    probe.center.set(src[i],src[i+1]+.13,src[i+2]);
    if(!frustum.intersectsSphere(probe))continue;
    buckets[Math.floor(d/r2*buckets.length)].push(i);
  }
  let n=0;
  for(const b of buckets)for(const i of b){
    if(n>=out.length)return n/4;
    out[n++]=src[i];out[n++]=src[i+1];out[n++]=src[i+2];out[n++]=src[i+3];
  }
  return n/4;
}
// Represent an open shop by a line across its own facade. Use the actual
// door offset, not the footprint centre, for irregular and corner buildings.
export function shopLights(world,eye,night,limit,u){
  if(night<.01)return 0;
  const seen=new Set(),pool=[];
  world.near(world.bg,eye.x,eye.z,b=>{
    if(!b.ten || seen.has(b) || b.retired)return;
    seen.add(b);
    for(const {t,door,w} of b.ten){
      if(!door || !(w>0) || !(t.tk>=Math.max(.12,night*.34)))continue;
      const {nx,nz,offset}=door;
      const x=door.x-nz*offset,z=door.z+nx*offset;
      const dx=eye.x-x,dz=eye.z-z;
      const along=Math.max(0,Math.abs(dx*nz-dz*nx)-w*.5);
      const across=dx*nx+dz*nz;
      const d2=along*along+across*across+(eye.y-b.y-1.4)**2;
      if(d2<28*28 && across> -4){
        const lt=DEF[NAMES[t.rm]]?.lt;
        pool.push({x,y:b.y+1.58,z,w,nx,nz,d2,blue:lt?.[2]??.76,power:lt?.[3]??1});
      }
    }
  });
  pool.sort((a,b)=>a.d2-b.d2);
  const count=Math.min(pool.length,limit);
  for(let i=0;i<count;i++){
    const {x,y,z,w,nx,nz,d2,blue,power}=pool[i];
    const fade=Math.min(1,(784-d2)/360);
    u.set([x,y,z,Math.max(.25,w*.5-.16),nx,nz,blue,fade*power],i*8);
  }
  return count;
}

// Reorder only the GPU copy of static facade indices. Centroids select
// cells, but bounds include every corner (a long roof may cross cells).
export function buildFacadeCells(p,index,width=56){
  const groups=new Map(),ids=new Uint32Array(index.length/3),cells=[];
  const point=new T.Vector3();
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    const x=Math.floor((p.getX(a)+p.getX(b)+p.getX(c))/(width*3));
    const z=Math.floor((p.getZ(a)+p.getZ(b)+p.getZ(c))/(width*3));
    const key=x*65536+z;
    let cell=groups.get(key);
    if(!cell){
      cell={key,id:cells.length,box:new T.Box3(),size:0,start:0,next:0};
      cells.push(cell);groups.set(key,cell);
    }
    for(let j=i;j<i+3;j++)cell.box.expandByPoint(point.fromBufferAttribute(p,index[j]));
    cell.size+=3;
    ids[i/3]=cell.id;
  }
  const data=new index.constructor(index.length),ordered=cells.slice().sort((a,b)=>a.key-b.key);
  let pos=0;
  for(const cell of ordered){
    cell.box.expandByScalar(.12);
    cell.start=cell.next=pos;
    pos+=cell.size;
  }
  for(let i=0;i<index.length;i+=3){
    const cell=cells[ids[i/3]];
    data[cell.next++]=index[i];data[cell.next++]=index[i+1];data[cell.next++]=index[i+2];
  }
  return {data,cells:ordered};
}
export function drawFacade(pass,cells,frustum,offset){
  let start=0,size=0,calls=0,tri=0;
  for(const c of cells){
    if(!frustum.intersectsBox(c.box))continue;
    if(size && start+size!==c.start){
      pass.drawIndexed(size,1,start,0,offset);calls++;size=0;
    }
    if(!size)start=c.start;
    size+=c.size;tri+=c.size/3;
  }
  if(size){pass.drawIndexed(size,1,start,0,offset);calls++;}
  return {calls,tri};
}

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
    this.isNativeGPU=true;
    this.info={render:{},memory:{textures:0,geometries:0}};
    this.canvas=document.createElement('canvas');
    this.canvas.id='gpu-world';
    this.canvas.setAttribute('aria-hidden','true');
    this.ctx=this.canvas.getContext('webgpu');
    this.format=navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({device:d,format:this.format,alphaMode:'opaque'});
    this.cache=new Map();this.textures=new Map();
    this.data=new Float32Array(MAX*itemSize);
    this.uniforms=new Float32Array(236);
    this.shopUniforms=this.uniforms.subarray(172);
    const radius=app.q.pixels?32:38;
    this.sun=new T.OrthographicCamera(-radius,radius,radius,-radius,.2,280);
    this.focus=new T.Vector3();
    this.lightFrustum=new T.Frustum();this.lightVP=new T.Matrix4();
    this.treeModel=new T.Matrix4();this.bounds=new T.Sphere();this.frustum=new T.Frustum();this.matrix=new T.Matrix4();
    this.clock=0;
    this.frameList=[];this.poseOffsets=new Map();
    this.lastEye=new T.Vector3(1e8,0,0);
    this.lastLight=new T.Vector3();
    this.lastFacing=new T.Quaternion();
    this.shadowAge=100;
    this.inFlight=0;
    this.shadowMatrix=new Float32Array(16);
  }
  setSize(w,h){
    const el=this.domElement;
    if(el.width!==w)el.width=Math.max(1,w);
    if(el.height!==h)el.height=Math.max(1,h);
  }
  getDrawingBufferSize(target){return target.set(this.domElement.width,this.domElement.height);}
  fail(message){
    if(this.stopped||this.error)return;
    this.error=Error(message);
    this.onFailure?.(this.error);
  }
  dispose(){
    if(this.stopped)return;
    this.stopped=true;
    this.materials?.dispose();
    this.rooms?.dispose();
    this.treeLoad?.abort();
    this.post?.dispose();
    this.canvas.remove();this.ctx.unconfigure();
    this.domElement?.classList.remove('gpu-source');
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
      {binding:2,visibility:V|F,texture:{sampleType:'unfilterable-float'}},
      {binding:3,visibility:F,sampler:{}},{binding:4,visibility:F,texture:{}},{binding:5,visibility:F,texture:{}},
      {binding:6,visibility:V,buffer:{type:'read-only-storage'}},
      {binding:7,visibility:F,texture:{}},
      {binding:8,visibility:F,texture:{viewDimension:'2d-array'}},
      {binding:9,visibility:F,sampler:{}},{binding:10,visibility:F,texture:{}},
      {binding:11,visibility:F,texture:{sampleType:'uint'}},
      {binding:12,visibility:F,texture:{viewDimension:'2d-array'}},
      {binding:13,visibility:V,buffer:{type:'read-only-storage'}}
    ]});
    const tex=this.tex=d.createBindGroupLayout({entries:[{binding:0,visibility:F,texture:{}}]});
    const lighting=d.createBindGroupLayout({entries:[
      {binding:0,visibility:F,texture:{sampleType:'depth'}},
      {binding:1,visibility:F,sampler:{type:'comparison'}}
    ]});
    const size=this.app.q.pixels?1024:this.app.q.sh>=4096?3072:2048;
    this.shadow=d.createTexture({size:[size,size],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
    this.lighting=d.createBindGroup({layout:lighting,entries:[
      {binding:0,resource:this.shadow.createView()},
      {binding:1,resource:d.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})}
    ]});
    const makeDepth=skin=>d.createRenderPipelineAsync({
      layout:d.createPipelineLayout({bindGroupLayouts:[common]}),
      vertex:{module:code,entryPoint:skin?'skinDepth':'depth',buffers:skin?[layout,skinLayout]:[layout]},
      depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:true,depthBias:2,depthBiasSlopeScale:1.6}
    });
    const leafDepth=d.createRenderPipelineAsync({
      layout:d.createPipelineLayout({bindGroupLayouts:[common,tex]}),
      vertex:{module:code,entryPoint:'leafDepth',buffers:[layout]},
      fragment:{module:code,entryPoint:'cutLeaf',targets:[]},
      depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:true,depthBias:2,depthBiasSlopeScale:1.1}
    });
    const pipelineLayout=d.createPipelineLayout({bindGroupLayouts:[common,tex,lighting]});
    const weather=format=>d.createRenderPipelineAsync({
      layout:pipelineLayout,vertex:{module:code,entryPoint:'drops'},
      fragment:{module:code,entryPoint:'flake',targets:[{format,blend}]},
      depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:false}
    });
    const make=(sky,alpha,skin,format)=>d.createRenderPipelineAsync({
      layout:pipelineLayout,
      vertex:{module:code,entryPoint:sky?'background':skin?'skinVertex':'vertex',buffers:sky?[]:skin?[layout,skinLayout]:[layout]},
      fragment:{module:code,entryPoint:sky?'atmosphere':'surface',targets:[{format,blend:alpha?blend:undefined}]},
      primitive:{topology:'triangle-list',cullMode:'none'},
      depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:!sky&&!alpha}
    });
    const variants=async format=>{
      const [sky,solid,alpha,skinned,skinAlpha,rain]=await Promise.all([
        make(true,false,false,format),make(false,false,false,format),make(false,true,false,format),
        make(false,false,true,format),make(false,true,true,format),weather(format)]);
      return {sky,solid,alpha,skinned,skinAlpha,rain};
    };
    this.post=new GpuPost(this);
    [this.direct,this.linear,this.shadowPipeline,this.skinShadow,this.leafShadow]=await Promise.all([
      variants(this.format),variants('rgba16float'),makeDepth(false),makeDepth(true),leafDepth,this.post.init()]);
    this.materials=surfaceMaps(d,!!this.app.q.pixels);
    this.forestReady=this.loadCanopy().catch(e=>{if(!this.stopped)console.warn('Tree atlas',e.message);});
  }
  // The WebGL tree baker runs offline. A missing atlas keeps the cheap
  // fallback usable, and never stalls the title screen or device recovery.
  async loadCanopy(){
    this.treeLoad=new AbortController();
    const {signal}=this.treeLoad;
    const res=await fetch('data/canopy.png',{priority:'low',signal});
    if(!res.ok)return;
    const bmp=await createImageBitmap(await res.blob(),{colorSpaceConversion:'none'});
    try{
      if(signal.aborted || bmp.width!==1280 || bmp.height!==512)return;
      const tex=this.d.createTexture({size:[1280,512],mipLevelCount:5,format:'rgba8unorm',usage:imageUsage()});
      const cv=document.createElement('canvas'),ctx=cv.getContext('2d');
      for(let level=0;level<=4;level++){
        const w=cv.width=1280>>level,h=cv.height=512>>level;
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(bmp,0,0,w,h);
        this.d.queue.copyExternalImageToTexture({source:cv},{texture:tex,mipLevel:level},[w,h]);
      }
      this.canopy=this.bind(tex);
    }finally{bmp.close();}
  }
  setup(){
    const d=this.d;
    // Store all distant trees once. 32 static bytes per tree instead
    // of expanding and transferring 96 bytes every animation frame.
    let treeCount=0;
    this.treeOffsets=new WeakMap();
    const cells=[];
    this.app.scene.traverse(o=>{
      if(o.material?.customProgramCacheKey?.()!=='imp')return;
      const g=o.geometry;
      this.treeOffsets.set(g,treeCount);
      cells.push(g);treeCount+=g.attributes.a0.count;
    });
    const forest=d.createBuffer({size:Math.max(32,treeCount*32),usage:GPUBufferUsage.STORAGE,mappedAtCreation:true});
    const trees=new Float32Array(forest.getMappedRange());
    for(const g of cells)trees.set(g.attributes.a0.data.array,this.treeOffsets.get(g)*8);
    forest.unmap();
    this.scene=d.createBuffer({size:this.uniforms.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    this.blades=new Float32Array(4*(this.app.q.pixels?480:1440));
    this.rings=Array.from({length:20},()=>[]);
    this.grass=d.createBuffer({size:this.blades.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    this.items=d.createBuffer({size:this.data.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    const h=d.createTexture({size:[W.nx,W.nz],format:'r32float',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    d.queue.writeTexture({texture:h},W.H,{bytesPerRow:W.nx*4},[W.nx,W.nz]);
    const map=streetMap(d),roads=this.upload(map,false);
    map.width=map.height=1;
    const tenants=d.createTexture({size:[33,4096],format:'rgba8uint',
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    this.rooms=shopMaps(d,!!this.app.q.pixels,W.rooms.n);
    if(W.tenantLayout)d.queue.writeTexture({texture:tenants},roomTenants(W.tenantLayout,W.rooms.L),{bytesPerRow:132},[33,4096]);
    const sky=this.scattering.image;
    this.skyTable=d.createTexture({size:[sky.width,sky.height],format:'rgba16float',
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    const lamps=G.uLampT.value.image;
    this.lamps=d.createTexture({size:[lamps.width,lamps.height],format:'rgba16float',
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    const urban=W.urban;
    const cover=d.createTexture({size:[urban.w,urban.h],format:'rgba8unorm',usage:imageUsage()});
    d.queue.writeTexture({texture:cover},urban.d,{bytesPerRow:urban.w*4},[urban.w,urban.h]);
    this.group=d.createBindGroup({layout:this.common,entries:[
      {binding:0,resource:{buffer:this.scene}},{binding:1,resource:{buffer:this.items}},
      {binding:2,resource:h.createView()},
      {binding:3,resource:d.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})},
      {binding:4,resource:roads.createView()},{binding:5,resource:cover.createView()},{binding:6,resource:{buffer:forest}},{binding:7,resource:this.lamps.createView()},
      {binding:8,resource:this.materials.texture.createView({dimension:'2d-array'})},
      {binding:9,resource:d.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',
        addressModeU:'repeat',addressModeV:'repeat'})},
      {binding:10,resource:this.skyTable.createView()},{binding:11,resource:tenants.createView()},
      {binding:12,resource:this.rooms.texture.createView({dimension:'2d-array'})},
      {binding:13,resource:{buffer:this.grass}}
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
    const pv=a.position.version,uv=a.uv?.version,nv=a.normal?.version,cv=a.color?.version;
    if(!entry){
      entry={v:this.buffer(vertices(o,k),GPUBufferUsage.VERTEX),pv,uv,nv,cv};
      if(o.isSkinnedMesh)entry.rig=this.buffer(rigData(a),GPUBufferUsage.VERTEX);
      this.cache.set(g,entry);
    }else if(pv!==entry.pv||uv!==entry.uv||nv!==entry.nv||cv!==entry.cv){
      this.d.queue.writeBuffer(entry.v,0,vertices(o,k));
      entry.pv=pv;entry.uv=uv;entry.nv=nv;entry.cv=cv;
    }
    const partition=k===3 && g.index?.count>=3000 && !o.isInstancedMesh &&
      g.drawRange.start===0 && g.drawRange.count>=g.index.count && o.matrixWorld.equals(identityMatrix);
    if(g.index && (entry.index!==g.index||entry.iv!==g.index.version||
        entry.partition!==partition||(partition && entry.boundsVersion!==pv))){
      entry.i?.destroy();
      const split=partition?buildFacadeCells(a.position,g.index.array):null;
      const data=split?.data??g.index.array;
      entry.cells=split?.cells;
      entry.partition=partition;entry.boundsVersion=pv;
      entry.i=this.buffer(data,GPUBufferUsage.INDEX);
      entry.type=data.BYTES_PER_ELEMENT===4?'uint32':'uint16';
      entry.index=g.index;entry.iv=g.index.version;
    }
    entry.last=this.clock;
    return entry;
  }
  sweep(){
    for(const [g,e] of this.cache)if(this.clock-e.last>150){
      e.v.destroy();e.i?.destroy();e.rig?.destroy();this.cache.delete(g);
    }
    for(const [m,e] of this.textures)if(this.clock-e.last>150){
      e.texture.destroy();this.textures.delete(m);
    }
  }
  // Scatter already builds reduced branch meshes for the light. These are
  // intentionally absent from traverseVisible, even for trees in front of us.
  treeShadows(scene,camera,offset){
    const small=!!this.app.q.pixels;
    let budget=small?36000:110000;
    const batches=[],eye=camera.position,limit=small?26:40;
    for(const o of SHADE.set){
      if(o.parent!==scene || !o.userData.sh || !o.count || !/^tree[0-4]/.test(o.name))continue;
      const g=o.geometry,leaf=o.material.alphaTest>0;
      if(!g.boundingSphere)g.computeBoundingSphere();
      const indices=[],size=g.index?.count??g.attributes.position.count;
      const src=o.instanceMatrix.array;
      for(let i=0;i<o.count;i++){
        const j=i*16;
        const d=(eye.x-src[j+12])**2+(eye.z-src[j+14])**2;
        if(d>limit*limit)continue;
        const sphere=this.bounds.copy(g.boundingSphere).applyMatrix4(this.treeModel.fromArray(src,j));
        sphere.radius+=.45;
        if(this.lightFrustum.intersectsSphere(sphere))indices.push({j,d});
      }
      if(indices.length){
        indices.sort((a,b)=>a.d-b.d);
        batches.push({o,src,size,leaf,indices});
      }
    }
    batches.sort((a,b)=>a.indices[0].d-b.indices[0].d);
    for(const {o,src,size,leaf,indices} of batches){
      const count=Math.min(indices.length,MAX-offset,Math.floor(budget*3/size));
      if(!count)continue;
      const m=o.material,twig=G.uSeason.value.w>.5 && m.userData.winter;
      const map=leaf?this.texture(twig||m.map):this.blank;
      const mesh=this.geometry(o,leaf?7:0);
      this.frameList.push({shadow:true,leaf,mesh,map,size,start:0,count:0,casters:count,offset,alpha:false,order:0});
      budget-=count*size/3;
      for(let i=0;i<count;i++){
        const j=indices[i].j,r=offset++*itemSize;
        this.data.set(src.subarray(j,j+16),r);
        this.data[r+21]=twig?.21:m.alphaTest;
      }
    }
    return offset;
  }
  collect(scene,camera,refresh){
    const list=this.frameList,a=this.data,model=new T.Matrix4();
    list.length=0;this.poseOffsets.clear();
    let offset=0,treeBatch;
    this.grassCount=0;
    scene.traverseVisible(o=>{
      if(!o.isMesh||!camera.layers.test(o.layers)||!o.material?.visible||Array.isArray(o.material))return;
      const m=o.material,g=o.geometry,attr=g.attributes;
      if(!attr.position?.array || !attr.position.count || (m.isShaderMaterial && !o.userData.groundPatch) || !m.colorWrite)return;
      const key=m.customProgramCacheKey?.()||'',k=o.userData.groundPatch||kind(key);
      if(key==='grass'){
        if(G.uSnow.value>.82 || !g.instanceCount)return;
        const count=visibleGrass(attr.a0.array,Math.min(g.instanceCount,attr.a0.count),camera.position,
          this.app.q.pixels?15:24,this.frustum,this.bounds,this.blades,this.rings);
        if(count){
          this.grassCount=count;
          this.d.queue.writeBuffer(this.grass,0,this.blades.buffer,0,count*16);
          list.push({shadow:false,mesh:this.geometry(o,14),map:this.blank,size:g.index.count,
            start:0,count,offset:8388608,alpha:false,order:6});
        }
        return;
      }
      if(skip.has(key)||g.isInstancedBufferGeometry&&k!==1&&k!==10)return;
      const count=o.isInstancedMesh?o.count:k===1?g.instanceCount:k===10?Math.min(g.instanceCount,attr.a0.count):1;
      if(!count)return;
      const outside=o.frustumCulled&&!this.frustum.intersectsObject(o);
      if(outside && !(refresh && k===3 && this.lightFrustum.intersectsObject(o)))return;
      if(k===10){
        const start=this.treeOffsets.get(g);
        if(start===undefined)return;
        // Visible neighbours reference one continuous run of the static buffer.
        if(treeBatch && treeBatch.offset+treeBatch.count===MAX+start)treeBatch.count+=count;
        else{
          treeBatch={shadow:false,mesh:this.geometry(this.treePlane??=o,k),map:this.canopy??this.blank,
            size:6,start:0,count,offset:MAX+start,alpha:false,order:5};
          list.push(treeBatch);
        }
        return;
      }
      if(key==='hikerMultiView'){
        const actor=this.bounds;
        actor.center.setFromMatrixPosition(o.matrixWorld);actor.center.y+=.8;
        actor.radius=2.6;
        if(!this.frustum.intersectsSphere(actor) && !(refresh && this.lightFrustum.intersectsSphere(actor)))return;
      }
      let pose;
      if(o.isSkinnedMesh){
        const sk=o.skeleton;
        pose=this.poseOffsets.get(sk);
        if(pose===undefined){
          // The engine binds its actors with the identity bind matrix.
          // boneMatrices already include the current world transforms.
          sk.update();
          pose=offset;this.poseOffsets.set(sk,offset);
          if(offset+sk.bones.length>MAX)throw Error('GPU bone budget');
          for(let j=0;j<sk.bones.length;j++)
            a.set(sk.boneMatrices.subarray(j*16,j*16+16),offset++*itemSize);
        }
      }
      if(offset+count>MAX)throw Error('WebGPU instance budget exceeded');
      const start=g.drawRange.start;
      const size=Math.min(g.drawRange.count,(g.index?.count??attr.position.count)-start);
      if(size<3)return;
      const twig=k===7 && G.uSeason.value.w>.5 && m.userData.winter;
      const mesh=this.geometry(o,k),map=this.texture(k===15?W.yard?.uS?.value:twig||m.userData.plate||o.userData.signTexture?.value||m.map);
      const col=colours[key]?tint.setHex(colours[key]):m.color;
      const color=o.instanceColor,matrices=o.instanceMatrix?.array;
      const identity=matrices && o.matrixWorld.equals(identityMatrix);
      const emit=/^(glow|bulb|sign|board|rsign2)/.test(key)?G.uNight.value*.9:0;
      const rough=k===4?.45:(1-(m.roughness??1))*.34;
      const shadow=k!==1 && k!==2 && k!==7 && !m.transparent && o.name!=='close-tyres' && (o.castShadow || o.name==='close-shop' || o.name==='close-bay' || k===3 || k===4 || k===5 || o.isSkinnedMesh);
      // Pack visible instances first. Off-screen casters only need a slot
      // during depth updates and never run through the main colour pass.
      const cull=matrices && count>1 && size>=36;
      if(cull && !g.boundingSphere)g.computeBoundingSphere();
      let visible=0,hidden=0;
      for(let i=0;i<count;i++){
        let show=true;
        if(cull){
          model.fromArray(matrices,i*16);
          if(!identity)model.premultiply(o.matrixWorld);
          const sphere=this.bounds.copy(g.boundingSphere).applyMatrix4(model);
          sphere.radius+=k===7?1.5:.35;
          show=this.frustum.intersectsSphere(sphere);
          if(!show && !(shadow && refresh && this.lightFrustum.intersectsSphere(sphere)))continue;
        }
        const j=(offset+(show?visible++:count-1-hidden++))*itemSize;
        if(k===1){
          model.identity();model.setPosition(attr.iOff.getX(i),attr.iOff.getY(i),attr.iOff.getZ(i));
          model.toArray(a,j);
        }else if(identity){
          for(let v=0;v<16;v++)a[j+v]=matrices[i*16+v];
        }else if(matrices){
          model.fromArray(matrices,i*16).premultiply(o.matrixWorld).toArray(a,j);
        }else o.matrixWorld.toArray(a,j);
        a[j+16]=(col?.r??1)*(color?.getX(i)??1);
        a[j+17]=(col?.g??1)*(color?.getY(i)??1);
        a[j+18]=(col?.b??1)*(color?.getZ(i)??1);
        a[j+19]=m.opacity;
        a[j+20]=k;a[j+21]=k===9?(map===this.blank?0:.02):m.alphaTest||0;
        if(k===4){
          const id=attr.aC.getY(i),type=m.userData.vehicleKind;
          a[j+21]=type===2?112+Math.floor(id*11.99):
            (attr.aC.getZ(i)%4>1.5||type>2)?124+Math.floor(id*3.99):Math.floor(id*111.99);
        }
        if(k===12){
          const v=attr.aTyres;
          a[j+16]=v.getX(i);a[j+17]=v.getY(i);a[j+18]=v.getZ(i);a[j+19]=v.getW(i);
        }
        if(k===7 && twig)a[j+21]=.21;
        a[j+22]=rough;
        a[j+23]=pose??(k===4?attr.aC.getX(i):emit);
        if(k===7)a[j+23]=key==='fern'?5:Number(key.slice(3))||0;
      }
      if(!visible&&!hidden)return;
      if(hidden && visible+hidden<count){
        a.copyWithin((offset+visible)*itemSize,(offset+count-hidden)*itemSize,(offset+count)*itemSize);
      }
      const casts=shadow && refresh && (matrices || o.isSkinnedMesh || !o.frustumCulled || this.lightFrustum.intersectsObject(o));
      list.push({shadow:casts,mesh,map,size,start,count:outside?0:visible,casters:visible+hidden,offset,alpha:m.transparent,order:o.renderOrder});
      offset+=visible+hidden;
    });
    if(refresh)offset=this.treeShadows(scene,camera,offset);
    this.transfer=offset*itemSize*4;
    if(offset)this.d.queue.writeBuffer(this.items,0,a.buffer,0,offset*itemSize*4);
    return list.sort((a,b)=>Number(a.alpha)-Number(b.alpha)||a.order-b.order);
  }
  get busy(){return this.inFlight>=2;}
  draw(dt=0,exp=1,photo=false){
    if(this.error)throw this.error;
    if(!this.group)this.setup();
    const {app,d,canvas}=this,c=app.cam,r=app.r.domElement;
    this.post.exposure=exp;
    app.lens.update(dt,G.uRain.value,app.glass);
    const resolve=this.post.needsPass(app),program=resolve?this.linear:this.direct;
    if(!this.depth || canvas.width!==r.width || canvas.height!==r.height){
      canvas.width=r.width;canvas.height=r.height;
      this.depth?.destroy();
      this.depth=d.createTexture({size:[r.width,r.height],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
    }
    if(resolve)this.post.resize(r.width,r.height,this.depth);
    else if(this.post.targets)this.post.release();
    this.clock++;
    c.updateMatrixWorld();
    app.scene.updateMatrixWorld();
    const u=this.uniforms,vp=this.matrix.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(vp);
    if(app.q.taa && !photo){
      const jitter=[[.125,-.375],[-.125,.375],[.375,.125],[-.375,-.125]][this.clock%4];
      const m=vp.elements;
      for(let i=0;i<16;i+=4){
        m[i]+=2*jitter[0]/r.width*m[i+3];
        m[i+1]+=2*jitter[1]/r.height*m[i+3];
      }
    }
    const lamp=G.uLampT.value;
    if(G.uNight.value>.003 && this.lampVersion!==lamp.version){
      const {width,height,data}=lamp.image;
      d.queue.writeTexture({texture:this.lamps},data,{bytesPerRow:width*8},[width,height]);
      this.lampVersion=lamp.version;
    }
    G.uLampB.value.toArray(u,84);G.uLan.value.toArray(u,88);
    G.uHdRange.value.toArray(u,92);u[95]=G.uSpot.value;
    G.uHdS.value.toArray(u,96);u[99]=app.snowfall||0;
    for(let i=0;i<4;i++){
      G.uCarP.value[i].toArray(u,100+12*i);
      G.uCarD.value[i].toArray(u,104+12*i);
      G.uCarRange.value[i].toArray(u,108+12*i);
    }
    u.set([G.uWind.value,G.uFogD.value.y,G.uFogD.value.z,+(!!app.q.ao||!!app.q.bloom)],148);
    if(this.skyVersion!==this.scattering.version){
      const {data,width,height}=this.scattering.image;
      d.queue.writeTexture({texture:this.skyTable},data,{bytesPerRow:width*8},[width,height]);
      this.skyVersion=this.scattering.version;
    }
    G.uSunCol.value.toArray(u,156);u[159]=G.uClr.value;
    G.uFogB.value.toArray(u,160);u[163]=G.uTwi.value;
    G.uSeason.value.toArray(u,164);
    u[170]=shopLights(W,c.position,G.uNight.value,app.q.pixels?4:8,this.shopUniforms);
    u[168]=this.rooms.mask;u[169]=app.q.pixels?15:24;
    u.set(this.materials.ready,152);
    u[155]=1/(canvas.height*c.projectionMatrix.elements[5]*.5);
    u.set([+resolve,exp,app.final.uniforms.uHurt.value,app.final.uniforms.uWarm.value],80);
    u.set(vp.elements,0);mat4.inverse(vp.elements,u.subarray(16,32));
    c.position.toArray(u,32);u[35]=G.uNight.value;
    G.uSunDir.value.toArray(u,36);u[39]=G.uTime.value;
    G.uFogA.value.toArray(u,40);u[43]=G.uFogD.value.x;
    u.set([W.x0,W.z0,W.x1-W.x0,W.z1-W.z0,W.g,app.final.uniforms.uFade.value,G.uRain.value,(app.q.near||70)*.86,
      G.uWet.value,G.uSnow.value,G.uCloud.value,G.uSeason.value.y],44);
    G.uHdP.value.toArray(u,56);G.uHdD.value.toArray(u,60);
    // Keep the transform and the stored depth in sync. Reuse both on
    // intervening frames, and refresh immediately after a cut or large turn.
    const refresh=G.uSunDir.value.y>0 && (++this.shadowAge>=(app.q.pixels?3:2) ||
      this.lastEye.distanceToSquared(c.position)>1.44 ||
      1-Math.abs(this.lastFacing.dot(c.quaternion))>.001 ||
      this.lastLight.distanceToSquared(G.uSunDir.value)>.000036);
    if(refresh){
      const focus=c.getWorldDirection(this.focus).multiplyScalar(12).add(c.position);
      this.sun.position.copy(focus).addScaledVector(G.uSunDir.value,130);
      this.sun.lookAt(focus);this.sun.updateMatrixWorld();
      mat4.multiply(this.sun.projectionMatrix.elements,this.sun.matrixWorldInverse.elements,this.shadowMatrix);
      snapShadow(this.shadowMatrix,this.shadow.width);
      this.lightFrustum.setFromProjectionMatrix(this.lightVP.fromArray(this.shadowMatrix));
      this.lastEye.copy(c.position);this.lastFacing.copy(c.quaternion);
      this.lastLight.copy(G.uSunDir.value);this.shadowAge=0;
    }
    u.set(this.shadowMatrix,64);
    d.queue.writeBuffer(this.scene,0,u);
    const list=this.collect(app.scene,c,refresh);
    const encoder=d.createCommandEncoder();
    let draws=0,shadowTriangles=0;
    if(refresh){
    const shadows=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
      view:this.shadow.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'
    }});
    let depthPipeline;shadows.setBindGroup(0,this.group);
    for(const {shadow,mesh,map,leaf,size,start,casters:count,offset} of list){
      if(!shadow)continue;
      const pipeline=leaf?this.leafShadow:mesh.rig?this.skinShadow:this.shadowPipeline;
      if(depthPipeline!==pipeline){shadows.setPipeline(pipeline);depthPipeline=pipeline;}
      if(leaf)shadows.setBindGroup(1,map);
      if(mesh.rig)shadows.setVertexBuffer(1,mesh.rig);
      shadows.setVertexBuffer(0,mesh.v);
      if(mesh.i){
        shadows.setIndexBuffer(mesh.i,mesh.type);
        if(mesh.cells){
          const stats=drawFacade(shadows,mesh.cells,this.lightFrustum,offset);
          draws+=stats.calls;shadowTriangles+=stats.tri;continue;
        }
        shadows.drawIndexed(size,count,start,0,offset);
      }else shadows.draw(size,count,start,offset);
      draws++;shadowTriangles+=size*count/3;
    }
    shadows.end();
    }
    const pass=encoder.beginRenderPass({
      colorAttachments:[{view:resolve?this.post.src:this.ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],
      depthStencilAttachment:{view:this.depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:resolve?'store':'discard'}
    });
    pass.setBindGroup(0,this.group);pass.setBindGroup(1,this.blank);pass.setBindGroup(2,this.lighting);
    let skyDrawn=false;
    const drawSky=()=>{pass.setPipeline(program.sky);pass.draw(3);skyDrawn=true;};
    let last,material,triangles=0,calls=0;
    for(const {mesh,map,size,start,count,offset,alpha} of list){
      if(!count)continue;
      calls++;
      if(alpha&&!skyDrawn)drawSky();
      const pipeline=mesh.rig?(alpha?program.skinAlpha:program.skinned):(alpha?program.alpha:program.solid);
      if(mesh.rig)pass.setVertexBuffer(1,mesh.rig);
      if(last!==pipeline){last=pipeline;pass.setPipeline(pipeline);}
      if(material!==map){material=map;pass.setBindGroup(1,map);}
      pass.setVertexBuffer(0,mesh.v);
      if(mesh.i){
        pass.setIndexBuffer(mesh.i,mesh.type);
        if(mesh.cells){
          const stats=drawFacade(pass,mesh.cells,this.frustum,offset);
          calls+=stats.calls-1;triangles+=stats.tri;continue;
        }
        pass.drawIndexed(size,count,start,0,offset);
      }else pass.draw(size,count,start,offset);
      triangles+=size*count/3;
    }
    if(!skyDrawn)drawSky();
    const drops=Math.floor(Math.max(G.uRain.value,app.snowfall||0)*(app.q.pixels?3500:7400));
    if(drops>0){
      pass.setPipeline(program.rain);pass.draw(6,drops);
      draws++;triangles+=drops*2;
    }
    pass.end();
    if(resolve){
      this.post.finish(encoder,exp,photo);
      draws+=app.q.bloom?2:1;
      triangles+=app.q.bloom?2:1;
    }
    d.queue.submit([encoder.finish()]);
    this.inFlight++;
    const finished=()=>{this.inFlight--;};
    d.queue.onSubmittedWorkDone().then(finished,finished);
    this.stats={upload:this.transfer+16*this.grassCount,shadow:refresh,calls:calls+1+draws,triangles:triangles+shadowTriangles};
    Object.assign(this.info.render,this.stats);
    this.info.memory.geometries=this.cache.size;
    this.info.memory.textures=this.textures.size;
    if(!canvas.isConnected){
      r.after(canvas);r.classList.add('gpu-source');
    }
    if(this.clock%90===0)this.sweep();
  }
}
