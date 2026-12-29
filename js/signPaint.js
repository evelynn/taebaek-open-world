import { rng } from './random.js';
const F = { black: '"Black Han Sans"', do_: '"Do Hyeon"', jua: '"Jua"', noto: '900 "Noto Sans KR"', gugi: '"Gugi"', yeon: '"Yeon Sung"', brush: '"East Sea Dokdo"', myeong: '800 "Nanum Myeongjo"', sm: '700 "Noto Sans KR"' };
const FB = ',"Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const font = (f, px) => { const m = /^(\d+) (.*)$/.exec(F[f]); return `${m ? m[1] + ' ' : ''}${px.toFixed(1)}px ${m ? m[2] : F[f]}${FB}`; };
/** what sign makers in small towns reach for, trade by trade: board, lettering, accent */
const PAL = {
  food: [['#a81f18', '#ffffff', '#ffd873'], ['#f3eddd', '#8f1a14', '#2b1a12'], ['#33221a', '#f3d9a0', '#d9482b'], ['#f0bf1c', '#231a10', '#a81f18'], ['#202022', '#ffffff', '#e0b23c'], ['#1a4a38', '#ffffff', '#f0d68a'], ['#e9e3d3', '#1d1d1f', '#b3201a'], ['#d8571c', '#ffffff', '#ffe9a8'], ['#fbfaf5', '#b3201a', '#1c3f7a'], ['#4a2417', '#ffe9c4', '#e8a33c']],
  bar: [['#17141d', '#ffd24a', '#ff4f7a'], ['#2c101b', '#ffb3c4', '#ffe08a'], ['#111b2c', '#8fe3ff', '#ffd24a'], ['#3a1a10', '#ffe0a0', '#ff7a3c'], ['#5a2d82', '#ffffff', '#ffd24a'], ['#f3eddd', '#1d1d1f', '#b3201a']],
  cafe: [['#f3efe6', '#2b241d', '#8a5a34'], ['#2b2d2e', '#f4f0e6', '#c9a26a'], ['#5a3a26', '#f7ead2', '#e0b06a'], ['#dfe6df', '#2f4a3e', '#8a5a34'], ['#121314', '#e9e4d8', '#d0a45c'], ['#c9d6d8', '#23343a', '#a5623a']],
  med: [['#ffffff', '#0f7a4b', '#c8281e'], ['#1c7a50', '#ffffff', '#ffe08a'], ['#f6f9f6', '#1b5fa0', '#0f7a4b'], ['#eaf3ec', '#14613c', '#c8281e']],
  clinic: [['#f7faf8', '#1f5c86', '#2c8a6a'], ['#e9f1f6', '#1b3f8b', '#2c8a6a'], ['#24566f', '#ffffff', '#bfe3ea'], ['#fbfbf8', '#23614a', '#1b3f8b']],
  beauty: [['#f5e8ea', '#8a2a4f', '#2a2a2c'], ['#2a2a2c', '#f2d9c4', '#d98a9a'], ['#ffffff', '#5a2d82', '#d94f86'], ['#d94f86', '#ffffff', '#ffe9f0'], ['#e9e6f2', '#4a3a7a', '#c8507a'], ['#f4efe4', '#3a2f2a', '#a5623a']],
  edu: [['#f0bf1c', '#1b2f6b', '#c8281e'], ['#1c4fa0', '#ffffff', '#ffe08a'], ['#ffffff', '#1c4fa0', '#e8661b'], ['#0f7a4b', '#ffffff', '#ffe08a'], ['#f7f3e6', '#7a1f3a', '#1c4fa0']],
  gym: [['#17181b', '#ffffff', '#e0301e'], ['#c8281e', '#ffffff', '#ffe08a'], ['#1c4fa0', '#ffffff', '#f0bf1c'], ['#ffffff', '#1d1d1f', '#c8281e']],
  game: [['#15233f', '#7fe3ff', '#ffd24a'], ['#f0bf1c', '#1d1d1f', '#c8281e'], ['#1d1d1f', '#7dff9a', '#ffd24a'], ['#0f5a3a', '#ffffff', '#f0d68a']],
  song: [['#4a1f6b', '#ffe45c', '#ff6fa8'], ['#16131f', '#ff7ab0', '#7fe3ff'], ['#f0bf1c', '#7a1f3a', '#1b2f6b']],
  office: [['#f4f4f0', '#20406e', '#8a8f96'], ['#20406e', '#ffffff', '#c9d3e0'], ['#e9e6de', '#2b2b2b', '#8a5a34'], ['#ffffff', '#1f5c44', '#8a8f96']],
  auto: [['#1c4fa0', '#ffffff', '#f0bf1c'], ['#f0bf1c', '#1a1a1a', '#c8281e'], ['#c8281e', '#ffffff', '#ffe08a'], ['#ffffff', '#c8281e', '#1c4fa0'], ['#24282c', '#ffffff', '#f08a1c']],
  goods: [['#1c4fa0', '#ffffff', '#f0bf1c'], ['#ffffff', '#c8281e', '#1c4fa0'], ['#0f6b6b', '#ffffff', '#ffe08a'], ['#f4f1e6', '#1d1d1f', '#c8281e'], ['#2f3336', '#ffffff', '#f0bf1c'], ['#f0bf1c', '#1d1d1f', '#1c4fa0']],
  cloth: [['#ffffff', '#1d1d1f', '#a81f38'], ['#1d1d1f', '#ffffff', '#c9a26a'], ['#7a1f3a', '#ffffff', '#ffe0b0'], ['#e9e2d2', '#3a2a1c', '#7a1f3a'], ['#24344f', '#ffffff', '#d8c08a'], ['#f3f1ea', '#1c4fa0', '#c8281e']],
  mart: [['#0f7a4b', '#ffffff', '#f0bf1c'], ['#ffffff', '#0f7a4b', '#e8661b'], ['#1c4fa0', '#ffffff', '#ffe08a'], ['#f4f1e6', '#c8281e', '#0f7a4b'], ['#e8661b', '#ffffff', '#fff2c4']],
  meat: [['#a81f18', '#ffffff', '#ffe08a'], ['#ffffff', '#a81f18', '#1d1d1f'], ['#7a1712', '#ffe9c4', '#f0bf1c']],
  fish: [['#1c5f8a', '#ffffff', '#ffe08a'], ['#ffffff', '#1c4fa0', '#c8281e'], ['#12343f', '#d9f0f2', '#f0bf1c']],
  fruit: [['#0f7a4b', '#ffffff', '#f0bf1c'], ['#ffffff', '#3f7a1c', '#c8281e'], ['#f7f3e0', '#c8461c', '#3f7a1c']],
  rice: [['#f3eddd', '#4a2f16', '#3f6a24'], ['#3f5a24', '#fff6dc', '#f0d68a'], ['#4a2f16', '#f7e4b8', '#c8a03c']],
  inn: [['#1b2a4a', '#ffffff', '#f0c35a'], ['#7a1f3a', '#ffffff', '#ffe0b0'], ['#f4efe2', '#8a2a1c', '#1b2a4a'], ['#2f5a4a', '#ffffff', '#f0d68a']],
  bath: [['#1c6f8a', '#ffffff', '#ffe08a'], ['#ffffff', '#c8281e', '#1c6f8a']], hall: [['#f4efe2', '#6b4a24', '#a81f38'], ['#4a2a3a', '#fff3df', '#e0b06a']],
  conv: [['#ffffff', '#1b4f8b', '#2a8a5a'], ['#24508a', '#ffffff', '#ffd24a'], ['#2a7a5a', '#ffffff', '#ffe08a'], ['#f4f4f0', '#6a2a7a', '#e8661b']], gas: [['#c8281e', '#ffffff', '#ffe08a'], ['#1c4fa0', '#ffffff', '#f0bf1c']], bank: [['#1f4f8f', '#ffffff', '#ffe08a'], ['#f4f4f0', '#1f4f8f', '#1d6a4a'], ['#1d6a4a', '#ffffff', '#ffe08a']] };
PAL.shoe = PAL.cloth; PAL.hide = PAL.office;
const FACE = { food: ['black', 'black', 'do_', 'jua', 'brush', 'yeon', 'myeong', 'noto'], bar: ['jua', 'black', 'do_', 'brush', 'gugi'], cafe: ['gugi', 'jua', 'myeong', 'noto', 'do_'], med: ['black', 'noto', 'do_'], clinic: ['noto', 'do_', 'black'], beauty: ['jua', 'gugi', 'myeong', 'do_', 'yeon'], edu: ['black', 'jua', 'do_'], gym: ['black', 'do_', 'noto'], game: ['black', 'gugi', 'jua'], song: ['jua', 'black', 'yeon'], office: ['noto', 'myeong', 'do_'], auto: ['black', 'do_', 'noto'], goods: ['black', 'do_', 'jua', 'noto'], cloth: ['gugi', 'myeong', 'black', 'jua', 'noto'], mart: ['black', 'jua', 'do_'], meat: ['black', 'black', 'brush'], fish: ['black', 'brush', 'do_'], fruit: ['jua', 'black', 'yeon'], rice: ['myeong', 'black', 'yeon'], inn: ['black', 'gugi', 'do_', 'myeong'], bath: ['black', 'do_'], hall: ['myeong', 'gugi', 'noto'], conv: ['noto', 'do_', 'black'], gas: ['black', 'noto'], bank: ['noto', 'do_'] };
FACE.shoe = FACE.cloth; FACE.hide = FACE.office;
const hashS = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 99991; return h; };
/** how the board is built: 0 light box, 1 LED letters on a panel, 2 LED letters on bars, 3 painted sheet under lamps */
const MAKE = { cafe: [1, 1, 2, 1, 0, 2], cloth: [1, 0, 1, 2, 0, 1], beauty: [1, 0, 1, 0, 2], food: [0, 1, 0, 0, 1, 3, 0, 1], bar: [1, 0, 1, 3, 1], auto: [0, 0, 3, 0, 1], goods: [0, 0, 1, 3, 0], mart: [0, 0, 1, 0], conv: [0, 1, 0], meat: [0, 1, 0, 0], fish: [0, 3, 0], fruit: [0, 3, 0, 0], rice: [0, 3, 0], med: [0, 1, 0], clinic: [1, 0, 2, 0], office: [0, 1, 0, 2], edu: [0, 0, 1], inn: [1, 1, 2, 0], bank: [1, 1, 0], hall: [1, 2], gym: [1, 0], game: [0, 1], song: [1, 0], bath: [0, 1, 0], gas: [0, 1], shoe: [0, 1, 0], hide: [0] };
/** a shop keeps one look on all its boards */
export const look = t => { if (t.lk) return t.lk; const h = hashS(t.n + t.g), P = PAL[t.g] || PAL.goods, L = FACE[t.g] || FACE.goods, M = MAKE[t.g] || MAKE.goods; return t.lk = { p: t.p || P[h % P.length], f: L[(h >> 3) % L.length], h, age: ((h >> 5) % 100) / 100, mk: t.mk ?? M[(h >> 7) % M.length] }; };

const fit = (x, s, f, px, mw) => { x.font = font(f, px); const w = x.measureText(s).width; if (w > mw) { px *= mw / w; x.font = font(f, px); } return px; };
const lines = (n, max) => { // break a long name where a reader would
  if (n.length <= max) return [n]; const p = n.split(' ').filter(Boolean); if (p.length > 1) { let a = '', best = null; for (let i = 1; i < p.length; i++) { const l = p.slice(0, i).join(' '), r = p.slice(i).join(' '), d = Math.abs(l.length - r.length); if (!best || d < best[0]) best = [d, l, r]; } return [best[1], best[2]]; }
  const m = /^(.+?)(닭갈비|칼국수|떡볶이|실비식당|식육실비|실비|식당|식육점|정육점|미용실|헤어샵|헤어|세탁소|노래연습장|노래방|가요주점|단란주점|주점|모텔|의원|약국|학원|교습소|태권도장|당구장|게임장|이용소|이용원|커피|카페|치킨|족발|냉면|막국수|갈비|한우|상회|철물|주유소|세차장|카센타|타이어|안경원|사우나|목욕탕|건강원|떡집|김밥|분식|공인중개사사무소|건축사사무소|스포츠|스튜디오|아카데미|클럽|화장품|한복|이불|커튼|가구|서점|꽃집|마트|슈퍼|편의점|렌트카|독서실|스크린골프|탁구장|헬스|휘트니스)(.*)$/.exec(n); if (m && m[1].length > 1) return [m[1], m[2] + m[3]]; const k = Math.ceil(n.length / 2); return [n.slice(0, k), n.slice(k)]; };
/** small line drawings beside a name */
const ICON = { cafe: (x, s) => { x.lineWidth = s * .09; x.beginPath(); x.moveTo(-s * .32, -s * .12); x.lineTo(-s * .24, s * .32); x.lineTo(s * .16, s * .32); x.lineTo(s * .24, -s * .12); x.closePath(); x.stroke(); x.beginPath(); x.arc(s * .26, s * .06, s * .13, -1.4, 1.5); x.stroke(); for (const k of [-.14, .06]) { x.beginPath(); x.moveTo(k * s, -s * .22); x.quadraticCurveTo((k + .08) * s, -s * .30, k * s, -s * .40); x.stroke(); } },
  med: (x, s) => { x.fillRect(-s * .12, -s * .36, s * .24, s * .72); x.fillRect(-s * .36, -s * .12, s * .72, s * .24); }, clinic: (x, s) => ICON.med(x, s * .9),
  beauty: (x, s) => { x.lineWidth = s * .07; for (const e of [-1, 1]) { x.beginPath(); x.arc(e * s * .17, s * .24, s * .11, 0, 7); x.stroke(); x.beginPath(); x.moveTo(e * s * .11, s * .14); x.lineTo(-e * s * .17, -s * .36); x.stroke(); } },
  auto: (x, s) => { x.lineWidth = s * .10; x.beginPath(); x.arc(0, 0, s * .22, 0, 7); x.stroke(); for (let k = 0; k < 8; k++) { const a = k * .785; x.beginPath(); x.moveTo(Math.cos(a) * s * .24, Math.sin(a) * s * .24); x.lineTo(Math.cos(a) * s * .38, Math.sin(a) * s * .38); x.stroke(); } },
  bath: (x, s) => { x.lineWidth = s * .08; x.beginPath(); x.arc(0, s * .10, s * .28, .35, 2.8); x.stroke(); for (const k of [-.16, 0, .16]) { x.beginPath(); x.moveTo(k * s, s * .06); x.bezierCurveTo((k + .10) * s, -s * .08, (k - .10) * s, -s * .20, k * s, -s * .36); x.stroke(); } },
  edu: (x, s) => { x.beginPath(); x.moveTo(0, -s * .30); x.lineTo(s * .42, -s * .10); x.lineTo(0, s * .10); x.lineTo(-s * .42, -s * .10); x.fill(); x.fillRect(-s * .22, s * .06, s * .44, s * .16); }, meat: (x, s) => { x.lineWidth = s * .08; x.beginPath(); x.ellipse(0, 0, s * .34, s * .24, -.3, 0, 7); x.stroke(); x.beginPath(); x.arc(-s * .10, -s * .02, s * .07, 0, 7); x.stroke(); },
  fish: (x, s) => { x.beginPath(); x.ellipse(-s * .05, 0, s * .28, s * .15, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(s * .18, 0); x.lineTo(s * .40, -s * .16); x.lineTo(s * .40, s * .16); x.fill(); } };
const icon = (x, g, X, Y, s, c) => { const I = ICON[g]; if (!I) return 0; x.save(); x.translate(X, Y); x.strokeStyle = x.fillStyle = c; x.lineCap = x.lineJoin = 'round'; I(x, s); x.restore(); return 1; };
const grime = (x, w, h, h0, k, d = 1) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(.35, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(0,0,0,${.10 + .10 * k})`); x.fillStyle = g; x.fillRect(0, 0, w, h); const r = rng(h0 + 5); for (let i = 0, n = Math.round(w / h * (2 + 7 * k) * d); i < n; i++) { const X = r() * w, q = (.25 + r() * .75) * h; const s = x.createLinearGradient(0, 0, 0, q); s.addColorStop(0, `rgba(40,34,26,${.05 + .17 * k * r()})`); s.addColorStop(1, 'rgba(40,34,26,0)'); x.fillStyle = s; x.fillRect(X, 0, h * (.012 + r() * .05), q); } if (k > .55) { x.fillStyle = `rgba(214,206,188,${(k - .55) * .32})`; x.fillRect(0, 0, w, h); } };
const frame = (x, w, h, c = 'rgba(20,20,20,.45)') => { const b = Math.max(1.5, h * .022); x.strokeStyle = c; x.lineWidth = b; x.strokeRect(b / 2, b / 2, w - b, h - b); };
const text = (x, s, X, Y, f, px, mw, c, ol) => { px = fit(x, s, f, px, mw); if (ol) { x.lineJoin = 'round'; x.strokeStyle = ol; x.lineWidth = px * .16; x.strokeText(s, X, Y); } x.fillStyle = c; x.fillText(s, X, Y); return px; };
/** a fascia board, w × h pixels; part 1: the panel without its letters, 2: the letters alone */
export function paintBoard(x, w, h, t, part = 0) { const kn = part === 1; if (part === 2) x.clearRect(0, 0, w, h); const { p: [bg, fg, ac], f, h: H, age } = look(t), a = w / h; let v = H % 7; if (a < 3.2) v = [0, 4, 5, 6][H % 4]; if (part) v = [0, 3, 4, 0][H % 4]; const sub = t.b || t.tag, ink = f === 'brush' ? 1.22 : f === 'yeon' ? 1.08 : 1; x.textBaseline = 'middle'; x.textAlign = 'center'; if (part !== 2) { x.fillStyle = bg; x.fillRect(0, 0, w, h); if (kn) panel(x, w, h, H); }
  const L = a < 3.6 ? lines(t.n, a < 2.4 ? 6 : 9) : [t.n], name = (X, mw, px, Y = h * .52, c = fg, ol) => { if (kn) return; if (L.length > 1) L.forEach((s, i) => text(x, s, X, Y + (i - .5) * px * .82, f, px * .74 * ink, mw, c, ol)); else text(x, L[0], X, Y, f, px * ink, mw, c, ol); };
  if (v === 1 && sub) { const b = w * .20; x.fillStyle = ac; x.fillRect(0, 0, b, h); const q = sub.split(' · '); q.slice(0, 2).forEach((s, i) => text(x, s, b / 2, h * (q.length > 1 ? .33 + i * .36 : .5), 'sm', h * .25, b * .84, bgOn(ac))); name(b + (w - b) / 2, (w - b) * .88, h * .60); }
  else if (v === 2 && sub) { x.fillStyle = ac; x.fillRect(0, h * .74, w, h * .26); text(x, sub, w / 2, h * .875, 'sm', h * .18, w * .8, bgOn(ac)); name(w / 2, w * .88, h * .54, h * .39); }
  else if (v === 3) { const s = h * .74, q = kn ? !!ICON[t.g] : icon(x, t.g, h * .56, h / 2, s, ac), X = q ? h * 1.05 : 0; if (sub && a > 5 && !kn) { x.textAlign = 'right'; text(x, sub, w - h * .3, h * .70, 'sm', h * .20, w * .24, ac); x.textAlign = 'center'; name(X + (w * .74 - X) / 2, w * .72 - X, h * .60); } else name(X + (w - X) / 2, (w - X) * .88, h * .60); }
  else if (v === 4) { if (sub && part !== 1) text(x, sub, w / 2, h * .19, 'sm', h * .17, w * .8, ac); name(w / 2, w * .90, h * (sub ? .56 : .62), h * (sub ? .60 : .52)); }
  else if (v === 5) { name(w / 2, w * .86, h * .60, h * .52, ac === '#ffffff' ? fg : fg, lum(bg) > .5 ? '#ffffff' : 'rgba(0,0,0,.55)'); if (sub && a > 6) { text(x, sub, w * .91, h * .76, 'sm', h * .16, w * .15, ac); } }
  else if (v === 6) { x.strokeStyle = ac; x.lineWidth = h * .035; x.strokeRect(h * .09, h * .11, w - h * .18, h * .78); name(w / 2, w * .82, h * .54); }
  else { name(w / 2, w * .88, h * .60); if (!kn && sub && a > 5.5 && x.measureText(L[0]).width < w * .58) { x.textAlign = 'right'; text(x, sub, w - h * .28, h * .72, 'sm', h * .19, w * .2, ac); x.textAlign = 'center'; } }
  if (part === 2) return; grime(x, w, h, H, age); if (!part) frame(x, w, h); }
/** a folded steel panel: broad sheets with a seam, or upright ribs */
const panel = (x, w, h, H) => { if (H % 3 === 1) { const n = Math.round(w / h * 7); for (let k = 0; k < n; k++) { x.fillStyle = k & 1 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.07)'; x.fillRect(k * w / n, 0, w / n * .5, h); } } else for (let k = 1, n = Math.max(1, Math.round(w / h / 2.6)); k < n; k++) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(k * w / n, 0, Math.max(1, h * .012), h); } };
const lum = c => { const v = parseInt(c.slice(1), 16); return ((v >> 16) * .3 + (v >> 8 & 255) * .59 + (v & 255) * .11) / 255; }, bgOn = c => lum(c) > .55 ? '#1d1a16' : '#ffffff';
/** a projecting sign, taller than wide */
export function paintBlade(x, w, h, t) { const { p: [bg, fg, ac], f, h: H, age } = look(t), n = t.n.replace(/ /g, ''); x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = bg; x.fillRect(0, 0, w, h); const ink = f === 'brush' ? 1.2 : 1; let y0 = h * .06, y1 = h * .94; if (t.fl > 1 && t.g !== 'inn') { x.fillStyle = ac; x.fillRect(0, h - w * .30, w, w * .30); text(x, t.fl + '층', w / 2, h - w * .145, 'noto', w * .22, w * .8, bgOn(ac)); y1 = h - w * .34; }
  if (h / w > 1.9 && n.length < 8) { const s = Math.min((y1 - y0) / n.length, w * .86); [...n].forEach((c, i) => text(x, c, w / 2, (y0 + y1) / 2 + (i - (n.length - 1) / 2) * s, f, s * .92 * ink, w * .84, fg)); }
  else { const m = h / w > 1.25 ? 3 : 4, L = []; if (n.length <= m) L.push(n); else { const q = lines(t.n, m).map(s => s.replace(/ /g, '')); for (const s of q) { if (s.length > 5) { const k = Math.ceil(s.length / Math.ceil(s.length / 4)); for (let i = 0; i < s.length; i += k) L.push(s.slice(i, i + k)); } else L.push(s); } } const s = (y1 - y0) / L.length; L.forEach((l, i) => text(x, l, w / 2, y0 + (i + .5) * s, f, Math.min(s * .78, w * .5) * ink, w * .86, fg)); }
  grime(x, w, h, H + 3, age); frame(x, w, h); }
/** a round projecting sign */
const paintDisc = (x, w, h, t) => { const { p: [bg, fg, ac], f, h: H, age } = look(t), n = t.n.replace(/ /g, ''); x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = ac; x.fillRect(0, 0, w, h); x.fillStyle = bg; x.beginPath(); x.arc(w / 2, h / 2, w * .445, 0, 7); x.fill(); const L = n.length < 4 ? [n] : lines(t.n, 4).map(s => s.replace(/ /g, '')), I = L.length < 2 && icon(x, t.g, w / 2, h * .27, w * .26, ac); L.forEach((l, i) => text(x, l, w / 2, h * (I ? .60 : .5 + (i - (L.length - 1) / 2) * .25), f, w * (L.length > 1 ? .25 : .30), w * .76, fg)); grime(x, w, h, H, age); };
/** the small boxes the market hangs over its lanes, all from one maker */
const MKT = [['#c2378c', '#8a2f9a'], ['#1f7fc4', '#2f55b0'], ['#2f9a48', '#1f7a66'], ['#c2378c', '#7a35a8'], ['#1f8fc4', '#1f6aa8'], ['#d2622a', '#b8303a']];
const paintTile = (x, w, h, t) => { const H = look(t).h, [a, b] = MKT[H % 6], g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#f2b431'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * .84); x.bezierCurveTo(w * .3, h * .70, w * .55, h * 1.02, w, h * .80); x.lineTo(w, h); x.fill(); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.moveTo(0, h * .84); x.bezierCurveTo(w * .3, h * .70, w * .55, h * 1.02, w, h * .80); x.lineTo(w, h * .83); x.bezierCurveTo(w * .55, h * 1.05, w * .3, h * .73, 0, h * .87); x.fill(); x.textBaseline = 'middle'; x.textAlign = 'center'; const L = lines(t.n, 6); L.forEach((l, i) => text(x, l, w / 2, h * (.50 + (i - (L.length - 1) / 2) * .29), 'black', h * (L.length > 1 ? .30 : .38), w * .86, '#fff')); if (t.tag || t.b) text(x, t.tag || t.b, w / 2, h * .16, 'sm', h * .13, w * .8, '#fff'); };
/** a coloured film over part of the window, the name and what is sold in white */
const paintFilm = (x, w, h, t) => { const { p, f, h: H } = look(t), dark = p.slice(0, 2).sort((a, b) => lum(a) - lum(b))[0], c = lum(dark) > .42 ? '#2f3a44' : dark; x.fillStyle = c; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.88)'; x.textBaseline = 'middle'; x.textAlign = 'center'; if (w > h * 1.4) { x.fillRect(0, h * .06, w, h * .03); x.fillRect(0, h * .91, w, h * .03); text(x, t.n, w / 2, h * (t.tag ? .40 : .5), f, h * .42, w * .9, '#fff'); if (t.tag) text(x, t.tag, w / 2, h * .74, 'sm', h * .20, w * .86, p[2] === c ? '#ffe08a' : p[2]); } else { const n = t.n.replace(/ /g, '').slice(0, 7), s = Math.min(h * .84 / n.length, w * .8); [...n].forEach((q, i) => text(x, q, w / 2, h / 2 + (i - (n.length - 1) / 2) * s, f, s * .88, w * .86, '#fff')); } const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
/** letters stuck on glass, nothing behind them */
const paintGlass = (x, w, h, t) => { x.clearRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'center'; const H = hashS(t.s + t.n), c = t.c || ['#f6f3ea', '#f2c81e', '#f6f3ea', '#ff7a5c', '#8fe0d0'][H % 5]; const L = t.s.split('\n'); L.forEach((s, i) => text(x, s, w / 2, h * (i + .5) / L.length, t.f || ['jua', 'do_', 'black'][H % 3], h / L.length * .74, w * .94, c, t.o)); };
const paintPaper = (x, w, h, t) => { x.fillStyle = t.bg || '#f7f4ea'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'center'; const L = t.s.split('\n'); L.forEach((s, i) => text(x, s, w / 2, h * (.5 + (i - (L.length - 1) / 2) * .8 / L.length), i ? 'sm' : 'black', h / L.length * (i ? .36 : .62), w * .86, i ? '#3a3630' : t.c || '#b3201a')); grime(x, w, h, w | 0, .5); frame(x, w, h, 'rgba(60,54,44,.35)'); };
/** an inflated tube: name down the front, bands of colour at head and foot */
const paintAir = (x, w, h, t) => { const { p: [bg, fg, ac], f, h: H } = look(t), n = t.n.replace(/ /g, '').slice(0, 9); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = ac; x.fillRect(0, 0, w, h * .09); x.fillRect(0, h * .88, w, h * .12); x.textBaseline = 'middle'; x.textAlign = 'center'; const s = Math.min(h * .72 / n.length, w * .62); [...n].forEach((c, i) => text(x, c, w / 2, h * .49 + (i - (n.length - 1) / 2) * s, f, s * .9, w * .62, fg)); grime(x, w, h, H, .4); };
const PAINT = { air: paintAir, board: paintBoard, blade: paintBlade, glass: paintGlass, paper: paintPaper, disc: paintDisc, tile: paintTile, film: paintFilm }, NAMED = new Set(['board', 'blade', 'disc', 'tile', 'air']);

export { NAMED };
export function lettering(L, fonts) {
  const chars = new Map();
  const put = (key, text) => chars.set(key, (chars.get(key) || '') + (text || ''));
  for (const q of L) {
    if (NAMED.has(q.k) || q.k === 'film') {
      put(look(q.t).f, q.t.n);
      put('sm', (q.t.b || '') + (q.t.tag || ''));
    } else {
      for (const key of ['jua','do_','black']) put(key,q.t.s);
    }
  }
  return Promise.all([...chars].map(([key,text]) =>
    fonts.load(font(key,40).split(FB)[0], [...new Set(text)].join('')).catch(()=>0)));
}

export function paintPart(x, s, {q,part,u,v,w,h}) {
  x.save();
  x.translate(u*s, v*s);
  x.beginPath();
  x.rect(0,0,w*s,h*s);
  x.clip();
  PAINT[q.k](x, w*s, h*s, q.t, part);
  x.restore();
}
