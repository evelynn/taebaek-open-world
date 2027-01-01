// map.js — the paper map, minimap and turn-by-turn routing
import { THREE, clamp, lerp, TAU } from './core.js';
import { W, roadD, heightAt, polyD } from './world.js';
// In-game walks beyond the eastern end of road 785. Checked against
// terrain, water, parked cars and obstacles in tests/approaches.js.
const walks = new Map([
  ['연화폭포', [[573.82,862.58],[571.32,866.08],[595.82,1017.08],[627.82,1099.08]]],
  ['연화정', [[660.32,818.58],[677.32,859.58],[678.82,861.08]]]
]);
export const ICON = { station: ['역', '#1f5fa8'], station2: ['역', '#1f5fa8'], terminal: ['터', '#1f5fa8'], cityhall: ['시', '#6a4a8a'], gov: ['관', '#6a4a8a'], hospital: ['병', '#c0342b'], bank: ['₩', '#2f7a53'], hotel: ['숙', '#8a5a2b'], sauna: ['탕', '#c0603a'], church: ['✝', '#6b5a4a'], temple: ['卍', '#6b5a4a'], school: ['학', '#8a7a2a'], gas: ['유', '#c0342b'], mart: ['장', '#c0603a'], police: ['경', '#1d3f91'], pond: ['연', '#1c7f86'], park: ['공', '#3d7a3a'], peak: ['▲', '#5a4a3a'], monument: ['탑', '#5a4a3a'], pavilion: ['정', '#5a4a3a'], waterfall: ['폭', '#1c7f86'], culture: ['문', '#6a4a8a'], post: ['우', '#c0342b'], gym: ['체', '#3d7a3a'], court: ['법', '#6a4a8a'], substation: ['전', '#5a4a3a'], univ: ['대', '#8a7a2a'], hall: ['예', '#8a5a2b'], pc: ['PC', '#8a5a2b'], field: ['궁', '#3d7a3a'] };
export class MapUI {
  // A named pin marks the building, but arrival is measured at the door.
  // Camera markers and festival pins can also have a numeric fifth field.
  destination(pin) {
    if (W.poi.includes(pin)) {
      if(pin[0]==='station2' && pin[1]==='문곡역' && W.mungok) return [W.mungok.x,W.mungok.z];
      const door = W.b[pin[4]]?.door;
      if (door) return door;
      // Custom landmarks keep their public approach in the interaction list.
      const spot = pin[0]!=='peak' && W.spots.find(s => s.name===pin[1] && !s.tenants);
      if (spot) return [spot.x, spot.z];
    }
    return [pin[2], pin[3]];
  }
  // Keep the marker and arrival check at the actual destination. These
  // two trail approaches must end on the same side of the river as the pin.
  approach(pin) {
    if (W.poi.includes(pin) && walks.has(pin[1])) {
      return W.roads[785].p.at(-1);
    }
    return this.destination(pin);
  }
  entranceAt(x,z,scale) {
    if(scale<1.45)return null;
    let chosen,nearest=Infinity;
    for(const b of W.cellOf(W.bg,x,z)){
      if(!b.door || b.extra || b.retired)continue;
      const dist=Math.hypot(b.door[0]-x,b.door[1]-z)*scale;
      if(dist>=nearest || (dist>6 && polyD(b.p,x,z)>0))continue;
      nearest=dist;
      chosen=b;
    }
    if(!chosen)return null;
    const title=chosen.n || chosen.ten?.find(t=>!t.rep)?.t?.n || ['주택','주거 건물','상가','공동주택','공공시설','산업 시설'][chosen.t] || '건물';
    const floors=chosen.f>0?' · '+chosen.f+'층':'';
    return ['entrance',title+floors+' · 출입구',chosen.door[0],chosen.door[1]];
  }
  setPin(pin) {
    this.setWay(...this.destination(pin),pin[1]);
    if (W.poi.includes(pin) && walks.has(pin[1])) {
      this.end=this.nearRoad(...this.approach(pin));
      this.way.walk=[this.end.p,...walks.get(pin[1])];
    }
  }
  guide(x,z,driving) {
    const walk=!driving && this.way.walk;
    if (walk) {
      // Once off the road, trim the part already walked. The nearest street
      // to a hillside walker may be across the river.
      let best=16, remaining=null;
      for(let i=1;i<walk.length;i++) {
        const [a,b]=walk[i-1], dx=walk[i][0]-a, dz=walk[i][1]-b;
        const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz));
        const p=[a+t*dx,b+t*dz], d=Math.hypot(p[0]-x,p[1]-z);
        if(d<best) {best=d;remaining=[p,...walk.slice(i)];}
      }
      if(remaining) {this.route=remaining;return;}
    }
    this.plan(x,z,driving);
    if (walk && this.route) this.route.push(...walk.slice(1));
  }
  streetViews(g, v, project, width, height, state) {
    if (v.k < .45) return;
    // The camera marks the building. Navigation targets the pavement
    // outside the pictured door, never the centre of the footprint.
    const views = [
      [400,'plaza','태백역 광장','GS25'],
      [206,'206','광장로 16','태백김약국'],
      [575,'clinic','광장로 13'], [1209,'bank','광장로 18'], [1996,'road','광장로 상가'],
      [389,'389','태백로 968'], [123,'123','황지로 169','대황지약국'],
      [810,'coffee','황지로 164-1'], [6364,'6364','황지로 162-1'],
      [1144,'salon','황지로 모퉁이','내가본싸롱화']
    ];
    const d = v.dpr;
    const keepClear = [state, ...(state.marks || []), this.way].filter(Boolean).map(p => project(p.x,p.z));
    for (const [id, picture, label, name] of views) {
      const b = W.b[id], door = b?.ten?.find(e => !e.rep && (!name || e.t.n === name))?.door;
      if (!door) continue;
      const [x,z] = project(b.cx,b.cz);
      if (x < 10*d || z < 10*d || x > width-10*d || z > height-10*d) continue;
      if (this.hit.some(([a,c]) => Math.hypot(a-x/d,c-z/d)<22) ||
          keepClear.some(([a,c]) => Math.hypot(a-x,c-z)<22*d)) continue;
      g.save();
      g.translate(x,z);
      g.scale(d,d);
      g.fillStyle='#145957';
      g.strokeStyle='#fff9eb';
      g.lineWidth=1.6;
      g.beginPath(); g.arc(0,0,10,0,Math.PI*2); g.fill(); g.stroke();
      g.fillStyle=g.strokeStyle;
      g.fillRect(-6,-3.5,12,8);
      g.fillRect(-3,-5,6,2);
      g.fillStyle='#145957';
      g.beginPath(); g.arc(0,.4,2.8,0,Math.PI*2); g.fill();
      g.restore();
      this.hit.push([x/d,z/d,['streetView',label,door.x+.78*door.nx,door.z+.78*door.nz,picture]]);
    }
  }
  constructor() {
    const S=this.s=W.lowq ? .46 : .62;
    this.w=Math.round((W.x1-W.x0)*S);
    this.h=Math.round((W.z1-W.z0)*S);
    this.X=v=>(v-W.x0)*S;
    this.Z=v=>(v-W.z0)*S;
    this.way=this.route=null;
  }
  // Generate the visible patch in global pixel coordinates so adjacent
  // patches have the exact same relief as the full overview.
  reliefPatch(x,ox,oz,width,height) {
    const {w,h,s:S}=this;
    const im = x.createImageData(width,height), L = W.land; for (let j = Math.max(0,oz); j < Math.min(h,oz+height); j++) for (let i = Math.max(0,ox); i < Math.min(w,ox+width); i++) { const a = i / w * L.w | 0, b = j / h * L.h | 0, k = (b * L.w + a) * 4, wx = W.x0 + i / S, wz = W.z0 + j / S; const f = L.d[k] / 255, g = L.d[k + 1] / 255, p = L.d[k + 2] / 255; let r = 240, G = 233, B = 216; r = lerp(r, 171, f); G = lerp(G, 187, f); B = lerp(B, 142, f); r = lerp(r, 200, g); G = lerp(G, 212, g); B = lerp(B, 160, g); r = lerp(r, 226, p * (1 - f)); G = lerp(G, 218, p * (1 - f)); B = lerp(B, 204, p * (1 - f)); const e = heightAt(wx + 6, wz + 6) - heightAt(wx - 6, wz - 6), s = clamp(1 - e * .020, .72, 1.16), hh = heightAt(wx, wz) / 40, ct = Math.abs(hh - Math.round(hh)) < .018 + Math.abs(e) * .0012 ? .90 : 1, q = ((j-oz) * width + i-ox) * 4; im.data[q] = r * s * ct; im.data[q + 1] = G * s * ct; im.data[q + 2] = B * s * ct; im.data[q + 3] = 255; }
    return im;
  }
  overview() {
    if(this.c) return this.c;
    const c=document.createElement('canvas');
    c.width=this.w; c.height=this.h;
    const x=c.getContext('2d');
    x.lineJoin=x.lineCap='round';
    for(let j=0;j<this.h;j+=128) {
      x.putImageData(this.reliefPatch(x,0,j,this.w,Math.min(128,this.h-j)),0,j);
    }
    this.layers(x,W.b,W.roads);
    return this.c=c;
  }
  buildGraph() {
    // graph for routing
    this.adj = W.nodes.map(() => []); [...W.roads, ...W.over].forEach(r => { let c = r.len * (r.maj ? 1 : 1.55); if (!r.maj && !r.dk) sc: for (let d = 1; d < r.len; d += 1.5) { const q = W.polyAt(r, d); for (const b of W.cellOf(W.bg, q[0], q[1])) { const e = b.bb; if (q[0] > e[0] && q[0] < e[2] && q[1] > e[1] && q[1] < e[3] && polyD(b.p, q[0], q[1]) < -.4) { c = c * 3 + 150; break sc; } } } /* the survey has a house standing in it: a last resort */ this.adj[r.a].push([r.b, c, r, 1]); this.adj[r.b].push([r.a, c, r, -1]); });
  }
  // Draw in overview units so relief, entrances and markings remain locked
  // to their original map coordinates throughout zoom and pinch gestures.
  footprints(ctx,buildings,mini,scale) {
    const {X,Z,s:S}=this, detail=scale>1.25, pixel=S/scale;
    const fills=mini?['#41515a','#4c6068','#645954','#545d6a','#465f69','#535c62']:
      ['#d7c3aa','#e1cdb3','#dbac8f','#cbb9aa','#a2c0c0','#b2b9be'];
    ctx.save();
    ctx.lineJoin='round';
    for(const b of buildings){
      if(b.extra || b.retired)continue;
      ctx.beginPath();
      for(let i=0;i<b.p.length;i++){
        const [x,z]=b.p[i];
        if(i)ctx.lineTo(X(x),Z(z));else ctx.moveTo(X(x),Z(z));
      }
      ctx.closePath();
      if(detail){
        const offset=Math.min(2.15,.38+.26*(b.f||1))*S;
        ctx.save();ctx.translate(offset*.66,offset);
        ctx.fillStyle=mini?'#111d24':'#60432a38';ctx.fill();ctx.restore();
      }
      ctx.fillStyle=fills[b.t]||fills[0];ctx.fill();
      if(!detail)continue;
      ctx.strokeStyle=mini?'#94a3aa66':'#79695b9e';
      ctx.lineWidth=.85*pixel;ctx.stroke();
      if(mini)continue;
      // Light the edges according to the azimuth of each footprint.
      for(let i=0;i<b.p.length;i++){
        const [ax,az]=b.p[i],[bx,bz]=b.p[(i+1)%b.p.length];
        const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
        if(len<2.1)continue;
        const d=Math.min(.37,1/scale);
        const ux=dz*d/len,uz=-dx*d/len;
        ctx.strokeStyle=dx-dz<0?'#fff6dbad':'#74594747';
        ctx.lineWidth=d*S;
        ctx.beginPath();ctx.moveTo(X(ax+ux),Z(az+uz));ctx.lineTo(X(bx+ux),Z(bz+uz));ctx.stroke();
      }
    }
    ctx.restore();
  }
  landmarks(ctx,buildings,roads,mini,scale,bounds) {
    const {X,Z,s:S}=this;
    const [left,top,right,bottom]=bounds;
    const within=(x,z)=>x>=left && z>=top && x<=right && z<=bottom;
    ctx.save();
    ctx.lineCap='butt';
    // Crosswalks and roadside trees come from the 3D road builder.
    for(const pts of W.zebP||[]){
      const [x,z]=pts[2];
      if(!within(x,z))continue;
      ctx.strokeStyle=mini?'#364d59a0':'#886a4d94';
      ctx.setLineDash([.51*S,.45*S]);ctx.lineWidth=3.4*S;
      ctx.beginPath();ctx.moveTo(X(pts[0][0]),Z(pts[0][1]));
      ctx.lineTo(X(pts.at(-1)[0]),Z(pts.at(-1)[1]));ctx.stroke();
    }
    ctx.setLineDash([]);
    for(const r of roads){
      if(!r.oneWay || r.len<18 || r.walkOnly)continue;
      const [x,z,dx,dz]=W.polyAt(r,r.len*.34);
      ctx.save();ctx.translate(X(x),Z(z));ctx.rotate(Math.atan2(dz,dx)+(r.oneWay<0?Math.PI:0));
      ctx.strokeStyle=mini?'#253942':'#8c6944';ctx.lineWidth=.66*S;
      ctx.beginPath();ctx.moveTo(-2*S,0);ctx.lineTo(2*S,0);ctx.moveTo(.4*S,-1.35*S);
      ctx.lineTo(2*S,0);ctx.lineTo(.4*S,1.35*S);ctx.stroke();ctx.restore();
    }
    if(!mini){
      for(const [x,z] of W.pits||[]){
        if(!within(x,z))continue;
        ctx.fillStyle='#66735c56';ctx.beginPath();ctx.arc(X(x+.42),Z(z+.52),1.42*S,0,TAU);ctx.fill();
        ctx.fillStyle='#80a478';ctx.beginPath();ctx.arc(X(x),Z(z),1.35*S,0,TAU);ctx.fill();
        ctx.fillStyle='#b6c994';ctx.beginPath();ctx.arc(X(x-.33),Z(z-.35),.86*S,0,TAU);ctx.fill();
      }
      if(scale>=1.45)for(const b of buildings){
        if(!b.door || b.retired || b.extra)continue;
        const [x,z]=b.door;
        if(!within(x,z))continue;
        const radius=S*Math.max(.6,1.65/scale);
        ctx.beginPath();ctx.arc(X(x),Z(z),radius,0,TAU);
        ctx.fillStyle='#784930';ctx.fill();ctx.lineWidth=.84*S/scale;ctx.strokeStyle='#fff7e8';ctx.stroke();
      }
    }
    ctx.restore();
  }
  vehicles(ctx,x,z,k,radius,mini){
    if(!this.traffic)return;
    const draw=v=>{
      if(!v.T || Math.abs(v.x-x)>radius || Math.abs(v.z-z)>radius ||
          (v.x-x)**2+(v.z-z)**2<12)return;
      const w=v.T.W*k,l=v.T.L*k;
      ctx.save();ctx.translate((v.x-x)*k,(v.z-z)*k);ctx.rotate(-v.yaw);
      ctx.fillStyle=mini?'#18323b':v.parked?'#746e62':'#405968';
      ctx.beginPath();ctx.roundRect(-w,-l,2*w,2*l,w*.42);ctx.fill();
      ctx.fillStyle=mini?'#b4e6e0':v.parked?'#efe5cf':'#b7d7db';
      ctx.fillRect(-w*.77,-l*.68,w*1.54,l*1.31);
      ctx.fillStyle=mini?'#fff7bb':'#ffca6a';
      ctx.fillRect(-w*.67,l*.69,1.34*w,.2*l);ctx.restore();
    };
    if(!mini && k>=3.4)for(const v of this.traffic.parked)draw(v);
    for(const v of this.traffic.cars)draw(v);
  }
  layers(x,buildings,roads,mini=false,scale=this.s,bounds) {
    const {X,Z,s:S}=this;
    x.lineJoin=x.lineCap='round';
    const line = (p, wd, c, d) => { x.strokeStyle = c; x.lineWidth = wd; x.setLineDash(d || []); x.beginPath(); p.forEach((q, i) => i ? x.lineTo(X(q[0]), Z(q[1])) : x.moveTo(X(q[0]), Z(q[1]))); x.stroke(); x.setLineDash([]); };
    const pathWidth=bounds?Math.max(.45*S,1.45*S/scale):1.35;
    const dash=bounds?[S*3,S*2]:[4,3];
    for(const t of W.trails)line(t.p,pathWidth,'#a0643c',dash);
    this.footprints(x,buildings,mini,scale);
    for (const v of W.rivers) line(v.q, v.hw * 2 * S, mini?'#36758f':'#6fa9c0'); x.fillStyle = mini?'#347993':'#4f9fb0'; for (const p of W.ponds) { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(X(q[0]), Z(q[1])) : x.moveTo(X(q[0]), Z(q[1]))); x.fill(); }
    const border=bounds?Math.max(.51*S,1.7*S/scale):1.8;
    const K = mini ? {
      s:['#23313c','#899393'], r:['#21313a','#a1adab'], m:['#172831','#d6d6c4'],
      p:['#172831','#dfd7bd'], t:['#172831','#eee4ce']
    } : { s: ['#c9bca4', '#fffaf0'], r: ['#b9a98d', '#fffdf6'], m: ['#a48d66', '#fff6d8'], p: ['#a8713a', '#f7c877'], t: ['#a8513a', '#f2a07c'] }; for (const o of [0, 1]) for (const c of 'srmpt') for (const r of roads) if (r.c === c) { if (r.trail || r.walkOnly && !r.campus) { if(o) line(r.p,pathWidth,mini?'#94ab9c':r.trail?'#a0643c':'#968779',dash); } else line(r.p,r.w*2*S+(o?0:border),K[c][o]); }
    if(bounds && !mini && scale>2) for(const r of roads){
      if(!r.maj || r.oneWay || r.walkOnly || r.len<12)continue;
      line(r.p,Math.max(.13*S,.75*S/scale),'#c899538c');
    }
    for (const o of [0, 1]) for (const r of W.over) line(r.p, r.w * 2 * S + (o ? 0 : border*1.7), o ? '#fff6d8' : '#7d6a4c'); const railWidth=scale>1.25?S*2.5:3.4;
    line(W.rail,railWidth,mini?'#76808a':'#665d56');
    line(W.rail,railWidth*.53,'#f4efe4',[railWidth*1.8,railWidth*1.8]);
    if(bounds)this.landmarks(x,buildings,roads,mini,scale,bounds);
  }
  // Redraw only the nearby vector features at the native minimap scale.
  // The extra margin lets the player cross a street without rebuilding it.
  localMap(x,z,scale) {
    const m=this.local??={canvas:document.createElement('canvas'),relief:document.createElement('canvas')};
    if(m.scale===scale && Math.max(Math.abs(m.x-x),Math.abs(m.z-z))<30) return m;
    const radius=156, size=Math.ceil(2*radius*scale);
    Object.assign(m,{x,z,scale,radius});
    if(m.canvas.width!==size) m.canvas.width=m.canvas.height=size;
    const ctx=m.canvas.getContext('2d');
    ctx.clearRect(0,0,size,size);
    this.detail(ctx,m.relief,x,z,size/(radius*2),true);
    return m;
  }
  detail(ctx,patch,x,z,scale,mini=false) {
    const {width,height}=ctx.canvas, rx=width/(2*scale), rz=height/(2*scale);
    const x0=this.X(x-rx), z0=this.Z(z-rz), factor=scale/this.s;
    const i=Math.floor(x0)-1, j=Math.floor(z0)-1;
    const w=Math.ceil(width/factor)+4, h=Math.ceil(height/factor)+4;
    if(patch.width!==w) patch.width=w;
    if(patch.height!==h) patch.height=h;
    const base=patch.getContext('2d');
    if(patch.left!==i || patch.top!==j || patch.pw!==w || patch.ph!==h) {
      base.putImageData(this.reliefPatch(base,i,j,w,h),0,0);
      Object.assign(patch,{left:i,top:j,pw:w,ph:h});
    }
    ctx.save();
    ctx.scale(factor,factor);
    ctx.translate(-x0,-z0);
    ctx.beginPath();
    ctx.rect(0,0,this.w,this.h);
    ctx.clip();
    if(mini) {
      ctx.fillStyle='#17252e';
      ctx.fillRect(i,j,w,h);
      ctx.globalAlpha=.055;
      ctx.drawImage(patch,i,j);
      ctx.globalAlpha=1;
    } else ctx.drawImage(patch,i,j);
    const near=W.b.filter(b=>b.bb[0]<=x+rx && b.bb[2]>=x-rx && b.bb[1]<=z+rz && b.bb[3]>=z-rz);
    if(!mini)this.visibleBuildings=near;
    const roads=W.roads.filter(r=>{
      const d=r.w+2+r.len;
      return Math.abs(x-r.p[0][0])<=rx+d && Math.abs(z-r.p[0][1])<=rz+d;
    });
    this.layers(ctx,near,roads,mini,scale,[x-rx,z-rz,x+rx,z+rz]);
    ctx.restore();
  }
  nearRoad(x, z, driving=false) { let b = null, bd = 1e9; for (const r of W.roads) if(!driving || !r.walkOnly) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], c = r.p[i], dx = c[0] - a[0], dz = c[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd) { bd = d; b = { x, z, r, i, t, p: [a[0] + dx * t, a[1] + dz * t], d: r.s[i - 1] + t * (r.s[i] - r.s[i - 1]) }; } } return b; }
  setWay(x, z, label) { this.way = { x, z, label }; this.end = this.nearRoad(x, z); this.route = null; this.rt = 0; } clearWay() { this.way = this.route = null; }
  plan(px, pz, driving=false) {
    if(!this.adj) this.buildGraph();
    const A=this.nearRoad(px,pz,driving);
    const B=driving && this.end?.r.walkOnly ? this.nearRoad(this.end.x,this.end.z,true) : this.end;
    const allowed=(r,s)=>!driving || !r.walkOnly && (!r.oneWay || r.oneWay===s); this.route = null;
    if (!A || !B) return;
    if (A.r === B.r && allowed(A.r,A.d<=B.d?1:-1)) {
      const bends = A.i <= B.i ? A.r.p.slice(A.i, B.i) : A.r.p.slice(B.i, A.i).reverse();
      this.route = [A.p, ...bends, B.p];
      return;
    } const D = new Map(), P = new Map(), Q = []; const push = (n, d, f) => { if (d < (D.get(n) ?? 1e9)) { D.set(n, d); P.set(n, f); Q.push([d, n]); } };
    if(allowed(A.r,-1)) push(A.r.a,A.d,null);
    if(allowed(A.r,1)) push(A.r.b,A.r.len-A.d,null);
    let go=null, best=Infinity; for (let it = 0; it < 4000 && Q.length; it++) { let k = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[k][0]) k = i; const [d, n] = Q.splice(k, 1)[0]; if (d > D.get(n)) continue; if(d>=best) break;
      const last=n===B.r.a && allowed(B.r,1)?B.d:n===B.r.b && allowed(B.r,-1)?B.r.len-B.d:Infinity;
      if(d+last<best){go=n;best=d+last;}
      for(const [m,c,r,s] of this.adj[n]) if(allowed(r,s)) push(m,d+c,[n,r,s]); } if (go === null) return; let out = [B.p]; const tail = go === B.r.a ? B.r.p.slice(0, B.i).reverse() : B.r.p.slice(B.i); out.push(...tail); let n = go; while (P.get(n)) { const [m, r, s] = P.get(n); out.push(...(s > 0 ? [...r.p].reverse() : r.p)); n = m; } const head = n === A.r.a ? A.r.p.slice(0, A.i) : A.r.p.slice(A.i).reverse(); out.push(...head, A.p); this.route = out.reverse(); }
  path(x0, z0, x1, z1, driving=false) { const w = this.way, r = this.route, e = this.end; this.end = this.nearRoad(x1, z1); this.route = null; this.plan(x0, z0, driving); const o = this.route; this.route = r; this.end = e; return o; }
  tick(dt, x, z, driving=false) { if (!this.way) return; if(this.driving!==driving){this.driving=driving;this.rt=0;} this.rt -= dt; if (this.rt <= 0) { this.rt = 1.2; this.guide(x, z, driving); } if (Math.hypot(this.way.x - x, this.way.z - z) < 9 && !this.way.keep) return 'arrive'; }
  mini(cv, s) { const g = cv.getContext('2d'), D = cv.width, R = D / 2, zoom = (s.fast ? 1.05 : 1.75) * D / 210 / this.s; g.save(); g.clearRect(0, 0, D, D); g.beginPath(); g.arc(R, R, R - 1, 0, TAU); g.clip(); g.fillStyle = '#20313c'; g.fillRect(0, 0, D, D); g.translate(R, R * 1.18); g.rotate(s.yaw - Math.PI); g.scale(zoom * this.s, zoom * this.s); g.translate(-s.x, -s.z); const local=this.localMap(s.x,s.z,zoom*this.s);
    g.drawImage(local.canvas,local.x-local.radius,local.z-local.radius,2*local.radius,2*local.radius);
    g.save();g.translate(s.x,s.z);this.vehicles(g,s.x,s.z,1,118,true);g.restore();
    if (this.route) { g.strokeStyle = '#855515'; g.lineWidth = 5.5; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); this.route.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); g.strokeStyle='#ffbc39'; g.lineWidth=3.6; g.stroke(); } const pin = (x, z, c, t, r = 7.5, required=true) => { let dx = x - s.x, dz = z - s.z; // The player sits below the centre. Intersect the bearing ray with
      // the visible circle instead of clamping around the player.
      const l=Math.hypot(dx,dz), scale=zoom*this.s;
      if(l>0) {
        const angle=s.yaw-Math.PI, off=R*.18;
        const ux=(Math.cos(angle)*dx-Math.sin(angle)*dz)/l;
        const uz=(Math.sin(angle)*dx+Math.cos(angle)*dz)/l;
        const along=off*uz;
        const edge=R-(r+2)*D/210;
        let limit=Math.sqrt(edge*edge-off*off+along*along)-along;
        // Stop just short of the compass if it crosses the same bearing.
        const ring=R-12*D/210, nx=-Math.sin(s.yaw)*ring, nz=Math.cos(s.yaw)*ring-off;
        const cross=nx*uz-nz*ux, gap=(r+10.5)*D/210, dot=nx*ux+nz*uz;
        if(dot>0 && Math.abs(cross)<gap)
          limit=Math.min(limit,dot-Math.sqrt(gap*gap-cross*cross));
        const visible=limit/scale;
        if(l>visible) {
          if(!required) return;
          dx*=visible/l;
          dz*=visible/l;
        }
      } g.save(); g.translate(s.x + dx, s.z + dz); g.rotate(-s.yaw + Math.PI); const k = D / 210 / (zoom * this.s); g.scale(k, k); g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.stroke(); if (t) { g.fillStyle = '#fff'; g.font = '800 9.5px "Noto Sans KR",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, .5); } g.restore(); }; for (const p of W.poi) { const I = ICON[p[0]]; if (I && Math.hypot(p[2] - s.x, p[3] - s.z) < 175 / (s.fast ? .6 : 1)) pin(p[2], p[3], I[1], I[0], 7.5, false); } for (const m of s.marks || []) pin(m.x, m.z, m.c, m.t, m.r || 8.5); if (this.way) pin(this.way.x, this.way.z, '#a6680a', '★', 9); g.restore(); g.save(); g.translate(R, R * 1.18); g.rotate(s.yaw - s.head); g.fillStyle = '#fff'; g.strokeStyle = '#1c1a17'; g.lineWidth = 2 * D / 210; g.beginPath(); const u = D / 210; g.moveTo(0, -10 * u); g.lineTo(7 * u, 8 * u); g.lineTo(0, 4.5 * u); g.lineTo(-7 * u, 8 * u); g.closePath(); g.stroke(); g.fill(); g.restore(); const n = s.yaw, nx = R - Math.sin(n) * (R - 12 * u), ny = R + Math.cos(n) * (R - 12 * u); g.fillStyle = '#b3261e'; g.beginPath(); g.arc(nx, ny, 8.5 * u, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.font = `800 ${10 * u}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx, ny + .5); }
  // Keep the static vector layer a short pan ahead of the viewport. Pins,
  // vehicles, route, text and hit tests stay live. Limit the backing store.
  district(ctx,x,z,k){
    const {width:w,height:h}=ctx.canvas;
    const patch=this.detailPatch??=document.createElement('canvas');
    const pad=Math.min(128,Math.round(Math.min(w,h)*.17));
    if((w+pad*2)*(h+pad*2)>2400000){
      this.districtCache=null;
      return this.detail(ctx,patch,x,z,k);
    }
    const c=this.districtCache??={canvas:document.createElement('canvas')};
    if(c.k!==k || c.w!==w || c.h!==h || Math.abs(c.x-x)*k>pad || Math.abs(c.z-z)*k>pad){
      const layer=c.canvas;
      if(layer.width!==w+2*pad)layer.width=w+2*pad;
      if(layer.height!==h+2*pad)layer.height=h+2*pad;
      const ink=layer.getContext('2d');
      ink.clearRect(0,0,layer.width,layer.height);
      this.detail(ink,patch,x,z,k);
      Object.assign(c,{x,z,k,w,h});
    }
    ctx.drawImage(c.canvas,Math.round((c.x-x)*k)-pad,Math.round((c.z-z)*k)-pad);
  }
  big(cv, v, s) { const g = cv.getContext('2d'), w = cv.width, h = cv.height, dp = v.dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#d9cfb8'; g.fillRect(0, 0, w, h); const k = v.k * dp; const T = (x, z) => [(x - v.x) * k + w / 2, (z - v.z) * k + h / 2]; const o = T(W.x0, W.z0); g.imageSmoothingQuality = 'high';
    if(k>this.s*1.8) this.district(g,v.x,v.z,k);
    else g.drawImage(this.overview(),o[0],o[1],(W.x1-W.x0)*k,(W.z1-W.z0)*k);
    if(v.k>=1.45){
      g.save();g.translate(w/2,h/2);this.vehicles(g,v.x,v.z,k,Math.max(w,h)/(2*k),false);g.restore();
    }
    g.strokeStyle = '#6b5a44'; g.lineWidth = 3 * dp; g.strokeRect(o[0], o[1], (W.x1 - W.x0) * k, (W.z1 - W.z0) * k); if (this.route) { g.strokeStyle = 'rgba(123,63,184,.92)'; g.lineWidth = 5 * dp; g.lineJoin = g.lineCap = 'round'; g.beginPath(); this.route.forEach((p, i) => i ? g.lineTo(...T(...p)) : g.moveTo(...T(...p))); g.stroke(); } g.textAlign = 'center'; g.textBaseline = 'middle'; if (v.k > .42) { const seen = new Map(); g.font = `600 ${11.5 * dp}px "Noto Sans KR",sans-serif`; for (const r of W.roads) { if (!r.n || r.len < 60) continue; const m = W.polyAt(r, r.len / 2), q = T(m[0], m[1]), L = seen.get(r.n) || []; if (q[0] < 0 || q[1] < 0 || q[0] > w || q[1] > h || L.some(a => Math.hypot(a[0] - q[0], a[1] - q[1]) < 260 * dp)) continue; L.push(q); seen.set(r.n, L); g.save(); g.translate(...q); let a = Math.atan2(m[3], m[2]); if (Math.abs(a) > Math.PI / 2) a += Math.PI; g.rotate(a); g.strokeStyle = '#fffaf0'; g.lineWidth = 3.5 * dp; g.strokeText(r.n, 0, 0); g.fillStyle = '#4a3d2c'; g.fillText(r.n, 0, 0); g.restore(); } } this.hit = [];
    const labels = [], occupied = [];
    for (const p of W.poi) {
      const I = ICON[p[0]];
      if (!I) continue;
      const [x,y] = T(p[2],p[3]), r=10*dp;
      const big = ['station','pond','monument','cityhall','peak','terminal','waterfall','pavilion','temple'].includes(p[0]);
      if (v.k < .33 && !big) continue;
      g.fillStyle=I[1]; g.beginPath(); g.arc(x,y,r,0,TAU); g.fill();
      g.strokeStyle='#fffaf0'; g.lineWidth=2*dp; g.stroke();
      g.fillStyle='#fff'; g.font=`800 ${11*dp}px "Noto Sans KR",sans-serif`;
      g.fillText(I[0],x,y+.5);
      this.hit.push([x/dp,y/dp,p]);
      occupied.push([x,y,11*dp,11*dp]);
      if (v.k>.62 || big) labels.push([p[1],x,y]);
    }
    // Reserve all icons before placing labels, including later entries in W.poi.
    // Try either side of a crowded block before hiding a name at low zoom.
    g.font=`700 ${12*dp}px "Noto Sans KR",sans-serif`;
    g.strokeStyle='#fffaf0'; g.fillStyle='#2d241a'; g.lineWidth=4*dp;
    for (const [name,x,y] of labels) {
      const hw=g.measureText(name).width/2+2*dp, hh=8*dp, gap=13*dp;
      const offsets=[[0,hh+gap],[0,-hh-gap],[hw+gap,0],[-hw-gap,0]];
      for (const [dx,dy] of offsets) {
        const a=x+dx, b=y+dy;
        if(occupied.some(([u,t,r,h])=>Math.abs(a-u)<hw+r && Math.abs(b-t)<hh+h)) continue;
        occupied.push([a,b,hw,hh]);
        g.strokeText(name,a,b); g.fillText(name,a,b);
        break;
      }
    }
    this.streetViews(g, v, T, w, h, s);
    if(v.k>=3.2){
      // Names stay subordinate to pins, waypoints and the player. Keep the
      // text inside the registered footprint instead of spilling into roads.
      for(const [x,y] of this.hit)occupied.push([x*dp,y*dp,12*dp,12*dp]);
      for(const p of [s,...(s.marks||[]),this.way])if(p)occupied.push([...T(p.x,p.z),17*dp,17*dp]);
      g.save();
      g.font='600 '+(11*dp)+'px "Noto Sans KR",sans-serif';
      g.strokeStyle='#fff9edc7';g.fillStyle='#553f34';g.lineWidth=2.8*dp;
      for(const b of this.visibleBuildings||[]){
        if(b.extra || b.retired || b.t<2)continue;
        const label=b.n || b.ten?.find(t=>!t.rep)?.t?.n;
        if(!label || label.length>14)continue;
        const [x,y]=T(b.cx,b.cz),hw=g.measureText(label).width*.5+2*dp,hh=7*dp;
        if(x<hw || x>w-hw || y<hh || y>h-hh)continue;
        for(const off of [0,21,-21]){
          const yy=y+off*dp;
          if(occupied.some(([u,t,r,l])=>Math.abs(x-u)<hw+r && Math.abs(yy-t)<hh+l))continue;
          if([-1,0,1].some(i=>polyD(b.p,b.cx+i*hw/k,b.cz+off/v.k)>0))continue;
          g.strokeText(label,x,yy);g.fillText(label,x,yy);
          occupied.push([x,yy,hw,hh]);break;
        }
      }
      g.restore();
    }
    for (const m of s.marks || []) { const q = T(m.x, m.z); if (m.t==='축' && m.name) {
      if (this.hit.some(([x,z])=>Math.hypot(x-q[0]/dp,z-q[1]/dp)<21)) continue;
      this.hit.push([q[0]/dp,q[1]/dp,['festival',m.name,m.x,m.z]]);
    } g.fillStyle = m.c; g.beginPath(); g.arc(q[0], q[1], 9 * dp, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * dp; g.stroke(); g.fillStyle = '#fff'; g.font = `800 ${11 * dp}px sans-serif`; g.fillText(m.t || '', q[0], q[1] + .5); } if (this.way) { const q = T(this.way.x, this.way.z); g.fillStyle = '#7b3fb8'; g.font = `900 ${28 * dp}px sans-serif`; g.strokeStyle = '#fff'; g.lineWidth = 5 * dp; g.strokeText('★', q[0], q[1]); g.fillText('★', q[0], q[1]); } const q = T(s.x, s.z); g.save(); g.translate(...q); g.rotate(Math.PI - s.head); g.fillStyle = '#c0261c'; g.strokeStyle = '#fff'; g.lineWidth = 3 * dp; g.beginPath(); g.moveTo(0, -14 * dp); g.lineTo(10 * dp, 11 * dp); g.lineTo(0, 6 * dp); g.lineTo(-10 * dp, 11 * dp); g.closePath(); g.stroke(); g.fill(); g.restore(); }
}
