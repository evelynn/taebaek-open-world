// Stable prefixes let weather fade without regenerating or uploading particle buffers.
import { lightInAir,sprayVertex,sprayFragment } from './optics.js';
import { THREE, G, clamp, rng } from './core.js';

export function weatherBudget(q) {
  if (q.pixels) return {drops:4608, leaves:208, stacks:12, cloud:22};
  if (!q.bloom) return {drops:6656, leaves:288, stacks:16, cloud:26};
  if (!q.ao) return {drops:10240, leaves:460, stacks:22, cloud:34};
  return {drops:16384, leaves:672, stacks:26, cloud:44};
}

const vertex = `
${lightInAir}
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
  // Interleave a fine, close layer and the broad weather field. Seeds
  // stay in world coordinates when intensity changes or the camera pans.
  float fine=1.-step(.28,fract(o.w*37.));
  float width=uExtent*mix(1.,.62,fine);
  vec3 span=vec3(width,22.,width);
  float gust=sin(uTime*1.27+o.z*1.3);
  vec3 velocity=vec3(1.3+.54*o.x,-(13.+7.*size),.38+.4*o.z);
  if(uFlake>.5) velocity=vec3(.54+.46*o.z,-(.83+1.24*size),.32);
  vec3 p=span*o.xyz+velocity*uTime;
  p.xz+=vec2(.54,.23)*drift;
  if(uFlake>.5) p.xz+=vec2(sin(uTime*1.56+o.w*41.),cos(uTime*1.3+o.x*33.))*.38;
  else {
    // Use the derivative of displacement for the shutter direction.
    p.xz+=vec2(.76,.28)*gust*uWind;
    velocity.xz+=vec2(.76,.28)*1.27*cos(uTime*1.27+o.z*1.3)*uWind;
    velocity.xz+=vec2(.54,.23)*.62*cos(uTime*.62+o.y*6.283)*uWind;
  }
  vec3 rel=mod(p-cameraPosition+.5*span,span)-.5*span;
  vec3 eye=mat3(viewMatrix)*rel;
  float dist2=dot(rel,rel);
  float range=.50*width;
  // Discard back-facing and wrapped particles before any light-map reads.
  if(eye.z>-.45 || dist2>range*range) { gl_Position=vec4(2.,2.,2.,1.); return; }
  float edge=1.-smoothstep(.68,1.,max(abs(rel.y)/11.,dist2/(range*range)));
  float rank=(float(gl_InstanceID)+.5)/uLimit;
  opacity=edge*smoothstep(.55,2.,-eye.z)*smoothstep(0.,.046,uAmt-rank+.046*uAmt);
  opacity*=mix(1.,.62,fine);
  uvDrop=position.xy;
  if(uFlake>.5) {
    float scale=(.031+.061*size)*(.90+.1*cos(uTime*3.+o.w*53.));
    float roll=uTime*(.6+o.x)+o.y*47.;
    float c=cos(roll),s=sin(roll);
    uvDrop=mat2(c,s,-s,c)*uvDrop;
    eye.xy+=position.xy*scale*mix(1.,.61,fine);
  } else {
    // Project the wind and the fall vector together, as a finite shutter interval.
    vec2 axis=(mat3(viewMatrix)*velocity).xy;
    float speed=length(axis);
    vec2 along=speed>.001 ? axis/speed : vec2(0.,-1.);
    eye.xy+=along*position.y*max(.027,speed*(.012+.010*size)*mix(1.,.52,fine))
          + vec2(along.y,-along.x)*position.x*(.009+.008*size)*mix(1.,.82,fine);
    opacity*=(.31+.19*size)*(.74+.26*smoothstep(1.,4.,-eye.z));
  }
  lamp=vec3(0.);
  if(uNight>.02) {
    vec3 world=cameraPosition+rel;
    vec4 t=texture2D(uLampT,(world.xz-uLampB.xy)*uLampB.zw);
    float w=t.r+t.g;
    if(w>.002) lamp=(vec3(1.,.74,.44)*t.r+vec3(.83,.94,1.)*t.g)
                    *.12*uNight*(1.-smoothstep(-1.5,.6,world.y-t.a/w));
  }
  if(uHdP.w>.001) lamp+=vec3(1.,.85,.64)*min(2.,inBeam(rel+(cameraPosition-uHdP.xyz))*3.4);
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
  if(uFlake>.5) {
    float r=dot(uvDrop,uvDrop);
    vec2 u=abs(uvDrop);
    float ray=min(u.x,abs(dot(u,vec2(.5,-.8660254))));
    float near=1.-smoothstep(.035,.14,fwidth(uvDrop.x));
    shape=(1.-smoothstep(.006,.23,r))*(1.-.66*near*smoothstep(.01,.065,ray));
  }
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
    this.geometry.instanceCount=this.visible ? Math.ceil(amount*Math.min(limit,this.geometry.attributes.o.count)) : 0;
    if(!this.visible) return;
    u.uLimit.value=limit;
    // Shrink the volume on small devices to keep near-field density consistent.
    u.uExtent.value=Math.min(46,30*Math.sqrt(limit/4608));
    u.uAmt.value=amount;
    u.uFlake.value=+(w.snowfall>w.rain);
    const f=G.uFogA.value;
    u.uC.value.setRGB(f.r*1.72+.03,f.g*1.72+.031,f.b*1.68+.034);
  }
}

// World-anchored rain crowns. One instanced submission, seven ballistic
// droplets and a horizontal ripple per active patch. Refresh only cells entering the local grid.
const dropsPerHit=8, grid=21;
export class RainImpacts extends THREE.Mesh {
  constructor() {
    const g=new THREE.InstancedBufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
    g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('hit',new THREE.InstancedBufferAttribute(new Float32Array(grid*grid*4),4,false,dropsPerHit)
      .setUsage(THREE.DynamicDrawUsage));
    g.instanceCount=0;
    super(g,new THREE.ShaderMaterial({
      uniforms:{...G,reach:{value:8}},transparent:true,depthWrite:false,
      vertexShader:`
        ${sprayVertex}
        attribute vec4 hit;
        uniform float uTime,uRain,reach;
        varying float alpha,ring;
        varying vec2 local;
        void main(){
          float id=mod(float(gl_InstanceID),8.);
          ring=step(6.5,id);
          float cycle=uTime*(1.32+hit.w*.72)+hit.w*31.;
          float t=fract(cycle)*3.2;
          vec3 rel=hit.xyz-cameraPosition;
          float dist=length(rel);
          float seed=fract(hit.w*17.+floor(cycle)*.618);
          float life=.65+.31*fract(id*.76+seed);
          if(t>=mix(life,1.65,ring) || dist>reach || seed>uRain) {
            gl_Position=vec4(2.,2.,2.,1.); return;
          }
          rel.xz+=vec2(.25,-.22)*(seed-.5);
          local=position.xy;
          lightDrop(rel);
          if(ring>.5) {
            rel.xz+=vec2(position.x,-position.y)*(.042+.263*t);
            rel.y+=.012;
            alpha=(1.-t/1.65)*(1.-smoothstep(reach*.56,reach,dist))*.48;
            gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*rel,1.);
            return;
          }
          float theta=id*2.4+seed*6.283;
          vec2 dir=vec2(cos(theta),sin(theta));
          rel.xz+=dir*(.012+t*(.07+.125*seed));
          rel.y+=.014+t*(life-t)*(.18+.22*seed);
          vec3 eye=mat3(viewMatrix)*rel;
          eye.xy+=position.xy*vec2(.014,.026)*(.84+.62*seed);
          alpha=smoothstep(0.,.11,t)*(1.-t/life)*(1.-smoothstep(reach*.52,reach,dist))*.84;
          gl_Position=projectionMatrix*vec4(eye,1.);
        }`,
      fragmentShader:`
        ${sprayFragment}
        uniform vec3 uFogA;
        uniform float uNight;
        varying float alpha,ring;
        varying vec2 local;
        void main(){
          vec4 drop=waterBead(local*2.,uFogA*1.48+vec3(.25,.28,.31)*(1.-.72*uNight),alpha,ring);
          float a=drop.a;
          if(ring>.5){
            float r=length(local);
            float line=max(.024,fwidth(r)*.72);
            a=alpha*(1.-smoothstep(.0,line,abs(r-.40))+.43*(1.-smoothstep(0.,line,abs(r-.26))))*min(1.,.06/line);
          }
          if(a<.012) discard;
          gl_FragColor=vec4(drop.rgb,a);
        }`
    }));
    this.frustumCulled=false;
    this.renderOrder=949;
    this.visible=false;
    this.cache=new Float64Array(grid*grid*2).fill(NaN);
  }

  update(p,w,limit,ground) {
    if(w.rain<=.08 || w.snowfall>w.rain || Math.abs(p.y-ground(p.x,p.z))>10) {
      this.visible=false;
      this.geometry.instanceCount=0;
      this.radius=0;
      return;
    }
    const radius=limit<=4608?5:limit<=6656?6:limit<=10240?8:10, step=.94;
    const x0=Math.floor(p.x/step), z0=Math.floor(p.z/step);
    if(this.radius===radius && this.x0===x0 && this.z0===z0)return;
    this.radius=radius; this.x0=x0; this.z0=z0;
    this.material.uniforms.reach.value=step*radius;
    const hit=this.geometry.attributes.hit;
    let count=0;
    for(let i=x0-radius;i<=x0+radius;i++) for(let j=z0-radius;j<=z0+radius;j++) {
      const addr=2*(((i%grid+grid)%grid)*grid+(j%grid+grid)%grid);
      const key=i*65536+j;
      const seed=(Math.imul((Math.imul(i,73856093)^Math.imul(j,19349663)),1597334677)>>>0)/4294967296;
      const x=(i+.1+.8*seed)*step, z=(j+.1+.8*((seed*61)%1))*step;
      if(this.cache[addr]!==key) {
        this.cache[addr]=key;
        this.cache[addr+1]=ground(x,z);
      }
      const y=this.cache[addr+1];
      if(Number.isFinite(y)) hit.setXYZW(count++,x,y,z,seed);
    }
    hit.needsUpdate=true;
    this.geometry.instanceCount=count*dropsPerHit;
    this.visible=count>0;
  }
}
