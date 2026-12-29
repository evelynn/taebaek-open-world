// station_yard.js — the square in front of 태백역, after photographs of 2007, 2011, the early 2010s and 2026: asphalt up to the station kerb, a round
// planted island in the middle with a yellow and black kerb, a glass canopy along the entrance, the taxi rank under it, yellow-topped railings
import { THREE, clamp, lerp, TAU, rng, boulder } from './core.js';
import { W, heightAt, roadD } from './world.js';
import { modelGeo } from './models.js';
import { STN } from './grounds.js';
import { Yard, MATS, words, lamp, WHITE, YEL } from './yardkit.js';

/** the sign of today: open letters on the roof and a clock on the tiled block, where the half-moon and the blue letters used to be */
export function renewStation() { const g = modelGeo('station'), p = g.attributes.position; if (g.renewed) return; g.renewed = 1; for (const [a, b] of [[40516, 47917], [39702, 40287]]) for (let i = a; i <= b; i++) p.setXYZ(i, -3.7, 12, 1.6); }

// Use the live street survey for the city and transfer maps, each at
// its own scale. Both panels face the square and have north at the top.
function stationMap(ctx,transfer) {
  const cx=transfer?12:330, cz=transfer?-1290:-1120, scale=transfer?2.45:.43;
  const X=x=>320+(x-cx)*scale, Z=z=>270+(z-cz)*scale;
  function trace(points) {
    ctx.beginPath();
    for(const [x,z] of points) ctx.lineTo(X(x),Z(z));
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(26,112,588,318);
  ctx.clip();
  ctx.fillStyle='#e8e3cc';
  ctx.fillRect(26,112,588,318);
  ctx.fillStyle='#bdb49e';
  for(const b of W.b) {
    if(b.retired || Math.abs(b.cx-cx)*scale>410 || Math.abs(b.cz-cz)*scale>255) continue;
    trace(b.p);
    ctx.fill();
  }
  ctx.lineJoin=ctx.lineCap='round';
  ctx.strokeStyle='#599eb3';
  for(const river of W.rivers) {
    ctx.lineWidth=river.hw*scale*2;
    trace(river.q);
    ctx.stroke();
  }
  for(const major of [false,true]) for(const road of W.roads) {
    if(!!road.maj!==major || road.walkOnly) continue;
    const [x,z]=road.p[0];
    if(Math.abs(x-cx)>300/scale+road.len || Math.abs(z-cz)>170/scale+road.len) continue;
    ctx.strokeStyle=major?'#dd9943':'#fffdf2';
    ctx.lineWidth=Math.max(major?5:2,road.w*scale*1.65);
    trace(road.p);
    ctx.stroke();
  }
  trace(W.rail);
  ctx.lineWidth=8;
  ctx.strokeStyle='#364755';
  ctx.stroke();
  ctx.setLineDash([8,8]);
  ctx.lineWidth=3;
  ctx.strokeStyle='#f4f3ef';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font='800 25px "Noto Sans KR",sans-serif';
  ctx.textBaseline='middle';
  for(const [kind,name,x,z] of W.poi) {
    if(!['station','terminal','pond','monument'].includes(kind)) continue;
    const a=X(x), b=Z(z), label=kind==='station'?'태백역':name;
    if(a<40 || a>600 || b<126 || b>415) continue;
    ctx.fillStyle=kind==='station'?'#ad2524':'#173853';
    ctx.beginPath();ctx.arc(a,b,10,0,TAU);ctx.fill();
    const width=ctx.measureText(label).width+20;
    const left=clamp(a-width/2,32,608-width);
    const top=kind==='station'||b<167?b+15:b-51;
    ctx.fillRect(left,top,width,36);
    ctx.fillStyle='#fff';
    ctx.fillText(label,left+10,top+17);
  }
  ctx.restore();
}

export function stationYard(K, spot) {
  const st = K.st, yb = st.y, yaw = Math.atan2(STN.N[0], STN.N[1]), F = (u, v) => STN.X(u, v), Y = new Yard(K.scene, F), g = K.bag, R = rng(1962), at = (u, v, h) => { const q = F(u, v); return [q[0], heightAt(...q) + h, q[1]]; }, bx = (c, u, h, v, hu, hh, hv, a = 0) => g.c(c).box(...at(u, v, h), hu, hh, hv, yaw + a), fl = (c, u, h, v, hu, hh, hv) => { const q = F(u, v); g.c(c).box(q[0], yb + h, q[1], hu, hh, hv, yaw); }, T = .14, clear = (u, v, r) => { const q = F(u, v); (W.clearC = W.clearC || []).push([...q, r]); W.bareC.push([...q, r]); };
  for (const [u, v, r] of [[-7, 33, 9], [6, 28, 8], [18, 22, 6], [-16, 15, 9], [-2, 14, 10], [12, 12, 10], [36, 11, 9], [44, 11, 8]]) clear(u, v, r);
  // ------------------------------------------------------------- the pavement along the building and its kerb
  const kv = [[-24.6, 7.4], [-20.2, 13.8], [-19, 14.5], [17.3, 14.5], [18.7, 13.8], [20.3, 11.3], [21.5, 6.2], [22.3, 2.2]], vk = u => { for (let i = 1; i < kv.length; i++) if (u <= kv[i][0]) return lerp(kv[i - 1][1], kv[i][1], clamp((u - kv[i - 1][0]) / (kv[i][0] - kv[i - 1][0]))); return 2; }, vi = u => u < -11.05 ? 2.6 : u < -2.55 ? 5.6 : u < 6.75 ? 8.85 : 1.95;
  const us = new Set([-11.05, -2.55, 6.75]); for (let u = -24.6; u < 22.3; u += .9) us.add(u); for (const q of kv) us.add(q[0]); const U = [...us].sort((a, b) => a - b);
  const pg = Y.geo('blocks', () => MATS.block('stpave', '#7b7a77', '#989690', '#7c665d', `{ float tl=max(step(abs(vQ.x-2.),.30)*step(8.8,vQ.y),step(abs(vQ.y-13.62),.30)*step(-4.4,vQ.x)*step(vQ.x,8.6)); vec2 dt=fract(vQ/.0667)-.5; c=mix(c,vec3(.52,.33,.055)*(.85+.3*h)+.10*smoothstep(.32,.2,length(dt))*nr,tl); }`), { uvOnly: 1, flat: 1 });
  Y.pave(pg, U, vi, u => vk(u) - .14, T); const kp = []; for (const q of kv) kp.push(q); Y.edge(kp, T + .005, '#a8a59d', 1);
  for (let i = 1; i < U.length; i++) { const a = U[i - 1], b = U[i], q = [[a, vi(a + .01)], [b, vi(b - .01)], [b, vk(b)], [a, vk(a)]].map(e => F(...e)); W.platforms.push({ p: q, y: 0, f: (x, z) => heightAt(x, z) + T }); }
  // ------------------------------------------------------------- glass canopy on dark steel in front of the entrance block, the taxi rank under its west half
  { const u0 = -7.4, u1 = 8.6, v0 = 9.6, v1 = 13.3, H = 3.15, gl = Y.geo('glass', () => new THREE.MeshPhysicalMaterial({ color: 0xa9c4c4, roughness: .12, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }), { uvOnly: 1, order: 820 }), hh = v => H + .10 + (v - v0) * .06, L = (u, h, v) => { const q = F(u, v); return [q[0], yb + h, q[1]]; };
    for (let u = u0 + .5; u < u1; u += 3) { for (const v of [v0 + .25, v1 - .25]) { const q = F(u, v), y0 = Math.max(heightAt(...q) + T, u > -3 && u < 7 ? yb : -99); g.c('#3a4044').tube([q[0], y0 - .05, q[1]], [q[0], yb + hh(v) - .14, q[1]], .055, .055, 10); g.box(q[0], y0 + .02, q[1], .13, .015, .13, yaw); W.addSolid(...q, .1, 3, 'post'); } g.c('#3a4044').tube(L(u, hh(v0) - .1, v0), L(u, hh(v1) - .1, v1), .05, .05, 6); }
    for (const v of [v0, v1]) g.c('#343a3e').tube(L(u0, hh(v) - .05, v), L(u1, hh(v) - .05, v), .055, .055, 8); for (let u = u0; u <= u1 + .01; u += 1) g.c('#4a5156').tube(L(u, hh(v0), v0), L(u, hh(v1), v1), .02, .02, 5); gl.face(L(u0, hh(v0) + .03, v0), L(u1, hh(v0) + .03, v0), L(u1, hh(v1) + .03, v1), L(u0, hh(v1) + .03, v1), [0, 1, 0]);
    const s = F(5.6, v1 + .10); g.c('#23282c').box(s[0], yb + 3.02, s[1], 1.75, .24, .05, yaw); K.board(words([['택시승강장  TAXI', 84, .5, .54, 800]], 1024, 140, '#23282c', '#f1efe6'), ...(q => [q[0], yb + 3.02, q[1]])(F(5.6, v1 + .16)), 3.4, .46, yaw, { g: .9 });
    for (const u of [-5.4, 7.0]) { const q = F(u, 11.0); if (u < 0) K.bench(q[0], heightAt(...q) + T, q[1], yaw); }
    for (const u of [-5.5, -1, 3.5, 7.6]) K.arcL.push(L(u, 2.9, 11.6)); }
  // ------------------------------------------------------------- roof letters and the clock
  { const q = (u, h, v) => { const p = F(u, v); return [p[0], yb + h, p[1]]; }, tx = words([['태백역', 200, .5, .36, 900], ['Taebaek Station  太白驛', 62, .5, .82, 800]], 768, 330, '', '#23478f'); for (const s of [1, -1]) K.board(tx, ...q(-4.6, 14.95, 1.6 + s * .06), 5.2, 2.23, yaw + (s < 0 ? Math.PI : 0), { tr: 1, g: 1.4 }); g.c('#8f979b'); for (const h of [13.85, 14.5, 15.3, 15.95]) g.tube(q(-7.2, h, 1.6), q(-2.0, h, 1.6), .018, .018, 4); for (const u of [-7.1, -4.6, -2.1]) { g.tube(q(u, 11.2, 1.6), q(u, 16.0, 1.6), .035, .035, 5); g.tube(q(u, 11.2, .2), q(u, 13.6, 1.6), .025, .025, 5); }
    K.board(words([], 256, 256, '', '#fff', x => { x.fillStyle = '#1b2f5c'; x.beginPath(); x.arc(128, 128, 124, 0, TAU); x.fill(); x.fillStyle = '#2f6fb0'; x.beginPath(); x.arc(128, 128, 104, 0, TAU); x.fill(); x.strokeStyle = '#eef3f8'; x.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.lineWidth = i % 3 ? 5 : 10; x.beginPath(); x.moveTo(128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80); x.lineTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94); x.stroke(); } x.lineWidth = 11; x.beginPath(); x.moveTo(128, 128); x.lineTo(98, 82); x.stroke(); x.lineWidth = 7; x.beginPath(); x.moveTo(128, 128); x.lineTo(178, 66); x.stroke(); }), ...q(2.3, 10.6, 9.06), 1.6, 1.6, yaw, { tr: 1, g: 1 }); }
  // ------------------------------------------------------------- railings with a yellow crest, bollards where people walk through
  { const crest = words([['고원의 도시  태백', 56, .5, .60, 800]], 512, 128, '', '#5b2d10', (x, w, h) => { x.fillStyle = '#e0a01c'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * .42); x.quadraticCurveTo(w / 2, -h * .30, w, h * .42); x.lineTo(w, h); x.fill(); x.strokeStyle = '#a86a10'; x.lineWidth = 5; x.stroke(); }); for (const u of [-17.6, -15.3, -13.0, -10.7, -8.4, -6.1, 10.2, 12.5, 14.8]) { const v = 14.12; for (const s of [-1.08, 1.08]) { g.c('#2c3135').tube(at(u + s, v, T), at(u + s, v, T + .98), .035, .035, 7); W.addSolid(...F(u + s * .6, v), .14, 1.2, 'fence'); } for (const h of [.16, .72]) bx('#2c3135', u, T + h, v, 1.08, .02, .02); for (let k = -3; k <= 3; k++) { const c = at(u + k * .30, v, T + .44), m = new THREE.Matrix4().makeRotationY(yaw).setPosition(...c); g.c('#4a5157').add(new THREE.TorusGeometry(.13, .011, 4, 12), m); } K.board(crest, ...at(u, v, T + .96), 2.1, .50, yaw, { tr: 1, dbl: 1, g: .1 }); } for (let u = -4.4; u < 9; u += 1.62) { if (u > 3.6 && u < 8) continue; const q = F(u, 14.1); g.c('#c5c9ca').tube([q[0], heightAt(...q) + T, q[1]], [q[0], heightAt(...q) + T + .82, q[1]], .055, .055, 12, true); g.c('#d6a41e').tube([q[0], heightAt(...q) + T + .60, q[1]], [q[0], heightAt(...q) + T + .70, q[1]], .058, .058, 12); W.addSolid(...q, .08, .9, 'bollard'); } }
  // ------------------------------------------------------------- the pine bank under the east wing, boards, the timber kiosk
  { const a0 = -23.2, a1 = -11.7, v0 = 2.75, v1 = 7.1, s = Y.geo('soil', MATS.lawn, { uvOnly: 1 }), top = v => .62 + (v1 - v) * .16; for (const [p, q] of [[[a0, v1], [a1, v1]], [[a1, v1], [a1, v0]], [[a0, v0], [a0, v1]]]) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / .9); for (let k = 0; k < n; k++) { const u = lerp(p[0], q[0], (k + .5) / n), v = lerp(p[1], q[1], (k + .5) / n), al = p[1] === q[1]; g.c(k % 2 ? '#8d8a82' : '#99958b').box(...at(u, v, top(v) / 2 - .1), al ? L / n / 2 + .01 : .13, top(v) / 2 + .16, al ? .13 : L / n / 2 + .01, yaw); } } for (let u = a0; u < a1 - .1; u += 1.15) for (let v = v0; v < v1 - .1; v += .87) s.face(...[[u, v], [Math.min(a1, u + 1.15), v], [Math.min(a1, u + 1.15), Math.min(v1, v + .87)], [u, Math.min(v1, v + .87)]].map(q => Y.P(q[0], q[1], top(q[1]) - .02 + .05 * Math.sin(q[0] * 2 + q[1]))), [0, 1, 0]);
    for (let k = 0; k < 6; k++) { const u = -22 + k * 1.95, v = 4.6 + (k % 2) * .9, q = F(u, v); (W.xtree = W.xtree || []).push([1, ...q, .42 + (k % 3) * .05, heightAt(...q) + top(v) - .05]); } W.hedge = W.hedge || []; for (let u = -22.6; u < -12; u += .62) { const q = F(u, 6.55); W.hedge.push([...q, .5 + R() * .12, heightAt(...q) + top(6.5) - .02]); } const W0 = [F(a0, v0), F(a1, v0), F(a1, v1), F(a0, v1)]; K.solid(K.rect(st.f, a0, a1, v0, v1), Math.min(...W0.map(q => heightAt(...q))) - .3, 1.3);
    const red='#6e1f22';
    for(const [u,transfer] of [[-9.6,false],[-7.7,true]]) {
      const name=transfer?'태백역 환승 안내도':'태백시 관광안내';
      for(const s of [-.82,.82]) bx('#3f1a1b',u+s,1.05,7.4,.045,1.05,.045);
      bx(red,u,1.42,7.4,.82,.68,.04);
      const lines=[[name,56,.5,.12,800,'#fff'],[transfer?'열차 · 버스터미널':'시내 안내도',36,.5,.92,600,'#f3d9b0']];
      K.board(words(lines,640,512,red,'#fff',ctx=>stationMap(ctx,transfer)),...at(u,7.45,1.42),1.56,1.26,yaw,{g:.2});
      W.addSolid(...F(u,7.4),.5,2,'board');
      const [x,z]=F(u,8.65);
      spot({x,z,name,type:'guideMap',r:1.45,centerX:transfer?12:330,centerZ:transfer?-1290:-1120,zoom:transfer?2.4:.56});
    }
  }
  // ------------------------------------------------------------- pots of geraniums, the notice frame, shade trees in kerbed pits, lamps
  for (const [u, v] of [[10.6, 12.6], [13, 12.6], [15.4, 12.6], [-13.4, 12.8]]) { const q = F(u, v), y = heightAt(...q) + T; g.c('#6b3a24').tube([q[0], y, q[1]], [q[0], y + .46, q[1]], .30, .44, 16); g.tube([q[0], y + .46, q[1]], [q[0], y + .52, q[1]], .47, .47, 16, true); g.c('#33271d').tube([q[0], y + .5, q[1]], [q[0], y + .53, q[1]], .41, .41, 14, true); bloom(g, q[0], y + .5, q[1], .38, 34, ['#b5281f', '#c8453a', '#d96a52'], R); W.addSolid(...q, .42, .9, 'pot'); }
  { const u = 13.4, v = 10.6; for (const s of [-2.5, 0, 2.5]) g.c('#4b5358').tube(at(u + s, v, T), at(u + s, v, 3.5), .05, .05, 8); for (const h of [1.18, 2.3, 3.45]) bx('#4b5358', u, h, v, 2.5, .03, .03); for (const [h, a, b, t] of [[2.87, '#1f6a86', '#fff', '산소도시 태백에 오신 것을 환영합니다'], [1.74, '#f0efe8', '#7a2620', '해발 700 m 역 앞은 눈길이 미끄럽습니다']]) K.board(words([[t, 66, .5, .52, 800]], 1280, 260, a, b), ...at(u, v + .05, h), 4.9, 1.0, yaw, { g: .15, dbl: 1 }); for (const s of [-2.5, 0, 2.5]) W.addSolid(...F(u + s, v), .12, 3, 'post'); }
  for (const [u, v, k, sp] of [[10.2, 6.2, .82, 2], [17.2, 7.2, .92, 2], [18.6, 11.2, .7, 3]]) { const q = F(u, v), y = heightAt(...q) + T; W.xtree.push([sp, ...q, k, y - .04]); for (const [a, b, c, d] of [[0, .62, .7, .08], [0, -.62, .7, .08], [.62, 0, .08, .54], [-.62, 0, .08, .54]]) bx('#a29e95', u + a, T + .05, v + b, c, .07, d); bx('#4a3b2c', u, T + .012, v, .54, .012, .54); }
  for (const [u, v, a] of [[-18.2, 13.2, 1.2], [9.4, 13.4, 0], [17.6, 13.2, .5]]) K.arcL.push(...lamp(g, ...F(u, v), yaw + a, { lift: T }));
  // ------------------------------------------------------------- the island
  { const [u, v, r] = STN.isle, c = F(u, v), k = Y.kerb, n = 44, V = (q, a, h) => Y.P(u + Math.cos(a) * q, v + Math.sin(a) * q, h), y0 = heightAt(...c); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, m = (a + b) / 2, d = F(Math.cos(m), Math.sin(m)), o = F(0, 0), N = [d[0] - o[0], 0, d[1] - o[1]]; k.c(i % 2 ? '#c8930f' : '#20201f'); k.face(V(r, a, -.1), V(r, b, -.1), V(r - .02, b, .20), V(r - .02, a, .20), N); k.face(V(r - .02, a, .20), V(r - .02, b, .20), V(r - .20, b, .20), V(r - .20, a, .20), [0, 1, 0]); }
    Y.ring(Y.geo('cob', () => MATS.block('stcob', '#8b8880', '#aaa69c', '#9a968c'), { uvOnly: 1, flat: 1 }), u, v, r - 1.25, r - .19, .15, .15); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, b = (i + 1) / 36 * TAU; k.c(i % 2 ? '#a29e95' : '#aeaaa0'); const q = r - 1.25; k.face(V(q, a, .15), V(q, b, .15), V(q, b, .28), V(q, a, .28), [F(Math.cos(a), Math.sin(a))[0] - F(0, 0)[0], 0, F(Math.cos(a), Math.sin(a))[1] - F(0, 0)[1]]); k.face(V(q, a, .28), V(q, b, .28), V(q - .14, b, .28), V(q - .14, a, .28), [0, 1, 0]); }
    const l = Y.geo('soil', MATS.lawn, { uvOnly: 1 }), q0 = r - 1.38, h = q => .26 + .42 * (1 - (q / q0) ** 2); for (let i = 0; i < 5; i++) Y.ring(l, u, v, q0 * i / 5, q0 * (i + 1) / 5, h(q0 * i / 5), h(q0 * (i + 1) / 5), 30); const yT = q => y0 + h(q); W.xtree.push([1, ...F(u + .2, v + .2), .37, yT(.3) - .1]);
    for (const [a, q, s] of [[2.6, 1.7, .95], [2.95, 2.0, .8], [.2, 1.9, .85]]) W.hedge.push([...F(u + Math.cos(a) * q, v + Math.sin(a) * q), s, yT(q) - .04]); for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + .1, q = 2.45 + (i % 2) * .3, p = F(u + Math.cos(a) * q, v + Math.sin(a) * q); if (i % 5 !== 4) bloom(g, p[0], yT(q) - .03, p[1], .42, 30, ['#d99a12', '#e3b02a', '#c97d10'], R, .6); } for (let i = 0; i < 6; i++) { const a = 4.2 + i * .33, q = 1.5 + R() * .5, p = F(u + Math.cos(a) * q, v + Math.sin(a) * q), s = .22 + R() * .18; g.c(i % 2 ? '#8c877c' : '#77736a').add(boulder(i + 3, 2), new THREE.Matrix4().compose(new THREE.Vector3(p[0], yT(q) + .02, p[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i), new THREE.Vector3(s * 1.4, s, s))); }
    // a plain slab with the altitude on it stands where the town keeps its thermometer
    { const p = F(u - 2.0, v + 1.1), y = yT(2.2) - .1, a = yaw - .35; g.c('#2b3034').box(p[0], y + 1.35, p[1], .52, 1.45, .13, a); g.c('#8c877c').box(p[0], y + .06, p[1], .75, .12, .32, a); const f = [Math.sin(a), Math.cos(a)]; for (const s of [1, -1]) K.board(words([['해발', 62, .5, .14, 700], ['700', 150, .5, .34, 900], ['미터', 62, .5, .54, 700], ['고원도시 태백', 40, .5, .84, 700]], 300, 780, '#22313f', '#f0e7cf'), p[0] + f[0] * .135 * s, y + 1.45, p[1] + f[1] * .135 * s, .94, 2.45, a + (s < 0 ? Math.PI : 0), { g: .8 }); }
    W.addSolid(...c, r - .3, .8, 'bed'); }
  // ------------------------------------------------------------- what is painted on the asphalt
  { const L = (p, w = .12, c = WHITE) => Y.line(p, w, c); { const [u, v, r] = STN.isle, q = r + .35, P = []; for (let i = 0; i <= 40; i++) P.push([u + Math.cos(i / 40 * TAU) * q, v + Math.sin(i / 40 * TAU) * q]); L(P, .13, YEL); }
    // the tail of the island: hatching that keeps the two arms of the loop apart
    { const A = [-.6, 34.0], B = [17.5, 23.8], C = [-1.4, 30.2]; L([A, B, C], .13, YEL); for (let k = 1; k < 9; k++) { const t = k / 9.6; L([[lerp(A[0], B[0], t), lerp(A[1], B[1], t)], [lerp(C[0], B[0], t + .06), lerp(C[1], B[1], t + .06)]], .28, YEL); } }
    // taxi bays along the kerb, a box to be kept clear before the door
    for (const [a, b] of [[3.4, 13.4], [-18, -8]]) { L([[a, 16.95], [b, 16.95]], .1); for (let u = a; u <= b + .01; u += 5) L([[u, 14.75], [u, 16.95]], .1); } { const [a, b, c, d] = [-7, 2.6, 14.95, 17.2]; L([[a, c], [b, c], [b, d], [a, d], [a, c]], .13, YEL); for (let u = a; u < b - .5; u += 2.4) { L([[u, c], [u + 2.4, d]], .13, YEL); L([[u + 2.4, c], [u, d]], .13, YEL); } }
    // crossing to the information centre, over the mouth of Yeonji-ro
    { const c = [-22.4, 18.4], t = [.537, .844], n = [t[1], -t[0]]; for (let o = -2.9; o < 3; o += .95) L([[c[0] + n[0] * o - t[0] * 1.7, c[1] + n[1] * o - t[1] * 1.7], [c[0] + n[0] * o + t[0] * 1.7, c[1] + n[1] * o + t[1] * 1.7]], .48); } }
  // taxis waiting for the next train, nose to the east
  const ty = Math.atan2(-STN.T[0], -STN.T[1]); W.taxis = [[5.9, 15.85], [10.9, 15.85], [-10.5, 15.85], [-15.6, 15.85]].map(([u, v]) => [...F(u, v), ty]);
  Y.finish();
}
/** a clump of flowers: a low dark cushion of foliage, narrow blades, small heads standing clear of them */
export function bloom(g, x, y, z, r, n, cols, R, hs = 1) { g.c('#33472a').add(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), new THREE.Matrix4().makeScale(r * .92, .15 * hs, r * .92).setPosition(x, y - .02, z)); n = Math.round(n * 1.7); for (let j = 0; j < n; j++) { const a = R() * TAU, d = Math.sqrt(R()) * r, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, h = (.13 + R() * .13) * hs + (1 - d / r) * .09, e = R() * TAU, w = .010 + R() * .009, lx = (R() - .5) * .10, lz = (R() - .5) * .10; g.c(['#466430', '#5a7638', '#3c5529'][j % 3]); for (const o of [0, 1.4]) { const p = Math.cos(e + o) * w, q = Math.sin(e + o) * w, k = o ? .72 : 1, N = [Math.sin(e + o), .6, -Math.cos(e + o)], N2 = [-N[0], .6, -N[2]], V = [[X - p, y, Z - q], [X + p, y, Z + q], [X + lx * k + p * .4, y + h * k, Z + lz * k + q * .4], [X + lx * k - p * .4, y + h * k, Z + lz * k - q * .4]]; g.face(...V, N); g.face(...V, N2); }
    g.c(cols[j % cols.length]); const s = .017 + R() * .014, fx = X + lx, fz = Z + lz, fy = y + h; for (let k = 0; k < 5; k++) { const b = e + k * TAU / 5, c = b + TAU / 5; g.face([fx, fy + s * .5, fz], [fx + Math.cos(b) * s, fy, fz + Math.sin(b) * s], [fx + Math.cos((b + c) / 2) * s * 1.35, fy + s * .15, fz + Math.sin((b + c) / 2) * s * 1.35], [fx + Math.cos(c) * s, fy, fz + Math.sin(c) * s], [0, 1, 0]); } } }
