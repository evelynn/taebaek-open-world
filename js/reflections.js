// Resolve nearby, on-screen detail in the high quality lighting pass. A miss
// retains the environment already shaded by the material, including the probe.
export const reflections = `
uniform sampler2D tDepth;
uniform mat4 projection, unproject;

vec3 viewPoint(vec2 uv) {
  vec4 p=unproject*vec4(uv*2.-1.,texture2D(tDepth,uv).r*2.-1.,1.);
  return p.xyz/p.w;
}

vec3 localReflection(vec3 base, float mask) {
  if (mask<.08) return base;
  vec3 p=viewPoint(u);
  float z=-p.z;
  if(z>44. || z<.35) return base;
  vec2 px=1./vec2(textureSize(tDepth,0));
  // Choose the nearer depth gradient across silhouettes.
  vec3 dx=viewPoint(u+vec2(px.x,0))-p, ax=p-viewPoint(u-vec2(px.x,0));
  vec3 dy=viewPoint(u+vec2(0,px.y))-p, ay=p-viewPoint(u-vec2(0,px.y));
  if(abs(ax.z)<abs(dx.z)) dx=ax;
  if(abs(ay.z)<abs(dy.z)) dy=ay;
  vec3 n=cross(dx,dy);
  float n2=dot(n,n);
  if(n2<1.e-18) return base;
  n*=inversesqrt(n2);
  vec3 eye=normalize(-p);
  float facing=dot(n,eye);
  if (facing<.035) return base;
  vec3 dir=reflect(-eye,n);
  if(dir.z>.83) return base;
  vec3 origin=p+n*(.024+.002*z);
  float prev=0., stride=.105+.008*z, travel=stride;
  for(int i=0;i<17;i++) {
    vec3 q=origin+dir*travel;
    if(q.z>-.32 || travel>34.) break;
    vec4 clip=projection*vec4(q,1.);
    vec2 hit=.5+.5*clip.xy/clip.w;
    if(any(lessThan(hit,vec2(.001)))||any(greaterThan(hit,vec2(.999)))) break;
    float delta=viewPoint(hit).z-q.z;
    if(delta>0.) {
      // Refine the first crossing. A gap after refinement is a foreground
      // edge, not the reflected object. Keep the probe there.
      float lo=prev, hi=travel;
      for(int j=0;j<4;j++) {
        float mid=(lo+hi)*.5;
        vec3 r=origin+dir*mid;
        vec4 sc=projection*vec4(r,1.);
        vec2 uv=.5+.5*sc.xy/sc.w;
        float error=viewPoint(uv).z-r.z;
        if(error>0.) {hi=mid; hit=uv; delta=error;} else lo=mid;
      }
      vec2 edge=min(hit,1.-hit);
      float confidence=smoothstep(.005,.089,min(edge.x,edge.y));
      confidence*=1.-smoothstep(.08,.18+.014*z+.035*stride,delta);
      confidence*=smoothstep(.12,.46,hi)*(1.-smoothstep(16.,34.,hi));
      confidence*=smoothstep(2.,7.,length((hit-u)/px))*(1.-smoothstep(22.,44.,z));
      if(confidence<.02) break;
      // Low gloss gets a wider footprint at greater ray lengths.
      vec2 r=px*(.42+min(3.,hi*.33)*(1.-mask));
      vec3 col=texture2D(tC,hit).rgb*.4;
      col+=.15*(texture2D(tC,hit+r).rgb+texture2D(tC,hit-r).rgb+
                 texture2D(tC,hit+vec2(r.x,-r.y)).rgb+texture2D(tC,hit+vec2(-r.x,r.y)).rgb);
      if(!(dot(col,vec3(1.))<6.e4)) break;
      float fresnel=.065+.75*pow(clamp(1.-facing,0.,1.),5.);
      return mix(base,clamp(col,0.,4.),mask*confidence*fresnel);
    }
    prev=travel;
    stride*=1.26;
    travel+=stride;
  }
  return base;
}
`;
