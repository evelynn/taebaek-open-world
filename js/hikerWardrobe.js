import { clamp, sstep } from './core.js';
import { bell, mix, curve, samples, view } from './hikerMesh.js';

export function wardrobe(mesh,body){
  const f=body.fem, rest=body.pos;
  const front=f?1257:905, back=f?1254:903, profile=f?1238:885;
  const jacketWidth=f?.89:1, end=f?481:473;

  const ease=(v,power)=>Math.sign(v)*Math.abs(v)**power;
  // Sculpted jacket block. Three stations across the shoulders, rib cage,
  // waist and a rolled hem. The back and the front have different fullness.
  const coat=curve([[1.465,.063,.068,.068,.081],[1.44,.136,.087,.09,.08],
    [1.405,.197,.107,.111,.076],[1.365,.214,.125,.123,.072],
    [1.306,.206,.145,.131,.068],[1.25,.196,.146,.128,.064],
    [1.17,.186,.132,.121,.06],[1.11,.18,.127,.122,.061],
    [1.043,.186,.131,.132,.061],[.994,.193,.143,.134,.062],
    [.928,.195,.142,.138,.064],[.902,.198,.145,.138,.065],
    [.893,.195,.142,.136,.065],[.891,.162,.112,.107,.065]],3);
  mesh.rings(coat,64,([y,w,d,r,z0],s,c,a)=>{
    const u=clamp((1.45-y)/.556), chest=bell(y-1.294,.083);
    const pull=bell(y-1.07,.095)*(.007*Math.sin(84*y+4*s+1.2*Math.sin(a*4))+
      .003*Math.sin(134*y+2*a));
    const seam=bell(s,.038)*sstep(1.395,1.357,y);
    const flap=bell(y-1.305,.013);
    const pocket=sstep(.15,.21,Math.abs(s))*sstep(.825,.75,Math.abs(s))*chest*(1+.8*flap)*Math.max(c,0);
    const crease=(.0027*Math.sin(a*10+2*u)+.002*Math.cos(a*18-4*u)+pull)*sstep(.9,.94,y);
    const x=(w*jacketWidth+crease)*ease(s,.91), z=z0+ease(c,.88)*((c>0?d:r)*(f?.91:1)+crease)+.009*pocket+.003*seam*c;
    const fw=mix(f?50:54,f?77:88,sstep(0,.125,u))-(f?12:9)*bell(u-.54,.21);
    const v=mix(f?202:154,end,u);
    const bw=mix(59,f?76:87,sstep(.03,.2,u))-12*bell(u-.55,.22);
    // The side photograph has the arm in front of the ribs. Fade across
    // the actual side seam using a neighbouring unobstructed cloth panel.
    const sw=.24*bell(c,.21)*sstep(.05,.34,u);
    const hem=sstep(.91,.895,y);
    return [x,y+.003*s*hem,z,'chest',[front+fw*s,v],
      [profile+(f?46:50)+c*9,clamp(v,f?286:261,460)],
      [back-bw*s,mix(f?203:158,482,u)],sw,(1-sw)*sstep(.11,-.11,c),1,1-.13*hem,.82,'hips',sstep(1.23,.97,y)];
  });

  // The hood is a folded, concave shell with a rim, two draw seams and a
  // weighted low point. The narrow front return tucks under the collar.
  mesh.rings(curve([[1.442,.029,.051,.031],[1.46,.061,.051,.051],[1.475,.091,.039,.076],[1.487,.119,.024,.09],
    [1.48,.134,.022,.113],[1.44,.146,.001,.122],[1.394,.158,-.018,.123],
    [1.36,.146,-.038,.111],[1.318,.118,-.069,.09],
    [1.289,.078,-.085,.061],[1.28,.039,-.097,.039],[1.284,.001,-.101,.002]],3),44,
  ([y,w,mid,d],s,c,a,j)=>{
    const t=j/33, v=clamp((1.49-y)/.21);
    const fold=.005*Math.sin(9*a+6*t)+.008*Math.cos(24*t+3*s);
    const x=s*(w+fold*.56)*jacketWidth;
    const z=mid+(d+fold)*c;
    const edge=.006*bell(t-.15,.055);
    const sw=.67*sstep(.69,.16,Math.abs(c));
    return [x,y-.023*s*s-.031*Math.max(0,c)-edge,z,'chest',
      [front+s*(f?51:57),(f?193:148)+v*24],
      [(f?1188:841)+c*15,(f?213:164)+v*32],
      [back-s*(f?53:51)*(1-.45*v**5),mix(f?197:149,f?251:210,v)],sw,(1-sw)*sstep(.34,-.21,c),1,.97+.035*Math.sin(23*t),.84];
  });
  // Stretch neck gaiter with stacked folds and a shaped opening.
  mesh.rings(curve([[1.493,.044],[1.498,.056],[1.49,.067],[1.483,.068],[1.48,.065],
    [1.474,.074],[1.467,.075],[1.462,.071],[1.456,.078],[1.446,.077],[1.44,.071],
    [1.434,.083],[1.425,.083],[1.417,.073],[1.41,.062]],2),40,([y,r],s,c,a)=>{
    const t=clamp((1.498-y)/.084);
    const fold=.0034*Math.sin(3*a+4*t)+.0021*Math.sin(5*a+t);
    return [s*r,y+fold-.011*c-.009*c*t,.079+c*(r+.007*t),'neck',
      [(f?373:364)+s*(f?60:61),(f?940:412)+29*t-11*s*s],
      [(f?412:399)+9*c,(f?956:412)+8*t],
      [back-s*23,(f?177:122)+2*t],0,.18*sstep(0,-.5,c),0,.95+.1*Math.sin(t*24),.86];
  });
  // Tailored rise, then individually articulated legs. Narrow the hidden
  // ends of both thighs so the hip seam does not poke through the coat.
  mesh.rings(curve([[.947,.164,.099],[.903,.18,.116],[.865,.18,.115],
    [.84,.156,.095],[.816,.085,.067],[.81,.002,.002]]),40,([y,w,d],s,c)=>{
    const v=clamp((.903-y)/.091);
    return [w*s,y,.063+c*d,'hips',[front+82*s,488+31*v],[profile-12+15*c,596],
      [back-84*s,489+31*v],...view(c,.6),0,.91];
  });
  for(const side of ['l','r']){
    const sign=side==='l'?1:-1;
    const arm=side+'ua',fore=side+'fa',hand=side+'ha',thigh=side+'th',shin=side+'sh',boot=side+'ft';
    const [A,E,H,U,K,F]=[arm,fore,hand,thigh,shin,boot].map(k=>rest[k]);
    const limb=(start,joint,end,t)=>{
      const a=t<=1?start:joint,b=t<=1?joint:end;
      return a.map((v,i)=>mix(v,b[i],t<=1?t:t-1));
    };
    const sleeve=curve([[-.23,.004,.01],[-.19,.044,.05],[-.12,.065,.069],
      [-.015,.078,.084],[.18,.078,.083],[.39,.073,.075],[.66,.067,.07],
      [.81,.064,.066],[.94,.065,.069],[1.015,.06,.062],[1.11,.064,.067],
      [1.24,.059,.066],[1.49,.056,.061],[1.67,.052,.054],[1.78,.054,.056],
      [1.84,.044,.048],[1.858,.045,.049],[1.968,.044,.047],[1.98,.031,.035]],3);
    mesh.rings(sleeve,32,([t,w,d],s,c,a)=>{
      const [x,y,z]=limb(A,E,H,t);
      const elbow=bell(t-.99,.24), cuff=sstep(1.8,1.85,t);
      const theta=36*t+2.3*s+1.6*c+.7*sign;
      const rumple=(.002*Math.sin(8*a+2*t)+.0014*Math.sin(15*a+1.1*t)+.006*elbow*Math.sin(theta)+.003*bell(t-1.71,.16)*Math.cos(theta))*(1-cuff);
      const u=clamp((t+.17)/2.15), taper=clamp((t+.23)/.38);
      const wide=(f?.86:.94)*(1-.05*cuff);
      const center=(f?76:88)+(f?29:31)*sstep(-.2,.9,t)+(f?3:7)*sstep(1.1,2,t);
      const sideAxis=f?1220-4*elbow+23*sstep(1.15,2,t):862+28*sstep(.87,2,t);
      const edge=clamp(w*(f?243:285),2,22);
      const X=x-sign*.006+(w+rumple)*s*wide;
      const sw=sstep(.69,.23,Math.abs(c));
      return [X,y+.018*taper*sign*s,z+(d+rumple)*c*wide,t<.5?'chest':arm,
        [front+sign*center+s*edge,mix(f?230:195,f?501:480,u)],
        [sideAxis+c*d*(f?239:299),mix(f?233:196,f?505:483,u)],
        [back-sign*center-s*edge,mix(f?233:197,f?502:481,u)],
        sw,(1-sw)*sstep(.22,-.22,c),1,.985+.05*elbow*Math.sin(theta),.82,
        t<.5?arm:fore,t<.5?sstep(-.21,.1,t):sstep(.76,1.24,t)];
    });
    const [x,y,z]=H;
    // Palm, thumb and four tapered fingers. Finger lengths and curl vary.
    const palmX=x+sign*.008;
    const handMap=(t,c)=>[(f?1252:907)+c*11,(f?529:509)+27*t];
    const skin=[f?431:423,f?761:239];
    // Wrist overlaps the cuff even with forearm twist or a raised palm.
    mesh.rings(curve([[.056,.021,.027],[.024,.026,.032],[.002,.026,.033],[-.028,.026,.031]]),16,
      ([dy,w,d],s,c)=>[palmX-sign*dy*.41+s*w,y+dy,z+c*d,fore,skin,handMap(.1,c),[780,511],.43,0,0,.84,.58,hand,sstep(.028,-.015,dy)]);

    mesh.rings(curve([[.011,.023,.031],[-.019,.028,.042],[-.055,.025,.045],[-.08,.019,.041],[-.09,.012,.035]]),20,
      ([t,w,d],s,c)=>[palmX+s*w,y+t,z+c*d,hand,skin,handMap(-t*10,c),[780,518],.62,0,0,.95,.58]);
    for(let i=0;i<5;i++){
      const thumb=i===4, len=[.071,.08,.076,.061,.067][i];
      mesh.rings(samples(10),10,(t,s,c)=>{
        const curl=t*t*(thumb?.013:.021);
        const r=(thumb?.013:.0106)*(1-t*.23)*Math.sqrt(1-t**10);
        return [palmX+s*r-sign*(curl+(thumb?.015:0)),y-(thumb?.025:.074)-len*t+curl*.31,
          z+(thumb?.031+.029*t:.032-.021*i)+c*r,hand,skin,handMap(.44+.3*t,c),[780,520],.28,0,0,.95-.15*bell(t-.5,.1)-.07*bell(t-.8,.07),.59];
      });
    }

    const leg=curve([[-.02,.046,.057],[.064,.082,.106],[.17,.092,.112],[.32,.09,.109],[.54,.082,.099],
      [.76,.074,.086],[.927,.073,.08],[1,.072,.08],[1.087,.069,.074],[1.21,.068,.078],
      [1.38,.067,.079],[1.62,.061,.071],[1.759,.059,.067],[1.82,.062,.071],[1.867,.057,.067],[1.89,.056,.063]],3);
    mesh.rings(leg,36,([t,w,d],s,c,a)=>{
      const [x,y,z]=limb(U,K,F,t);
      const flex=bell(t-1,.19), bunch=bell(t-1.79,.12);
      const ripple=.0019*Math.sin(7*a+3*t)+(.004*flex+.003*bunch)*Math.sin(t*57-3*s+2*c);
      const ox=sign*s, pocket=bell(t-.439,.18)*sstep(.45,.81,ox)*.007;
      const u=clamp(t/1.89);
      const shift=(f?44:48)+(f?3:14)*u;
      const radius=w*(f?297:327);
      const v=490+u*400;
      const px=profile-(f?22:26)*sstep(.7,1.65,t);
      const sw=sstep(.7,.22,Math.abs(c))*sstep(.37,.55,t);
      return [x-sign*.018*(1-u)+(w+ripple+pocket)*s,y,z+(d+ripple)*c-.009*bell(t-1.4,.2),t<.54?'hips':thigh,
        [front+sign*shift+s*radius-(sign<0&&!f?14*u:0),v],
        [px+c*d*279,501+u*388],[back-sign*shift-s*radius,490+u*403],
        sw,(1-sw)*sstep(.21,-.21,c),0,.99+.03*Math.cos(28*t),.86,t<.54?thigh:shin,t<.54?sstep(.04,.46,t):sstep(.77,1.2,t)];
    });
    // Hiking boots are sections across the heel, instep, tongue, toe box
    // and welt. The side photo is aligned to the rubber sole and eyelets.
    const [bx,,bz]=F;
    // Low-profile rubber lugs remain visible when the foot rolls off the ground.
    for(let i=0;i<10;i++){
      const offset=-.057+.0275*i;
      const span=.06*Math.sqrt(1-((offset-.064)/.148)**2);
      const lift=.009*sstep(.143,.212,offset);
      mesh.rings([[.014,1],[.002,1],[0,.87],[0,.001]],12,([high,size],s,c)=>
        [bx+sign*.054*offset+ease(s,.45)*span*size,high+lift,
          bz+offset+(.009*ease(c,.5)+.006*Math.abs(s))*size,boot,
          [front+51+s*7,608], [profile,594],[back,512],0,0,0,.75,.88]);
    }
    const bootRows=curve([[.164,-.008,.024,.03],[.175,-.008,.042,.052],[.176,-.008,.052,.061],[.157,-.007,.058,.069],
      [.114,.002,.059,.074],[.096,.016,.061,.087],[.079,.041,.063,.113],
      [.065,.062,.064,.14],[.048,.065,.066,.146],[.036,.064,.067,.147],
      [.033,.064,.069,.149],[.016,.064,.07,.15],[.008,.064,.067,.146],[.008,.064,.002,.002]],3);
    mesh.rings(bootRows,36,([y,mid,w,d],s,c)=>{
      const sole=y<.036, u=clamp((.163-y)/.161), z=mid+d*ease(c,.74);
      const sw=sstep(.93,.45,Math.abs(c));
      return [bx+w*ease(s,.85)+sign*.054*z,y+.009*sstep(.143,.212,z)*(1-sstep(.018,.056,y)),bz+z,boot,
        [front+sign*(f?46:64)+s*18-(sign<0&&!f?15:0),900+68*u],
        [(f?1219:862)+z*(f?385:434),909+62*u],
        [back-sign*(f?48:68)-s*18,906+63*u],sw,(1-sw)*sstep(.25,-.25,c),0,1,sole?.86:.58];
    });
  }
}
