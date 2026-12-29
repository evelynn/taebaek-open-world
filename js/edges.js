import { doorPaths } from './frontages.js';
// edges.js — where the street ends and somebody's land begins: precast gutters and low kerbs along the lanes, dropped kerbs at
// crossings and driveways, and fences that follow the frontage of the building they belong to
import { THREE, std, glc, Geo, Scatter, clamp, lerp, col, hash2, sstep } from './core.js';
import { W, heightAt, roadD, riverD, railD, polyAt, polyD, landAt, inside, steep } from './world.js';
import { urbanAt } from './terrain.js';
import { Chunks } from './infra.js';

/** a point o metres right (sd=1) or left (sd=-1) of the centre line */
const off = (r, d, sd, o) => { const [x, z, tx, tz] = polyAt(r, d); return [x - tz * sd * o, z + tx * sd * o, tx, tz]; };
/** road, side and distance along it for a point beside a road */
const onRoad = (x, z, max) => { const e = roadD(x, z), s = roadD.seg; if (!s || e > max || e < -1) return null; const r = s[5], k = s[6], d = lerp(r.s[k], r.s[k + 1], roadD.t), cr = (s[2] - s[0]) * (z - s[1]) - (s[3] - s[1]) * (x - s[0]); return { r, d, sd: cr > 0 ? 1 : -1, e }; };
/** 1 where the kerb stands at full height, 0 where it is let down */
export const kerbF = (r, d, sd) => { let f = 1; if (r.drops) for (const [s, a, b] of r.drops) if (s === sd) f = Math.min(f, clamp(Math.max(a - d, d - b) / .9)); return f; };
const near = (x, z, m, skip) => { for (const b of W.cellOf(W.bg, x, z)) { if (b === skip) continue; const q = b.bb; if (x < q[0] - m || x > q[2] + m || z < q[1] - m || z > q[3] + m) continue; if (polyD(b.p, x, z) < m) return b; } return null; };
const area = b => (b.bb[2] - b.bb[0]) * (b.bb[3] - b.bb[1]);
/** which fence a building would have towards the street */
const KIND = b => { if (b.extra) return null; const h = hash2(b.i, 31), n = b.n || ''; if (b.t === 4) return b.s === 'school' || /어린이집|유치원/.test(n) ? (/어린이집|유치원/.test(n) ? 'kid' : 'school') : !b.s && area(b) > 420 && h < .4 ? 'steel' : null; if (b.t === 3) return h < .82 ? 'apt' : null; if (b.t === 5) return area(b) > 110 && !b.s ? 'work' : null; if ((b.t === 0 || b.t === 1) && b.s !== 'shed' && b.s !== 'site') return h < .30 && !(b.t === 0 && b.p.length === 4 && hash2(b.i, 5) < .46) ? 'home' : null; return null; };
const RANGE = { school: [2.2, 46], kid: [1.8, 20], steel: [2.5, 24], apt: [3, 32], work: [2.2, 22], home: [1.5, 8.5] };

export function planEdges(roads) { W.kerbF = kerbF;
  const put = (r, sd, a, b) => { (r.drops || (r.drops = [])).push([sd, a, b]); }; W.fenceQ = W.fenceQ || []; W.gateQ = [];
  // --- every painted crossing lets the kerb down
  for (const r of W.roads) if (r.maj) for (const [t, e] of [[r.ta, 0], [r.tb, 1]]) { const nf = roads.nodeInfo[e ? r.b : r.a]; if (!t || nf.maj.length < 2 || r.len < 26 || nf.deg < 3) continue; const a = e ? r.len - t - 3.9 : t + .5; for (const s of [1, -1]) put(r, s, a, a + 3.4); }
  // --- car parks and forecourts
  for (const [x, z, a, b, th] of W.parking) { const c = Math.cos(th), s = Math.sin(th); let best = null; for (const [u, v] of [[a / 2, 0], [-a / 2, 0], [0, b / 2], [0, -b / 2], [a / 3, b / 2], [-a / 3, b / 2], [a / 3, -b / 2], [-a / 3, -b / 2]]) { const X = x + u * c - v * s, Z = z + u * s + v * c, q = onRoad(X, Z, 9); if (q && (!best || q.e < best.e)) best = q; } if (best) put(best.r, best.sd, best.d - 3, best.d + 3); }
  // --- fences along the frontages: walk every road, look across the verge, see whose land it is
  const G = new Map(), C = 48; for (const b of W.b) { const k = KIND(b); if (!k) continue; b.fk = k; const R = RANGE[k][1]; for (let i = Math.floor((b.bb[0] - R) / C); i <= Math.floor((b.bb[2] + R) / C); i++) for (let j = Math.floor((b.bb[1] - R) / C); j <= Math.floor((b.bb[3] + R) / C); j++) G.set(i * 4096 + j, 1); } for (const P of W.pads || []) for (const p of P.p) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) G.set((Math.floor(p[0] / C) + i) * 4096 + Math.floor(p[1] / C) + j, 1);
  const PAD = { fk: 'school', pad: 1 }, ST = 2;
  const siteOf = (r, d, sd, e) => { for (let k = 1; k < 46; k += k < 9 ? 1.4 : 2.4) { const q = off(r, d, sd, e + k); if (!inside(q[0], q[1], 4) || roadD(q[0], q[1], r) < .4 || k > 4 && roadD(q[0], q[1]) < .4 || riverD(q[0], q[1]) < 1.2 || railD(q[0], q[1]) < 6) return null; const b = near(q[0], q[1], .05); if (b) { if (!b.fk) return null; const R = RANGE[b.fk]; return k >= R[0] && k <= R[1] ? b : null; } if (k > 2) for (const P of W.pads || []) if (P.k !== 'court' && polyD(P.p, q[0], q[1]) < 0) return PAD; } return null; };
  for (const r of W.roads) { if (r.len < 9 || r.k) continue; { const m = off(r, r.len / 2, 1, 0); let hit = false; for (let d = 0; d <= r.len && !hit; d += 24) { const p = off(r, d, 1, 0); hit = G.has(Math.floor(p[0] / C) * 4096 + Math.floor(p[1] / C)); } if (!hit) continue; }
    for (const sd of [1, -1]) { let run = []; const flush = () => { const n = run.length; if (n >= (run[0] && run[0].b.fk === 'home' ? 3 : 4)) lay(r, sd, run); run = []; };
      for (let d = Math.max(1.5, r.ta + 1); d < r.len - Math.max(1.5, r.tb + 1); d += ST) { let e = r.w + (r.maj ? r.walk + .22 : .42), p = off(r, d, sd, e); const h = heightAt(p[0], p[1]); const ok = inside(p[0], p[1], 6) && roadD(p[0], p[1], r) > (r.maj ? .9 : .7) && riverD(p[0], p[1]) > 1.6 && railD(p[0], p[1]) > 7 && !near(p[0], p[1], .45) && landAt(p[0], p[1])[0] < .5 && !steep(r, d) && !(W.pondNear && W.pondNear(p[0], p[1])); let b = ok ? siteOf(r, d, sd, e) : null; if (b && b.fk === 'school' && !r.maj) { const q = siteOf(r, d, -sd, r.w + .42); if (q && q.fk === 'school') b = null; /* a drive inside the school grounds is not fenced off from them */ } if (!b || run.length && (run[0].b.fk !== b.fk || Math.abs(h - run[run.length - 1].h) > .75 || Math.hypot(p[0] - run[run.length - 1].p[0], p[1] - run[run.length - 1].p[1]) > 3.4)) flush(); if (b) run.push({ p, h, b, d }); }
      flush(); } }
  function lay(r, sd, run) {
    const k = run[0].b.fk, gap = new Set(), n = run.length, own = [...new Set(run.map(q => q.b))].filter(b => b.door);
    const mid = (b, w) => { let bi = -1, bd = 1e9; run.forEach((q, i) => { const e = Math.hypot(q.p[0] - b.door[0], q.p[1] - b.door[1]); if (e < bd && i < n - 1) { bd = e; bi = i; } }); if (bi < 0) return; for (let i = bi - (w >> 1); i < bi - (w >> 1) + w; i++) gap.add(i); return bi; };
    if (k === 'home') own.forEach(b => mid(b, 1)); else { let last = -99; own.sort((a, b) => area(b) - area(a)).slice(0, Math.max(1, Math.ceil(n * ST / 75))).forEach(b => { if (b.f > 0 && n * ST > 11) { let bi = mid(b, 3); if (bi !== undefined && Math.abs(bi - last) < 20) return; last = bi; } }); if (!own.length && n * ST > 30) for (let i = (n >> 1) - 1; i < (n >> 1) + 2; i++) gap.add(i); }
    const cut = new Set(), lim = k === 'home' ? 2 : 3; for (let i = 0; i < n - 1;) { if (gap.has(i)) { i++; continue; } let j = i; while (j < n - 1 && !gap.has(j)) j++; if (j - i < lim) for (let q = i; q < j; q++) cut.add(q); i = j; } // a stub of one or two panels is never built
    for (let i = 0; i < n - 1; i++) { if (cut.has(i)) continue; const a = run[i], b = run[i + 1]; if (gap.has(i)) { put(r, sd, a.d + .2, b.d - .2); if (k !== 'home') { if (i > 0 && !gap.has(i - 1) && !cut.has(i - 1)) W.gateQ.push([a.p[0], a.p[1], k, Math.atan2(-a.p[3], a.p[2]), a.b]); if (i < n - 2 && !gap.has(i + 1) && !cut.has(i + 1)) W.gateQ.push([b.p[0], b.p[1], k, Math.atan2(-b.p[3], b.p[2]), b.b]); } else if (cut.size < n - 1 - gap.size) W.gateQ.push([a.p[0], a.p[1], 'leaf', Math.atan2(-(b.p[1] - a.p[1]), b.p[0] - a.p[0]) + .95 * -sd, a.b]); continue; } W.fenceQ.push([a.p[0], a.p[1], b.p[0], b.p[1], k, a.b.i || 0, i === n - 2 || gap.has(i + 1)]); } }
  // --- nothing may stand within reach of a door, at the door or a step further out
  W.clearDoors = () => { const C2 = 24, M2 = new Map(); for (const b of W.b) for (const [x, z] of doorPaths(b)) { for (const i of new Set([Math.floor((x - 1.1) / C2), Math.floor((x + 1.1) / C2)])) for (const j of new Set([Math.floor((z - 1.1) / C2), Math.floor((z + 1.1) / C2)])) { const k = i * 4096 + j; (M2.get(k) || M2.set(k, []).get(k)).push([x, z]); } }
    const hit = (ax, az, bx, bz, R) => { const x = (ax + bx) / 2, z = (az + bz) / 2, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1; for (const q of M2.get(Math.floor(x / C2) * 4096 + Math.floor(z / C2)) || []) { const t = clamp(((q[0] - ax) * dx + (q[1] - az) * dz) / l); if (Math.hypot(ax + dx * t - q[0], az + dz * t - q[1]) < R) return true; } return false; };
    W.fenceQ = W.fenceQ.filter(q => !hit(q[0], q[1], q[2], q[3], 1)); W.gateQ = W.gateQ.filter(q => q[2] === 'leaf' || !hit(q[0], q[1], q[0], q[1], .95)); };
  // --- doors and shop fronts straight on a lane
  for (const b of W.b) { if (!b.door || b.extra) continue; const q = onRoad(b.door[0], b.door[1], 4.5); if (!q || q.r.maj) continue; const w = b.t === 2 ? 2.2 : .8; put(q.r, q.sd, q.d - w, q.d + w); }
}

export class Edges {
  constructor(scene) { this.lanes(scene); this.fences(scene); }
  /** L-shaped precast gutter with a low upstand on both sides of a lane; slotted drain covers down one side of the narrow ones */
  lanes(scene) {
    const mat = std({ color: 0xffffff, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 }, { key: 'gutter', vhead: 'attribute vec2 aK; varying vec2 vK; varying vec2 vQ;', vert: 'vK=aK; vQ=uv;', head: 'varying vec2 vK; varying vec2 vQ;', color: `{ vec2 q=vQ; float px=max(fwidth(q.x),fwidth(q.y)),nr=smoothstep(.06,.012,px); vec4 n=texture2D(uNoise,vWP.xz*.17),m=texture2D(uNoise,vWP.xz*1.3+vWP.y),d=det(1.,vWP.xz/1.7); float id=floor(q.x); vec3 c=mix(${glc('#8d8a82')},${glc('#b4b0a5')},h21(vec2(id,3.))*.45+m.g*.3+n.r*.25)*(.62+.42*d.b)*mix(.7,1.04,d.a);
      float j=min(fract(q.x),1.-fract(q.x)); c*=1.-(1.-smoothstep(.006,.013+px,j))*.55*nr;
      // Accumulated dirt at the slab edge and in recessed joints.
      float wetEdge=1.-smoothstep(.0,.11,abs(q.y-.02));
      c*=1.-(.10+.22*n.g)*wetEdge*(.45+.55*m.r);
      if(vK.x<.5){ float w=vK.y; float in_=smoothstep(.0,.16,q.y)*1.; c*=mix(.70,1.,smoothstep(.02,.20,w-q.y)); c=mix(c,vec3(.115,.105,.085),smoothstep(.45,.80,n.a*.55+m.r*.45)*.50*smoothstep(.30,.05,w-q.y)); c*=1.-.45*(1.-smoothstep(.008,.02+px,q.y)); }
      else if(vK.x>1.5){ vec2 p=vec2(fract(q.x*2.)-.5,q.y-.5*vK.y); float e=.5-abs(p.x); c*=1.-(1.-smoothstep(.012,.028+px,e))*.6*nr; float s1=max(abs(abs(p.x)-.23)-.035,abs(p.y)-.075); c=mix(c,vec3(.012),smoothstep(.006+px,-.004,s1)*nr); c*=1.-(1.-smoothstep(.008,.02+px,min(q.y,vK.y-q.y)))*.5*nr; }
      else { c*=1.06; c=mix(c,vec3(.13,.12,.10),smoothstep(.055,.0,vK.y)*.45); c=mix(c,vec3(.05,.05,.052),smoothstep(.62,.72,texture2D(uNoise,vec2(q.x*.21,.3)).r)*smoothstep(.45,.6,m.r)*.35); }
      diffuseColor.rgb=c; normal=vNorm(normalize(wNorm(normal)+vec3(d.x-.5,0.,d.y-.5)*.45)); }` });
    const C = this.C = new Chunks(scene, mat, 120, { position: 3, normal: 3, uv: 2, aK: 2 }); let nq = 0;
    for (const r of W.roads) { if (r.maj || r.k || r.trail || r.len < 5) continue; const wide = r.w >= 2.05, thin = !wide && (r.w >= 1.15 || [240,392,890,434].includes(r.i)); if (!wide && !thin) continue; const gw = r.c === 'r' ? .42 : .32;
      for (const sd of wide ? [1, -1] : [hash2(r.i, 71) < .5 ? 1 : -1]) { let prev = null; const S = [0]; { // stations: every two metres, closer where the kerb goes up or down
          const cut = []; for (let d = 2; d < r.len - 1; d += 2) {
            cut.push(d);
            // Split only where a straight two-metre cover would sink into
            // the bank or float over a hollow in the terrain mesh.
            const y=t=>{
              const [x,z,u,v]=polyAt(r,t), o=(r.w-.18)*sd;
              return heightAt(x-v*o,z+u*o);
            };
            if(Math.abs(y(d-1)-.5*(y(d-2)+y(d)))>.012) cut.push(d-1.5,d-1,d-.5);
          } for (const [s, a, b] of r.drops || []) if (s === sd) cut.push(a - .9, a - .45, a, b, b + .45, b + .9); cut.sort((a, b) => a - b); for (const d of cut) if (d > S[S.length - 1] + .2 && d < r.len - .2) S.push(d); S.push(r.len); }
        for (const d of S) { const [x, z, tx, tz] = polyAt(r, d), nx = -tz * sd, nz = tx * sd, at = o => [x + nx * o, z + nz * o], p = at(r.w), q = at(r.w + .55); let ok = inside(p[0], p[1], 5) && !W.apr(p[0], p[1]) && roadD(p[0], p[1], r) > .25 && riverD(p[0], p[1]) > .5 && railD(p[0], p[1]) > 5 && urbanAt(p[0], p[1]) > .10 && !r.flights?.some(([a,b])=>d>=a-.4 && d<=b+.4); if (ok) { const mj = roadD(p[0], p[1], r, true); if (mj < 2.62) ok = false; }
          const wall = ok && near(p[0], p[1], .02), tight = ok && near(q[0], q[1], 0); if (wall) ok = false; const f = !ok ? 0 : tight ? 0 : kerbF(r, d, sd) * clamp((d + .3) / 1.2) * clamp((r.len - d + .3) / 1.2), cur = ok ? { d, at, f, N: [nx, nz], tight } : null;
          if (cur && prev) { const g = C.at(x, z), P = (c, o, y) => { const e = c.at(o); return [e[0], heightAt(e[0], e[1]) + y, e[1]]; }, Q = (a, b, c, e, n, k, uv) => { g.cur.aK = k; g.face(a, b, c, e, n, uv); nq++; }, U = [0, 1, 0], w = r.w;
            if (wide) { const y0 = .014; Q(P(prev, w - gw, y0), P(cur, w - gw, y0), P(cur, w, y0 + .004), P(prev, w, y0 + .004), U, [0, gw], [[prev.d, 0], [cur.d, 0], [cur.d, gw], [prev.d, gw]]);
              if (!(cur.tight && prev.tight)) { const h = c => .02 + .10 * c.f, F = [-nx, .05, -nz]; Q(P(prev, w, 0), P(cur, w, 0), P(cur, w + .015, h(cur)), P(prev, w + .015, h(prev)), F, [1, .02], [[prev.d, 0], [cur.d, 0], [cur.d, .1], [prev.d, .1]]); Q(P(prev, w + .015, h(prev)), P(cur, w + .015, h(cur)), P(cur, w + .15, h(cur)), P(prev, w + .15, h(prev)), U, [1, .2], [[prev.d, .1], [cur.d, .1], [cur.d, .25], [prev.d, .25]]); Q(P(prev, w + .15, h(prev)), P(cur, w + .15, h(cur)), P(cur, w + .15, -.05), P(prev, w + .15, -.05), [nx, 0, nz], [1, .02], [[prev.d, .25], [cur.d, .25], [cur.d, .4], [prev.d, .4]]); } }
            else Q(P(prev, w - .42, .016), P(cur, w - .42, .016), P(cur, w - .06, .016), P(prev, w - .06, .016), U, [2, .36], [[prev.d, 0], [cur.d, 0], [cur.d, .36], [prev.d, .36]]); }
          prev = cur; } } }
    C.finish(12); this.nq = nq; for (const m of C.meshes) { m.geometry.computeBoundingSphere(); m.userData.c = m.geometry.boundingSphere; }
  }
  /** welded mesh, picket and gate, all stretched between two points on the ground so that they follow a slope */
  fences(scene) {
    const net = std({ color: 0xffffff, roughness: .45, metalness: .15, transparent: true, side: THREE.DoubleSide, depthWrite: false }, { key: 'weldmesh', vhead: 'varying vec2 vQ;', vert: 'vQ=uv;', head: 'varying vec2 vQ;', color: `{ vec2 px=fwidth(vQ); vec2 e=vec2(abs(fract(vQ.x/.055)-.5)*.055,abs(fract(vQ.y/.20)-.5)*.20); float r=.0042; vec2 a2=vec2(clamp((r-(.0275-e.x))/max(px.x,.0006)+.5,0.,1.),clamp((r-(.10-e.y))/max(px.y,.0006)+.5,0.,1.)); float a=max(a2.x,a2.y); vec3 vd=normalize(cameraPosition-vWP); float sh=min(.46,1.-pow(.78,1./max(.30,abs(dot(vd,wNorm(normal)))))); a=mix(a,sh,smoothstep(.018,.045,max(px.x,px.y*.6))); diffuseColor.a=a; if(a<.02) discard; }` });
    const steel = std({ color: 0xffffff, roughness: .45, metalness: .25 }, { key: 'std' }), conc = std({ color: 0xffffff, roughness: .92 }, { key: 'fbase', color: `{ vec4 d=det(1.,(abs(wNorm(normal).y)>.6?vWP.xz:vec2(vWP.x+vWP.z,vWP.y))/1.4); float s=texture2D(uNoise,vec2((vWP.x+vWP.z)*.9,vWP.y*.1)).a; diffuseColor.rgb=mix(${glc('#8b887f')},${glc('#b0aca1')},d.b)*(.6+.45*d.b)*mix(.65,1.04,d.a)*mix(1.,.62,smoothstep(.45,.75,s)); }` });
    // welded mesh with two stiffening folds: 2 m by 1 (scaled), on a low concrete footing
    let g = new Geo(), h = new Geo(), k = new Geo(); { const Y = [[.06, 0], [.22, 0], [.26, .035], [.30, 0], [.72, 0], [.76, .035], [.80, 0], [1, 0]]; for (let i = 1; i < Y.length; i++) { const [a, z0] = Y[i - 1], [b, z1] = Y[i]; g.quad([-1, a, z0], [1, a, z0], [1, b, z1], [-1, b, z1], [0, 0, 1], [[0, a * 1.5], [2, a * 1.5], [2, b * 1.5], [0, b * 1.5]]); } h.box(-1, .50, 0, .030, .53, .030); h.box(-1, 1.035, 0, .036, .012, .036); for (const y of [.26, .76]) h.box(-1, y, .028, .045, .018, .012); k.box(0, .0, 0, 1.0, .055, .085); }
    const MS = new Scatter(scene, [[g.build(), net, true], [h.build(), steel], [k.build(), conc, false, true]], { far: 170, cell: 60, colors: true, name: 'fenceMesh' });
    // painted steel pickets between square posts
    g = new Geo(); for (let i = 0; i < 15; i++) g.box(-1 + (i + .5) * 2 / 15, .56, 0, .011, .40, .011); for (const y of [.18, .92]) g.box(0, y, 0, 1, .020, .014); g.box(-1, .53, 0, .034, .56, .034); g.box(-1, 1.10, 0, .042, .014, .042); k = new Geo(); k.box(0, .02, 0, 1.0, .09, .10); const PK = new Scatter(scene, [[g.build(), steel], [k.build(), conc, false, true]], { far: 170, cell: 60, colors: true, name: 'fencePick' });
    g = new Geo(); g.box(-1, .53, 0, .03, .53, .03); g.box(-1, 1.05, 0, .036, .012, .036); const EP = new Scatter(scene, [[g.build(), steel]], { far: 150, cell: 60, colors: true, name: 'fenceEnd' });
    // gate pillars and the open leaf of a house gate
    g = new Geo(); g.box(0, .86, 0, .19, .92, .19); g.box(0, 1.81, 0, .235, .045, .235); const GP = new Scatter(scene, [[g.build(), conc]], { far: 200, cell: 80, name: 'gatePost' });
    g = new Geo(); h = new Geo(); g.quad([0, .10, 0], [1.6, .10, 0], [1.6, 1.12, 0], [0, 1.12, 0], [0, 0, 1], [[0, 0], [1.6, 0], [1.6, 1], [0, 1]]); for (const x of [0, 1.6]) h.tube([x, .06, 0], [x, 1.16, 0], .022, .022, 7); for (const y of [.10, .62, 1.13]) h.tube([0, y, 0], [1.6, y, 0], .018, .018, 6); const LF = new Scatter(scene, [[g.build(), net, true], [h.build(), steel]], { far: 130, cell: 60, colors: true, name: 'gateLeaf' });
    // height and colour go with the building
    const H = { school: 1.55, kid: 1.15, steel: 1.2, apt: 1.25, work: 1.85, home: 1.2, garden: 1.15 }, PAL = { school: ['#2f7d4f', '#2a7048'], kid: ['#3a8f58'], steel: ['#2c4a3e', '#3b4246'], apt: ['#2d5a45', '#274d3d', '#41494c'], work: ['#2c7549', '#256441'], home: ['#2f7a4b', '#356f4a', '#2a6a45'], garden: ['#2f7d4f'] }; const M = new THREE.Matrix4(); let n = 0;
    // Continuous green guard on the east walk, with openings at the two
    // entries to the riverside parking strip. Keep it clear of kerb ramps.
    for (const r of W.roads) if (r.north) {
      const count=Math.ceil(r.len/2.2);
      for(let j=0;j<count;j++) {
        const [a,b]=[j,j+1].map(k=>off(r,r.len*k/count,-1,r.w+r.walk-.12));
        const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
        if (z< -2058 || z> -1918 || Math.abs(z+1936)<4 || Math.abs(z+1987)<4 ||
            roadD(x,z,r)<2 || W.cellOf(W.bg,x,z).some(q=>polyD(q.p,x,z)<1)) continue;
        W.fenceQ.push([a[0],a[1],b[0],b[1],'garden',r.i,j===count-1]);
      }
    }
    W.clearDoors();
    for (const [ax, az, bx, bz, kd, id, end] of W.fenceQ) { const L = Math.hypot(bx - ax, bz - az); if (L < .4) continue; const x = (ax + bx) / 2, z = (az + bz) / 2, ha = heightAt(ax, az), hb = heightAt(bx, bz), y = Math.min((ha + hb) / 2, heightAt(x, z) + .08), P = PAL[kd], c = col(P[hash2(id, 3) * P.length | 0]), S = kd === 'apt' || kd === 'steel' ? PK : MS, sy = H[kd], ux = (bx - ax) / L, uz = (bz - az) / L; M.set((bx - ax) / 2, 0, -uz, x, (hb - ha) / 2, sy, 0, y, (bz - az) / 2, 0, ux, z, 0, 0, 0, 1); S.add(x, y, z, 0, 1, 1, 1, c, M); if (end) { M.set((ax - bx) / 2, 0, uz, x, (ha - hb) / 2, sy, 0, y, (az - bz) / 2, 0, -ux, z, 0, 0, 0, 1); EP.add(x, y, z, 0, 1, 1, 1, c, M); } const m = Math.max(1, Math.round(L)); for (let i = 0; i < m; i++) { const t = (i + .5) / m; W.addSolid(lerp(ax, bx, t), lerp(az, bz, t), .42, sy, 'fence'); } n++; }
    for (const [x, z, kd, yaw, b] of W.gateQ) { if (kd === 'leaf') LF.add(x, heightAt(x, z), z, yaw, 1, 1, 1, col(PAL.home[hash2(b.i, 3) * 3 | 0])); else { const s = kd === 'work' || kd === 'kid' ? .78 : 1; GP.add(x, heightAt(x, z) - .05, z, yaw, s, s, s); W.addSolid(x, z, .34, 2, 'pillar'); } }
    // The rock cut opposite the blue awning in 황지동. Use independently
    // graded slabs so the coping and rail follow the bend without floating.
    const stone=new Geo(), rail=new Geo();
    stone.box(0,.76,0,1,1.06,.22);
    const blocks=new Geo();
    for (let j=0;j<4;j++) for (let i=0;i<3;i++) {
      const x=-.665+i*.665;
      blocks.box(x,.21+j*.446,.215,.317,.21,.05+hash2(i,j)*.045);
    }
    rail.box(0,1.87,0,1,.075,.28);
    rail.box(-.96,2.27,0,.04,.43,.04);
    for (const y of [2.1,2.65]) rail.box(0,y,0,1,.026,.024);
    for (let j=0;j<13;j++) rail.box(-.92+j*.153,2.37,0,.011,.27,.012);
    const rock=new Scatter(scene,[[stone.build(),steel],[blocks.build(),conc],[rail.build(),steel]],
      {far:185,cell:60,colors:true,name:'hillWall'});
    const hill=W.roads[1164];
    for (let d=17;d<67;d+=2) {
      const [a,b]=[d,d+2].map(q=>off(hill,q,-1,hill.w+.72));
      const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
      if (roadD(x,z)<.54 || W.cellOf(W.bg,x,z).some(v=>polyD(v.p,x,z)<.68)) continue;
      const ha=heightAt(a[0],a[1]),hb=heightAt(b[0],b[1]),y=(ha+hb)*.5;
      const tx=(b[0]-a[0])/2,tz=(b[1]-a[1])/2;
      M.set(tx,0,-tz,x,(hb-ha)/2,1,0,y,tz,0,tx,z,0,0,0,1);
      rock.add(x,y,z,0,1,1,1,col('#a1a09c'),M);
      for (const t of [.25,.75]) W.addSolid(lerp(a[0],b[0],t),lerp(a[1],b[1],t),.49,2.7,'fence');
    }
    this.all = [MS, PK, EP, GP, LF, rock].filter(s => (s.finish(), s.meshes)); this.nf = n;
  }
  update(cam, fr) { for (const s of this.all) s.update(cam, fr); const p = cam.position; for (const m of this.C.meshes) m.visible = m.userData.c.center.distanceTo(p) - m.userData.c.radius < 230; }
}
