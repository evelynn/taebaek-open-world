import { FacadeParts } from './facadeParts.js';
import { panelled } from './namedPlaces.js';
// trim.js — the things bolted onto Korean walls: sills, steel window bars, door canopies, downpipes, yellow gas lines, outside stairs, chimneys
import { THREE, std, glc, Geo, Scatter, rng, col, clamp, TAU } from './core.js';
import { W, heightAt, roadD, roadRoom, polyD } from './world.js';
// the same hashes the facade shader uses, so real pieces land exactly on drawn windows
export const fr = v => v - Math.floor(v), f32 = Math.fround, h11 = p => { p = f32(fr(f32(p * .1031))); p = f32(p * f32(p + 33.33)); p = f32(p * f32(p + p)); return fr(p); };
export function openings(st, seed, fl, front, len, H, hardware=false) { // windows and doors of one wall: {u, y0, y1, w, f, door}
  seed = f32(seed); let fh = 2.9, g0 = 2.9, bw = 3.1, hw0 = .8, s00 = .95, s1 = 2.25; if (st === 1) { bw = 3.4; hw0 = 1.05; s00 = .85; s1 = 2.3; } else if (st === 2) { fh = 3.3; g0 = 3.9; bw = 2.7; hw0 = 1.05; s00 = .9; s1 = 2.55; } else if (st === 4) { fh = 3.5; g0 = 3.5; bw = 3; hw0 = 1.22; s00 = .95; s1 = 2.75; }
  // The thin frames fit narrow glass bays where masonry trim would overlap.
  const ribbon=st===2 && seed>.585 && seed<.655 && fl>2.5;
  if(ribbon){
    if(!hardware)return [];
    bw=1.62; hw0=.76; s00=.42; s1=3.12;
  }
  if(hardware && st===5){
    const n=Math.max(1,Math.floor(len/4.6+.15)), b=len/n, top=Math.max(H-.6,3);
    const w=Math.min(1.3,b*.5-.22),out=[];
    for(let i=0;i<n;i++){
      if((front && i===Math.floor(n/2)) || h11(i*3.3+seed*11)>=.6)continue;
      out.push({u:(i+.5)*b,y0:top-1.45,y1:top-.6,w,f:0});
    }
    return out;
  }
  if (st === 4 && seed > .965) return [];
  let cv = 0; if (st === 4) { cv = seed < .10 ? 1 : seed < .20 ? 2 : seed < .30 ? 3 : seed < .38 ? 4 : seed < .50 ? 5 : seed < .65 ? 6 : 0; if (cv === 1 || cv === 4) return []; if (cv === 2 || cv === 3) { bw = 3.3; hw0 = 1.5; s00 = .92; s1 = 2.86; } else if (cv === 5) { bw = 3.4; hw0 = 1.66; s00 = 1; s1 = 2.5; } else if (cv === 6) { bw = 2.5; hw0 = .84; s00 = .62; s1 = 2.86; } }
  if (!cv && !ribbon && (st < 2.5 || st === 4)) { bw *= .86 + .42 * h11(seed * 51); hw0 *= .82 + .38 * h11(seed * 53); }
  if (H) { const k = Math.min(3, Math.max(.6, st === 2 ? H / (g0 + (fl - 1) * fh) : H / (fl * fh))); fh *= k; g0 *= k; s00 *= k; s1 *= k; }
  const n = Math.max(1, Math.floor(len / bw + .15)), b = len / n, out = []; hw0 = Math.min(hw0, b * .5 - (cv === 5 ? .035 : .22)); if (hw0 < .2) return out;
  for (let f = 0; f < fl; f++) { if (st === 2 && f === 0 && front) continue; for (let ci = 0; ci < n; ci++) { let hw = hw0, s0 = s00, y1 = s1, door = false, blank = st < 1.5 && !front && h11(ci * 7.3 + seed * 31) >= .66; if (st < 1.5 && f === 0 && front && ci === Math.floor(n * .5 + seed * .9)) { door = true; hw = .55; s0 = .02; y1 = 2.15; blank = false; } if (st < 1.5 && !door) { const k = h11(ci * 5.7 + seed * 23); hw *= k > .55 ? 1 : .72; if (k < .18) { s0 = 1.45; hw = .4; } } if (cv === 6 && front && n > 4.5 && Math.abs((ci + .5) * b - len * .5) < b * 1.6) continue; if ((cv === 2 || cv === 3) && len < 13.5 && ci !== Math.floor(n * .5)) continue; if (cv === 5 && len < 9 && ci % 2) continue; if (blank) continue; const base = f ? g0 + (f - 1) * fh : 0; out.push({ u: (ci + .5) * b, y0: base + s0, y1: base + y1, w: hw, f, door }); } }
  return out;
}
const hash = i => { let h = Math.imul(i | 0, 374761393); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export class Trim {
  constructor(scene) {
    const r = rng(881), A = this.all = [], add = (p, o) => { const s = new Scatter(scene, p, o); A.push(s); return s; };
    const stone = std({ color: 0xffffff, roughness: .9 }, { key: 'trimc', color: `{ vec3 wn=wNorm(normal); vec3 T0=normalize(vec3(wn.z,0.,-wn.x)+1e-4); vec2 q=wn.y>.6?vWP.xz:vec2(dot(vWP,T0),vWP.y); vec4 d=det(1.,q/1.7); diffuseColor.rgb*=(.55+.75*d.b)*mix(.6,1.03,d.a); float s=texture2D(uNoise,vec2(q.x*1.7,q.y*.2)).a; diffuseColor.rgb*=mix(1.,.62,smoothstep(.5,.75,s)*(1.-sat(wn.y))); normal=vNorm(normalize(wn+T0*(d.x-.5)*.8+vec3(0.,(d.y-.5)*.8*(1.-sat(wn.y)),0.))); }` }), steel = (c, ro = .5, me = .5) => std({ color: c, roughness: ro, metalness: me }, { key: 'std' }), paint = std({ color: 0xffffff, roughness: .55, metalness: .1 }, { key: 'trimp', color: `{ vec4 n=texture2D(uNoise,vec2(vWP.x+vWP.z,vWP.y)*.7); diffuseColor.rgb*=.78+.35*n.r; diffuseColor.rgb=mix(diffuseColor.rgb,${glc('#6b4028')},smoothstep(.68,.80,n.a)*.6); }` });
    let g = new Geo(); g.box(0, 0, 0, .5, .5, .5); const BX = add([[g.build(), stone]], { far: 150, cell: 40, colors: true, name: 'trimbox' });
    // window bars: a one-metre panel stretched to fit
    g = new Geo(); for (let k = 0; k <= 8; k++) g.box(-.5 + k / 8, 0, .07, .0065, .5, .008); for (const y of [-.47, 0, .47]) g.box(0, y, .07, .5, .010, .010); for (const x of [-.49, .49]) for (const y of [-.47, .47]) g.box(x, y, .03, .008, .012, .04); const GR = add([[g.build(), paint]], { far: 75, cell: 32, colors: true, name: 'bars' });
    // clear canopy on brackets
    g = new Geo(); const h = new Geo(); for (let k = 0; k < 7; k++) { const a = k / 7, b = (k + 1) / 7, P = t => [.95 * t, .34 - t * t * .34]; const [z0, y0] = P(a), [z1, y1] = P(b); g.quad([-.5, y1, z1], [.5, y1, z1], [.5, y0, z0], [-.5, y0, z0]); g.quad([.5, y1, z1], [-.5, y1, z1], [-.5, y0, z0], [.5, y0, z0]); } for (const x of [-.48, 0, .48]) { const P = t => [x, .325 - t * t * .34, .95 * t]; for (let k = 0; k < 6; k++) h.tube(P(k / 6), P((k + 1) / 6), .014, .014, 5); h.tube([x, -.16, .012], [x, .325 - .5 * .34, .67], .011, .011, 5); h.box(x, .08, .010, .022, .27, .010); } h.box(0, -.012, .95, .5, .024, .012); h.box(0, .335, .012, .5, .022, .014); const CP = add([[g.build(), std({ color: 0x9fb4b2, roughness: .22, transparent: true, opacity: .74, side: THREE.DoubleSide }, { key: 'canopy' }), true], [h.build(), steel(0xb8bcbd, .4, .7)]], { far: 95, cell: 40, name: 'canopy' });
    // downpipe, one metre
    g = new Geo(); g.tube([0, 0, .07], [0, 1, .07], .045, .045, 9); const DP = add([[g.build(), paint]], { far: 130, cell: 40, colors: true, name: 'pipe' }); g = new Geo(); g.box(0, 0, .05, .065, .018, .05);
    g.tube([0,-.019,.07],[0,.019,.07],.052,.052,10);
    for(const dx of [-.057,.057])g.tube([dx,0,.1],[dx,0,.112],.009,.008,6,true);
    const BR = add([[g.build(), steel(0x8f9496)]], { far: 60, cell: 32, name: 'clip' }); g = new Geo(); { const Q = [[-.02, .07], [.03, .075], [.075, .10], [.105, .14], [.20, .33], [.235, .37], [.285, .395], [.42, .40]]; for (let k = 1; k < Q.length; k++) { const a = Q[k - 1], c = Q[k], l = Math.hypot(c[0] - a[0], c[1] - a[1]), e = .012; g.tube([0, a[0] - (c[0] - a[0]) / l * e, a[1] - (c[1] - a[1]) / l * e], [0, c[0] + (c[0] - a[0]) / l * e, c[1] + (c[1] - a[1]) / l * e], .045, .045, 10); } } const EL = add([[g.build(), paint]], { far: 110, cell: 40, colors: true, name: 'elbow' }); g = new Geo(); g.box(0, .06, .085, .13, .12, .085); g.box(0, .19, .085, .155, .018, .105); const HP = add([[g.build(), paint]], { far: 110, cell: 40, colors: true, name: 'hopper' });
    g = new Geo(); g.tube([-.5, 0, .05], [.5, 0, .05], .017, .017, 7); const GP = add([[g.build(), S1()]], { far: 80, cell: 32, name: 'gasline' }); function S1() { return std({ color: 0xc9a23c, roughness: .5 }, { key: 'std' }); } g = new Geo(); g.tube([0, 0, .05], [0, 1, .05], .017, .017, 7); const GV = add([[g.build(), S1()]], { far: 80, cell: 32, name: 'gasdrop' });
    g = new Geo(); g.box(0, 0, .11, .10, .115, .065); g.tube([0, .02, .165], [0, .02, .190], .062, .058, 18); g.box(0, -.075, .176, .055, .018, .006); g.tube([-.055, .10, .11], [-.055, .16, .11], .020, .020, 8, true); g.tube([.055, .10, .11], [.055, .16, .11], .020, .020, 8, true); g.tube([-.055, .16, .11], [-.055, .19, .06], .014, .014, 6); g.tube([.055, .16, .11], [.055, .26, .06], .014, .014, 6); g.tube([-.055, .19, .06], [-.055, -.40, .05], .014, .014, 6); const MT = add([[g.build(), steel(0xb9bcba, .5, .2)]], { far: 70, cell: 32, name: 'meter' });
    // black service cable, one metre with a little slack, and the plaster surround of a window
    g = new Geo(); { const Q = [[-.5, 0], [-.25, -.012], [0, -.018], [.25, -.012], [.5, 0]]; for (let k = 1; k < 5; k++) for (const o of [0, .03]) g.tube([Q[k - 1][0], Q[k - 1][1] - o, .035], [Q[k][0], Q[k][1] - o, .035], .0085, .0085, 5); } const CB = add([[g.build(), steel(0x1d1e20, .7, 0)]], { far: 70, cell: 32, shadow: false, name: 'cable' }); g = new Geo(); g.tube([0, 0, .035], [0, 1, .035], .0095, .0095, 5); const CV = add([[g.build(), steel(0x26272a, .7, 0)]], { far: 70, cell: 32, shadow: false, name: 'cabledrop' });
    // outside stair, 2.9 m rise over 4.2 m
    g = new Geo(); for (let k = 0; k < 15; k++) { g.box(-2.1 + k * .3 + .15, 2.9 * (k + 1) / 15 - .02, .55, .155, .018, .45); } for (const z of [.08, 1.02]) for (let k = 0; k < 1; k++) { const L = Math.hypot(4.5, 2.9); const a = [-2.1, .06, z], b = [2.4, 2.9, z]; g.tube(a, b, .05, .05, 5); if (z > .5) { for (const o of [.55, .95]) g.tube([a[0], a[1] + o + .1, z], [b[0], b[1] + o, z], .018, .018, 6); for (let i = 0; i <= 6; i++) { const t = i / 6; g.tube([a[0] + 4.5 * t, a[1] + 2.84 * t, z], [a[0] + 4.5 * t, a[1] + 2.84 * t + .98, z], .015, .015, 5); } } } g.box(2.95, 2.88, .55, .6, .03, .5); for (const x of [2.4, 3.5]) g.tube([x, 0, 1.0], [x, 3.9, 1.0], .03, .03, 6); for (const o of [.55, .98]) { g.tube([2.4, 2.9 + o, 1.0], [3.55, 2.9 + o, 1.0], .018, .018, 6); g.tube([3.55, 2.9 + o, 1.0], [3.55, 2.9 + o, .08], .018, .018, 6); } const ST = add([[g.build(), paint]], { far: 170, cell: 60, colors: true, name: 'stair' });
    g = new Geo(); g.box(0, .55, 0, .24, .75, .24); g.box(0, 1.32, 0, .29, .05, .29);
    for(const x of [-.202,.202])for(const z of [-.202,.202])g.box(x,1.46,z,.021,.115,.021);
    g.box(0,1.588,0,.32,.025,.32);
    const CH = add([[g.build(), stone]], { far: 230, cell: 80, colors: true, name: 'chimney' }); g = new Geo(); g.tube([0, 0, 0], [0, 2.1, 0], .06, .06, 8); g.tube([0, 2.1, 0], [0, 2.22, 0], .11, .02, 8, true); const SP = add([[g.build(), steel(0xa9adae, .35, .8)]], { far: 110, cell: 60, name: 'flue' });
    g = new Geo(); g.box(0, .11, .06, .055, .09, .06); const LT = add([[g.build(), std({ color: 0xe9e4d6, emissive: 0xffdca0, emissiveIntensity: 1, roughness: .4 }, { key: 'glow3', color: 'totalEmissiveRadiance*=uNight*3.5;' })]], { far: 90, cell: 32, shadow: false, name: 'doorlamp' });
    // stainless hood over a kitchen fan
    g = new Geo(); g.tube([0, 0, 0], [0, 0, .09], .055, .055, 14); g.tube([0, 0, .085], [0, 0, .095], .072, .072, 14, true); g.box(0, .062, .125, .072, .006, .045); for (const e of [-1, 1]) g.box(e * .07, .02, .125, .004, .045, .045); g.box(0, -.005, .125, .068, .004, .035); const HD = add([[g.build(), steel(0xb4b9bb, .35, .8)]], { far: 60, cell: 32, name: 'hood' });
    const cS = ['#b9b4a9', '#a7a298', '#c6c1b6'].map(col), cP = ['#d6d4cc', '#8d9396', '#6f5a4a', '#c9c2b0'].map(col), cB = ['#d9d8d2', '#4a4f52', '#7a5b48', '#8fa0a6'].map(col); const cW = col('#dedacf'); let nw = 0;
    for (const b of W.b) { if (b.extra || b.streetDetail || !b.frs || b.t > 4 || b.t === 3 || !b.fn || b.st === 9 || b.s === 'deck' || b.s === 'stage') continue; const P = b.p, n = P.length, seed = b.sd, st = b.t; const cs = cS[r() * 3 | 0], cp = cP[r() * 4 | 0], cb = cB[r() * 4 | 0], bars = r() < .55, sur = (st < 1.5 || st === 2 && (b.tf || b.f) < 5) && hash(b.i) < (st === 2 ? .46 : .34), sc = cS[(b.i * 7) % 3], H = b.hb || b.h, y = b.y; let stair = false, eaveDir = null; if (b.k === 'g') { let bl = 0; for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > bl) { bl = l; eaveDir = [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; } } }
      for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz); if (L < 1.4 || panelled(b,i)) continue; const N = [-dz / L, dx / L], T = [N[1], -N[0]], s = dx * T[0] + dz * T[1] > 0, l = s ? a : c, ya = Math.atan2(N[0], N[1]), at = (u, o) => [l[0] + T[0] * u + N[0] * o, l[1] + T[1] * u + N[1] * o], front = !!b.frs[i]; const probe = at(L / 2, .55); let blocked = false; for (const q of W.cellOf(W.bg, ...probe)) if (q !== b && polyD(q.p, ...probe) < .05) blocked = true; if (blocked) continue;
        { const hb = hash(b.i * 11 + 3), low = heightAt(...at(L / 2, .3)) - y; 
          const fl_ = b.tf || b.f, f1 = st === 2 ? 3.9 : 2.9, f2 = st === 2 ? 3.3 : 2.9, sk = Math.min(3, Math.max(.6, st === 2 ? H / (f1 + (fl_ - 1) * f2) : H / (fl_ * f2))); if (fl_ > 1 && (st === 1 || st === 2 && hb < .45)) for (let k = 1; k < fl_; k++) { const p = at(L / 2, .03); BX.add(p[0], y + (f1 + (k - 1) * f2) * sk + .06, p[1], ya, L + .06, st === 1 ? .19 : .11, .07, cs); }
          if (st === 2 && front && L > 3) for (const u of [.15, L - .15]) { const p = at(u, .03), e = Math.min(0, heightAt(...at(u, .1)) - y - .12); BX.add(p[0], y + 1.42 + e / 2, p[1], ya, .27, 2.85 - e, .08, sc); }
          if (st < 3 && !front && hb > .35 && low < .3) { const p = at(L / 2, .02), e = Math.max(-1.2, Math.min(0, heightAt(...at(.3, .2)) - y - .1, heightAt(...at(L - .3, .2)) - y - .1)); BX.add(p[0], y + .16 + e / 2, p[1], ya, L + .04, .36 - e, .06, cs); }
          if (st < 3 && !front && L > 4 && r() < .5) { const p = at(r() < .5 ? .42 : L - .42, 0); HD.add(p[0], y + 2.45 + (fl_ > 1 && r() < .5 ? 2.9 : 0), p[1], ya); } }
        for (const o of openings(st, seed, b.tf || b.f, front, L, H)) { nw++; { let hid = false; for (const e of [-.14, .05, .34]) { const h = at(o.u, e); for (const q of W.cellOf(W.bg, ...h)) if (q !== b && polyD(q.p, ...h) < (e < 0 ? -.04 : .03)) hid = true; } if (hid) continue; } const p = at(o.u, .045), w = o.w * 2; if (o.door) {
            const d = at(o.u, 0), depth = roadRoom(...d, ...N, w/2 + .4, 1);
            const curved = r() < .7;
            if (depth > .18) {
              const tread = Math.min(.66, depth), q = at(o.u, (tread - .06)/2);
              BX.add(q[0], y - .02, q[1], ya, w + .5, .20, tread + .06, cs);
            }
            if (depth > .35) {
              if (curved) CP.add(d[0], y + 2.28, d[1], ya, w + .7, 1, depth);
              else {
                const hood = Math.min(depth, .88), e = at(o.u, (hood - .04)/2);
                BX.add(e[0], y + 2.36, e[1], ya, w + .8, .11, hood + .04, cs);
              }
            }
            const m = at(o.u + o.w + .28, 0);
            if (depth > .12) LT.add(m[0], y + 1.95, m[1], ya);
            continue;
          }
          BX.add(p[0], y + o.y0 - .045, p[1], ya, w + .20, .075, .14, cs); if (sur) { const h = o.y1 - o.y0; for (const e of [-1, 1]) { const q = at(o.u + e * (o.w + .075), .018); BX.add(q[0], y + o.y0 + h / 2, q[1], ya, .15, h + .02, .075, sc); } const q = at(o.u, .022); BX.add(q[0], y + o.y1 + .075, q[1], ya, w + .34, .15, .085, sc); } if (st < 1.5 || st === 2 && !front) { if (bars && o.f === 0 && r() < .72 || o.f === 1 && r() < .10) { const q = at(o.u, .0); GR.add(q[0], y + (o.y0 + o.y1) / 2, q[1], ya, w + .06, o.y1 - o.y0 + .06, 1, cb); } else if (o.f > 0 && r() < .09) { const q = at(o.u, 0); const depth = roadRoom(...q, ...N, w/2+.15, .62); if (depth > .32) CP.add(q[0], y + o.y1 + .10, q[1], ya, w + .3, .8, depth); } } }
        if (b.cv === 'school' && L > 13.5) { const nb = Math.max(1, Math.floor(L / 3.3 + .15)), fl = b.tf || b.f, fhh = H / fl, wt = seed < .2 ? cW : cs; for (let k = 0; k <= nb; k++) { const q = at(clamp(L * k / nb, .2, L - .2), .10); BX.add(q[0], y + H / 2, q[1], ya, .38, H, .24, wt); } for (let k = 1; k <= fl; k++) { const q = at(L / 2, .22); BX.add(q[0], y + k * fhh - .06, q[1], ya, L, .16, .48, wt); } }
        if (st !== 4 || r() < .5) { const DO = openings(st, seed, b.tf || b.f, front, L, H).filter(o => o.door), away = u => DO.every(o => Math.abs(o.u - u) > o.w + .85), u0 = r() < .5 ? .16 : L - .16; for (const u of away(u0) ? [u0] : []) if ((b.k !== 'g' || eaveDir && Math.abs(T[0] * eaveDir[0] + T[1] * eaveDir[1]) > .8) && r() < (front ? .52 : .74)) { const p = at(u, 0), g0 = Math.max(-.2, heightAt(...at(u, .1)) - y), h1 = H - (b.k !== 'f' ? .66 : st === 0 ? .25 : .14) - g0; if (h1 > 1) { DP.add(p[0], y + g0, p[1], ya, 1, h1, 1, cp); (b.k === 'f' ? HP : EL).add(p[0], y + g0 + h1, p[1], ya, 1, 1, 1, cp); for (let k = .7; k < h1; k += 2) BR.add(p[0], y + g0 + k, p[1], ya); } } }
        if (st < 3 && L > 3 && hash(b.i * 13 + i) < (front ? .55 : .42)) { const hy = (b.tf || b.f) > 1 ? (st === 2 ? H * .5 + .34 : 2.86) : Math.min(H - .22, 2.55), n1 = Math.max(1, Math.floor(L - .4)); for (let k = 0; k < n1; k++) { const p = at(.2 + (k + .5) * (L - .4) / n1, 0); CB.add(p[0], y + hy, p[1], ya, (L - .4) / n1, 1, 1); } const e = at(.12, 0); CV.add(e[0], y + 1.3, e[1], ya, 1, hy - 1.3, 1); if (H > hy + .8) { const e2 = at(L - .2, 0); CV.add(e2[0], y + hy, e2[1], ya, 1, H - hy - .1, 1); } if (hash(b.i * 5 + i) < .6) { const m = at(.12, .0); BX.add(m[0], y + 1.32, m[1], ya, .24, .34, .20, cW); } }
        if (!front && st < 3 && L > 4 && r() < .40) { const p = at(L / 2, 0); GP.add(p[0], y + 2.62, p[1], ya, L - .5, 1, 1); const OP = openings(st, seed, b.tf || b.f, front, L, H).filter(o => o.f === 0); for (let u0 = .9; u0 < L - .8; u0 += 3.2 + r()) { let u = -1; for (const e of [0, .3, -.3, .6, -.6, .9, -.9, 1.2, -1.2, 1.5]) { const v = u0 + e; if (v > .35 && v < L - .35 && OP.every(o => Math.abs(o.u - v) > o.w + .30)) { u = v; break; } } if (u < 0) continue; const q = at(u, 0); GV.add(q[0], y + 1.5, q[1], ya, 1, 1.12, 1); MT.add(q[0], y + 1.35, q[1], ya); } if (b.f > 1) { const q = at(L - .5, 0); GV.add(q[0], y + 2.62, q[1], ya, 1, H - 3.4, 1); } }
        if (!front && !stair && b.f >= 2 && b.f <= 3 && st < 2 && Math.abs(b.fh - 2.9) < .16 && L > 6.2 && r() < .40) { const q = at(L / 2, 1.2), q1 = at(L / 2 - 2.6, 1.1), q2 = at(L / 2 + 3, 1.1); let ok = roadRoom(...at(L/2+.325, 0), ...N, 2.9, 1.2) >= 1.2 && roadD(...q) > .6 && Math.abs(heightAt(...q1) - y) < .7; for (const z of [q, q1, q2]) for (const e of W.cellOf(W.bg, ...z)) if (e !== b && polyD(e.p, ...z) < .2) ok = false; if (ok) { stair = true; const p = at(L / 2 - .4, .0); ST.add(p[0], y, p[1], ya, 1, 1, 1, cb); W.addSolid(...at(L / 2, .55), .6, 4, 'stair'); W.addSolid(...at(L / 2 - 1.4, .55), .5, 4, 'stair'); W.addSolid(...at(L / 2 + 1.4, .55), .5, 4, 'stair'); } } }
      if (st === 0 && r() < .42) { const t = r() * .4 + .3, u = r() * .3 + .3, x = (P[0][0] * (1 - t) + P[1][0] * t) * (1 - u) + (P[3 % n][0] * (1 - t) + P[2][0] * t) * u, z = (P[0][1] * (1 - t) + P[1][1] * t) * (1 - u) + (P[3 % n][1] * (1 - t) + P[2][1] * t) * u; if (n === 4 && polyD(P, x, z) < -.4) (r() < .5 ? CH : SP).add(x, y + H + .1, z, r() * 3, 1, 1, 1, cs); }
    }
    for (const s of A) s.finish(); this.n = nw; this.close=new FacadeParts(scene,openings);
  }
  update(cam, fr) { this.close.update(cam,fr); for (const s of this.all) s.update(cam, fr); }
}
