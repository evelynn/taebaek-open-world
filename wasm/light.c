// light.c — the town's indirect light, traced for real: probes that follow the ground around the camera shoot rays at
// buildings, bridge decks, terrain and tree canopy; what they hit is lit by the sun (with a shadow ray), by the sky and by
// the light found on the previous pass, so light goes on bouncing. Built with: clang --target=wasm32 -O3 -msimd128 (see build.sh)
#define EXP(n) __attribute__((export_name(#n)))
typedef unsigned char u8; typedef unsigned int u32;
extern u8 __heap_base; static u32 top_=0;
EXP(alloc) void* alloc(u32 n){ if(!top_) top_=(u32)&__heap_base; top_=(top_+15)&~15u; u32 p=top_; top_+=n; u32 need=(top_+65535)/65536, have=__builtin_wasm_memory_size(0); if(need>have) __builtin_wasm_memory_grow(0,need-have); return (void*)p; }
static inline float mn(float a,float b){return a<b?a:b;} static inline float mx(float a,float b){return a>b?a:b;} static inline float ab(float a){return __builtin_fabsf(a);} static inline float cl(float a,float l,float h){return mx(l,mn(h,a));}
#define SQ __builtin_sqrtf
static float ex(float x){ if(x<-20.f) return 0.f; float y=1.f+x*(1.f/64.f); if(y<0.f) y=0.f; for(int i=0;i<6;i++) y*=y; return y; }
#define PI 3.14159265f
static void sc(float a,float*s,float*c){ // a in [0,2pi)
  a-=PI; float a2=a*a; *s=-(a*(1.f+a2*(-.16666667f+a2*(.0083333310f+a2*(-.00019840874f+a2*(2.7525562e-6f-a2*2.3889859e-8f)))))); *c=-(1.f+a2*(-.5f+a2*(.041666638f+a2*(-.0013888378f+a2*(2.4760495e-5f-a2*2.6051615e-7f))))); }

// ---- scene, filled in by the page
static struct { float *H; int nx,nz; float g,x0,z0; float *W; int nw; float *B; int nb; int *cs,*ci; int cx,cz; float cg; u8 *A; int ax,az; float ag; float *S; int sx,sz; float sgx,sgz; float *L; u32 *mail; } s;
EXP(scene) void scene(float*H,int nx,int nz,float g,float x0,float z0,float*W,int nw,float*B,int nb,int*cs,int*ci,int cx,int cz,float cg,u8*A,int ax,int az,float ag,float*S,int sx,int sz,float*L){ s.H=H;s.nx=nx;s.nz=nz;s.g=g;s.x0=x0;s.z0=z0;s.W=W;s.nw=nw;s.B=B;s.nb=nb;s.cs=cs;s.ci=ci;s.cx=cx;s.cz=cz;s.cg=cg;s.A=A;s.ax=ax;s.az=az;s.ag=ag;s.S=S;s.sx=sx;s.sz=sz;s.sgx=(nx-1)*g/sx;s.sgz=(nz-1)*g/sz;s.L=L; s.mail=alloc(nb*4); for(int i=0;i<nb;i++) s.mail[i]=0; }
static float sunD[3],sunE[3]; static u32 stamp=1;
EXP(sun) void sun(float x,float y,float z,float r,float g,float b){ sunD[0]=x;sunD[1]=y;sunD[2]=z;sunE[0]=r;sunE[1]=g;sunE[2]=b; }
static inline float hgt(float x,float z){ float u=cl((x-s.x0)/s.g,0,s.nx-1.001f),v=cl((z-s.z0)/s.g,0,s.nz-1.001f); int i=(int)u,j=(int)v; float a=u-i,b=v-j; float*h=s.H+j*s.nx+i; return (h[0]*(1-a)+h[1]*a)*(1-b)+(h[s.nx]*(1-a)+h[s.nx+1]*a)*b; }
static inline u8* alb(float x,float z){ int i=(int)cl((x-s.x0)/s.ag,0,s.ax-1),j=(int)cl((z-s.z0)/s.ag,0,s.az-1); return s.A+(j*s.ax+i)*4; }
static int inB(const float*b,float x,float z){ int w=(int)b[0],n=(int)b[1],in=0; for(int i=0;i<n;i++){ const float*q=s.W+(w+i)*9; if((q[1]>z)!=(q[3]>z)&&x<(q[2]-q[0])*(z-q[1])/(q[3]-q[1])+q[0]) in^=1; } return in; }
typedef struct { float t,n[3],a[3]; int k; } Hit; // k: 0 sky, 1 surface
/** nearest prism along the ray; b = first wall, walls, y0, y1, roof rgb, bbox */
static void prisms(const float*o,const float*d,float tm,Hit*h,int any){
  stamp++; float cg=s.cg; float px=(o[0]-s.x0)/cg,pz=(o[2]-s.z0)/cg; int ix=(int)px,iz=(int)pz; if(px<0||pz<0||ix>=s.cx||iz>=s.cz) return; int sx=d[0]>0?1:-1,sz=d[2]>0?1:-1; float dx=ab(d[0])<1e-6f?1e9f:cg/ab(d[0]),dz=ab(d[2])<1e-6f?1e9f:cg/ab(d[2]); float tx=ab(d[0])<1e-6f?1e9f:((sx>0?ix+1-px:px-ix)*dx),tz=ab(d[2])<1e-6f?1e9f:((sz>0?iz+1-pz:pz-iz)*dz); float t0=0;
  for(int it=0;it<64;it++){ if(t0>tm||t0>h->t) return; int c=iz*s.cx+ix; for(int q=s.cs[c];q<s.cs[c+1];q++){ int bi=s.ci[q]; if(s.mail[bi]==stamp) continue; s.mail[bi]=stamp; const float*b=s.B+bi*11; 
      float l0=0,l1=mn(tm,h->t); { float iv=ab(d[0])<1e-7f?1e9f:1.f/d[0],a=(b[7]-o[0])*iv,e=(b[9]-o[0])*iv; if(ab(d[0])<1e-7f){ if(o[0]<b[7]||o[0]>b[9]) continue; } else { l0=mx(l0,mn(a,e)); l1=mn(l1,mx(a,e)); } iv=1.f/d[2]; a=(b[8]-o[2])*iv; e=(b[10]-o[2])*iv; if(ab(d[2])<1e-7f){ if(o[2]<b[8]||o[2]>b[10]) continue; } else { l0=mx(l0,mn(a,e)); l1=mn(l1,mx(a,e)); } } if(l0>l1) continue; { float ya=o[1]+d[1]*l0,yb=o[1]+d[1]*l1; if(mx(ya,yb)<b[2]||mn(ya,yb)>b[3]) continue; }
      int w=(int)b[0],n=(int)b[1]; for(int i=0;i<n;i++){ const float*e=s.W+(w+i)*9; float ex_=e[2]-e[0],ez=e[3]-e[1],den=d[0]*ez-d[2]*ex_; if(ab(den)<1e-9f) continue; float ox=e[0]-o[0],oz=e[1]-o[2],t=(ox*ez-oz*ex_)/den,u=(ox*d[2]-oz*d[0])/den; if(t<=1e-3f||t>=h->t||t>tm||u<0||u>1) continue; float y=o[1]+d[1]*t; if(y<e[4]||y>e[5]) continue; h->t=t; h->k=1; if(any) return; float l=1.f/SQ(ex_*ex_+ez*ez),nx=ez*l,nz=-ex_*l; if(nx*d[0]+nz*d[2]>0){nx=-nx;nz=-nz;} h->n[0]=nx;h->n[1]=0;h->n[2]=nz; h->a[0]=e[6];h->a[1]=e[7];h->a[2]=e[8]; }
      if(ab(d[1])>1e-6f) for(int r=0;r<2;r++){ float py=r?b[2]:b[3],t=(py-o[1])/d[1]; if(t<=1e-3f||t>=h->t||t>tm) continue; if(!inB(b,o[0]+d[0]*t,o[2]+d[2]*t)) continue; h->t=t; h->k=1; if(any) return; h->n[0]=h->n[2]=0; h->n[1]=d[1]>0?-1:1; h->a[0]=b[4];h->a[1]=b[5];h->a[2]=b[6]; } }
    if(tx<tz){ t0=tx; tx+=dx; ix+=sx; } else { t0=tz; tz+=dz; iz+=sz; } if(ix<0||iz<0||ix>=s.cx||iz>=s.cz) return; } }
/** ground and canopy: returns how much light survives the leaves; stops at the terrain */
static float land(const float*o,const float*d,float tm,Hit*h,float*canopy){ float T=1.f,t=.15f; *canopy=0; for(int i=0;i<72&&t<tm&&t<h->t;i++){ float x=o[0]+d[0]*t,z=o[2]+d[2]*t,y=o[1]+d[1]*t,g=hgt(x,z),e=y-g; if(e<0.f){ float st=t; for(int k=0;k<4;k++){ st*=.5f; float tt=t-st*.12f; float gg=hgt(o[0]+d[0]*tt,o[2]+d[2]*tt); if(o[1]+d[1]*tt<gg) t=tt; } if(t<h->t){ h->t=t; h->k=1; u8*a=alb(x,z); h->a[0]=a[0]/255.f;h->a[1]=a[1]/255.f;h->a[2]=a[2]/255.f; float q=s.g; h->n[0]=hgt(x-q,z)-hgt(x+q,z);h->n[1]=2*q;h->n[2]=hgt(x,z-q)-hgt(x,z+q); float l=1.f/SQ(h->n[0]*h->n[0]+h->n[1]*h->n[1]+h->n[2]*h->n[2]); h->n[0]*=l;h->n[1]*=l;h->n[2]*=l; } return T; }
    float st=cl(e*.55f,.7f,9.f); if(e>1.6f&&e<11.f){ float f=alb(x,z)[3]/255.f; if(f>.02f){ st=mn(st,2.5f); T*=ex(-f*.20f*st); } } else if(e>30.f&&d[1]>-.02f) return T; t+=st; } *canopy=1-T; return T; }
static float lit(const float*p,const float*n){ float c=n[0]*sunD[0]+n[1]*sunD[1]+n[2]*sunD[2]; if(c<=0.f||sunE[1]<=1e-4f) return 0.f; int i=(int)cl((p[0]-s.x0)/s.sgx,0,s.sx-1),j=(int)cl((p[2]-s.z0)/s.sgz,0,s.sz-1); if(p[1]<s.S[j*s.sx+i]) return 0.f; Hit h; h.t=170.f; h.k=0; float o[3]={p[0]+n[0]*.06f,p[1]+n[1]*.06f+.02f,p[2]+n[2]*.06f}; prisms(o,sunD,170.f,&h,1); if(h.k) return 0.f; float q; float T=land(o,sunD,120.f,&h,&q); return h.k?0.f:c*T; }
static void sky(const float*d,float*c){ float y=mx(d[1],0.f),v=SQ(y)*31.f; // the table is square-root in height, uniform in azimuth
  float ax=ab(d[0]),az=ab(d[2]),r=mn(ax,az)/(mx(ax,az)+1e-9f),q=r*r,a=((-.0464964749f*q+.15931422f)*q-.327622764f)*q*r+r; if(az>ax) a=1.57079637f-a; if(d[0]<0) a=PI-a; if(d[2]<0) a=-a; if(a<0) a+=2*PI; float u=a/(2*PI)*64.f; int i=(int)u,j=(int)v; float fu=u-i,fv=v-j; i&=63; if(j>30){j=30;fv=1;} int i1=(i+1)&63; float*L=s.L; for(int k=0;k<3;k++) c[k]=(L[(j*64+i)*3+k]*(1-fu)+L[(j*64+i1)*3+k]*fu)*(1-fv)+(L[((j+1)*64+i)*3+k]*(1-fu)+L[((j+1)*64+i1)*3+k]*fu)*fv; }

// ---- the probes: N x N columns, K heights above ground, spaced geometrically
#define N 72
#define K 8
static float P[N*N*K*12],Q[N*N*K*12]; static u8 ok[N*N*K]; static float cnt[N*N*K]; static float ox,oz,SP; static int ready=0; static u32 rs=1234567;
static const float HT[K]={.6f,1.05f,1.84f,3.22f,5.63f,9.85f,17.2f,30.2f};
static inline float rnd(){ rs^=rs<<13; rs^=rs>>17; rs^=rs<<5; return (rs>>8)*(1.f/16777216.f); }
EXP(probes) float* probes(){ return P; } EXP(valid) u8* valid(){ return ok; }
EXP(place) void place(float x0,float z0,float sp){ // move the lattice, carrying over whatever still overlaps
  int di=0,dj=0,keep=0; if(ready&&sp==SP){ float a=(x0-ox)/sp,b=(z0-oz)/sp; di=(int)(a>0?a+.5f:a-.5f); dj=(int)(b>0?b+.5f:b-.5f); keep=di<N&&di>-N&&dj<N&&dj>-N; }
  for(int k=0;k<K;k++) for(int j=0;j<N;j++) for(int i=0;i<N;i++){ int c=(k*N+j)*N+i,a=i+di,b=j+dj; float*q=Q+c*12; if(keep&&a>=0&&b>=0&&a<N&&b<N&&cnt[(k*N+b)*N+a]>0){ int e=(k*N+b)*N+a; for(int m=0;m<12;m++) q[m]=P[e*12+m]; q[0]=q[0]; } else for(int m=0;m<12;m++) q[m]=-1.f; }
  static float c2[N*N*K]; for(int k=0;k<K;k++) for(int j=0;j<N;j++) for(int i=0;i<N;i++){ int c=(k*N+j)*N+i,a=i+di,b=j+dj; c2[c]=keep&&a>=0&&b>=0&&a<N&&b<N?cnt[(k*N+b)*N+a]:0; } for(int c=0;c<N*N*K;c++){ cnt[c]=c2[c]; for(int m=0;m<12;m++) P[c*12+m]=cnt[c]>0?Q[c*12+m]:0.f; }
  ox=x0;oz=z0;SP=sp;ready=1; for(int j=0;j<N;j++) for(int i=0;i<N;i++){ float x=ox+i*sp,z=oz+j*sp,g=hgt(x,z); int cx=(int)((x-s.x0)/s.cg),cz=(int)((z-s.z0)/s.cg); for(int k=0;k<K;k++) ok[(k*N+j)*N+i]=1; if(cx<0||cz<0||cx>=s.cx||cz>=s.cz) continue; int c=cz*s.cx+cx; for(int q=s.cs[c];q<s.cs[c+1];q++){ const float*b=s.B+s.ci[q]*11; if(x<b[7]||x>b[9]||z<b[8]||z>b[10]||!inB(b,x,z)) continue; for(int k=0;k<K;k++){ float y=g+HT[k]; if(y>b[2]-.1f&&y<b[3]+.15f) ok[(k*N+j)*N+i]=0; } } } }
/** light already found at a point, for the next bounce */
static void prior(const float*p,const float*n,float*c){ float x=(p[0]+n[0]*.8f-ox)/SP,z=(p[2]+n[2]*.8f-oz)/SP; c[0]=c[1]=c[2]=0; if(x<0||z<0||x>N-1.01f||z>N-1.01f) return; float h=p[1]+n[1]*.5f-hgt(p[0],p[2]); int k=0; while(k<K-1&&HT[k]<h) k++; int i=(int)(x+.5f),j=(int)(z+.5f); const float*q=P+((k*N+j)*N+i)*12; for(int m=0;m<3;m++) c[m]=mx(0.f,q[m*4]+.6667f*(q[m*4+1]*n[0]+q[m*4+2]*n[1]+q[m*4+3]*n[2])); }
/** trace probes [a,b) with R rays each; cap limits how long the past is remembered */
EXP(trace) void trace(int a,int b,int R,float cap,float bounce){ for(int c=a;c<b&&c<N*N*K;c++){ if(!ok[c]) continue; int k=c/(N*N),j=(c/N)%N,i=c%N; float o[3]={ox+i*SP,0,oz+j*SP}; o[1]=hgt(o[0],o[2])+HT[k]; float A[12]={0}; float ph=rnd(),of=rnd(); for(int r=0;r<R;r++){ float u=(r+of)/R,y=1.f-2.f*u,q=SQ(mx(0.f,1.f-y*y)),an=r*.61803399f+ph; an-=(int)an; float S_,C_; sc(an*2.f*PI,&S_,&C_); float d[3]={q*C_,y,q*S_}; Hit h; h.t=1e9f; h.k=0; prisms(o,d,110.f,&h,0); float cn; float T=land(o,d,110.f,&h,&cn); float L[3]={0,0,0}; if(!h.k){ sky(d,L); if(d[1]<0.f) for(int m=0;m<3;m++) L[m]*=.6f; }
      else { float p[3]={o[0]+d[0]*h.t,o[1]+d[1]*h.t,o[2]+d[2]*h.t}; float s_=lit(p,h.n),pr[3]; prior(p,h.n,pr); for(int m=0;m<3;m++) L[m]=h.a[m]*(sunE[m]*s_/PI+pr[m]*bounce); }
      if(cn>.01f){ float z[3]; float up[3]={0,1,0}; sky(up,z); static const float g[3]={.05f,.075f,.03f}; for(int m=0;m<3;m++) L[m]=L[m]*T+cn*g[m]*(z[m]*1.6f+sunE[m]*mx(sunD[1],0.f)*.22f); }
      for(int m=0;m<3;m++){ float l=mn(L[m],30.f); A[m*4]+=l; A[m*4+1]+=l*d[0]*3.f; A[m*4+2]+=l*d[1]*3.f; A[m*4+3]+=l*d[2]*3.f; } }
    cnt[c]=mn(cnt[c]+1.f,cap); float w=1.f/cnt[c],iv=1.f/R; float*q=P+c*12; for(int m=0;m<12;m++) q[m]+=(A[m]*iv-q[m])*w; } }
EXP(forget) void forget(float k){ for(int c=0;c<N*N*K;c++) cnt[c]=mn(cnt[c],k); }
/** probes buried in walls borrow from their open neighbours, then everything goes out as half floats: three volumes, one per colour */
static inline unsigned short hf(float f){ union{float f;u32 u;}v; v.f=f; u32 sg=(v.u>>16)&0x8000; int e=(int)((v.u>>23)&255)-112; u32 m=v.u&0x7fffff; if(e<=0) return sg; if(e>30) return sg|0x7bff; return sg|(e<<10)|(m>>13); }
EXP(emit) void emit(unsigned short*out){ static float w[N*N*K]; for(int c=0;c<N*N*K;c++){ w[c]=ok[c]&&cnt[c]>0?1.f:0.f; for(int m=0;m<12;m++) Q[c*12+m]=P[c*12+m]*w[c]; }
  for(int ps=0;ps<3;ps++) for(int k=0;k<K;k++) for(int j=0;j<N;j++) for(int i=0;i<N;i++){ int c=(k*N+j)*N+i; if(w[c]>0.f) continue; float t=0,A[12]={0}; for(int v=-1;v<2;v++) for(int u=-1;u<2;u++){ int a=i+u,b=j+v; if(a<0||b<0||a>=N||b>=N) continue; int e=(k*N+b)*N+a; if(w[e]<=0.f||w[e]<=(float)-ps) continue; float q=w[e]>=1.f?1.f:.0f; if(ps&&w[e]>0.f) q=1.f; for(int m=0;m<12;m++) A[m]+=Q[e*12+m]*q; t+=q; } if(t>0){ for(int m=0;m<12;m++) Q[c*12+m]=A[m]/t; w[c]=-(1.f+ps); } if(k==K-1&&j==N-1&&i==N-1) for(int e=0;e<N*N*K;e++) if(w[e]<0.f) w[e]=.5f; }
  for(int m=0;m<3;m++) for(int c=0;c<N*N*K;c++) for(int q=0;q<4;q++) out[(m*N*N*K+c)*4+q]=hf(Q[c*12+m*4+q]); }
