// Each repeated attribute describes a rear contact patch. The GPU scatters
// a fan of ballistic droplets and a softer trail from that patch in one pass.
import { THREE as T,G,clamp } from './core.js';

const tracks=32, particles=48;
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
        attribute vec4 hub,axis;
        uniform float uTime;
        varying vec2 uvSpray;
        varying float strength;
        void main(){
          float i=mod(float(gl_InstanceID),48.);
          float seed=fract(i*.61803399+hub.w);
          float p=fract(seed*17.93), q=fract(seed*7.76);
          float mist=step(39.,i);
          float t=fract(uTime*(2.3+1.9*q)+seed);
          float age=t*(.19+.17*p+.16*mist);
          vec3 pos=hub.xyz;
          vec2 lateral=vec2(axis.y,-axis.x)*axis.z;
          pos.xz+=lateral*(.13*(q-.5)+age*(.26+1.17*p))-axis.xy*(.14+age*(1.2+axis.w*6.)*(.72+q));
          pos.y+=.035+age*(1.5+q*.88-4.9*age+mist*.51);
          vec4 eye=viewMatrix*vec4(pos,1.);
          float size=mix(.019+.019*p,.26+t*.49,mist);
          eye.xy+=position.xy*vec2(size,size*(1.55-mist*.77));
          strength=(1.-t)*(1.-smoothstep(14.,33.,-eye.z))*smoothstep(.6,1.5,-eye.z)*axis.w*mix(.76,.115,mist);
          uvSpray=position.xy;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform vec3 uFogA;
        uniform float uNight,uSnow;
        varying vec2 uvSpray;
        varying float strength;
        void main(){
          float a=strength*(1.-smoothstep(.0,.245,dot(uvSpray,uvSpray)));
          if(a<.005) discard;
          gl_FragColor=vec4(uFogA*1.19+vec3(.21,.23,.24)*(1.-.83*uNight)*(1.+uSnow),a);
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
