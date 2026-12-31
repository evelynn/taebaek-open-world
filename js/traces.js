import {THREE, G, clamp} from './core.js';
import {groundAt} from './world.js';

// One reusable batch for the player's tread. No textures, one upload per plant.
export class Footprints {
  constructor(scene) {
    const cap=48, geo=new THREE.BufferGeometry(), idx=[],uv=[];
    for(let i=0;i<cap;i++) {
      const j=i*4;
      idx.push(j,j+2,j+1,j+1,j+2,j+3);
      uv.push(-1,0,1,0,-1,1,1,1);
    }
    geo.setIndex(idx);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    for(const [name,n] of [['position',3],['stamp',3]]) {
      geo.setAttribute(name,new THREE.BufferAttribute(new Float32Array(cap*4*n),n).setUsage(THREE.DynamicDrawUsage));
    }
    const material=new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, polygonOffset:true,
      polygonOffsetFactor:-2,polygonOffsetUnits:-3,
      uniforms:{clock:{value:0},snow:G.uSnow,wet:G.uWet},
      vertexShader:`
        attribute vec3 stamp;
        varying vec2 sole;
        varying vec3 data;
        void main(){
          sole=uv; data=stamp;
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 sole;
        varying vec3 data;
        uniform float clock,snow,wet;
        void main(){
          float t=sole.y;
          float ice=data.y;
          float age=(clock-data.x)/mix(4.,19.,ice);
          if(age>=1.) discard;
          float x=sole.x-.10*sin(t*5.);
          float heel=length(vec2(x/.69,(t-.18)/.17));
          float toe=length(vec2(x/.84,(t-.68)/.305));
          float ink=1.-smoothstep(.78,1.,min(heel,toe));
          float tread=smoothstep(.18,.52,abs(sin(38.*t+abs(x)*1.8)));
          float coverage=mix(wet,snow,ice)*data.z*(1.-smoothstep(.32,1.,age));
          gl_FragColor=vec4(mix(vec3(.009,.016,.023),vec3(.086,.135,.21),ice),
                            ink*coverage*(.61+.39*tread));
        }`
    });
    this.mesh=new THREE.Mesh(geo,material);
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=16;
    this.mesh.visible=false;
    this.count=this.time=this.until=0;
    this.cap=cap;
    scene.add(this.mesh);
  }
  plant(f,side,k,rd) {
    if(!f || !Number.isFinite(f.x+f.z+f.y+f.yaw)) return;
    const snow=G.uSnow.value>.26 && rd>-.15;
    if(!snow && G.uWet.value<.42) return;
    const s=Math.sin(f.yaw),c=Math.cos(f.yaw);
    const slope=Math.tan(f.sl||0), bank=Math.tan(f.bank||0);
    const h=groundAt(f.x,f.z,f.y+.12);
    if(Math.abs(h-f.y)>.075 || Math.abs(slope)>.62) return;
    const g=this.mesh.geometry, {position,stamp,uv}=g.attributes;
    const base=4*(this.count++%this.cap);
    for(let i=0;i<4;i++) {
      const u=(i%2?1:-1)*.082*k, v=(i<2?-.105:.205)*k;
      position.setXYZ(base+i,f.x+c*u+s*v,h+.018+v*slope+u*bank,f.z-s*u+c*v);
      uv.setX(base+i,side*(i%2?1:-1));
      stamp.setXYZ(base+i,this.time,snow?1:0,snow?.55*clamp(rd+.7):.37);
    }
    position.needsUpdate=stamp.needsUpdate=uv.needsUpdate=true;
    g.setDrawRange(0,6*Math.min(this.cap,this.count));
    this.mesh.visible=true;
    this.until=Math.max(this.until,this.time+(snow?19:4));
  }
  tick(dt) {
    this.time+=dt;
    this.mesh.material.uniforms.clock.value=this.time;
    if(this.time>=this.until) this.mesh.visible=false;
  }
}
