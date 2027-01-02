// WebGPU world pass. The simulation still uses Three's [-w,+w] projection.
// Convert clip depth once in the vertex stage, leaving gameplay cameras alone.
export const shader=`
struct Beam { origin:vec4f, dir:vec4f, reach:vec4f }
struct ShopLamp { centre:vec4f, facing:vec4f }
struct Scene {
  vp:mat4x4f, inverse:mat4x4f, eye:vec4f, sun:vec4f, haze:vec4f,
  land:vec4f, grid:vec4f, climate:vec4f, lamp:vec4f, beam:vec4f, shadow:mat4x4f, effects:vec4f, town:vec4f, lantern:vec4f,
  reach:vec4f, axle:vec4f, cars:array<Beam,4>, air:vec4f, surface:vec4f, sunlight:vec4f, horizon:vec4f, season:vec4f, shops:vec4f, windows:array<ShopLamp,8>
}
@group(0) @binding(11) var tenants:texture_2d<u32>;
@group(0) @binding(12) var rooms:texture_2d_array<f32>;
@group(0) @binding(13) var<storage,read> tufts:array<vec4f>;
struct Item {
  model:mat4x4f, tint:vec4f, params:vec4f
}
@group(0) @binding(0) var<uniform> world:Scene;
@group(0) @binding(1) var<storage,read> items:array<Item>;
@group(0) @binding(2) var heights:texture_2d<f32>;
@group(0) @binding(3) var linearSampler:sampler;
@group(0) @binding(4) var atlas:texture_2d<f32>;
@group(0) @binding(5) var coverMap:texture_2d<f32>;
struct Tree { pos:vec4f, shape:vec4f }
@group(0) @binding(6) var<storage,read> forest:array<Tree>;
@group(0) @binding(7) var lamps:texture_2d<f32>;
@group(0) @binding(8) var relief:texture_2d_array<f32>;
@group(0) @binding(9) var reliefSampler:sampler;
@group(0) @binding(10) var skyTable:texture_2d<f32>;
@group(2) @binding(0) var shade:texture_depth_2d;
@group(2) @binding(1) var compare:sampler_comparison;
@group(1) @binding(0) var image:texture_2d<f32>;

struct Pixel {
  @builtin(position) clip:vec4f,
  @location(0) pos:vec3f,
  @location(1) normal:vec3f,
  @location(2) tint:vec4f,
  @location(3) uv:vec2f,
  @location(4) detail:vec4f,
  @location(5) @interpolate(flat) params:vec4f,
  @location(6) projection:vec2f
}
fn height(ij:vec2i)->f32{
  return textureLoad(heights,clamp(ij,vec2i(0),vec2i(textureDimensions(heights))-1),0).x;
}
fn skinMatrix(id:u32,indices:vec4u,weights:vec4f)->mat4x4f{
  let base=u32(items[id].params.w);
  let w=weights/max(.001,dot(weights,vec4f(1.)));
  return items[base+indices.x].model*w.x+items[base+indices.y].model*w.y+
         items[base+indices.z].model*w.z+items[base+indices.w].model*w.w;
}
@vertex fn skinDepth(@location(0) p:vec3f,@location(5) joints:vec4u,@location(6) w:vec4f,
 @builtin(instance_index) id:u32)->@builtin(position) vec4f{
  let q=world.shadow*(skinMatrix(id,joints,w)*vec4f(p,1.));
  return vec4f(q.xy,(q.z+q.w)*.5,q.w);
}
@vertex fn skinVertex(@location(0) p:vec3f,@location(1) n:vec4f,@location(2) color:vec4f,
 @location(3) uv:vec2f,@location(5) joints:vec4u,@location(6) w:vec4f,
 @location(7) back:vec4f,@location(8) projection:vec2f,@builtin(instance_index) id:u32)->Pixel{
  let m=skinMatrix(id,joints,w);
  var o:Pixel;
  o.pos=(m*vec4f(p,1.)).xyz;
  o.normal=normalize((m*vec4f(n.xyz,0.)).xyz);
  o.uv=uv;o.detail=back;o.projection=projection;
  o.tint=items[id].tint*color;
  o.params=vec4f(11.,items[id].params.y,.045,0.);
  let q=world.vp*vec4f(o.pos,1.);
  o.clip=vec4f(q.xy,(q.z+q.w)*.5,q.w);
  return o;
}
// Species indices match the tree generator. The same palette is used before
// and after the transition from full branches to a distant crown.
fn canopyTint(sp:i32,seed:f32)->vec3f{
  let season=world.season;
  let evergreen=mix(vec3f(.025,.072,.036),vec3f(.074,.142,.047),seed);
  if(sp==1 || sp==4){return evergreen*select(.84,1.12,sp==1);}
  var spring=mix(vec3f(.135,.259,.048),vec3f(.245,.396,.086),seed);
  if(sp==3){spring=mix(vec3f(.75,.39,.47),vec3f(.92,.71,.73),seed);}
  let summer=mix(vec3f(.034,.096,.017),vec3f(.094,.177,.049),seed);
  var autumn=mix(vec3f(.29,.054,.012),vec3f(.56,.283,.035),seed);
  if(sp==0){autumn=mix(vec3f(.29,.115,.019),vec3f(.49,.254,.054),seed);}
  if(sp==3){autumn=mix(vec3f(.43,.19,.014),vec3f(.69,.42,.043),seed);}
  return spring*season.x+summer*season.y+autumn*season.z+vec3f(.17,.127,.094)*season.w;
}
fn windAt(p:vec3f,root:vec3f,phase:f32)->vec3f{
  let h=max(0.,p.y-root.y);
  let t=world.sun.w;
  let gust=t*1.1+dot(root.xz,vec2f(.13,.17));
  let flutter=sin(3.7*t+phase*39.+gust)*min(1.,h*1.4);
  return p+world.air.x*(vec3f(sin(gust)*1.35,0.,cos(gust*.89))*h*h*.00068+
    vec3f(.045,.022,-.031)*flutter);
}
struct LeafSample {
  @builtin(position) clip:vec4f,
  @location(0) uv:vec2f,
  @location(1) @interpolate(flat) threshold:f32
}
@vertex fn leafDepth(@location(0) p:vec3f,@location(3) uv:vec2f,
 @location(4) detail:vec4f,@builtin(instance_index) id:u32)->LeafSample{
  let item=items[id];
  let pos=windAt((item.model*vec4f(p,1.)).xyz,item.model[3].xyz,detail.x);
  let q=world.shadow*vec4f(pos,1.);
  return LeafSample(vec4f(q.xy,(q.z+q.w)*.5,q.w),uv,item.params.y);
}
@fragment fn cutLeaf(o:LeafSample){
  if(textureSampleLevel(image,linearSampler,o.uv,0.).a<o.threshold){discard;}
}
@vertex fn depth(@location(0) point:vec3f,@builtin(instance_index) id:u32)->@builtin(position) vec4f{
  let p=items[id].model*vec4f(point,1.);
  let q=world.shadow*p;
  return vec4f(q.xy,(q.z+q.w)*.5,q.w);
}
@vertex fn vertex(@location(0) point:vec3f,@location(1) normal:vec4f,
 @location(2) color:vec4f,@location(3) uv:vec2f,@location(4) detail:vec4f,
 @builtin(instance_index) id:u32)->Pixel{
  var o:Pixel;
  if(id>=8388608u){
    let g=tufts[id-8388608u];
    let seed=fract(g.w);
    let axis=vec2f(cos(seed*6.283),sin(seed*6.283));
    let loft=uv.x*uv.x;
    let wind=sin(world.sun.w*2.1+dot(g.xz,vec2f(.6,.4)))+.31*sin(world.sun.w*4.+g.x*1.3);
    let rot=vec2f(dot(point.xz,axis),dot(point.xz,vec2f(-axis.y,axis.x)));
    let fade=1.-smoothstep(world.shops.y*.69,world.shops.y,distance(g.xyz,world.eye.xyz));
    let size=(.65+.75*fract(seed*7.3))*select(1.,.57,g.w>1.)*fade*(1.-.9*world.climate.y);
    let offset=rot+loft*world.air.x*wind*vec2f(.077,.048);
    let p=g.xyz+size*vec3f(offset.x,point.y,offset.y);
    let spring=vec3f(.131,.185,.055);
    let dry=vec3f(.269,.212,.092);
    let albedo=spring*world.season.x+vec3f(.073,.121,.036)*world.season.y+
        dry*world.season.z+vec3f(.31,.24,.131)*world.season.w;
    o.pos=p;o.normal=normalize(vec3f(axis.x*.34,1.,axis.y*.34));
    o.uv=uv;o.tint=vec4f(albedo*(.36+.82*uv.x)*(.68+.68*fract(seed*13.7)),1.);
    o.params=vec4f(14.,0.,0.,0.);
    let clip=world.vp*vec4f(p,1.);
    o.clip=vec4f(clip.xy,(clip.z+clip.w)*.5,clip.w);
    return o;
  }
  if(id>=65536u){
    let t=forest[id-65536u];
    let center=t.pos.xyz;
    let dir=normalize(world.eye.xz-center.xz+vec2f(.0001));
    let right=vec3f(dir.y,0.,-dir.x);
    var p=center+right*(point.x*t.pos.w*t.shape.y)+vec3f(0.,point.y*t.pos.w,0.);
    if(distance(center,world.eye.xyz)<world.grid.w){p=center;}
    o.pos=p;
    o.normal=normalize(vec3f(dir.x,.45,dir.y)+right*point.x*1.5);
    let species=i32(t.shape.x*.5);
    let seed=fract(t.shape.z);
    o.tint=vec4f(canopyTint(species,seed),1.);
    o.uv=vec2f(point.x+.5,point.y);
    o.detail=vec4f(t.shape.x,t.shape.w+2.*world.season.w,t.pos.w,seed);
    o.params=vec4f(10.,0.,0.,0.);
    let q=world.vp*vec4f(p,1.);
    o.clip=vec4f(q.xy,(q.z+q.w)*.5,q.w);
    return o;
  }
  let item=items[id];
  let model=item.model;
  let axes=mat3x3f(model[0].xyz,model[1].xyz,model[2].xyz);
  var p=(model*vec4f(point,1)).xyz;
  let scale=max(vec3f(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])),vec3f(1e-9));
  var n=axes*(normal.xyz/scale);
  if(item.params.x==1.){
    let ij=clamp(vec2i(model[3].xy+point.xz),vec2i(0),vec2i(textureDimensions(heights))-1);
    let xz=world.land.xy+vec2f(ij)*world.grid.x;
    p=vec3f(xz.x,height(ij)-point.y*model[3].z,xz.y);
    n=vec3f(height(ij-vec2i(1,0))-height(ij+vec2i(1,0)),2.*world.grid.x,
            height(ij-vec2i(0,1))-height(ij+vec2i(0,1)));
  }
  if(item.params.x==7.){
    p=windAt(p,model[3].xyz,detail.x);
    let seed=fract(dot(model[3].xz,vec2f(.1721,.3783)));
    o.projection=vec2f(seed,detail.x);
    o.tint=vec4f(canopyTint(i32(item.params.w),seed),1.);
  }
  if(item.params.x==8.){
    let t=world.sun.w;
    p.y+=.028*sin(dot(p.xz,vec2f(1.36,.72))+t*1.7)+.014*sin(dot(p.xz,vec2f(-.82,2.21))-t*1.35);
  }
  o.pos=p;o.normal=normalize(n+vec3f(0,1e-7,0));
  if(item.params.x!=7.){o.tint=color*item.tint;}
  o.uv=uv;o.detail=detail;o.params=item.params;
  if(item.params.x==3. && u32(detail.x)%64u==2u){
    let bits=u32(detail.w);
    o.projection=vec2f(floor(detail.x/64.)-1.,f32(bits>>16u)*.01);
    o.detail.x=2.;
    o.detail.w=f32(bits&127u);
    o.detail.y=detail.y/max(1.,f32((bits>>8u)&255u));
    o.params.w=detail.y;
    if((bits&128u)!=0u){o.detail.y=-o.detail.y;}
  }
  if(item.params.x==13.){o.projection.x=length(model[1].xyz);}
  let q=world.vp*vec4f(p,1.);
  o.clip=vec4f(q.xy,(q.z+q.w)*.5,q.w);
  return o;
}

fn noise(p:vec2f)->f32{
  let a=fract(vec3f(p.xyx)*vec3f(.1031,.11369,.13787));
  let b=a+dot(a,a.yzx+19.19);
  return fract((b.x+b.y)*b.z);
}
fn clouds(p:vec2f)->f32{
  let f=fract(p);let u=f*f*(3.-2.*f);let i=floor(p);
  return mix(mix(noise(i),noise(i+vec2f(1,0)),u.x),mix(noise(i+vec2f(0,1)),noise(i+1.),u.x),u.y);
}
// Sample the very same altitude/azimuth scattering integral used by Sky.
fn atmosphereColor(ray:vec3f)->vec3f{
  let dim=vec2f(textureDimensions(skyTable));
  let uv=vec2f(atan2(ray.z,ray.x+.000001)/6.2831853+.5/dim.x,
    (sqrt(clamp(ray.y,0.,1.))*(dim.y-1.)+.5)/dim.y);
  return textureSampleLevel(skyTable,linearSampler,uv,0.).rgb+
    world.eye.w*vec3f(.012,.009,.007)*exp(-max(ray.y,0.)*4.);
}
fn sky(ray:vec3f)->vec3f{
  let daylight=1.-world.eye.w;
  var c=atmosphereColor(ray);
  let ca=clamp(dot(ray,world.sun.xyz),0.,1.);
  c+=world.sunlight.rgb*(.14*pow(ca,74.)+1.1*pow(ca,880.)+31.*smoothstep(.99995,.99999,ca));
  let uv=ray.xz/(max(.02,ray.y)+.11)+vec2f(world.sun.w*.012,0);
  let f=.6*clouds(uv)+.27*clouds(uv*2.1)+.13*clouds(uv*5.2);
  let cover=smoothstep(.47,.74,f+world.climate.z*.31)*smoothstep(.005,.22,ray.y);
  let cloudTint=vec3f(.015,.019,.026)+daylight*vec3f(.92,.94,.98)*(1.-.74*world.climate.z);
  let stars=step(.9986,noise(floor(ray.xz*750.)))*smoothstep(.12,.72,ray.y)*world.eye.w;
  let bank=clouds(uv*1.7-vec2f(world.sun.w*.021,0.));
  let rim=4.*cover*(1.-cover)*pow(ca,6.);
  let under=cloudTint*(.38+.54*bank+.23*ray.y);
  let layer=under+world.sunlight.rgb*(.45*rim+.32*smoothstep(.48,.74,bank));
  return mix(c+vec3f(stars),layer,cover);
}
fn streetReflection(p:vec3f,r:vec3f,rough:f32)->vec3f{
  let dir=r.xz/max(.01,length(r.xz));
  let near=(p.xz+dir*18.-world.land.xy)/world.land.zw;
  let built=textureSampleLevel(coverMap,linearSampler,near,0.).a;
  let roof=.04+.32*built;
  let haze=.028+rough*.24;
  let skyMix=smoothstep(roof-haze,roof+haze,r.y);
  let ground=vec3f(.064,.057,.049)*(.13+.87*(1.-world.eye.w));
  let street=mix(ground,world.haze.rgb*.28,smoothstep(-.29,.0,r.y));
  let above=atmosphereColor(r);
  return mix(street,above,skyMix);
}
fn glint(nh:f32,rough:f32)->f32{
  let a=max(.021,rough*rough);
  let d=1.+nh*nh*(a*a-1.);
  return min(12.,.0625*a*a/max(d*d,.000001));
}
fn roomReady(layer:u32)->bool{
  return (u32(world.shops.x)&(1u<<(layer/16u)))!=0u;
}
fn roomSample(layer:i32,p:vec2f)->vec4f{
  return textureSampleLevel(rooms,linearSampler,vec2f(p.x/6.+.5,clamp(p.y/3.2,.01,.99)),layer,0.);
}
// Intersect the window ray with two independent depth fields. Stop at the
// tenant's side wall so a neighbouring unit cannot leak into this pane.
fn shopInterior(p:vec2f,ray:vec2f,halfWidth:f32,code:u32)->vec3f{
  let layer=i32(code&127u)-1;
  let wallDist=(vec2f(halfWidth,1.6)-sign(ray)*(p-vec2f(0.,1.6)))/max(vec2f(.001),abs(ray));
  let limit=min(3.9,min(wallDist.x,wallDist.y));
  let h=p+ray*limit;
  var col=vec3f(.22,.16,.107);
  if(limit>=3.89){
    let back=roomSample(layer,h);
    let fill=roomSample(layer,vec2f(h.x,2.54));
    col=mix(fill.rgb*fill.rgb*.69,back.rgb*back.rgb*1.24,smoothstep(.83,.977,back.a));
  }else if(wallDist.y<wallDist.x){
    let tile=abs(fract(vec2f(h.x,limit)/vec2f(1.75,1.3))-.5);
    let panel=1.-smoothstep(.08,.115,max(tile.x*.35,tile.y));
    col=select(vec3f(.13,.104,.087),vec3f(.28,.236,.185)+panel*vec3f(2.5,2.1,1.55),ray.y>0.);
  }else{
    let side=roomSample(layer,vec2f(sign(ray.x)*(limit*1.32-3.),h.y));
    col=mix(col,side.rgb*side.rgb,.78)*(.53+.12*h.y);
  }
  let close=(code&128u)!=0u && roomReady(u32(layer+1));
  // Use stable display and furniture planes instead of marching from the
  // pavement through a thin chair leg. The depth channel separates cutouts
  // from their backdrop without stretching them to fill gaps between hits.
  let furniture=1.94;
  if(limit>=furniture){
    let q=p+ray*furniture;
    let object=roomSample(layer,q);
    let mask=1.-smoothstep(.887,.961,object.a);
    col=mix(col,object.rgb*object.rgb*1.45,mask);
  }else if(ray.y<0.){
    let tile=abs(fract(vec2f(h.x,limit)/.52)-.5);
    col*=.76+.19*smoothstep(.01,.055,.5-max(tile.x,tile.y));
    col*=.64+.36*smoothstep(0.,.32,abs(limit-furniture));
  }
  if(close && limit>.48){
    let front=roomSample(layer+1,p+ray*.48);
    let mask=1.-smoothstep(.86,.97,front.a);
    col=mix(col,front.rgb*front.rgb*1.74,mask);
  }
  let sideShade=smoothstep(.0,.3,halfWidth-abs(p.x));
  return col*(.66+.34*sideShade)*(.86+.14*smoothstep(.14,.63,p.y));
}
fn grade(rgb:vec3f)->vec3f{
  if(world.effects.x>.5){return max(rgb,vec3f(0.));}
  let x=max(rgb*world.effects.y*(vec3f(1.)+vec3f(.049,.004,-.064)*world.effects.w),vec3f(0.));
  return pow(clamp(x*(1.46*x+.21)/(x*(1.49*x+.81)+.14),vec3f(0),vec3f(1)),vec3f(.45455))*(1.-world.grid.y);
}
struct Background{@builtin(position) clip:vec4f,@location(0) ray:vec3f}
@vertex fn background(@builtin(vertex_index) id:u32)->Background{
  let a=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  var o:Background;
  o.clip=vec4f(a[id],1.,1.);
  let p=world.inverse*vec4f(a[id],.5,1.);
  o.ray=p.xyz/p.w-world.eye.xyz;
  return o;
}
@fragment fn atmosphere(o:Background)->@location(0) vec4f{
  return vec4f(grade(sky(normalize(o.ray))),1.);
}

fn beamAt(p:vec3f,origin:vec4f,dir:vec3f,reach:vec3f,torch:bool)->f32{
  let d=p-origin.xyz;
  let f=dot(d,dir);
  if(f<.01 || f>46. || origin.w<=0.){return 0.;}
  let side=dot(d.xz,vec2f(dir.z,-dir.x))/max(.1,f);
  let end=mix(reach.y,select(reach.z,reach.x,side<0.),smoothstep(0.,.25,abs(side)));
  let mask=(1.-smoothstep(end,end+1.2,f))*(1.-smoothstep(32.,46.,f));
  let r=dot(d,d);
  let ct=f*inverseSqrt(max(.0001,r));
  var shape=smoothstep(.86,.987,ct);
  if(torch){
    shape=mix(shape,2.8*smoothstep(.974,.998,ct),world.reach.w);
  }else{
    let pair=(abs(side*f)-.64)/(.36+f);
    let y=(d.y-dir.y*f)/(.4+f);
    shape=max(0.,1.-pair*pair*6.)*(1.-smoothstep(.015,.12,y))*smoothstep(-.5,-.11,y);
  }
  return origin.w*mask*shape*3.4/(1.+r*.009);
}
fn shopBounce(p:vec3f,n:vec3f)->vec3f{
  var sum=vec3f(0.);
  for(var i=0;i<i32(world.shops.z);i++){
    let lamp=world.windows[i];
    let r=p-lamp.centre.xyz;
    let outward=lamp.facing.xy;
    let depth=dot(outward,r.xz);
    if(depth<.02 || depth>6.5 || abs(r.y)>3.2){continue;}
    let tangent=vec2f(outward.y,-outward.x);
    let side=dot(r.xz,tangent);
    let edge=max(0.,abs(side)-lamp.centre.w);
    if(edge>3.6){continue;}
    let delta=-r+vec3f(tangent.x,0.,tangent.y)*clamp(side,-lamp.centre.w,lamp.centre.w);
    let cosine=max(.0,dot(n,normalize(delta)));
    let colour=mix(vec3f(1.,.48,.212),vec3f(.86,.907,1.),smoothstep(.59,1.,lamp.facing.z));
    let footprint=(1.-smoothstep(.0,3.6,edge))*(1.-smoothstep(2.2,6.5,depth));
    let falloff=smoothstep(.02,.58,depth)*(.09+.91*cosine)/(1.+dot(delta,delta)*.39);
    sum+=colour*lamp.facing.w*footprint*falloff;
  }
  return sum*world.eye.w*1.46;
}
fn nearbyLights(p:vec3f,n:vec3f)->vec3f{
  let night=world.eye.w;
  var lit=vec3f(0.);
  if(night>.003){
    let coord=(p.xz+n.xz*2.2-world.town.xy)*world.town.zw;
    if(all(coord>vec2f(0.)) && all(coord<vec2f(1.))){
      let t=textureSampleLevel(lamps,linearSampler,coord,0.);
      let dy=t.w/max(.0001,t.x+t.y)-p.y;
      let falloff=(1.-smoothstep(10.,18.,dy))*(.13+.87*smoothstep(-.6,1.6,dy));
      lit+=(vec3f(1.,.62,.33)*t.x+vec3f(.87,.934,1.)*t.y)*falloff*night*(.46+.54*max(n.y,0.));
    }
  }
  if(world.lantern.w>0.){
    let delta=world.lantern.xyz-p;
    let r=dot(delta,delta);
    let lambert=max(0.,dot(n,delta)*inverseSqrt(max(.0001,r)));
    let flicker=.975+.016*sin(world.sun.w*4.7)+.009*sin(world.sun.w*7.3);
    lit+=vec3f(1.,.55,.24)*world.lantern.w*flicker*(1.-smoothstep(32.,121.,r))*
         (4.35*lambert+.1)/(r+.82)*mix(.32,1.,night);
  }
  if(world.lamp.w>.001){
    lit+=vec3f(1.,.84,.62)*beamAt(p,world.lamp,world.beam.xyz,world.reach.xyz,length(world.axle.xyz)<.1);
  }
  if(night>.01){
    for(var i=0;i<4;i++){
      let car=world.cars[i];
      if(car.origin.w>.001){lit+=vec3f(1.,.87,.7)*beamAt(p,car.origin,car.dir.xyz,car.reach.xyz,false);}
    }
  }
  return lit;
}
@fragment fn surface(o:Pixel,@builtin(front_facing) front:bool)->@location(0) vec4f{
  let k=i32(o.params.x);
  let night=world.eye.w;
  let wet=world.climate.x;
  let sun=world.sun.xyz;
  let v=world.eye.xyz-o.pos;
  let dist=length(v);
  let view=v/max(.001,dist);
  var n=normalize(select(-o.normal,o.normal,front));
  let flatN=n;
  if(k==12 || k==13){
    let p=(o.uv-.5)*vec2f(2.,-2.);
    let q=abs(p);
    var a=o.projection.x*max(0.,1.-dot(p,p))*(1.-smoothstep(26.,40.,dist));
    if(k==12){
      let body=.7*(1.-smoothstep(.46,1.,max(q.x,q.y)*.55+length(q*q*q)*.45));
      let axle=min(abs(p.y-o.tint.y),abs(p.y-o.tint.z));
      let d=vec2f((q.x-o.tint.x)*6.6,axle*o.tint.w);
      let tyre=.85*(1.-smoothstep(.04,1.,dot(d,d)));
      a=(1.-(1.-body)*(1.-tyre))*(1.-smoothstep(90.,150.,dist));
    }
    return vec4f(grade(vec3f(.005,.006,.009)),a);
  }
  let t=world.sun.w;
  var foam=0.;
  if(k==8){
    let waves=o.pos.xz;
    let crest=cos(dot(waves,vec2f(1.36,.72))+t*1.7);
    let chop=cos(dot(waves,vec2f(-.82,2.21))-t*1.35);
    let ripple=clouds(waves*5.3+vec2f(t*.45,t*.12))-.5;
    n=normalize(vec3f(-.046*crest+.028*chop+ripple*.18,1.,-.04*chop-.036*crest+ripple*.12));
    foam=smoothstep(1.38,2.,crest+chop+ripple)*.67;
  }
  let footprint=max(.0003,dist*world.surface.w);
  var detail=vec4f(.5,.5,.5,1.);
  if((k==1 || k==6 || k==3) && dist<90.){
    let layer=select(select(2,1,k==6),0,k==3);
    let wall=k==3 && abs(n.y)<.45;
    let st=select(o.pos.xz,o.uv,wall);
    let scale=select(1.85,3.35,k==3);
    let projected=footprint/max(.22,abs(dot(n,view)));
    if(world.surface[layer]>.5){
      let lod=log2(projected*f32(textureDimensions(relief,0).x)/scale);
      detail=textureSampleLevel(relief,reliefSampler,st/scale,layer,lod);
      let grad=(detail.rg-.5)*select(.68,.38,wall)*(1.-smoothstep(30.,90.,dist));
      let slope=select(vec3f(grad.x,0.,grad.y),vec3f(-n.z*grad.x,grad.y,n.x*grad.x),wall);
      n=normalize(n+slope*(1.-.68*wet));
    }
  }
  let facing=clamp(dot(n,view),0.,1.);
  let reflection=reflect(-view,n);
  var reflectSky=mix(world.haze.xyz*.38,vec3f(.12,.25,.42)*(1.-night),max(reflection.y,0.));
  var tex=vec4f(1.);
  if(k!=4 && k!=1 && k!=2 && k!=6 && k!=10 && k!=14 && (k!=15 || o.detail.x>.5)){tex=textureSampleLevel(image,linearSampler,o.uv,0.);}
  let signType=round(o.detail.x);
  let printed=k==9 && signType>=1. && signType<=7.;
  let al=select(tex.a,1.,k==9 && !printed)*o.tint.a;
  if(printed && (signType==3. || signType==4.) && (tex.a<.48 || o.params.y==0.)){discard;}
  if(k==15 && al<.45){discard;}
  if(k!=4 && al<max(.012,o.params.y)){discard;}
  var base=o.tint.rgb*tex.rgb*tex.rgb;
  if(k==9){base=select(o.tint.rgb,tex.rgb*tex.rgb,printed && o.params.y>0.);}
  if(k==11 && dot(o.projection,vec2f(1.))>.0001){
    let side=textureSampleLevel(image,linearSampler,o.detail.xy,0.).rgb;
    let back=textureSampleLevel(image,linearSampler,o.detail.zw,0.).rgb;
    base=base*(1.-o.projection.x-o.projection.y)+o.tint.rgb*(side*side*o.projection.x+back*back*o.projection.y);
  }
  var spec=o.params.z;
  var coat=0.;
  var rough=.78;
  var emission=select(vec3f(o.params.w)*base,vec3f(0.),k==4 || k==3 || k==7);
  if(k==14){n=o.normal;}
  if(k==16){
    let ridges=clouds(vec2f(o.uv.x*18.,o.pos.y*.91));
    let fleck=noise(floor(vec2f(o.uv.x*142.,o.pos.y*9.)));
    base=o.tint.rgb*(.48+.89*tex.r)*(.66+.52*ridges+.19*fleck)*(1.-.34*wet);
    spec=.015+.05*wet;
  }
  if(k==15){
    base*=.89+.17*noise(floor(o.pos.xz*14.+o.pos.y*12.));
    emission=base*o.detail.y*8.*mix(.22,1.,night);
  }
  let light=1.-night;
  if(k==1){
    let uv=(o.pos.xz-world.land.xy)/world.land.zw;
    let road=textureSampleLevel(atlas,linearSampler,uv,0.);
    let variation=clouds(o.pos.xz*.085);
    let green=mix(vec3f(.061,.098,.028),vec3f(.139,.175,.064),variation);
    let straw=mix(vec3f(.099,.113,.041),vec3f(.248,.186,.084),variation);
    let ground=mix(green,straw,world.season.z+world.season.w);
    let cover=textureSampleLevel(coverMap,linearSampler,uv,0.);
    let asphalt=max(road.r,max(cover.b,smoothstep(.31,.78,cover.a)*.86));
    base=mix(ground,vec3f(.062,.066,.074),asphalt);
    base=mix(base,vec3f(.24,.17,.105),road.g);
    base=mix(base,vec3f(.039,.122,.149),road.b);
    let patina=smoothstep(.22,.72,variation);
    let film=wet*smoothstep(.18,.69,detail.b*.48+variation*.52);
    base*=(.48+1.04*detail.b)*(.52+.48*detail.a)*(.88+.22*patina)*(1.-.41*asphalt*film);
    if(dist<60. && asphalt>.35){
      let chip=textureSampleLevel(relief,reliefSampler,o.pos.zx*.137,2,1.5);
      let aggregate=mix(1.,.68+.64*chip.b,world.surface.z);
      base*=mix(1.,aggregate*1.21,asphalt*(1.-smoothstep(25.,60.,dist)));
    }
    spec+=road.r*(.025+film*.22);
    if(wet>.1 && dist<36.){
      let drop=fract(o.pos.xz*1.9)-.5;
      let age=fract(t*1.44+noise(floor(o.pos.xz*1.9)));
      let ring=1.-smoothstep(.012,.042,abs(length(drop)-.4*age));
      base+=vec3f(ring*(1.-age)*world.grid.z*.054);
    }
    spec+=road.r*wet*.36+road.b*.57;
  }else if(k==2){
    base=mix(vec3f(.045,.092,.05),vec3f(.24,.14,.068),clouds(o.pos.xz*.013));
  }else if(k==3 && abs(n.y)<.35 && o.detail.x<7. && o.uv.y>0.){
    let style=round(o.detail.x);
    let floors=max(1.,round(o.detail.w));
    let scale=clamp(o.detail.z/(.6+3.3*floors),.6,3.);
    let pitch=select(max(.5,o.detail.z/floors),3.3*scale,style==2.);
    let row=i32(round(o.projection.x));
    let shop=style==2. && row>=0 && o.uv.y<3.9*scale;
    let first=select(0.,.6*scale,style==2. && o.uv.y>=3.9*scale);
    let floorY=fract((o.uv.y-first)/pitch);
    var span=max(.25,o.detail.y/max(1.,floor(o.detail.y/select(3.1,4.1,style==3.)+.15)));
    var x=abs(fract(o.uv.x/span)-.5);
    var d=max(x-.31,abs(floorY-.53)-.24);
    var shopCode=0u;
    var centre=0.;
    var shopWidth=0.;
    var closed=false;
    var bar=false;
    if(style==2.){
      span=max(.25,abs(o.detail.y));
      x=abs(fract(o.uv.x/span)-.5);
      let ribbon=o.detail.y<0.;
      let fy=floorY*3.3;
      d=max(x-o.projection.y/span,max(select(.9,.42,ribbon)-fy,fy-select(2.55,3.12,ribbon))/3.3);
      if(o.uv.y>=o.detail.z){d=1.;}
      if(shop){
        // Each tenant can span multiple panes.
        let count=max(1.,f32(textureLoad(tenants,vec2i(32,row),0).r));
        span=max(.2,o.params.w/count);
        let bay=clamp(i32(floor(o.uv.x/span)),0,31);
        let unit=textureLoad(tenants,vec2i(bay,row),0);
        let off=select(0.,f32(unit.b%128u),unit.a>1u);
        let dx=(fract(o.uv.x/span)-.5)*span;
        let edge=min(select(9.,span*.5+dx,off<.5),select(9.,span*.5-dx,off+1.5>f32(unit.a)));
        shopCode=unit.r;
        shopWidth=max(.35,span*f32(max(unit.a,1u))*.5-.095);
        centre=dx+(off+.5)*span-shopWidth-.095;
        let top=min(2.77,3.9*scale-.78);
        d=max(.095-edge,max(.07-o.uv.y,o.uv.y-top))/3.;
        closed=f32(unit.g)<255.*max(.12,night*.34);
        let door=unit.a==1u || unit.b>=128u;
        let shift=select(0.,(f32(unit.b)/254.-.5)*(span-1.5),unit.a==1u);
        let jamb=abs(dx-shift);
        bar=(door && abs(jamb-.47)<.032 && o.uv.y<2.14) || abs(o.uv.y-2.12)<.031 ||
            abs(dx)>span*.5-.028 || (!door && span>2.4 && abs(dx)<.023);
        x=.5;
      }
    }
    if(closed && d<0.){
      let rib=sin(o.uv.y*76.6)*(1.-smoothstep(.015,.05,footprint));
      base=vec3f(.235,.25,.265)*(.8+.18*rib+.15*smoothstep(.05,.32,-d));
      spec=.11;
    }else if(d<.023){
      let lip=smoothstep(.0,.008,abs(d-.013));
      base=mix(vec3f(.18,.19,.19),vec3f(.037,.039,.042),lip);
      spec=.18;
      if(d<0. && x>.008 && !bar){
        base=vec3f(.015,.024,.031);
        spec=.47;
        let room=noise(floor(vec2f(o.uv.x/span,o.uv.y/pitch))+floor(o.pos.xz*.025));
        let ray=vec2f(dot(view,vec3f(-n.z,0.,n.x)),view.y)/max(.26,facing);
        let roomUV=fract(vec2f(o.uv.x/span,floorY)-ray*.24);
        let wall=step(.09,min(roomUV.x,1.-roomUV.x));
        let slats=smoothstep(.39,.52,fract(roomUV.y*26.));
        let blind=select(1.,mix(.38,.89,slats),roomUV.y>.52+.43*room && footprint<.038);
        let jamb=smoothstep(.0,.08,min(roomUV.x,1.-roomUV.x));
        let shelf=select(.18,1.,roomUV.y>.19 || roomUV.x<.22);
        let interior=(.31+.69*wall)*shelf*blind*(.42+.58*jamb);
        base+=vec3f(.056,.039,.031)*interior*(1.-facing*.5);
        if(shop && shopCode>0u && dist<55. && roomReady((shopCode&127u)-1u)){
          let headOn=clamp(dot(flatN,view),0.,1.);
          let dir=vec2f(dot(view,vec3f(-flatN.z,0.,flatN.x)),-view.y)/max(.54,headOn);
          let colour=shopInterior(vec2f(centre,o.uv.y),dir,shopWidth,shopCode);
          let fade=(1.-smoothstep(29.,55.,dist))*smoothstep(.015,.41,headOn);
          let occlusion=.52+.48*smoothstep(.0,.043,-d);
          emission+=colour*mix(.49,1.19,night)*fade*occlusion;
          base*=1.-.75*fade;
          spec=.34+.26*(1.-headOn);
        }else if(room<.35){emission+=vec3f(.7,.39,.14)*night*interior;}
      }
    }else{
      let p=o.uv;
      let fade=1.-smoothstep(.018,.074,footprint);
      let soot=1.-smoothstep(.08,.94,p.y);
      let sill=1.-smoothstep(.001,.089,abs(floorY-.22));
      let streak=clouds(vec2f(p.x*6.,p.y*.68));
      base*=(.59+.82*detail.b)*(.58+.42*detail.a)*(1.-.3*soot-.13*sill*(.65+streak));
      if(style==1. || style==4.){
        var grid=p/vec2f(.228,.076);
        grid.x+=fract(floor(grid.y)*.5);
        let margin=(.5-abs(fract(grid)-.5))*vec2f(.228,.076);
        let grout=1.-smoothstep(.001,.005+footprint*.21,min(margin.x,margin.y));
        let brick=base*(.81+.35*noise(floor(grid)));
        base=mix(base,mix(brick,vec3f(.18,.166,.15),grout*.78),fade);
      }else{
        let line=abs(fract(p.x/1.32+.5)-.5);
        base*=1.-.25*(1.-smoothstep(.001,.006+footprint*.2,line))*fade;
      }
      spec=.019+.075*wet*streak;
    }
  }else if(k==3 && o.detail.x>24.5 && o.detail.x<26.5){
    let wall=vec2f(dot(o.pos,vec3f(n.z,0.,-n.x)),o.pos.y);
    if(o.detail.x<25.5){
      // Surveyed glass: recess shade, a view-dependent skyline and venetian blinds.
      let seed=o.detail.y;
      let uv=vec2f(wall.x*.48,wall.y*.32+.14);
      let room=fract(uv-vec2f(dot(view,vec3f(n.z,0.,-n.x)),view.y)*.17/max(.27,facing));
      let blind=step(.58,seed)*smoothstep(.38,.46,room.y);
      let slats=sin(wall.y*72.)*(1.-smoothstep(.018,.05,footprint));
      let glow=step(.79,seed)*night;
      base=base*(.37+.24*room.y)+vec3f(.095,.081,.067)*blind*(.82+.18*slats);
      base*=.7+.3*smoothstep(.01,.14,room.y);
      emission+=vec3f(.51,.28,.13)*glow*(.52+.48*room.y);
      spec=.59;rough=.16;
    }else{
      let tile=max(o.detail.yz,vec2f(.04));
      let uv=wall/tile;
      let edge=(.5-abs(fract(uv)-.5))*tile;
      let line=1.-smoothstep(.003,.014+footprint*.22,min(edge.x,edge.y));
      base*=(.925+.15*noise(floor(uv)))*(1.-.49*line*(1.-smoothstep(.03,.15,footprint)));
      spec=.075+.15*wet;
    }
  }else if(k==3){
    let seam=abs(fract(o.uv.x*2.9)-.5);
    base*=.65+.7*detail.b;
    if(o.detail.x>=21. && dist<80.){
      base*=.76+.24*smoothstep(.012,.085,seam);
      spec=.12+.21*wet;
    }
  }else if(k==4 || k==5){
    let id=i32(round(o.detail.x));
    let lamp=floor(o.params.w);
    let part=o.detail.zw;
    spec=.04;
    if(id==0){
      // The coloured base lobe is wider than the dielectric varnish lobe.
      let sill=1.-smoothstep(.14,.61,part.x);
      let dust=sill*(.45+.55*clouds(part*vec2f(3.7,1.5)));
      base=mix(base*vec3f(.79,.89,.98),vec3f(.084,.068,.055),dust*.26);
      base*=.72+.28*smoothstep(.08,.66,part.x);
      rough=.32+dust*.31-.11*wet;
      spec=.16;coat=.96-.45*dust;
    }else if(id==1){
      let pane=part.y;
      let seat=1.-smoothstep(.24,.35,abs(fract(pane*.86)-.5));
      let cabin=mix(vec3f(.01,.013,.021),vec3f(.079,.071,.064),seat*.68);
      let seal=1.-smoothstep(.82,1.02,part.x);
      base=cabin*(.56+.74*facing)*(1.-seal*.25);
      spec=.65;rough=.083;
      if(footprint<.012 && part.y<-.65){
        let wire=1.-smoothstep(.017,.073,abs(fract(part.x*24.)-.5));
        base+=vec3f(.024,.012,.006)*wire;
      }
    }else if(id==12){
      let index=o.params.y;
      let pos=clamp(o.uv,vec2f(.007),vec2f(.993));
      let uv=vec2f((index%4.+pos.x)*.25,1.-(floor(index*.25)+1.-pos.y)/32.);
      let plate=textureSampleLevel(image,linearSampler,uv,0.).rgb;
      base=plate*plate;rough=.4;
    }else if(id==2 || id==13 || id==14 || id==20 || id==24){
      base=select(vec3f(.012,.013,.016),vec3f(.0025),id==13);spec=.015;
    }else if(id==7 || id==8 || id==9 || id==17){
      let prism=.68+.32*smoothstep(.04,.24,abs(fract(part.x*62.)-.5));
      base=select(vec3f(.33,.003,.006),vec3f(.68,.164,.014),id==9)*prism;
      if(id==17){base=vec3f(.45,.48,.49);}
      if(id==7 || id==8){emission+=base*(lamp*.86+fract(o.params.w)*3.6+.06);}
      spec=.12;rough=.15;coat=.34;
    }else{
      base=select(vec3f(.36,.38,.4),vec3f(.051,.055,.064),id==10 || id==22);
      if(id==5 || id==6){emission+=vec3f(2.1,1.85,1.5)*lamp;}
      rough=select(.29,.16,id==3);spec=select(.31,.54,id==3);
    }
    base*=o.detail.y;
  }else if(k==6){
    let curb=o.detail.x>.5;
    let style=i32(o.detail.y+.01)%8;
    let tile=select(select(vec2f(.20,.10),vec2f(.3,.2),style>=2),vec2f(1.,.24),curb);
    var p=o.uv/tile;
    if(!curb && style!=2){p.x+=.5*fract(floor(p.y)*.5)*2.;}
    let joint=(.5-abs(fract(p)-.5))*tile;
    let edge=select(min(joint.x,joint.y),joint.x,curb);
    let proximity=1.-smoothstep(.016,.058,footprint);
    let bevel=smoothstep(.0008,.006+footprint*.4,edge);
    let stone=noise(floor(p));
    let red=style==1 || (style==2 && fract((floor(p.x)+abs(4.-floor(p.y)%8.))/7.)>.55);
    base=select(vec3f(.23,.218,.205),vec3f(.31,.148,.102),red && !curb);
    base*=1.+(stone-.5)*.31*proximity;
    if(!curb && o.detail.y>=7.5 && o.uv.y>.52 && o.uv.y<.82){
      let dotRadius=length(fract(o.uv*15.)-.5);
      base=vec3f(.61,.343,.045)*(.88+.16*smoothstep(.16,.25,dotRadius)*proximity);
    }
    base*=(.61+.78*detail.b)*(.54+.46*detail.a)*mix(.96,.45+.55*bevel,proximity)*(1.-.32*wet);
    spec=.025+wet*(.12+.23*detail.b);
  }else if(k==7){
    let crown=normalize(o.normal);
    let leafTone=fract(o.projection.y*7.3+o.projection.x);
    let canopyAO=.75+.29*crown.y;
    base=o.tint.rgb*(.39+1.07*tex.r)*canopyAO*(.76+.42*leafTone);
    base=mix(base,vec3f(dot(base,vec3f(.28,.59,.13))),.078);
    n=crown;
    spec=.016+.035*wet;
  }else if(k==10){
    if(textureDimensions(image).x>1u){
      let lod=clamp(log2(128.*footprint/max(.5,o.detail.z)),0.,4.);
      let margin=.004*exp2(ceil(lod));
      let uv=(round(o.detail.xy)+clamp(o.uv,vec2f(margin),vec2f(1.-margin)))/vec2f(10.,4.);
      let tree=textureSampleLevel(image,reliefSampler,uv,lod);
      if(tree.a<mix(.36,.17,lod*.25)){discard;}
      let shade=(.34+tree.r*1.35)*(.83+.28*tree.g)*(.53+.57*o.uv.y);
      base=mix(o.tint.rgb*shade,vec3f(.117,.077,.046)*(.44+tree.r),tree.b);
    }else{
      let shape=(o.uv-vec2f(.5,.62))*vec2f(2.24,2.7);
      if(length(shape)>.86+noise(floor(o.uv*37.))*.22){
        if(abs(o.uv.x-.5)>.023 || o.uv.y>.4){discard;}
        base=vec3f(.086,.043,.028);
      }
    }
  }else if(k==8){
    let grid=vec2i((o.pos.xz-world.land.xy)/world.grid.x);
    let level=max(.0,o.pos.y-height(grid));
    let deep=mix(vec3f(.078,.22,.184),vec3f(.014,.059,.087),smoothstep(0.,2.4,level));
    let edge=(1.-smoothstep(.0,.22,level))*smoothstep(.45,.74,clouds(o.pos.xz*3.-vec2f(t*.38,0.)));
    base=mix(deep,vec3f(.79,.87,.84),clamp(foam+edge,0.,1.));
    spec=.78;
  }
  let lambert=max(0.,dot(n,sun));
  let snow=world.climate.y*smoothstep(.54,.95,n.y);
  base=mix(base,vec3f(.78,.85,.89),snow);
  let step=1./f32(textureDimensions(shade).x);
  let texelWidth=2.*step/max(.001,length(vec3f(world.shadow[0].x,world.shadow[1].x,world.shadow[2].x)));
  let slope=sqrt(max(0.,1.-lambert*lambert));
  let sp=world.shadow*vec4f(o.pos+n*(.16+.59*slope)*texelWidth,1.);
  let coord=sp.xy*vec2f(.5,-.5)+.5;
  let depthRef=.5+.5*sp.z-texelWidth*(.21+.22*slope)/279.8;
  var visibility=1.;
  if(sun.y>0. && all(abs(sp.xyz)<vec3f(1.))){
    // Fixed, rotated taps keep thin branch edges stable while walking.
    visibility=textureSampleCompareLevel(shade,compare,coord,depthRef);
    if(world.air.w>.5 || dist<16.){
      var radius=step*(.78+.41*slope);
      if(world.air.w>.5){
        let size=vec2i(textureDimensions(shade));
        let stored=textureLoad(shade,clamp(vec2i(coord*vec2f(size)),vec2i(0),size-1),0);
        // Angular sun radius times blocker separation, in shadow texels.
        let gap=max(0.,depthRef-stored)*279.8;
        radius+=step*min(1.85,gap*.00466/texelWidth);
      }
      let a=radius*vec2f(.93,.36);
      let b=vec2f(-a.y,a.x);
      let ring=textureSampleCompareLevel(shade,compare,coord+a,depthRef)+
               textureSampleCompareLevel(shade,compare,coord-a,depthRef)+
               textureSampleCompareLevel(shade,compare,coord+b,depthRef)+
               textureSampleCompareLevel(shade,compare,coord-b,depthRef);
      visibility=.28*visibility+.18*ring;
    }
    visibility=mix(visibility,1.,smoothstep(.81,.995,max(abs(sp.x),abs(sp.y))));
  }
  // The sky and warm ground light reach opposite hemispheres.
  let skyLight=mix(vec3f(.62,.775,.993),vec3f(.89,.917,.951),world.climate.z);
  let bounce=mix(vec3f(.63,.475,.375),vec3f(.71,.758,.78),world.climate.y);
  let diffuse=mix(bounce,skyLight,clamp(.52+.54*n.y,0.,1.));
  let ambient=(.045+.375*light)*(.78+.22*n.y)*(.82+.18*visibility);
  let direct=world.sunlight.rgb*visibility;
  var c=base*(diffuse*ambient+1.22*direct*lambert)+emission;
  if(spec>.008 || coat>0.){
    if(k==3 && spec>.32){rough=.16;}
    if(k==1 || k==6){rough=mix(.81,.23,wet);}
    if(dist<100. && (k==4 || spec>.24)){reflectSky=streetReflection(o.pos,reflection,rough);}
    let rim=pow(1.-facing,5.);
    let nh=clamp(dot(n,normalize(view+sun)),0.,1.);
    let f=spec*(.22+.72*rim)*(1.-.55*rough);
    c+=reflectSky*f+direct*glint(nh,rough)*spec*lambert;
    if(coat>0.){
      let film=coat*(.055+.58*rim);
      c=mix(c,reflectSky,film)+direct*glint(nh,.155)*coat*.38;
    }
  }
  if(k==7 || k==14){
    let transmission=pow(max(0.,dot(-view,sun)),3.)*(.16+.84*visibility);
    c+=base*world.sunlight.rgb*transmission*vec3f(.54,.49,.31);
  }
  if(night>.003 || world.lamp.w>.001 || world.lantern.w>.001){
    var lampsAt=nearbyLights(o.pos,n);
    if(world.shops.z>.5 && dist<34. && k!=10 && k!=7){
      lampsAt+=shopBounce(o.pos,n)*(1.-smoothstep(22.,34.,dist));
    }
    c+=base*lampsAt;
    if(wet>.02 && n.y>.5){c+=lampsAt*wet*.076*pow(1.-facing,2.);}
  }
  if(k==8 && world.air.w>.5){c=mix(c,sky(reflect(-view,n)),.12+.71*pow(1.-facing,4.));}
  let falloff=exp(-max(.0,(o.pos.y+world.eye.y)*.5-world.air.z)*world.air.y);
  let fog=1.-exp(-max(.00018,world.haze.w)*dist*falloff);
  if(world.effects.x<.5 && world.effects.z>0.){c=mix(c,vec3f(.5,.016,.008),world.effects.z*.22);}
  let alpha=select(al,clamp(spec,0.,.96),world.effects.x>.5 && al>.998);
  let phase=pow(max(0.,dot(-view,sun)),4.);
  let mist=mix(world.haze.rgb,world.horizon.rgb,phase);
  return vec4f(grade(mix(c,mist,fog)),alpha);
}

// Camera-relative rain and snow with stable world-space cells and depth test.
struct Drop { @builtin(position) clip:vec4f, @location(0) local:vec2f }
@vertex fn drops(@builtin(vertex_index) id:u32,@builtin(instance_index) i:u32)->Drop{
  let corners=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1));
  let local=corners[id];
  let seed=vec2f(f32(i),91.);
  let rand=vec3f(noise(seed),noise(seed+1.3),noise(seed+7.9));
  let snow=world.axle.w>.01;
  let time=world.sun.w;
  let drift=select(.38,sin(rand.z*20.+time)*.7,snow);
  let delta=vec3f(drift,-select(9.8,1.36,snow),.32)*time;
  let span=vec3f(24.,16.,24.);
  let point=world.eye.xyz+(fract(rand+(delta-world.eye.xyz)/span)-.5)*span;
  let right=normalize(vec3f(world.vp[0].x,world.vp[1].x,world.vp[2].x));
  let offset=right*local.x*select(.008,.026,snow)+vec3f(-.08,1.,0.)*local.y*select(.165,.026,snow);
  let q=world.vp*vec4f(point+offset,1.);
  var out:Drop;
  out.clip=vec4f(q.xy,(q.z+q.w)*.5,q.w);out.local=local;
  return out;
}
@fragment fn flake(d:Drop)->@location(0) vec4f{
  let a=max(0.,1.-dot(d.local,d.local));
  return vec4f(.83,.89,.96,a*select(.44,.87,world.axle.w>.01)*(1.-world.grid.y));
}`;
