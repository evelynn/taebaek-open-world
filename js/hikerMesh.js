// Three calibrated views in one 1536 x 3072 atlas. Store the mapping in
// bind space. Moving the camera or bending a joint never moves a seam.
import {THREE as T, std, clamp} from './core.js';

export const mix=T.MathUtils.lerp;
export const bell=(x,w)=>Math.exp(-x*x/(w*w));
export const samples=(n)=>Array.from({length:n+1},(_,i)=>i/n);
export const curve=(rows,n=3)=>rows.flatMap((r,i)=>{
  if(i===rows.length-1)return [r];
  const a=rows[Math.max(0,i-1)],b=rows[i+1],c=rows[Math.min(rows.length-1,i+2)];
  return samples(n).slice(0,n).map(t=>r.map((v,j)=>
    mix(v,b[j],t*t*(3-2*t))+.5*t*(1-t)*((1-t)*(b[j]-a[j])-t*(c[j]-v))));
});
let atlas;
export function portraits() {
  if(!atlas){
    atlas=new T.TextureLoader().load(new URL('../data/hikers.webp',import.meta.url).href);
    atlas.colorSpace=T.SRGBColorSpace;
    atlas.anisotropy=4;
  }
  return atlas;
}

// The extra channels carry the rear and profile UVs, and a continuous
// normalized blend across the silhouette. No screen-space projection.
export function projectMaterial(s) {
  const vary='varying vec4 vTailUV; varying vec3 vViewMix;\n';
  s.vertexShader='attribute vec4 tailUV; attribute vec3 viewMix;\n'+vary+s.vertexShader.replace(
    '#include <uv_vertex>','#include <uv_vertex>\n vTailUV=tailUV; vViewMix=viewMix;');
  s.fragmentShader=vary+s.fragmentShader.replace('#include <map_fragment>',`
    vec3 fabric=texture2D(map,vMapUv).rgb;
    vec3 lateral=texture2D(map,vTailUV.xy).rgb;
    vec3 reverseView=texture2D(map,vTailUV.zw).rgb;
    float sideWeight=vViewMix.x;
    float backWeight=vViewMix.y;
    vec3 dye=fabric*(1.-sideWeight-backWeight)+lateral*sideWeight+reverseView*backWeight;
    diffuseColor.rgb*=dye;
  `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(vViewMix.z+.05*(.5-dye.g),.34,.98);
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // Height gradients from the actual weave, limited to close shots.
    vec3 dxH=dFdx(-vViewPosition), dyH=dFdy(-vViewPosition);
    vec3 rxH=cross(dyH,normal), ryH=cross(normal,dxH);
    float detH=dot(dxH,rxH);
    float grainH=dot(dye,vec3(.23,.65,.12));
    float reliefH=.0013*smoothstep(.53,.8,vViewMix.z)*(1.-smoothstep(1.8,6.,vViewPosition.z));
    vec3 slopeH=(dFdx(grainH)*rxH+dFdy(grainH)*ryH)*sign(detH)/max(abs(detH),1e-9);
    normal=normalize(normal-clamp(slopeH*reliefH,vec3(-.16),vec3(.16)));
  `);
}

export function surface(body,face=false) {
  const bones=Object.fromEntries(body.bones.map(([key],i)=>[key,i]));
  const xyz=[],rgb=[],uv=[],tail=[],weights=[],joints=[],indices=[],material=[],dyes=[];
  // A section runs clockwise from +Z, with its last edge welded to its first.
  function rings(rows,n,sample){
    const start=xyz.length/3;
    rows.forEach((row,j)=>{
      for(let i=0;i<n;i++){
        const a=i*Math.PI*2/n;
        const [x,y,z,key,f,side,back,sw,bw,dye=0,shade=1,rough=.8,key2=key,w=0]=
          sample(row,Math.sin(a),Math.cos(a),a,j,xyz.length/3);
        xyz.push(x,y,z);
        if(dye) dyes.push(rgb.length/3,dye,shade);
        rgb.push(shade,shade,shade);
        uv.push(f[0]/1536,1-f[1]/3072);
        tail.push(side[0]/1536,1-(side[1]+1024)/3072,back[0]/1536,1-(back[1]+2048)/3072);
        material.push(sw,bw,rough);
        joints.push(bones[key],bones[key2],0,0);
        weights.push(1-w,w,0,0);
        if(j){
          const p=start+(j-1)*n+i,q=start+(j-1)*n+(i+1)%n;
          indices.push(p,p+n,q,q,p+n,q+n);
        }
      }
    });
  }
  function finish(){
    const g=new T.BufferGeometry();
    for(const [key,arr,size] of [['position',xyz,3],['color',rgb,3],['uv',uv,2],['tailUV',tail,4],['viewMix',material,3],['skinWeight',weights,4]])
      g.setAttribute(key,new T.Float32BufferAttribute(arr,size));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    g.attributes.color.setUsage(T.DynamicDrawUsage);
    if(face) g.attributes.position.setUsage(T.DynamicDrawUsage);
    g.setIndex(indices);
    g.computeVertexNormals();
    const mat=std({map:portraits(),vertexColors:true,roughness:.8},
      {key:'hikerMultiView',patch:projectMaterial,snow:false});
    const m=new T.SkinnedMesh(g,mat);
    m.receiveShadow=m.castShadow=true;
    m.frustumCulled=false;
    body.o.add(m);
    m.bind(body.sk,new T.Matrix4());
    m.userData.dyes=Float32Array.from(dyes);
    return m;
  }
  return {rings,finish};
}

export function view(c,side=.98,threshold=.6) {
  const s=side*clamp((threshold-Math.abs(c))/.37);
  return [s,(1-s)*clamp(.5-c*2)];
}
