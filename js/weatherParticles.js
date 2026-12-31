// Stable prefixes let weather fade without regenerating or uploading particle buffers.
import { THREE, G, clamp, rng } from './core.js';

export function weatherBudget(q) {
  if (q.pixels) return {drops:3200, leaves:144, stacks:12, cloud:22};
  if (!q.bloom) return {drops:4200, leaves:192, stacks:16, cloud:26};
  if (!q.ao) return {drops:5400, leaves:300, stacks:22, cloud:34};
  return {drops:7000, leaves:420, stacks:26, cloud:44};
}

const vertex = `
attribute vec4 o;
uniform float uTime,uAmt,uFlake,uNight,uWind,uExtent,uLimit;
uniform vec4 uLampB;
uniform sampler2D uLampT;
varying vec2 uvDrop;
varying float opacity;
varying vec3 lamp;
void main() {
  float size=o.w;
  float drift=sin(uTime*.62+o.y*6.283)*uWind;
  vec3 span=vec3(uExtent,22.,uExtent);
  vec3 velocity=vec3(1.3+.54*o.x,-(13.+7.*size),.38+.4*o.z);
  if(uFlake>.5) velocity=vec3(.54+.46*o.z,-(.83+1.24*size),.32);
  vec3 p=span*o.xyz+velocity*uTime;
  p.xz+=vec2(.54,.23)*drift;
  if(uFlake>.5) p.xz+=vec2(sin(uTime*1.56+o.w*41.),cos(uTime*1.3+o.x*33.))*.38;
  vec3 rel=mod(p-cameraPosition+.5*span,span)-.5*span;
  vec3 eye=mat3(viewMatrix)*rel;
  float dist2=dot(rel,rel);
  float range=.50*uExtent;
  // Discard back-facing and wrapped particles before any light-map reads.
  if(eye.z>-.45 || dist2>range*range) { gl_Position=vec4(2.,2.,2.,1.); return; }
  float edge=1.-smoothstep(.68,1.,max(abs(rel.y)/11.,dist2/(range*range)));
  float rank=(float(gl_InstanceID)+.5)/uLimit;
  opacity=edge*smoothstep(.55,2.,-eye.z)*smoothstep(0.,.046,uAmt-rank+.046*uAmt);
  uvDrop=position.xy;
  if(uFlake>.5) {
    float scale=(.031+.061*size)*(.90+.1*cos(uTime*3.+o.w*53.));
    eye.xy+=position.xy*scale;
  } else {
    // Project the wind and the fall vector together, as a finite shutter interval.
    vec2 axis=(mat3(viewMatrix)*velocity).xy;
    float speed=length(axis);
    vec2 along=speed>.001 ? axis/speed : vec2(0.,-1.);
    eye.xy+=along*position.y*max(.027,speed*(.019+.012*size))
          + vec2(along.y,-along.x)*position.x*(.009+.008*size);
    opacity*=.28+.17*size;
  }
  lamp=vec3(0.);
  if(uNight>.02) {
    vec3 world=cameraPosition+rel;
    vec4 t=texture2D(uLampT,(world.xz-uLampB.xy)*uLampB.zw);
    float w=t.r+t.g;
    if(w>.002) lamp=(vec3(1.,.74,.44)*t.r+vec3(.83,.94,1.)*t.g)
                    *.12*uNight*(1.-smoothstep(-1.5,.6,world.y-t.a/w));
  }
  gl_Position=projectionMatrix*vec4(eye,1.);
}`;
const fragment = `
varying vec2 uvDrop;
varying float opacity;
varying vec3 lamp;
uniform float uFlake;
uniform vec3 uC;
void main() {
  float shape;
  if(uFlake>.5) shape=1.-smoothstep(.012,.25,dot(uvDrop,uvDrop));
  else shape=(1.-smoothstep(.03,.5,abs(uvDrop.x)))*smoothstep(-.5,.27,uvDrop.y)
             *(1.-smoothstep(.32,.5,uvDrop.y));
  float alpha=shape*opacity;
  if(alpha<.008) discard;
  gl_FragColor=vec4(uC+lamp,alpha);
}`;

export class Precipitation extends THREE.Mesh {
  constructor() {
    const g=new THREE.InstancedBufferGeometry();
    const capacity=weatherBudget({bloom:true,ao:true}).drops;
    const random=rng(3017);
    g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
    g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('o',new THREE.InstancedBufferAttribute(Float32Array.from({length:capacity*4},()=>random()),4));
    g.instanceCount=0;
    const uniforms={...G,uAmt:{value:0},uFlake:{value:0},uC:{value:new THREE.Color()},
      uExtent:{value:44},uLimit:{value:capacity}};
    super(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms,vertexShader:vertex,fragmentShader:fragment}));
    this.frustumCulled=false;
    this.renderOrder=950;
    this.visible=false;
  }
  update(w,limit) {
    const u=this.material.uniforms, amount=clamp(Math.max(w.rain,w.snowfall));
    this.visible=amount>.02;
    this.geometry.instanceCount=this.visible ? Math.ceil(amount*limit) : 0;
    if(!this.visible) return;
    u.uLimit.value=limit;
    // Shrink the volume on small devices to keep near-field density consistent.
    u.uExtent.value=44*Math.sqrt(limit/7000);
    u.uAmt.value=amount;
    u.uFlake.value=+(w.snowfall>w.rain);
    const f=G.uFogA.value;
    u.uC.value.setRGB(f.r*1.72+.03,f.g*1.72+.031,f.b*1.68+.034);
  }
}
