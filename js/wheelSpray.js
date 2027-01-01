// Each repeated attribute describes a rear contact patch. The GPU scatters
// a fan of ballistic droplets and a softer trail from that patch in one pass.
import { sprayVertex,sprayFragment } from './optics.js';
import { THREE as T,G,clamp } from './core.js';

const tracks=32, particles=112;
export class WheelSpray extends T.Mesh {
  constructor(){
    const g=new T.InstancedBufferGeometry();
    g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
    for(const key of ['hub','axis']){
      const data=new T.InstancedBufferAttribute(new Float32Array(tracks*4),4,false,particles);
      g.setAttribute(key,data.setUsage(T.DynamicDrawUsage));
    }
    super(g,new T.ShaderMaterial({
      uniforms:G,transparent:true,depthWrite:false,
      vertexShader:`
        ${sprayVertex}
        attribute vec4 hub,axis;
        uniform float uTime;
        varying vec2 uvSpray;
        varying float strength,veil;
        void main(){
          float i=mod(float(gl_InstanceID),${particles}.);
          float seed=fract(i*.61803399+hub.w);
          float p=fract(seed*17.93), q=fract(seed*7.76);
          float mist=step(${particles-14}.,i);
          float lift=fract((seed+.27)*(seed+.83)*49.3);
          float t=fract(uTime*(2.3+1.9*q)+seed);
          veil=mist;
          float upward=.86+lift*1.92+mist*.34;
          float age=t*min(.19+.17*p+.17*mist,upward/4.9);
          vec3 pos=hub.xyz;
          vec2 lateral=vec2(axis.y,-axis.x)*axis.z;
          pos.xz+=lateral*(.13*(q-.5)+age*(.05+1.92*p))-axis.xy*(.14+age*(1.2+axis.w*6.)*(.72+q));
          pos.y+=.035+age*(upward-4.9*age);
          lightDrop(pos-cameraPosition);
          vec4 eye=viewMatrix*vec4(pos,1.);
          float size=mix(.005+.013*p*p,.25+t*.59,mist);
          // Slant the spray along the projected ballistic velocity.
          vec3 vel=vec3(-axis.x*(1.2+axis.w*6.),upward-9.8*age,-axis.y*(1.2+axis.w*6.));
          vec2 tangent=(mat3(viewMatrix)*vel).xy;
          vec2 dir=tangent*inversesqrt(max(.0001,dot(tangent,tangent)));
          vec2 streak=dir*position.y*(size+.0016*length(tangent))+vec2(dir.y,-dir.x)*position.x*size;
          eye.xy+=mix(streak,position.xy*size*vec2(1.35,.65),mist);
          strength=(1.-t)*(1.-smoothstep(14.,33.,-eye.z))*smoothstep(.6,1.5,-eye.z)*axis.w*mix(.64,.065,mist);
          uvSpray=position.xy;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        ${sprayFragment}
        uniform vec3 uFogA;
        uniform float uNight,uSnow;
        varying vec2 uvSpray;
        varying float strength,veil;
        void main(){
          vec3 base=uFogA*1.19+vec3(.21,.23,.24)*(1.-.83*uNight)*(1.+uSnow);
          vec4 drop=waterBead(uvSpray*2.,base,strength,max(veil,uSnow));
          if(veil>.5){
            vec2 q=uvSpray*2.;
            float f=sin(q.x*11.+q.y*4.)*sin(q.y*14.-q.x*3.);
            drop.a*=.74+.26*f;
          }
          if(drop.a<.005) discard;
          gl_FragColor=drop;
        }`
    }));
    this.frustumCulled=false;
    this.renderOrder=948;
    this.visible=false;
    this.point=new T.Vector3();
    g.instanceCount=0;
  }
  update(list,cp,limit=tracks){
    const g=this.geometry,{hub,axis}=g.attributes;
    const moisture=Math.max(G.uWet.value,G.uSnow.value);
    let n=0;
    if(moisture>.28) for(const v of list){
      if(n+2>Math.min(tracks,limit))break;
      const speed=Math.abs(v.sp||v.fw||0);
      if(v.parked || speed<3 || !v.T?.wbz || v.y>v.gy+.15 ||
        (cp.x-v.x)**2+(cp.z-v.z)**2+(cp.y-v.y)**2>33*33) continue;
      const dir=v.fw<0?-1:1;
      const amount=clamp((speed-3)/12)*clamp((moisture-.28)/.58);
      for(const side of [-1,1]){
        const p=this.point.set(side*v.T.tr*.5,0,v.T.wbz[dir>0?1:0]).applyQuaternion(v.q).add(v.p);
        hub.setXYZW(n,p.x,p.y,p.z,v.id+side*.19);
        axis.setXYZW(n++,dir*Math.sin(v.yaw),dir*Math.cos(v.yaw),side*dir,amount);
      }
    }
    this.visible=n>0;
    g.instanceCount=n*particles;
    if(n)hub.needsUpdate=axis.needsUpdate=true;
  }
}
