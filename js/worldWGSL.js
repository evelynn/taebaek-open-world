// WebGPU world pass. The simulation still uses Three's [-w,+w] projection.
// Convert clip depth once in the vertex stage, leaving gameplay cameras alone.
export const shader=`
struct Beam { origin:vec4f, dir:vec4f, reach:vec4f }
struct Scene {
  vp:mat4x4f, inverse:mat4x4f, eye:vec4f, sun:vec4f, haze:vec4f,
  land:vec4f, grid:vec4f, climate:vec4f, lamp:vec4f, beam:vec4f, shadow:mat4x4f, effects:vec4f, town:vec4f, lantern:vec4f,
  reach:vec4f, axle:vec4f, cars:array<Beam,4>, air:vec4f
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
struct Tree { pos:vec4f, shape:vec4f }
@group(0) @binding(6) var<storage,read> forest:array<Tree>;
@group(0) @binding(7) var lamps:texture_2d<f32>;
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
@vertex fn depth(@location(0) point:vec3f,@builtin(instance_index) id:u32)->@builtin(position) vec4f{
  let p=items[id].model*vec4f(point,1.);
  let q=world.shadow*p;
  return vec4f(q.xy,(q.z+q.w)*.5,q.w);
}
@vertex fn vertex(@location(0) point:vec3f,@location(1) normal:vec4f,
 @location(2) color:vec4f,@location(3) uv:vec2f,@location(4) detail:vec4f,
 @builtin(instance_index) id:u32)->Pixel{
  var o:Pixel;
  if(id>=65536u){
    let t=forest[id-65536u];
    let center=t.pos.xyz;
    let dir=normalize(world.eye.xz-center.xz+vec2f(.0001));
    let right=vec3f(dir.y,0.,-dir.x);
    var p=center+right*(point.x*t.pos.w*t.shape.y)+vec3f(0.,point.y*t.pos.w,0.);
    if(distance(center,world.eye.xyz)<world.grid.w){p=center;}
    o.pos=p;
    o.normal=normalize(vec3f(dir.x,.45,dir.y)+right*point.x*1.5);
    o.tint=select(vec4f(.22,.112,.025,1.),vec4f(.044,.084,.038,1.),t.shape.w<2.);
    o.uv=uv;o.detail=detail;o.params=vec4f(10.,0.,.02,0.);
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
    let bend=max(0.,point.y)*world.air.x;
    p.x+=.025*bend*sin(world.sun.w*1.9+p.z*.68);
    p.z+=.017*bend*cos(world.sun.w*1.37+p.x*.49);
  }
  if(item.params.x==8.){
    let t=world.sun.w;
    p.y+=.028*sin(dot(p.xz,vec2f(1.36,.72))+t*1.7)+.014*sin(dot(p.xz,vec2f(-.82,2.21))-t*1.35);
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
  let cloudTint=vec3f(.015,.019,.026)+daylight*vec3f(.92,.94,.98)*(1.-.74*world.climate.z);
  let stars=step(.9986,noise(floor(ray.xz*750.)))*smoothstep(.12,.72,ray.y)*world.eye.w;
  let bank=clouds(uv*1.7-vec2f(world.sun.w*.021,0.));
  return mix(c+vec3f(stars),cloudTint*(.7+.42*bank),cover);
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
  if((k==1 || k==6 || k==3) && dist<40.){
    let st=select(o.pos.xz,o.uv,k==3);
    let grit=vec3f(noise(floor(st*45.))-.5,noise(floor(st*39.))-.5,noise(floor(st*31.))-.5);
    n=normalize(n+grit*(.054-.03*wet)*(1.-smoothstep(14.,40.,dist)));
  }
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
  if(k==11 && dot(o.projection,vec2f(1.))>.0001){
    let side=textureSampleLevel(image,linearSampler,o.detail.xy,0.).rgb;
    let back=textureSampleLevel(image,linearSampler,o.detail.zw,0.).rgb;
    base=base*(1.-o.projection.x-o.projection.y)+o.tint.rgb*(side*side*o.projection.x+back*back*o.projection.y);
  }
  var spec=o.params.z;
  var emission=select(vec3f(o.params.w)*base,vec3f(0.),k==4);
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
    let grain=noise(floor(o.pos.xz*23.));
    base*=(.83+.34*grain)*(1.-.27*asphalt*wet);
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
        let ray=vec2f(dot(view,vec3f(-n.z,0.,n.x)),view.y)/max(.26,facing);
        let roomUV=fract(vec2f(o.uv.x/span,floorY)-ray*.24);
        let wall=step(.09,min(roomUV.x,1.-roomUV.x));
        let blind=select(1.,.45,roomUV.y>.77 && fract(roomUV.y*28.)<.4);
        let shelf=select(.18,1.,roomUV.y>.19 || roomUV.x<.22);
        let interior=(.31+.69*wall)*shelf*blind;
        base+=vec3f(.056,.039,.031)*interior*(1.-facing*.5);
        if(room<.35){emission+=vec3f(.7,.39,.14)*night*interior;}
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
      base=vec3f(.37,.007,.004);emission+=base*(night+fract(o.params.w)*2.);
    }else if(id==9){base=vec3f(.57,.18,.01);}
    else if(id!=0){base=vec3f(.43,.45,.48);spec=.65;}
    if(id==5 || id==6){emission+=vec3f(2.1,1.85,1.5)*floor(o.params.w);}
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
  let sp=world.shadow*vec4f(o.pos+n*.026,1.);
  let coord=sp.xy*vec2f(.5,-.5)+.5;
  let depthRef=.5+.5*sp.z-.0003;
  var visibility=1.;
  if(sun.y>0. && all(abs(sp.xyz)<vec3f(1.))){
    if(world.air.w<.5){
      // The comparison sampler already filters four adjacent depth values.
      visibility=textureSampleCompareLevel(shade,compare,coord,depthRef);
    }else{
    let step=vec2f(1.)/vec2f(textureDimensions(shade));
    let offset=step*.72;
    visibility=.25*(textureSampleCompareLevel(shade,compare,coord+offset,depthRef)+
      textureSampleCompareLevel(shade,compare,coord-offset,depthRef)+
      textureSampleCompareLevel(shade,compare,coord+offset*vec2f(1,-1),depthRef)+
      textureSampleCompareLevel(shade,compare,coord+offset*vec2f(-1,1),depthRef));
    }
    visibility=mix(visibility,1.,smoothstep(.75,.99,max(abs(sp.x),abs(sp.y))));
  }
  let ambient=(.05+.24*light)*(.75+.25*n.y)*(.82+.18*visibility);
  var c=base*(vec3f(.86,.93,1.)*ambient+vec3f(1.06,.96,.79)*lambert*light*visibility);
  c+=emission+spec*(.12+.6*pow(1.-facing,4.))*reflectSky;
  c+=spec*vec3f(1.,.91,.76)*pow(max(0.,dot(n,normalize(view+sun))),64.)*light*visibility;
  if(night>.003 || world.lamp.w>.001 || world.lantern.w>.001){
    let lampsAt=nearbyLights(o.pos,n);
    c+=base*lampsAt;
    if(wet>.02 && n.y>.5){c+=lampsAt*wet*.076*pow(1.-facing,2.);}
  }
  if(k==8 && world.air.w>.5){c=mix(c,sky(reflect(-view,n)),.12+.71*pow(1.-facing,4.));}
  let falloff=exp(-max(.0,(o.pos.y+world.eye.y)*.5-world.air.z)*world.air.y);
  let fog=1.-exp(-max(.00018,world.haze.w)*dist*falloff);
  if(world.effects.x<.5 && world.effects.z>0.){c=mix(c,vec3f(.5,.016,.008),world.effects.z*.22);}
  let alpha=select(al,clamp(spec,0.,.96),world.effects.x>.5 && al>.998);
  return vec4f(grade(mix(c,world.haze.rgb,fog)),alpha);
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
