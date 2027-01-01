// WebGPU world pass. The simulation still uses Three's [-w,+w] projection.
// Convert clip depth once in the vertex stage, leaving gameplay cameras alone.
export const shader=`
struct Scene {
  vp:mat4x4f, inverse:mat4x4f, eye:vec4f, sun:vec4f, haze:vec4f,
  land:vec4f, grid:vec4f, climate:vec4f, lamp:vec4f, beam:vec4f, shadow:mat4x4f
}
struct Item {
  model:mat4x4f, tint:vec4f, params:vec4f
}
@group(0) @binding(0) var<uniform> world:Scene;
@group(0) @binding(1) var<storage,read> items:array<Item>;
@group(0) @binding(2) var heights:texture_2d<f32>;
@group(0) @binding(3) var linearSampler:sampler;
@group(0) @binding(4) var atlas:texture_2d<f32>;
@group(0) @binding(5) var coverMap:texture_2d<f32>;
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
  @location(5) @interpolate(flat) params:vec4f
}
fn height(ij:vec2i)->f32{
  return textureLoad(heights,clamp(ij,vec2i(0),vec2i(textureDimensions(heights))-1),0).x;
}
@vertex fn depth(@location(0) point:vec3f,@builtin(instance_index) id:u32)->@builtin(position) vec4f{
  let p=items[id].model*vec4f(point,1.);
  let q=world.shadow*p;
  return vec4f(q.xy,(q.z+q.w)*.5,q.w);
}
@vertex fn vertex(@location(0) point:vec3f,@location(1) normal:vec4f,
 @location(2) color:vec4f,@location(3) uv:vec2f,@location(4) detail:vec4f,
 @builtin(instance_index) id:u32)->Pixel{
  let item=items[id];
  var o:Pixel;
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
  if(item.params.x==10.){
    let center=model[3].xyz;
    let dir=normalize(world.eye.xz-center.xz+vec2f(.0001));
    let right=vec3f(dir.y,0.,-dir.x);
    p=center+right*(point.x*model[0].x)+vec3f(0.,point.y*model[1].y,0.);
    if(distance(center,world.eye.xyz)<world.grid.w){p=center;}
    n=normalize(vec3f(dir.x,.45,dir.y)+right*point.x*1.5);
  }
  o.pos=p;o.normal=normalize(n+vec3f(0,1e-7,0));o.tint=color*item.tint;
  o.uv=uv;o.detail=detail;o.params=item.params;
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
fn sky(ray:vec3f)->vec3f{
  let daylight=1.-world.eye.w;
  let blue=vec3f(.084,.28,.57)*(1.-.8*world.climate.z);
  var c=mix(world.haze.xyz,blue*daylight+vec3f(.003,.006,.018),sqrt(clamp(ray.y,0.,1.)));
  let ca=max(0.,dot(ray,world.sun.xyz));
  c+=vec3f(1.,.84,.58)*daylight*(.48*pow(ca,25.)+6.*pow(ca,1100.));
  let uv=ray.xz/(max(.02,ray.y)+.11)+vec2f(world.sun.w*.012,0);
  let f=.6*clouds(uv)+.27*clouds(uv*2.1)+.13*clouds(uv*5.2);
  let cover=smoothstep(.48,.76,f+world.climate.z*.25)*smoothstep(.02,.22,ray.y);
  return mix(c,vec3f(.015,.019,.026)+daylight*vec3f(.92,.94,.98)*(1.-.74*world.climate.z),cover);
}
fn grade(rgb:vec3f)->vec3f{
  let x=max(rgb,vec3f(0.));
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

@fragment fn surface(o:Pixel,@builtin(front_facing) front:bool)->@location(0) vec4f{
  let k=i32(o.params.x);
  let night=world.eye.w;
  let wet=world.climate.x;
  let sun=world.sun.xyz;
  let v=world.eye.xyz-o.pos;
  let dist=length(v);
  let view=v/max(.001,dist);
  let n=select(-o.normal,o.normal,front);
  let facing=clamp(dot(n,view),0.,1.);
  let reflectSky=mix(world.haze.xyz,vec3f(.08,.19,.37)*(1.-night),max(reflect(-view,n).y,0.));
  let tex=textureSampleLevel(image,linearSampler,o.uv,0.);
  let signType=round(o.detail.x);
  let printed=k==9 && signType>=1. && signType<=7.;
  let al=select(tex.a,1.,k==9 && !printed)*o.tint.a;
  if(printed && (signType==3. || signType==4.) && (tex.a<.48 || o.params.y==0.)){discard;}
  if(al<max(.012,o.params.y)){discard;}
  var base=o.tint.rgb*tex.rgb*tex.rgb;
  if(k==9){base=select(o.tint.rgb,tex.rgb*tex.rgb,printed && o.params.y>0.);}
  var spec=o.params.z;
  var emission=vec3f(o.params.w)*base;
  let light=1.-night;
  if(k==1){
    let uv=(o.pos.xz-world.land.xy)/world.land.zw;
    let road=textureSampleLevel(atlas,linearSampler,uv,0.);
    let variation=clouds(o.pos.xz*.085);
    let ground=mix(vec3f(.074,.112,.042),vec3f(.245,.186,.098),variation);
    let cover=textureSampleLevel(coverMap,linearSampler,uv,0.);
    let asphalt=max(road.r,max(cover.b,smoothstep(.31,.78,cover.a)*.86));
    base=mix(ground,vec3f(.062,.066,.074),asphalt);
    base=mix(base,vec3f(.24,.17,.105),road.g);
    base=mix(base,vec3f(.039,.122,.149),road.b);
    base*=.88+.24*noise(floor(o.pos.xz*23.));
    spec+=road.r*wet*.36+road.b*.57;
  }else if(k==2){
    base=mix(vec3f(.045,.092,.05),vec3f(.24,.14,.068),clouds(o.pos.xz*.013));
  }else if(k==3 && abs(n.y)<.35 && o.detail.x<7. && o.uv.y>0.){
    let style=round(o.detail.x);
    let pitch=o.detail.z/max(1.,round(o.detail.w));
    let floorY=fract(o.uv.y/max(pitch,.1));
    let span=o.detail.y/max(1.,floor(o.detail.y/select(3.1,4.1,style==3.)+.15));
    let x=abs(fract(o.uv.x/max(.1,span))-.5);
    let shop=style==2. && o.uv.y<3.;
    let d=select(max(x-.31,abs(floorY-.53)-.24),max(x-.475,abs(o.uv.y-1.44)*.32-.41),shop);
    if(d<.023){
      base=vec3f(.046,.051,.055);
      if(d<0. && x>.008){
        base=reflectSky*(.11+.18*(1.-facing));
        spec=.47;
        let room=noise(floor(vec2f(o.uv.x/span,o.uv.y/pitch))+floor(o.pos.xz*.025));
        if(room<.35){emission+=vec3f(.7,.39,.14)*night;}
      }
    }else{
      base*=.87+.13*smoothstep(.0,.075,abs(floorY-.22));
    }
  }else if(k==4 || k==5){
    let id=i32(round(o.detail.x));
    if(id==1 || id==10){
      base=reflectSky*(.25+.42*(1.-facing));spec=.85;
    }else if(id==2 || id==13 || id==14 || id==20 || id==24){
      base=vec3f(.017,.018,.021);spec=.03;
    }else if(id==7 || id==8){
      base=vec3f(.37,.007,.004);emission+=base*(night+o.detail.z);
    }else if(id==9){base=vec3f(.57,.18,.01);}
    else if(id!=0){base=vec3f(.43,.45,.48);spec=.65;}
    if(id==5 || id==6){emission+=vec3f(.9,.85,.65)*night;}
    base*=o.detail.y;
  }else if(k==6){
    let joint=abs(fract(o.pos.xz*vec2f(2.,3.))-.5);
    base=vec3f(.29,.26,.245)*(.64+.36*smoothstep(.0,.05,min(joint.x,joint.y)));
  }else if(k==7){
    base*=mix(vec3f(.54,.24,.048),vec3f(.11,.28,.045),world.climate.w);
  }else if(k==10){
    let shape=(o.uv-vec2f(.5,.62))*vec2f(2.24,2.7);
    let fleck=noise(floor(o.uv*37.));
    if(length(shape)>.82+fleck*.28){
      if(abs(o.uv.x-.5)>.023 || o.uv.y>.4){discard;}
      base=vec3f(.086,.043,.028);
    }else{
      base=mix(o.tint.rgb,vec3f(.055,.115,.038),world.climate.w)*(.45+fleck*.38+o.uv.y*.35);
    }
  }else if(k==8){
    base=vec3f(.026,.112,.143);spec=.6;
  }
  let lambert=max(0.,dot(n,sun));
  let snow=world.climate.y*smoothstep(.54,.95,n.y);
  base=mix(base,vec3f(.78,.85,.89),snow);
  let sp=world.shadow*vec4f(o.pos+n*.026,1.);
  let coord=sp.xy*vec2f(.5,-.5)+.5;
  let depthRef=.5+.5*sp.z-.0003;
  var visibility=1.;
  if(all(abs(sp.xyz)<vec3f(1.))){
    let step=vec2f(1.)/vec2f(textureDimensions(shade));
    let offset=step*.72;
    visibility=.25*(textureSampleCompareLevel(shade,compare,coord+offset,depthRef)+
      textureSampleCompareLevel(shade,compare,coord-offset,depthRef)+
      textureSampleCompareLevel(shade,compare,coord+offset*vec2f(1,-1),depthRef)+
      textureSampleCompareLevel(shade,compare,coord+offset*vec2f(-1,1),depthRef));
    visibility=mix(visibility,1.,smoothstep(.75,.99,max(abs(sp.x),abs(sp.y))));
  }
  let ambient=(.05+.24*light)*(.75+.25*n.y)*(.82+.18*visibility);
  var c=base*(vec3f(.86,.93,1.)*ambient+vec3f(1.06,.96,.79)*lambert*light*visibility);
  c+=emission+spec*(.12+.6*pow(1.-facing,4.))*reflectSky;
  c+=spec*vec3f(1.,.91,.76)*pow(max(0.,dot(n,normalize(view+sun))),64.)*light*visibility;
  let delta=o.pos-world.lamp.xyz;
  let cone=smoothstep(.81,.98,dot(normalize(delta),world.beam.xyz));
  c+=base*world.lamp.w*cone*vec3f(1.,.84,.62)*3./(1.+dot(delta,delta)*.009);
  let fog=1.-exp(-max(.00024,world.haze.w)*dist);
  return vec4f(grade(mix(c,world.haze.rgb,fog)),al);
}

// Camera-relative rain and snow with stable world-space cells and depth test.
struct Drop { @builtin(position) clip:vec4f, @location(0) local:vec2f }
@vertex fn drops(@builtin(vertex_index) id:u32,@builtin(instance_index) i:u32)->Drop{
  let corners=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1));
  let local=corners[id];
  let seed=vec2f(f32(i),91.);
  let rand=vec3f(noise(seed),noise(seed+1.3),noise(seed+7.9));
  let snow=world.climate.y>.01;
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
  return vec4f(.83,.89,.96,a*select(.44,.87,world.climate.y>.01)*(1.-world.grid.y));
}`;
