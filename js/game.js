import { openAt, shopHours } from './hours.js';
import { validSnapshot } from './saves.js';
import {Footprints} from './traces.js';
import { Transit } from './transit.js';
// game.js — rules of play: on foot, at the wheel, on the train; jobs, shops, police, saves
import { THREE, G, V3, std, Geo, clamp, lerp, sstep, angDiff, TAU, col, rng } from './core.js';
import { W, heightAt, groundAt, roadD, riverD, railD, polyD, pondD, polyAt, landAt, inside, dongAt } from './world.js';
import { urbanAt } from './terrain.js';
import { makeVehicle, drive, settle, TYPES } from './vehicles.js';
import { leave as releaseJunction } from './flow.js';
import { LINES } from './people.js';
import { Story } from './story.js';
import { Props } from './physics.js';
import { Access, free } from './access.js';
import { eye } from './town.js';

/** 로/으로, chosen by the last syllable */
export const ro = w => { const c = w.trim().charCodeAt(w.trim().length - 1) - 0xac00; if (c < 0 || c > 11171) return w + '(으)로'; const j = c % 28; return w + (j === 0 || j === 8 ? '로' : '으로'); };
const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
const KIND = [['heal', /^(?!동물|애견).*(의원|내과|치과|정형외과|한의원|약국|안과|보건)/], ['cafe', /커피|도넛|다방|제과|카페|빵/], ['bath', /목욕탕|사우나|찜질/], ['hair', /^(?!애견).*(헤어|미용|이발)/], ['cloth', /의상|속옷|옷|한복|신발|모자|등산|양복|세탁/], ['car', /카센터|타이어|오토바이|세차|자동차/], ['play', /노래|당구|PC|볼링|탁구|만화/], ['goods', /과일|쌀|건어물|참기름|종묘|화원|정육|반찬|슈퍼|상회|마트/]];
const WEAR = [['남색 점퍼', '#2d4a63'], ['빨간 등산복', '#a3262a'], ['카키 야상', '#4c5638'], ['겨자색 스웨터', '#c9942e'], ['흰 패딩', '#e6e6e2'], ['검정 코트', '#1b1c20'], ['초록 작업복', '#2f6b52']], HAIRC = [['검은 머리', '#17110e'], ['갈색 염색', '#5a3622'], ['금발 염색', '#c79a4a'], ['은발 염색', '#b9b8b4'], ['와인색 염색', '#5c1f2c']];
const FOOD = /국밥|갈비|삼겹|곱창|토종닭|호프|횟집|족발|만두|피자|통닭|식당|한우|닭갈비|분식|국수|냉면|막국수|감자탕|순대|치킨|중국집|제과|다방|떡|정육|석탄회관|연탄구이/;
const MENU = { cafe: [['고원 라떼', 4500, 15, '우유 거품이 두툼합니다'], ['옛날 다방 커피', 2500, 10, '둘, 둘, 둘'], ['갓 튀긴 도넛', 3000, 18, '설탕이 묻어납니다']], bath: [['목욕하기', 8000, 100, '탕에 몸을 담그고 두 시간 쉽니다', 'bath']], car: [['정비 받기', 25000, 0, '차체를 새것처럼 고칩니다', 'repair']], play: [['한 시간 놀기', 6000, 25, '한 시간이 지나고 기분이 좋아집니다', 'play']], goods: [['고랭지 사과', 5000, 20, '아삭합니다'], ['곶감', 4000, 16, '달고 쫀득합니다'], ['옥수수', 3000, 14, '찜통에서 막 꺼냈습니다']], cloth: [...WEAR.map(([n, c]) => [n, 15000, 0, '갈아입습니다', 'top:' + c]), ['털모자', 12000, 0, '귀까지 덮는 따뜻한 모자', 'hat']], hair: HAIRC.map(([n, c]) => [n, 12000, 0, '머리를 새로 합니다', 'hair:' + c]), food: [['물닭갈비', 12000, 60, '광부들이 먹던 자작한 국물맛'], ['태백 한우 국밥', 11000, 50, '뜨끈하게 한 그릇'], ['고랭지 배추전', 7000, 30, '매봉산 배추로 부쳤습니다'], ['감자수제비', 8000, 35, '쫄깃한 감자 반죽']], stay: [['하룻밤 묵기', 45000, 100, '다음 날 아침 8시에 일어납니다', 'sleep'], ['잠깐 쉬기', 10000, 40, '세 시간이 지납니다', 'rest']], heal: [['진료 받기', 9000, 100, '체력이 모두 회복됩니다', 'heal']], market: [['붕어빵 한 봉지', 3000, 15, '팥이 꽉 찼습니다'], ['고랭지 사과', 5000, 20, '아삭합니다'], ['손만두', 6000, 28, '찜통에서 막 꺼냈습니다'], ['털모자', 12000, 0, '귀까지 덮는 따뜻한 모자', 'hat']], misc: [['따뜻한 캔커피', 1500, 8, '손이 녹습니다'], ['군고구마', 4000, 18, '드럼통에서 막 꺼냈습니다']], bank: [['잔액 조회', 0, 0, '', 'balance']], gas: [['기름 넣고 정비하기', 30000, 0, '연료와 차체를 모두 채웁니다', 'fuel']] };
const STAMPS = ['station', 'pond', 'tower', 'cityhall', 'temple', 'view', 'market', 'terminal', 'tbridge', '연화폭포', '잠봉', '학봉', '문곡역', '벽화마을'];
const STAMP_NAME = { station: '태백역', pond: '황지연못', tower: '산업전사위령탑', cityhall: '태백시청', temple: '심원사', view: '연화정', market: '황지자유시장', terminal: '시외버스터미널', tbridge: '태백타워브릿지', 연화폭포: '연화폭포', 잠봉: '잠봉 정상', 학봉: '학봉 정상', 문곡역: '문곡역', 벽화마을: '상장동 벽화마을' };

export class Game {
  get movers() { return [...this.extra,...this.transit.visible]; }
  constructor(o) { Object.assign(this, o); this.transit = new Transit(); this.mode = 'title'; this.money = 50000; this.hp = 100; this.hurtT = 0; this.heat = 0; this.stamps = new Set(); this.lampGot = new Set(); this.own = []; this.keys = {}; this.cy = 0; this.cp = .16; this.cd = 4.6; this.motionPref=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'); this.camP = new V3(); this.camT = new V3(); this.shake = 0; this.view = 0; this.job = null; this.t = 0; this.touch = { x: 0, z: 0 }; this.cop = []; this.look = [0, 0]; this.set = { sens: 1, inv: false, q: this.q, hud: true }; this.visited = 0; this.quest = 0; this.lampItems(); this.shopSpots(); this.load(o.saved); this.part = this.particles(); this.skid = this.skids(); this.tmp = new V3(); this.extra = []; this.props = new Props(this.scene); this.stampN = STAMPS.length; this.access = new Access(this); this.traffic.onArrive = v => this.stepOut(v); this.story = new Story(this); }
  // ---------------------------------------------------------- persistence
  // ---------------------------------------------------------- saving: an automatic one, a quick one and five named places, each a full snapshot
  snap() { const p = this.pl, v = this.car, s = this.sky, tr = this.mode === 'train' ? W.spots.find(q => q.type === 'platform') : this.transit.rider?.run.at.part.from, r = n => Math.round(n * 100) / 100, F = v || tr || p; return { v: 2, avatar: p.avatar, at: Date.now(), where: this.street || this.area || '태백', area: this.area || '', m: this.money, hp: Math.max(1, Math.round(this.hp)), s: [...this.stamps], l: [...this.lampGot], q: this.quest, x: r(F.x), z: r(F.z), y: tr ? undefined : r(F.y), yaw: r(v ? v.yaw : p.yaw), cy: r(this.cy), cp: r(this.cp), view: this.view, car: v ? { t: v.type, c: '#' + v.c.getHexString(), k: v.skin, hp: Math.round(v.hp), f: r(v.fuel ?? .6), li: !!v.lights, tu: v.tune, gr: v.gripK, own: v.own } : null, set: { sens: this.set.sens, inv: this.set.inv, vol: this.au.vol, mus: this.au.mus }, se: s.season, w: s.weather, h: r(s.hour), day: s.day, sp: s.speed, hat: this.hat, best: this.best, st: this.story.data(), lk: this.lookO }; }
  store(k, v) { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } }
  save() { if (this.mode === 'title' || this.dying || this.loading) return; this.saved = this.snap(); this.savedAt = this.saved.at; if (!this.store('taebaek-v1', JSON.stringify(this.saved)) && !this.noSave) { this.noSave = 1; this.ui.toast('이 브라우저에는 저장되지 않습니다', '메뉴의 저장에서 저장 코드를 복사해 두세요', 1); } }
  slots() { if (!this.slotM) { let a; try { a = JSON.parse(localStorage.getItem('taebaek-slots')); } catch { } this.slotM = Array.isArray(a) ? a.slice(0, 6) : []; } return this.slotM; }
  shotThumb() { try { this.R.draw(0, this.sky.exposure); const c = document.createElement('canvas'), s = this.R.captureSDR(); c.width = 256; c.height = 144; const k = Math.max(256 / s.width, 144 / s.height); c.getContext('2d').drawImage(s, (256 - s.width * k) / 2, (144 - s.height * k) / 2, s.width * k, s.height * k); return c.toDataURL('image/jpeg', .72); } catch { return ''; } }
  saveSlot(i) { if (this.mode === 'title') return false; const a = this.slots(), d = this.snap(); a[i] = { d, img: this.shotThumb() }; for (let k = 0; k < 6; k++) a[k] = a[k] || null; const ok = this.store('taebaek-slots', JSON.stringify(a)); this.save(); this.au.ok(); return ok; }
  dropSlot(i) { const a = this.slots(); a[i] = null; this.store('taebaek-slots', JSON.stringify(a)); }
  quickSave() { const ok = this.saveSlot(0); this.ui.toast(ok ? '저장했습니다' : '이 창에서만 저장됩니다', ok ? `${this.saved.where} · 빠른 저장` : '저장 코드를 복사해 두면 안전합니다', !ok); }
  code(d) { const b = new TextEncoder().encode(JSON.stringify(d)); let t = ''; for (const c of b) t += String.fromCharCode(c); return 'TAEBAEK2.' + btoa(t); }
  uncode(t) { try { t = t.trim(); const j = t[0] === '{' ? t : new TextDecoder().decode(Uint8Array.from(atob(t.replace(/^TAEBAEK2\./, '').replace(/\s/g, '')), c => c.charCodeAt(0))), d = JSON.parse(j); return this.valid(d) ? d : null; } catch { return null; } }
  static valid(d) { return validSnapshot(d, inside, TYPES); }
  valid(d) { return Game.valid(d); }
  load(d) {
    if (!this.valid(d)) { this.saved = null; return; }
    this.saved = d;
    this.settings(d);
  }
  settings(d) { if (d.set) { this.set.sens = clamp(+d.set.sens || 1, .3, 2.5); this.set.inv = !!d.set.inv; this.au.vol = clamp(+(d.set.vol ?? .7)); this.au.mus = clamp(+(d.set.mus ?? .55)); } }
  /** put the world back exactly as a snapshot has it */
  apply(d) { this.transit.rider=this.transit.waiting=null; this.loading = 1; if (this.free) this.photo(); this.story.restore(d.st); if (this.job) this.quitJob(1); if (this.mode === 'train' && this.train) this.train.rider = null; if (this.car) { this.car.player = 0; this.car = null; } this.heat = 0; this.cop.length = 0; this.bust = 0; this.mode = 'foot'; this.pl.b.o.visible = true;
    this.money = Math.max(0, Math.round(d.m)); this.hp = clamp(+d.hp || 100, 1, 100); this.quest = clamp(d.q | 0, 0, 4); this.stamps.clear(); d.s.forEach(k => typeof k === 'string' && this.stamps.add(k)); this.lampGot.clear(); d.l.forEach(k => this.lampGot.add(k | 0)); this.best = Number.isFinite(d.best) ? d.best : undefined;
    // Saves from before the selector always used a male protagonist.
    this.changeAvatar(d.avatar, true);
    if (d.hat && !this.hat) { this.hat = 1; this.putHat(); } else if (!d.hat && this.hat) { this.hat = 0; if (this.hatM) { const b=this.pl.b;
      this.hatM.removeFromParent();
      this.hatM.material.dispose();
      b.kit=b.kit.filter(item=>item!==this.hatM);
      b.u.cap.value=9;
      b.capped=false;
      b.set=0;
      this.hatM=null; } }
    { const L = d.lk || {}, h = c => /^#[0-9a-f]{6}$/i.test(c) ? c : undefined; this.lookO = {}; this.style({ top: h(L.top), hair: h(L.hair) }); } const S = this.sky; if (['spring', 'summer', 'autumn', 'winter'].includes(d.se)) S.setSeason(d.se); if (['clear', 'cloudy', 'rain', 'snow', 'fog'].includes(d.w)) S.setWeather(d.w); if (Number.isFinite(d.h)) S.hour = ((d.h % 24) + 24) % 24; S.day = d.day | 0; if (Number.isFinite(d.sp)) S.speed = clamp(d.sp, 0, .2); S.force = 2;
    let x = d.x, z = d.z, hit = false; for (const b of W.cellOf(W.bg, x, z)) if (b.t !== 9 && polyD(b.p, x, z) < .05 && !(Number.isFinite(d.y) && d.y > b.y + b.h - .5)) hit = true; if (hit) { const q = this.map.nearRoad(x, z).p; x = q[0]; z = q[1]; }
    this.pl.tp(x, z, +d.yaw || 0); if (!hit && Number.isFinite(d.y)) { const g = groundAt(x, z, d.y + .6); if (Math.abs(g - d.y) < 1.5) this.pl.y = g; }
    if (d.car && (d.car.t !== 'bus' || this.story.S.cars[d.car.own]?.t === 'bus') && Object.hasOwn(TYPES, d.car.t)) { const c = d.car, v = makeVehicle(c.t, x, z, +d.yaw || 0, { color: /^#[0-9a-f]{6}$/i.test(c.c) ? c.c : '#dfe0e0', skin: [0, 1, 2].includes(c.k) ? c.k : 0 }); if (Number.isFinite(d.y) && Math.abs(groundAt(x, z, d.y + .6) - d.y) < 1.5) { v.y = d.y; settle(v, 1); } if (Number.isInteger(c.own) && this.story.S.cars[c.own]) { v.own = c.own; this.story.mine = v; } v.hp = clamp(c.hp ?? 100, 0, 100); v.fuel = clamp(Number.isFinite(c.f) ? c.f : .5); v.lights = !!c.li; if (c.tu) v.tune = clamp(+c.tu || 1, 1, 1.6); if (c.gr) v.gripK = clamp(+c.gr || 1, 1, 1.4); v.pedal = v.stopTimer = this.revT = this.bend = 0; v.player = 1; v.parked = 0; v.hit = 0; v.fw = 0; this.car = v; this.mode = 'car'; this.pl.b.o.visible = false; this.camYawOff = 0; this.freeT = 0; }
    if (!this.car && !free(this.pl.x, this.pl.z, this.pl.y, this.traffic.near(this.pl.x, this.pl.z, 12))) {
      const [sx, sz, yaw] = this.access.safe(this.pl.x, this.pl.z);
      this.pl.tp(sx, sz, yaw);
    }
    this.snapCam(); if (Number.isFinite(d.cy)) this.cy = d.cy; if (Number.isFinite(d.cp)) this.cp = clamp(d.cp, -.62, 1.25); if ([0, 1, 2].includes(d.view)) this.view = d.view; this.next(); this.loading = 0; }
  loadData(d) { if (!this.valid(d)) return false; if (this.mode === 'title') { this.settings(d); this.resume(d); return true; } this.ui.close(1); this.ui.fade(() => { this.apply(d); this.save(); this.ui.zone('불러왔습니다', d.where || '태백', 1); }); return true; }
  // ---------------------------------------------------------- world population
  shopSpots() { const TK = { med: 'heal', clinic: 'heal', cafe: 'cafe', bath: 'stay', inn: 'stay', beauty: 'hair', cloth: 'cloth', shoe: 'cloth', auto: 'car', gas: 'car', game: 'play', song: 'play', gym: 'play', mart: 'goods', fruit: 'goods', rice: 'goods', fish: 'goods', conv: 'goods', food: 'food', bar: 'food', meat: 'food', bank: 'bank' }; this.shops = []; const add = s => { W.spots.push(s); if (s.type === 'shop') this.shops.push(s); };
    for (const b of W.b) { if (!b.door) continue; if ((b.i === 16 || b.i === 83) && b.t === 5) {
        add({x:b.door[0]-.12*b.fn[0], z:b.door[1]-.12*b.fn[1], type:'shop', kind:'goods', name:b.i === 16 ? '롯데슈퍼 · 다이소' : b.n, r:2.1});
        continue;
      }
      const up = (b.tn || []).filter(t => t.fl > 1 || t.fl < 0).concat(b.tx || []); if (b.t === 2) { for (const e of b.ten || []) { if (e.rep) continue; const d = e.door; add({ x: d.x + d.nx * .78, z: d.z + d.nz * .78, type: 'shop', kind: b.s === 'mart' && e.t.own ? 'market' : TK[e.t.g] || 'misc', name: e.t.n + (e.t.b ? ' ' + e.t.b : ''), r: Math.min(2, Math.max(1.3, e.w * .42)) }); } } else if (b.t === 4 && b.s === 'hospital' && b.n) add({ x: b.door[0], z: b.door[1], type: 'shop', kind: 'heal', name: b.n, r: 2.6 }); else if (b.t === 4 && b.o && b.n) add({ x: b.door[0], z: b.door[1], type: 'info', name: b.n, text: b.s === 'school' ? '교문은 닫혀 있습니다. 운동장에서 아이들 소리가 들립니다.' : '민원 업무는 평일 9시부터 18시까지입니다.', r: 2.6 }); else if (b.sh && b.t !== 2) { const t = b.sh.find(q => q[5] === 1) || b.sh[0]; add({ x: b.door[0], z: b.door[1], type: 'shop', kind: TK[t[3]] || 'misc', name: t[0] + (t[1] ? ' ' + t[1] : ''), r: 2.4 }); }
      if (up.length && b.t === 2) { const F = {}; for (const t of up) (F[t.fl] = F[t.fl] || []).push(t.n); const tenants = b.streetDetail ? up.map(t => ({
        type: 'shop', name: t.n + (t.b ? ' ' + t.b : ''), kind: TK[t.g] || 'misc', floor: t.fl
      })) : undefined;
      add({ tenants, x: b.door[0] + b.fn[0] * 1.3, z: b.door[1] + b.fn[1] * 1.3, type: 'info', name: '층별 안내', text: Object.entries(F).map(([f, a]) => (f < 0 ? '지하 ' + Math.abs(f) : f) + '층 ' + a.join(', ')).join(' · '), r: .9 }); } } this.sg = new Map(); for (const s of W.spots) { const k = Math.floor(s.x / 30) + ',' + Math.floor(s.z / 30); (this.sg.get(k) || this.sg.set(k, []).get(k)).push(s); } }
  spotNear(x, z) { let b = null, bd = 1e9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = this.sg.get((Math.floor(x / 30) + i) + ',' + (Math.floor(z / 30) + j)); if (c) for (const s of c) { if (s.type === 'lift' ? Math.abs(s.y - this.pl.y) > 2.5 : this.pl.y > heightAt(s.x, s.z) + 11 && (s.y === undefined || Math.abs(s.y - this.pl.y) > 5)) continue; const d = Math.hypot(s.x - x, s.z - z) - s.r; if (d < 0 && d < bd) { bd = d; b = s; } } } return b; }
  lampItems() { // twenty miner's lamps hidden in real places
    const r = rng(2026), L = this.lamps = []; const add = (x, z) => { if (inside(x, z, 30)) L.push({ x, z, y: groundAt(x, z), i: L.length }); }; for (const p of W.poi) if (p[1] !== '물방울 조형물' && ['peak', 'pavilion', 'monument', 'temple', 'waterfall', 'substation', 'univ', 'cityhall', 'field'].includes(p[0])) { const a = r() * 6; let x = p[2], z = p[3]; for (let k = 5; k < 60; k += 2) { x = p[2] + Math.cos(a + k) * k; z = p[3] + Math.sin(a + k) * k; let bad = roadD(x, z) < 1.5 || riverD(x, z) < 1; for (const b of W.cellOf(W.bg, x, z)) if (polyD(b.p, x, z) < 1) bad = true; if (!bad) break; } add(x, z); } for (const t of W.trails) { if (L.length >= 20) break; const p = t.p[t.p.length >> 1]; add(p[0] + 2, p[1] + 1.5); } while (L.length < 20) { const R = W.roads[r() * W.roads.length | 0]; if (R.maj) continue; const p = R.p[0]; let bad = false; for (const b of W.cellOf(W.bg, p[0] + 4, p[1] + 3)) if (polyD(b.p, p[0] + 4, p[1] + 3) < 1) bad = true; if (!bad) add(p[0] + 4, p[1] + 3); } L.length = Math.min(L.length, 20);
    const g = new Geo(), e = new Geo(); g.tube([0, .02, 0], [0, .10, 0], .13, .13, 14, true); g.tube([0, .42, 0], [0, .52, 0], .12, .07, 14, true); for (let k = 0; k < 4; k++) { const a = k * TAU / 4; g.tube([Math.cos(a) * .11, .08, Math.sin(a) * .11], [Math.cos(a) * .10, .44, Math.sin(a) * .10], .010, .010, 5); } const T = new THREE.TorusGeometry(.09, .012, 6, 18); g.add(T, new THREE.Matrix4().setPosition(0, .60, 0)); e.tube([0, .10, 0], [0, .42, 0], .075, .075, 12, true); this.lm = L.map(l => { const o = new THREE.Group(); o.add(new THREE.Mesh(g.build(), std({ color: 0xa8843c, roughness: .32, metalness: .85 }, { key: 'std', snow: false })), new THREE.Mesh(e.build(), std({ color: 0xffe2a0, emissive: 0xffb84a, emissiveIntensity: 5 }, { key: 'std', snow: false }))); o.position.set(l.x, l.y + .5, l.z); this.scene.add(o); return o; }); }
  particles() { const n = 260, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...G }, vertexShader: 'attribute vec4 a; varying vec4 v; void main(){ v=a; vec4 p=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=a.y*620./max(1.,-p.z); }', fragmentShader: 'varying vec4 v; uniform vec3 uFogA,uSunCol; void main(){ float r=length(gl_PointCoord-.5)*2.; float k=smoothstep(1.,.1,r)*v.x; if(k<.004)discard; vec3 c=v.z<.5?(uFogA*1.05+uSunCol*.12):v.z<1.5?vec3(4.,1.8,.5):(uFogA*.8+uSunCol*.1)*vec3(.75,.62,.48); gl_FragColor=vec4(c,k); }' }); const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 940; this.scene.add(p); return { g, n, i: 0, p: Array.from({ length: n }, () => ({ l: 0 })) }; }
  puff(x, y, z, o = {}) { const P = this.part, q = P.p[P.i++ % P.n]; Object.assign(q, { x, y, z, vx: (Math.random() - .5) * (o.s || 1), vy: o.vy ?? .5, vz: (Math.random() - .5) * (o.s || 1), l: o.l || 1, L: o.l || 1, r: o.r || .4, k: o.k || 0, g: o.g || 0, a: o.a || .4 }); }
  stepParts(dt) { const P = this.part, a = P.g.attributes.position.array, b = P.g.attributes.a.array; P.p.forEach((q, i) => { if (q.l > 0) { q.l -= dt; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const t = q.l / q.L; a[i * 3] = q.x; a[i * 3 + 1] = q.y; a[i * 3 + 2] = q.z; b[i * 4] = q.a * t; b[i * 4 + 1] = q.k === 1 ? q.r : q.r * (2 - t); b[i * 4 + 2] = q.k; } else a[i * 3 + 1] = -999; }); P.g.attributes.position.needsUpdate = P.g.attributes.a.needsUpdate = true; }
  skids() {
    // A single ring buffer shared by dry braking marks and compacted snow.
    const n=700, g=new THREE.BufferGeometry(), indices=[];
    for(const name of ['position','trace'])
      g.setAttribute(name,new THREE.BufferAttribute(new Float32Array(n*12),3).setUsage(THREE.DynamicDrawUsage));
    for(let i=0;i<n*4;i+=4) indices.push(i,i+1,i+2,i+2,i+1,i+3);
    g.setIndex(indices);
    g.setDrawRange(0,0);
    const m=new THREE.Mesh(g,new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,
      polygonOffsetFactor:-5,polygonOffsetUnits:-9,uniforms:{clock:G.uTime,snow:G.uSnow},
      vertexShader:`attribute vec3 trace;
        varying vec3 mark;
        void main(){mark=trace;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 mark;
        uniform float clock,snow;
        void main(){
          float edge=1.-smoothstep(.72,1.,abs(mark.z));
          float age=clock-mark.y;
          float ice=step(mark.x,0.);
          float alpha=abs(mark.x)*edge;
          if(ice>.5){
            alpha*=smoothstep(.24,.84,snow)*(1.-smoothstep(12.,42.,age));
            alpha*=.73+.27*cos(14.*mark.z);
          }else alpha*=1.-smoothstep(95.,160.,age);
          gl_FragColor=vec4(mix(vec3(.012,.012,.013),vec3(.085,.116,.15),ice),alpha);
        }`
    }));
    m.frustumCulled=false;
    m.renderOrder=15;
    this.scene.add(m);
    return {g,n,i:0,last:[null,null]};
  }
  skidMark(k,x,z,dx,dz,al) {
    const S=this.skid;
    if (!Number.isFinite(al) || Math.abs(al)<.05) { S.last[k]=null; return; }
    const L=S.last[k], now=G.uTime.value;
    const gap=L ? Math.hypot(L.x-x,L.z-z) : Infinity;
    const join=L && L.owner===this.car && gap<=4 && L.al*al>0 && now-L.time<1;
    if (join && gap<.25) return;
    const w=.11, h=this.car.y+.55;
    const A=[x-dz*w,0,z+dx*w], B=[x+dz*w,0,z-dx*w];
    for (const v of [A,B]) v[1]=groundAt(v[0],v[2],h)+.025;
    if (join && Math.abs(L.A[1]-A[1])<.15+gap*.65) {
      const i=(S.i++%S.n)*4, {position,trace}=S.g.attributes;
      position.array.set([...L.A,...L.B,...A,...B],i*3);
      trace.setXYZ(i,L.al,L.time,-1); trace.setXYZ(i+1,L.al,L.time,1);
      trace.setXYZ(i+2,al,now,-1); trace.setXYZ(i+3,al,now,1);
      position.needsUpdate=trace.needsUpdate=true;
      S.g.setDrawRange(0,6*Math.min(S.i,S.n));
    }
    S.last[k]={x,z,A,B,al,owner:this.car,time:now};
  }
  // ---------------------------------------------------------- start
  begin(cont) { const d = this.saved; if (!cont) { this.money = 50000; this.hp = 100; this.quest = 0; this.stamps.clear(); this.lampGot.clear(); this.hat = 0; this.best = undefined; this.lookO = {}; this.style({}); this.story.restore(null); } const h = W.home; this.pl.tp(h[0], h[1], h[2]); this.cy = this.pl.yaw; this.mode = 'foot'; this.car = null; this.story.stand('suv', { x: h[0], z: h[1] }, { c: '#7e1a1c' }); this.story.stand('sedan', { x: h[0], z: h[1] }, { c: '#dfe0e0' }); for (const [x, z, y] of this.lmk.busBays || []) { const v = makeVehicle('bus', x, z, y); v.parked = v.keep = 1; this.traffic.parked.push(v); this.traffic.idx(v); } if (cont && d) this.apply(d); if (!(cont && d)) this.snapCam(); this.refill(); this.ui.start(); this.ui.zone('태백', '강원특별자치도 · 해발 ' + Math.round(this.pl.y + W.Y0) + 'm'); this.next(); }
  next() { if (this.story.run) return; if (this.story.cur) return this.story.guide(); const Q = [['황지연못까지 걸어가 보세요', 'pond'], ['차를 한 대 타 보세요', null], ['산업전사위령탑에서 시내를 내려다보세요', 'tower'], ['태백역 승강장에서 기차를 타 보세요', 'platform'], ['광부의 안전등 20개와 명소 도장 14개를 모아 보세요', null]]; const q = Q[Math.min(this.quest, 4)]; this.ui.goal(q[0]); this.map.clearWay(); if (q[1]) { const s = W.spots.find(s => s.type === q[1]); if (s) this.map.setWay(s.x, s.z, s.name); } }
  advance(k) { if (this.quest === k) { this.quest++; this.ui.toast('목표 달성', '+10,000원'); this.money += 10000; this.au.great(); if (!this.story.run && !this.job) this.next(); this.save(); } }
  stamp(k) { if (this.stamps.has(k)) return; this.stamps.add(k); this.au.great(); this.money += 5000; this.ui.toast(`명소 도장 · ${STAMP_NAME[k] || k}`, `${this.stamps.size} / ${this.stampN}   +5,000원`); this.save(); }
  // ---------------------------------------------------------- input
  key(c, d, ev) { if (ev && (ev.ctrlKey || ev.metaKey || ev.altKey)) return; if (this.ui.open) { if (d && (c === 'Escape' || c === 'KeyM' && this.ui.open === 'map')) { this.ui.close(); ev && ev.preventDefault(); } return; } if (this.mode === 'title') return; if (d && this.ui.fading && ['KeyE', 'KeyF', 'KeyG', 'KeyP', 'KeyX', 'KeyK'].includes(c)) return; this.keys[c] = d; if (!d) return; const st = this.story; if (st.dlg || st.cardOn) { if (['KeyE', 'Space', 'Enter', 'NumpadEnter'].includes(c) && st.tap()) { ev && ev.preventDefault(); this.keys[c] = false; return; } if (st.dlg && c !== 'Escape') { if (c === 'Tab') ev && ev.preventDefault(); return; } } if(c==='KeyN'){ this.R.lens.wipe(); return; }
    if (this.free) { if(c==='KeyB'){this.focusStart=this.R.final.uniforms.uFocus.value;this.changeFocus();return;} if (c === 'Enter' || c === 'Space') { st.shutter(); ev && ev.preventDefault(); return; } if (c === 'KeyP' || c === 'Escape') { this.photo(); ev && ev.preventDefault(); } return; }
    if (c === 'Space' && this.mode === 'foot' && !st.lock && !st.slow) this.jumpTap = performance.now()+120;
    const K = { KeyQ: () => st.throwBall(), KeyJ: () => this.ui.show('story'), KeyE: () => this.interact(), KeyF: () => this.toggleCar(), KeyM: () => this.ui.show('map'), Escape: () => this.ui.show('menu'), Tab: () => this.ui.show('menu'), KeyV: () => { this.view = (this.view + 1) % 3; this.au.tick(); }, KeyR: () => this.radio(), KeyH: () => { if (this.car) { this.au.horn(this.car.type === 'bus' ? .7 : 1); this.honkAt = this.t; for (const p of this.crowd.p) if (Math.hypot(p.x - this.car.x, p.z - this.car.z) < 16 && p.onRoad) { p.flee = 1.5; p.fx = this.car.x; p.fz = this.car.z; } } else this.wave = 2; }, KeyB: () => this.changeBeam(), KeyL: () => { if (!this.car) { this.torch = !this.torch; this.au.tick(); this.ui.say(this.torch ? '안전등을 켰습니다.' : '안전등을 껐습니다.'); } if (this.car) { this.car.lights = !this.car.lights; this.car.manual = 1; this.au.tick(); } }, KeyT: () => this.ui.show('time'), KeyG: () => this.job ? this.quitJob() : this.taxiJob(), KeyU: () => { this.set.hud = !this.set.hud; this.ui.hud(this.set.hud); }, KeyP: () => this.photo(), KeyK: () => this.quickSave(), KeyX: () => this.stuckT > 1.5 ? this.unstick() : this.ui.say('움직이지 못할 때 X를 누르면 가까운 길가로 나옵니다.') }; if (K[c]) { K[c](); ev && ev.preventDefault(); } if (c === 'Space' || c.startsWith('Arrow')) ev && ev.preventDefault(); }
  mouse(dx, dy) { if (this.ui.open || this.mode === 'title') return; const s = .0023 * this.set.sens; this.cy -= dx * s; this.cp = clamp(this.cp + dy * s * (this.set.inv ? -1 : 1), -.62, 1.25); this.freeT = 1.6; }
  /** gamepad buttons, read once a frame whether a menu is open or not */
  pads(dt) { let gp = null; try { gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected && g.axes.length > 1) : null; } catch { } this.gp = gp; if (!gp) return; const N = {}, P = this.gpP || {}, st = this.story, U = this.ui; for (let i = 0; i < 16; i++) N[i] = !!(gp.buttons[i] && gp.buttons[i].value > .3); this.gpP = N; const hit = i => N[i] && !P[i], dz = v => Math.abs(v || 0) < .14 ? 0 : v, menu = U.open ? 'panel' : st.opts ? 'db' : this.mode === 'title' ? 'title' : null;
    if (menu) { const L = [...document.getElementById(menu).querySelectorAll('button,input')].filter(b => !b.disabled && !b.hidden && !b.closest('[hidden]')); let i = L.indexOf(document.activeElement); if (hit(13) || hit(15)) i = Math.min(L.length - 1, i + 1); else if (hit(12) || hit(14)) i = Math.max(0, i - 1); else if (hit(0)) { (L[i] || L[0])?.click(); return; } else { if (U.open && (hit(1) || hit(9) || hit(8))) U.close(); return; } L[i] && L[i].focus(); return; }
    this.mouse(dz(gp.axes[2]) * 840 * dt, dz(gp.axes[3]) * 540 * dt); if (this.free) { if (hit(0) || hit(2)) st.shutter(); if (hit(1)) this.photo(); return; } if (hit(2) || hit(0) && (st.dlg || st.cardOn)) st.tap() || this.interact(); if (st.dlg) return; if (hit(3)) this.toggleCar(); if (hit(9)) U.show('story'); if (hit(8)) U.show('map'); if (hit(15)) this.radio(); if (hit(12)) this.key('KeyV', true); if (hit(1)) this.key('KeyH', true); if (hit(14)) this.key('KeyL', true); if (hit(13) && this.stuckT > 1.5) this.unstick(); }
  input() { const K = this.keys, a = (p, n) => (K[p] ? 1 : 0) - (K[n] ? 1 : 0); let x = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0), z = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0);
    const T = this.touch;
    let sprint = 0;
    if (T.x || T.z) {
      x = T.x; z = T.z;
      if (!this.car) sprint = sstep(.78,1,Math.hypot(x,z));
    }
    let run = K.ShiftLeft || K.ShiftRight, jump = K.Space || T.jump, hand = K.Space || T.jump, gas = Math.max(0, z), brake = Math.max(0, -z); if(this.car && (T.gas || T.brake)) { brake=T.brake?1:0; gas=brake?0:1; } const gp = this.gp; if (gp) { const dz = v => Math.abs(v) < .14 ? 0 : v; if (dz(gp.axes[0]) || dz(gp.axes[1])) { sprint = 0; x = dz(gp.axes[0]); z = -dz(gp.axes[1]); } const b = i => gp.buttons[i] && gp.buttons[i].value > .1 ? gp.buttons[i].value : 0; if (this.car) { gas = b(7) || (gas && !b(6) ? gas : 0); brake = b(6) || (b(7) ? 0 : brake); hand = b(0); } jump = jump || b(0); run = run || b(5) || b(10); } if (this.ui.open) return { x: 0, z: 0, steer: 0, gas: 0, brake: this.car ? .3 : 0 }; if (this.free) return { x: 0, z: 0, fx: x, fz: z, steer: 0, gas: 0, brake: 0, hand: 1 }; if (this.story.lock) return { x: 0, z: 0, steer: 0, gas: 0, brake: this.car && this.car.fw > 1 ? 1 : 0, hand: 1, talk: this.talkT > 0 }; if (this.story.slow) { run = sprint = 0; jump = 0; x *= .72; z *= .72; } return { x, z, run, sprint, jump, jumpTap: !this.story.slow && this.jumpTap > performance.now(), walk: K.AltLeft, steer: -x, gas, brake, hand: hand ? 1 : 0, boost: run && this.car, wave: this.wave > 0, talk: this.talkT > 0 }; }
  // ---------------------------------------------------------- vehicles
  toggleCar() { if(this.pl.action) return; if (this.transit.rider || this.transit.waiting) return this.transit.request(this); if (this.mode === 'train') return this.leaveTrain(); if (this.car) { const v = this.car; if (Math.abs(v.fw) > 6) return this.ui.say('속도를 줄인 뒤 내리세요.'); const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
      const near = [v,...this.traffic.near(v.x,v.z,16),...this.traffic.cars,...this.movers,...this.cop];
      let ok = null;
      // Try the doors first, then the perimeter. Do not force the passenger into
      // the adjacent car or through a wall when both doors are obstructed.
      const tryExit = (side,forward) => {
        const x = v.x+c*side+s*forward, z = v.z-s*side+c*forward;
        const y = groundAt(x,z,v.y+1);
        if (Math.abs(y-v.y)>1.1 || !free(x,z,y,near,.39)) return false;
        if (this.crowd.p.some(p=>!p.hidden && Math.abs(p.y-y)<1.5 && Math.hypot(p.x-x,p.z-z)<.7)) return false;
        ok = [x,z]; return true;
      };
      for (const distance of [.75,.5,1.05]) {
        const side = v.T.W+distance, end = v.T.L+distance;
        for (const offset of [.2,-1.4,1.35,-v.T.L,v.T.L])
          if (tryExit(side,offset) || tryExit(-side,offset)) break;
        if (ok || tryExit(0,-end) || tryExit(0,end)) break;
      }
      if (!ok) return this.ui.say('내릴 공간이 없습니다. 차를 조금 옮겨 주세요.');
      this.pl.tp(ok[0], ok[1], v.yaw); this.pl.y = groundAt(ok[0], ok[1], v.y + 1); this.pl.b.o.visible = true; this.leaveCar(); this.au.door(); if (this.job && this.job.t === 'taxi') this.quitJob(); return; }
    if (this.pl.b.rag) return; const p = this.pl; let best = null, bd = 3.9, from = null; const chk = (v, k) => { if (v.type === 'bus' && v !== this.story.mine) return; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = p.x - v.x, dz = p.z - v.z, f = clamp(dx * s + dz * c, -v.T.L, v.T.L), l = clamp(dx * c - dz * s, -v.T.W, v.T.W), d = Math.hypot(v.x + s * f + c * l - p.x, v.z + c * f - s * l - p.z); if (d < bd) { bd = d; best = v; from = k; } }; for (const v of this.traffic.near(p.x, p.z, 9)) chk(v, 'park'); for (const v of this.traffic.cars) if (Math.hypot(v.x - p.x, v.z - p.z) < 9) chk(v, 'traffic'); for (const v of this.cop) chk(v, 'cop'); if (!best) return this.ui.say('가까이에 탈 수 있는 차가 없습니다.'); if (this.loose) this.loose.delete(best); if (from === 'park') this.traffic.unidx(best); else if (from === 'traffic') { this.traffic.cars.splice(this.traffic.cars.indexOf(best), 1); this.crime(1.0, '차량 탈취'); this.ui.say('“어, 제 차예요!”'); const s = Math.sin(best.yaw), c = Math.cos(best.yaw); const n = this.crowd; n.spawn(p.x, p.z, true); const q = n.p[n.p.length - 1]; if (q) { q.x = best.x - c * 2; q.z = best.z + s * 2; q.flee = 5; q.fx = best.x; q.fz = best.z; } } else { this.cop.splice(this.cop.indexOf(best), 1); this.crime(2, '경찰차 탈취'); } const v = this.car = best;
    releaseJunction(this.traffic,v);
    // A driven car no longer owns a route, slot or stop reason from its AI driver.
    v.rx = v.rz = v.why = v.g0 = v.kerb = v.park = v.next = v.cn = v.con = v.R = undefined;
    v.nodeT = v.wait = v.rev = v.hold = 0; v.pedal = v.stopTimer = this.revT = this.bend = 0; v.player = 1; v.parked = 0; v.hit = 0; v.fw = v.fw || 0; v.fuel = v.fuel ?? .45 + Math.random() * .5; if (!v.manual) v.lights = G.uNight.value > .25; this.mode = 'car'; this.pl.b.o.visible = false; this.au.door(); this.camYawOff = 0; this.freeT = 0; this.ui.zone(v.skin === 2 ? '택시' : v.skin === 1 ? '순찰차' : v.T.name, v.skin === 2 ? 'G 키로 영업을 시작할 수 있습니다' : '', 1); this.advance(1); }
  /** the car being driven becomes one more parked car, whatever the reason */
  leaveCar() { const v = this.car; if (!v) return; v.player = 0; v.parked = 1; v.vx = v.vz = 0; v.fw = v.sp = v.brake = 0; v.lights = false; v.blink = 0; this.traffic.parked.push(v); this.traffic.idx(v); this.car = null; this.mode = 'foot'; this.pl.b.o.visible = true; }
  /** wedged between things: back to the nearest pavement, car and all */
  unstick() { if (this.mode==='bus' || this.story.lock || this.ui.fading || this.mode === 'train') return; const F = this.focus(), [x, z, yaw, p, r] = this.access.safe(F.x, F.z); this.stuckT = 0; this.ui.fade(() => { if (this.car) { const v = this.car, o = Math.min(r.w * .45, Math.max(0, r.w - 1.2)); v.x = p[0] - p[3] * o; v.z = p[1] + p[2] * o; v.yaw = Math.atan2(p[2], p[3]); v.y = heightAt(v.x, v.z); v.vx = v.vz = v.vy = 0; v.fw = v.sp = 0; settle(v, 1); } else { this.mode = 'foot'; this.pl.tp(x, z, yaw); this.pl.y = groundAt(x, z, heightAt(x, z) + .9); } this.snapCam(); this.ui.say('가까운 길가로 나왔습니다.'); }); }
  /** pushing against something for a while without getting anywhere */
  stuck(dt, I) { const F = this.focus(), go = this.car ? I.gas > .3 || I.brake > .3 : this.mode === 'foot' && Math.hypot(I.x || 0, I.z || 0) > .3, A = this.stA; if (!go || !A || Math.hypot(F.x - A[0], F.z - A[1]) > (this.car ? 1.6 : .7)) { if (!A || go || this.stuckT < 1) { this.stA = [F.x, F.z]; this.stuckT = 0; } if (!go) this.stuckT = Math.max(0, (this.stuckT || 0) - dt * .3); return; } this.stuckT = (this.stuckT || 0) + dt; }
  /** somebody has parked: the driver gets out on the pavement side and walks off */
  stepOut(v) { const C = this.crowd, k = v.kerb; if (!k || C.p.length > C.n + 4) return; const x = v.x - Math.cos(v.yaw) * (v.T.W + .5), z = v.z + Math.sin(v.yaw) * (v.T.W + .5); if (!C.clear(x, z)) return; const s = k.dir > 0 ? 1 : -1, d = k.dir > 0 ? k.d : k.R.len - k.d; C.add(x, z, { R: k.R, s, d, of: .3, dir: C.r() < .5 ? 1 : -1 }); this.au.door && Math.hypot(v.x - this.pl.x, v.z - this.pl.z) < 25 && this.au.door(); }
  radio() { if (!this.car) return; const a = this.au; a.st = (a.st + 1) % a.stations.length; a.tick(); this.ui.radio(a.stations[a.st]); }
  crime(k, why) { k *= .55; if (this.story.run && (this.story.raceHud || this.story.onHit) && why !== '보행자 사고') return; const h0 = Math.ceil(this.heat - .01); this.heat = clamp(this.heat + k, 0, 5); this.cool = 7; if (why && Math.ceil(this.heat - .01) > h0) this.ui.toast('신고 접수', why, 1); }
  police(dt) { const T = this.car || this.pl, lv = Math.ceil(this.heat - .01), want = [0, 0, 1, 2, 3, 3][clamp(lv, 0, 5)]; this.fleet.siren = this.cop.length > 0; let seen = false, nd = 1e9; if (this.cop.length < want && (this.cs = (this.cs || 0) - dt) < 0) { this.cs = 2.5; for (let k = 0; k < 40; k++) { const R = this.traffic.main[Math.random() * this.traffic.main.length | 0], d = Math.random() * R.len, [x, z, tx, tz] = polyAt(R, d), q = Math.hypot(x - T.x, z - T.z); if (q < 130 || q > 290) continue; const v = makeVehicle('sedan', x, z, Math.atan2(T.x - x, T.z - z), { skin: 1 }); v.lights = true; this.cop.push(v); break; } }
    for (let i = this.cop.length - 1; i >= 0; i--) { const v = this.cop[i], dx = T.x - v.x, dz = T.z - v.z, D = Math.hypot(dx, dz); nd = Math.min(nd, D); if (D > 420 || (!want && D > 60)) { this.cop.splice(i, 1); continue; } if (D < 110) seen = true; if (!want) { v.sp = Math.max(0, (v.sp || 0) - dt * 4); drive(v, { steer: 0, gas: 0, brake: .4, hand: 0 }, dt, null); continue; } // chase: straight when close, along the roads when far
      let tx = T.x + (T.vx || 0) * Math.min(1.1, D / 30), tz = T.z + (T.vz || 0) * Math.min(1.1, D / 30); if (D > 32) { v.rt = (v.rt || 0) - dt; if (v.rt < 0 || !v.path) { v.rt = 1.4 + Math.random() * .5; v.path = this.map.path(v.x, v.z, T.x, T.z,true); v.pi = 1; } if (v.path) { while (v.pi < v.path.length - 1 && Math.hypot(v.path[v.pi][0] - v.x, v.path[v.pi][1] - v.z) < 4.5 + v.sp * .20) v.pi++; if (v.path[v.pi]) [tx, tz] = v.path[v.pi]; } } const ty = Math.atan2(tx - v.x, tz - v.z), da = angDiff(v.yaw, ty), sp = Math.abs(v.fw || 0); let gas = 1, br = 0, st = clamp(da * 2.2, -1, 1); let lim = lerp(19 + lv * 2.4, 7, clamp(Math.abs(da) * 1.1)); if (D > 32 && v.path) { let L = Math.hypot(tx - v.x, tz - v.z); for (let q = v.pi; q < v.path.length - 1 && L < 75; q++) { const a = v.path[q - 1] || [v.x, v.z], b = v.path[q], e = v.path[q + 1], t = Math.abs(angDiff(Math.atan2(b[0] - a[0], b[1] - a[1]), Math.atan2(e[0] - b[0], e[1] - b[1]))); const vm = lerp(30, 5.5, clamp(t / 1.1)); lim = Math.min(lim, Math.sqrt(vm * vm + 13 * L)); L += Math.hypot(e[0] - b[0], e[1] - b[1]); } } v.lag = sp < 2.5 && D > 30 ? (v.lag || 0) + dt : Math.max(0, (v.lag || 0) - dt); if (v.lag > 5 && v.path && D > 55 && v.path[v.pi + 1]) { const a = v.path[v.pi], b = v.path[v.pi + 1]; v.lag = 0; v.x = a[0]; v.z = a[1]; v.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); v.vx = v.vz = 0; settle(v, 1); continue; } if (sp > lim) { gas = 0; br = .8; } if (D < 11 && !this.car) { gas = 0; br = sp > 1 ? 1 : 0; } if (D < 9 && this.car && Math.abs(this.car.fw) < 3) { gas = 0; br = sp > .6 ? 1 : 0; } if (sp < 1 && gas) { v.stuck = (v.stuck || 0) + dt; } else v.stuck = Math.max(0, (v.stuck || 0) - dt * .7); if (v.stuck > 1.3) { v.back = 1.2; v.stuck = 0; } if (v.back > 0) { v.back -= dt; gas = 0; br = 1; st = -st; } drive(v, { steer: st, gas, brake: br, hand: Math.abs(da) > 1.3 && sp > 13 ? 1 : 0 }, dt, [...this.traffic.cars, ...this.cop, ...this.movers, ...(this.car ? [this.car] : [])], (I, k) => { if (I > 5 && D < 70) this.au.hit(I * .5); }); }
    this.au.siren(this.cop.length && want ? .05 * clamp(1 - nd / 220) + .004 : 0); if (this.heat > 0) { if (seen) this.cool = 7; else { this.cool -= dt; if (this.cool <= 0) { this.heat = Math.max(0, this.heat - dt * .5); if (this.heat === 0) { this.ui.toast('추적 종료', '경찰이 돌아갔습니다'); this.au.ok(); } } } const slow = this.car ? Math.abs(this.car.fw) < 2.2 : true; if (nd < (this.car ? 7.5 : 4.2) && slow) { this.bust = (this.bust || 0) + dt; if (this.bust > 2.4) this.busted(); } else this.bust = Math.max(0, (this.bust || 0) - dt * 2); } }
  busted() { const f = Math.min(this.money, 15000 + Math.ceil(this.heat) * 10000); this.bust = 0; this.ui.fade(() => { this.money -= f; this.heat = 0; this.cop.length = 0; if (this.car) { this.car.dead = 1; this.car = null; } this.quitJob(1); const p = W.poi.find(p => p[0] === 'police'), b = W.b[p[4]], d = b && b.door ? b.door : [p[2], p[3]]; this.pl.b.o.visible = true; this.mode = 'foot'; this.pl.tp(d[0], d[1], 0); this.snapCam(); this.ui.toast('검거되었습니다', '벌금 ' + won(f), 1); if (this.story.run) this.story.fail('경찰에 붙잡혔습니다.'); }); }
  hurt(k) { this.hp -= k; this.hurtT = 1; if (this.hp <= 0) { this.hp = 0; if (this.dying) return; this.dying = 1; this.ui.fade(() => { this.dying = 0; this.hp = 100; const f = Math.min(this.money, 20000); this.money -= f; this.heat = 0; this.cop.length = 0; this.leaveCar(); this.quitJob(1); const s = this.shops.find(s => s.name.includes('신태백병원')) || this.shops.find(s => s.kind === 'heal'); this.mode = 'foot'; this.pl.b.o.visible = true; this.pl.tp(s.x, s.z, 0); this.snapCam(); this.ui.toast('병원에서 깨어났습니다', '치료비 ' + won(f), 1); if (this.story.run) this.story.fail('정신을 잃고 쓰러졌습니다.'); }); } }
  // ---------------------------------------------------------- talk, trade, look
  prompt(raw) { if (this.transit.rider || this.transit.waiting) return this.transit.prompt(); if (!raw && this.stuckT > 2.5 && !this.story.lock && (this.mode === 'foot' || this.mode === 'car')) return ['X', '끼었나요? 길가로 나가기', null, 'unstick']; if (this.mode === 'train') return ['F', '기차에서 내리기']; if (this.mode === 'sit') return ['E', '일어나기']; const x = this.car ? this.car.x : this.pl.x, z = this.car ? this.car.z : this.pl.z; if (this.car) { if (Math.abs(this.car.fw) < 4) { const s = this.spotNear(x, z); if (s && s.type === 'gas') return ['E', s.name + ' · 주유하기', s]; if (this.car.skin === 2 && !this.job) return ['E', '택시 영업 시작', null, 'taxi']; } return null; } { const q = this.story.prompt(x, z); if (q) return q; } let n = null, nd = 2.5; for (const p of this.crowd.p) { const d = Math.hypot(p.x - x, p.z - z); if (d < nd && !(p.down > 0)) { nd = d; n = p; } } if (n) return ['E', '주민에게 말 걸기', n, 'npc']; const T = this.train; if (T.v < .3) for (const o of T.cars) if (o.visible && Math.hypot(o.position.x - x, o.position.z - z) < 11.5 && Math.abs(railD(x, z)) < 8) return ['E', '태백선 열차 타기', null, 'train']; const s = this.spotNear(x, z); if (s) return ['E', { shop: s.name + (openAt(s,this.sky.hour) ? ' 들어가기' : ' · 영업시간 보기'), bench: '벤치에 앉기', pond: '황지연못 · 동전 던지기', guideMap: s.name + ' 열기', station: '태백역 살펴보기', platform: s.name + ' · 열차 시각 보기', bus: s.name + ' · 버스 타기', gas: s.name, market: '황지자유시장 장보기', peak: s.name + ' 정상석 읽기', terminal: s.name + ' 살펴보기', fest: s.name + (s.fx === 'splash' ? '에서 놀기' : s.fx === 'sled' ? ' · 썰매 타기' : ' 둘러보기'), lift: s.name + ' · 승강기 타기' }[s.type] || s.name + ' 살펴보기', s]; let bd = 3.4, bv = null; for (const v of [...this.traffic.near(x, z, 7), ...this.traffic.cars]) { if (v.type === 'bus' && v !== this.story.mine) continue; const d = Math.hypot(v.x - x, v.z - z) - v.T.L * .6; if (d < bd) { bd = d; bv = v; } } if (bv) return ['F', bv.T.name + ' 타기']; return null; }
  interact() { if(this.pl.action) return; const p = this.prompt(1); if (this.mode === 'sit') { this.mode = 'foot'; this.pl.b.o.visible = true; return; } if (!p) return; if (p[0] === 'F') return this.toggleCar(); const [, , s, k] = p; if (k === 'story' || k === 'ev' || k === 'hint') return this.story.act(k); if (k === 'npc') { s.talk = 5; this.talkT = 1.4; const l = LINES[s.line++ % LINES.length]; this.ui.say(l, s.name); this.au.click(); return; } if (k === 'train') return this.boardTrain(); if (k === 'taxi') return this.taxiJob(); const T = this; if (s.tenants) return this.ui.directory(s, t => this.visitShop(t));
    switch (s.type) {
      case 'guideMap':
        this.ui.show('map');
        Object.assign(this.ui.mv,{x:s.centerX,z:s.centerZ,k:s.zoom});
        this.ui.drawBig();
        break;
      case 'shop': case 'market': case 'gas': this.visitShop(s); break;
      case 'lift': this.ui.show('lift', s); break;
      case 'bench': this.mode = 'sit'; this.seat = s; this.pl.tp(s.x, s.z, s.yaw); this.ui.say('잠시 앉아 쉽니다. 체력이 천천히 차오릅니다.'); break;
      case 'pond': if (this.money >= 100) { this.money -= 100; this.au.plop(); const w = ['올해도 물이 마르지 않기를.', '건강하게 해 주세요.', '다시 태백에 올 수 있기를.', '부자 되게 해 주세요. 황부자 말고, 착한 부자로.']; this.ui.say('동전이 퐁당 가라앉습니다. “' + w[Math.random() * 4 | 0] + '”'); this.coinFx(s); } this.stamp('pond'); this.advance(0); break;
      case 'tower': this.ui.say(s.text); this.stamp('tower'); this.advance(2); break; case 'view': this.ui.say(s.text); this.stamp('view'); break;
      case 'station': this.ui.say('1962년 12월 10일에 문을 연 태백선의 역입니다. 왼쪽으로 돌아 계단을 오르면 승강장입니다.'); this.stamp('station'); break; case 'terminal': this.ui.say('동서울, 고한, 도계로 가는 시외버스가 서는 곳입니다.'); this.stamp('terminal'); break; case 'cityhall': this.ui.say('태백시청. 해발 700미터가 넘는 고원에 앉은 청사입니다.'); this.stamp('cityhall'); break; case 'temple': this.ui.say('풍경 소리가 들립니다. 마음이 조금 가벼워졌습니다.'); this.hp = Math.min(100, this.hp + 20); this.au.bell(); this.stamp('temple'); break;
      case 'platform': { const d = this.stopIn(s); this.ui.say(this.train.wait > 0 ? '열차가 서 있습니다. 가까이 가서 E 키로 타세요.' : `다음 열차는 약 ${Math.max(1, Math.round(d / 60))}분 뒤에 들어옵니다.`); if (s.name.includes('문곡')) this.stamp('문곡역'); break; }
      case 'bus': this.ui.show('bus', s); break; case 'peak': this.ui.say(`${s.name}. 태백 시내가 발아래에 있습니다.`); for (const k of ['잠봉', '학봉']) if (s.name.startsWith(k)) this.stamp(k); break; case 'fest': this.ui.say(s.text); this.hp = Math.min(100, this.hp + 15); if (s.fx === 'splash') { this.au.plop(); for (let i = 0; i < 30; i++) this.puff(this.pl.x + (Math.random() - .5), this.pl.y + 1.5, this.pl.z + (Math.random() - .5), { vy: 1.5 + Math.random() * 2, g: 7, l: .7, r: .08, a: .7, s: 1.4 }); } else if (s.fx === 'sled') this.au.step('snow'); else this.au.bell(); break; default: this.ui.say(s.text || s.name); if (s.name === '연화폭포') this.stamp('연화폭포'); if (s.stamp) this.stamp(s.stamp); } }
  visitShop(s) {
    const hours=shopHours(s,this.sky.hour);
    if (!hours.open) {
      this.ui.closedShop(s,hours);
      return;
    }
    let items = MENU[s.kind || s.type] || MENU.misc;
    if (s.kind === 'food' && /갈비|국밥|국수|삼겹|곱창|감자탕|냉면|순대|만두|한우|연탄구이|토종닭/.test(s.name))
      items = [[s.name.replace(/^태백 ?|(집|천국|나라)$/g, '') + ' 한 상', 13000, 65, '이 집 간판 음식입니다'], ...items.slice(1)];
    this.ui.shop(s, items);
    if (s.type === 'market') this.stamp('market');
  }
  stopIn(s) { const T = this.train; return Math.abs((T.stops[0] || 0) - T.d) / 12; }
  coinFx(s) { const c = this.lmk.pondC; for (let i = 0; i < 14; i++) this.puff(c[0] + (Math.random() - .5) * 2, this.lmk.pondLv + .1, c[1] + 4 + (Math.random() - .5) * 2, { vy: 1.6 + Math.random(), g: 6, l: .6, r: .06, a: .8, s: 1.6 }); }
  buy(it, s) { const [n, c, h, , fx] = it; if (fx === 'fuel' || fx === 'repair') { const v = this.car || fx === 'repair' && this.story.mine; if (!v) { this.ui.say('차를 몰고 와야 합니다.'); return false; } } if (this.money < c) { this.au.bad(); this.ui.say('돈이 모자랍니다. 배달이나 택시로 벌 수 있어요.'); return false; } this.money -= c; this.hp = Math.min(100, this.hp + h); if (fx !== 'balance') this.au.coin(); if (fx === 'sleep' || fx === 'rest') { this.ui.close(); this.ui.fade(() => { if (fx === 'sleep') { if (this.sky.hour > 8) this.sky.day++; this.sky.hour = 8; } else this.sky.hour = (this.sky.hour + 3) % 24; this.sky.force = 2; this.ui.zone(fx === 'sleep' ? '다음 날 아침' : '세 시간 뒤', s.name); this.save(); }); } else if (fx === 'fuel') { this.car.fuel = 1; this.car.hp = 100; this.ui.say('가득 채웠습니다. 안전운전하세요.'); } else if (fx === 'repair') { if (this.car) { this.car.hp = 100; } else if (this.story.mine) this.story.mine.hp = 100; this.ui.say('차가 새것처럼 반짝입니다.'); } else if (fx === 'bath' || fx === 'play') { this.ui.close(); this.ui.fade(() => { this.sky.hour = (this.sky.hour + (fx === 'bath' ? 2 : 1)) % 24; this.sky.force = 2; this.ui.zone(fx === 'bath' ? '두 시간 뒤' : '한 시간 뒤', s.name, 1); this.save(); }); } else if (fx && fx.startsWith('top:') || fx && fx.startsWith('hair:')) { const [k, c] = fx.split(':'); this.style({ [k]: c }); this.ui.say(n + (k === 'top' ? '로 갈아입었습니다.' : '로 바꿨습니다.')); this.au.ok(); } else if (fx === 'hat') { this.hat = 1; this.putHat(); this.ui.say('털모자를 썼습니다. 귀까지 따뜻합니다.'); } else if (fx === 'heal') this.ui.say('진료를 받았습니다. 몸이 한결 가볍습니다.'); else if (fx === 'balance') this.ui.say('현재 가진 돈은 ' + won(this.money) + '입니다.'); else this.ui.say(n + (h ? ' 잘 먹었습니다. 기운이 납니다.' : ' 샀습니다.')); return true; }
  boardTrain() { this.mode = 'train'; this.pl.b.o.visible = false; this.train.rider = () => { const f = this.R.final.uniforms.uFade; f.value = 1; let k = 1; const t = () => { k -= .03; f.value = Math.max(0, k); if (k > 0) requestAnimationFrame(t); }; setTimeout(t, 350); this.ui.zone('태백선', this.train.dir > 0 ? '추전 · 고한 방면' : '문곡 · 백산 방면'); this.snapCam(); }; this.train.wait = Math.min(this.train.wait, 5); this.au.doorChime(); this.ui.zone('태백선', this.train.dir > 0 ? '문곡 · 백산 방면' : '추전 · 고한 방면'); this.advance(3); this.cd2 = 13; }
  ride(to, name) { this.ui.close(); this.ui.fade(() => { const [x, y, z] = to; this.pl.tp(x, z, 0); this.pl.y = y + .02; this.pl.ground = true; this.camSnap = 1; if (name === '전망대') { this.stamp('tbridge'); this.ui.say('높이 43미터 타워입니다. 황지 시내와 산줄기가 한눈에 들어옵니다.'); } else if (name === '연결 다리') this.ui.say('80미터 다리를 건너면 태백문화예술회관입니다.'); }); }
  leaveTrain() { const T = this.train; if (T.v > 1.5) return this.ui.say('열차가 멈추면 내릴 수 있습니다.'); T.rider = null; const o = T.cars[1], s = this.lmk.plat, R = this.rail.at(clamp(T.d - T.dir * 30, 2, this.rail.len - 2)); this.mode = 'foot'; const k = 5.6; this.pl.tp(R.x - R.tz * s * k, R.z + R.tx * s * k, Math.atan2(-R.tz * s, R.tx * s)); this.pl.y = groundAt(this.pl.x, this.pl.z, R.y + 1.5); this.pl.b.o.visible = true; this.snapCam(); this.au.doorChime(); }
  /** after a cut the street is already alive in the first picture: camera first, then cars and people where they would be */
  refill() { const T = this.traffic, C = this.crowd, c = this.cam, F = this.focus(); this.lastF = [F.x, F.z, this.sky.hour]; this.crowd.hour = T.hour = this.sky.hour; if (!this.free) { this.camSnap = 1; this.camera(.016); this.camSnap = 1; } c.updateMatrixWorld(); eye(c); T.cars.length = 0; T.ar = null; T.vn = 0; const W0 = T.want(); for (let i = 0; i < 60 && T.cars.length < W0; i++) T.spawn(F.x, F.z, true); for (let i = C.p.length - 1; i >= 0; i--) { const p = C.p[i]; if (p.fest || p.keep || p.lead && !p.err && !p.loop) continue; p.b.dispose(this.scene); C.p.splice(i, 1); } C.ar = C.pl = null; for (let i = 0; i < 90 && (!C.pl || C.p.length < C.pl.most); i++) C.spawn(F.x, F.z, true); C.pt = 0; }
  // ---------------------------------------------------------- jobs
  busy() { if (!this.story.run) { this.story.endEvent(1); return false; } this.ui.say('지금 하는 임무를 먼저 마치세요.'); this.au.bad(); return true; }
  deliver(s) { if (this.busy()) return; const r = Math.random, c = W.b.filter(b => b.door && b.t !== 3 && Math.hypot(b.cx - s.x, b.cz - s.z) > 260 && Math.hypot(b.cx - s.x, b.cz - s.z) < 1100 && b.y < 90); let b = null; for (let k = 0; k < 14 && c.length; k++) { b = c[r() * c.length | 0]; if (this.access.open(b.door[0], b.door[1], heightAt(b.door[0], b.door[1]), 2.6)) break; } if (!b) return this.ui.say('지금은 보낼 물건이 없답니다.'); const d = Math.hypot(b.cx - s.x, b.cz - s.z); this.job = { t: 'deliver', x: b.door[0], z: b.door[1], time: 42 + d * .13, max: 42 + d * .13, pay: 6000 + d * 12, n: (this.job && this.job.n || 0) + 1, from: s }; this.map.setWay(this.job.x, this.job.z, '배달지'); this.map.way.keep = 1; const hot = s.kind === 'food'; this.job.hot = hot; this.ui.goal(hot ? '식기 전에 배달하세요' : '시간 안에 물건을 가져다주세요'); this.ui.say(hot ? '“뜨거우니까 조심해서 가요!”' : '“손님이 기다리니까 얼른 부탁해요!”', s.name); this.au.ok(); }
  changeAvatar(id, restoring=false) {
    if(!restoring && this.pl.b.rag) return false;
    if(this.pl.setAvatar(id)) {
      this.hatM=null;
      if(this.hat && !restoring) this.putHat();
      if(restoring) this.hat=0;
      this.style({});
    }
    return true;
  }
  style(o) { this.lookO = { ...(this.lookO || {}), ...o }; const P = this.pl.b.pal, L = this.lookO; P[0].set(L.top || this.pl.outfit.top); P[4].set(L.hair || this.pl.outfit.hair); this.pl.b.hero.style(P[0],P[4]); }
  putHat() { if (!this.hatM) this.hatM = this.pl.b.wear('hat', 'head', '#8a3324'); }
  taxiJob() { if (this.busy()) return; if (!this.car || this.car.skin !== 2) return this.ui.say('택시를 몰고 있을 때 영업을 시작할 수 있습니다.'); const P = W.poi.filter(p => !['peak', 'pavilion', 'temple', 'univ', 'field', 'substation', 'park', 'waterfall'].includes(p[0])); const pick = (x, z, a, b) => { const L = P.filter(p => { const d = Math.hypot(p[2] - x, p[3] - z); return d > a && d < b; }); return L[Math.random() * L.length | 0]; }; const c = this.car, A = pick(c.x, c.z, 60, 500) || pick(c.x, c.z, 60, 4000), q = this.story.street(A[2], A[3]); this.job = { t: 'taxi', st: 0, x: q[0], z: q[1], name: A[1], n: this.job && this.job.n || 0, pick }; this.map.setWay(q[0], q[1], A[1]); this.map.way.keep = 1; this.ui.goal(`${A[1]} 앞에서 손님을 태우세요`); this.au.ok(); }
  race() { const N = [['황지교 사거리', 1], ['', 0]]; const R = W.roads.filter(r => (r.c === 'p') && r.n === '태백로'); if (!R.length) return; let pts = R.flatMap(r => [r.p[0], r.p[r.p.length - 1]]).sort((a, b) => a[0] * .8 + a[1] - b[0] * .8 - b[1]); { const q = [pts.shift()]; while (pts.length) { const l = q[q.length - 1]; let k = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p[0] - l[0], p[1] - l[1]); if (d < bd) { bd = d; k = i; } }); if (bd > 900) break; q.push(pts.splice(k, 1)[0]); } pts = q; } const o = []; for (const p of pts) if (!o.length || Math.hypot(p[0] - o[o.length - 1][0], p[1] - o[o.length - 1][1]) > 170) o.push(p); this.job = { t: 'race', cp: o, i: 0, T: 0, x: o[0][0], z: o[0][1] }; this.map.setWay(...o[0]); this.map.way.keep = 1; this.ui.goal('출발점으로 가세요 · 황지천변 달리기'); }
  quitJob(q) { if (!this.job) return; this.job = null; this.map.clearWay(); if (!q) { this.ui.say('일을 그만두었습니다.'); } this.next(); }
  jobs(dt) { const J = this.job; if (!J) return; const x = this.car ? this.car.x : this.pl.x, z = this.car ? this.car.z : this.pl.z, d = Math.hypot(J.x - x, J.z - z), slow = !this.car || Math.abs(this.car.fw) < 3; if (J.t === 'deliver') { J.time -= dt; if (J.time < 0) { this.au.bad(); this.ui.toast('배달 실패', J.hot ? '음식이 식어 버렸습니다' : '손님이 기다리다 갔습니다', 1); this.quitJob(1); return; } if (d < (this.car ? 9 : 4) && slow) { const p = Math.round((J.pay * (.6 + .6 * J.time / J.max)) / 100) * 100; this.money += p; this.au.great(); this.ui.toast('배달 완료', '+' + won(p)); const s = J.from; this.story.rep(3); if (this.story.add('deliver') >= 10) this.story.ach('deliver'); this.quitJob(1); this.save(); } }
    else if (J.t === 'taxi') { if (!this.car) return; if (J.time !== undefined) { J.time -= dt; if (J.time < 0) { this.ui.toast('손님이 내렸습니다', '너무 늦었습니다', 1); this.quitJob(1); return; } } if (d < 10 && slow) { if (!J.st) { const B = J.pick(x, z, 400, 1900) || J.pick(x, z, 100, 9000), q = this.story.street(B[2], B[3]), D = Math.hypot(q[0] - x, q[1] - z); Object.assign(J, { st: 1, x: q[0], z: q[1], name: B[1], time: 35 + D * .11, max: 35 + D * .11, pay: 4800 + D * 9 }); this.map.setWay(q[0], q[1], B[1]); this.map.way.keep = 1; this.ui.goal(B[1] + '까지 모셔다드리세요'); this.ui.say(`“${ro(B[1])} 가 주세요.”`, '손님'); this.au.door(); } else { const p = Math.round(J.pay * (1 + .4 * J.time / J.max) / 100) * 100; this.money += p; J.n++; this.au.coin(); this.ui.toast('운행 완료', '+' + won(p)); this.story.rep(2); this.save(); this.taxiJob(); } } }
    else if (J.t === 'race') { if (J.i > 0) J.T += dt; if (d < 13) { J.i++; this.au.coin(); if (J.i === 1) this.ui.goal('황지천을 따라 끝까지!'); if (J.i >= J.cp.length) { const b = this.best; if (!b || J.T < b) this.best = J.T; const p = Math.max(5000, Math.round((160 - J.T) * 400 / 100) * 100); this.money += p; this.au.great(); this.ui.toast(!b || J.T < b ? '최고 기록!' : '완주', J.T.toFixed(1) + '초   +' + won(p)); this.quitJob(1); this.save(); return; } [J.x, J.z] = J.cp[J.i]; this.map.setWay(J.x, J.z); this.map.way.keep = 1; } } }
  /** headlamps of the car being driven, or the lamp on the miner's cap */
  changeBeam() {
    if(this.mode!=='foot') return;
    this.spot=this.torch ? !this.spot : true;
    this.torch=true;
    this.ui.say(this.spot ? '안전등 · 좁고 멀리' : '안전등 · 넓고 가까이');
    this.au.tick();
  }
  ownLights() { const A = G.uHdP.value, D = G.uHdD.value, S = G.uHdS.value, L = G.uLan.value, v = this.car, p = this.pl; A.w = 0; L.w = 0; G.uSpot.value=+!!this.spot; if (v && v.lights) { const f = [Math.sin(v.yaw), Math.cos(v.yaw)], pitch = -Math.sin((v.gp || 0) + (v.pitch || 0)); D.set(f[0], pitch - .035, f[1]).normalize(); S.set(f[1], 0, -f[0]); A.set(v.x + f[0] * (v.T.L + .1), v.y + pitch * v.T.L + (v.T.kind > 1 ? .95 : .72), v.z + f[1] * (v.T.L + .1), 1); } else if (!v && this.torch && this.mode === 'foot') { const cp = clamp(this.cp - .12, -.4, .5); D.set(Math.sin(this.cy) * Math.cos(cp), -Math.sin(cp) + .02, Math.cos(this.cy) * Math.cos(cp)); S.set(0, 0, 0); A.set(p.x + Math.sin(p.yaw) * .2, p.y + 1.72, p.z + Math.cos(p.yaw) * .2, .42); }
    if (!v && this.story.carry && this.story.carry.f) L.set(p.x + Math.sin(p.yaw) * .35 - Math.cos(p.yaw) * .35, p.y + .75, p.z + Math.cos(p.yaw) * .35 + Math.sin(p.yaw) * .35, 1); else if (this.lm) { let bd = 40; for (let i = 0; i < this.lamps.length; i++) { const l = this.lamps[i]; if (this.lampGot.has(i)) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < bd) { bd = d; L.set(l.x, l.y + .7, l.z, .9); } } } }
  noTravel() { if (this.mode==='bus') return '정류장에서 먼저 내려 주세요.'; return this.story.run ? '임무 중에는 바로 이동할 수 없습니다.' : this.job ? '일하는 동안에는 바로 이동할 수 없습니다.' : this.heat > 0 ? '경찰에게 쫓기는 동안에는 바로 이동할 수 없습니다.' : ''; }
  travel(x, z, hour) { const no = this.noTravel(); if (no) { this.ui.say(no); this.au.bad(); return; } this.ui.close(); this.ui.fade(() => { if (this.mode === 'train' || this.mode === 'sit') { this.mode = 'foot'; this.pl.b.o.visible = true; this.train.rider = null; } const q = this.map.nearRoad(x, z, !!this.car), R = q.r, d = q.d, [a, b, tx, tz] = polyAt(R, d), o = R.w + (R.walk ? 1.3 : .4), sd = Math.sign((x - a) * -tz + (z - b) * tx) || 1; if (this.car) { this.car.x = a - tz * R.w * .5; this.car.z = b + tx * R.w * .5; this.car.yaw = Math.atan2(tx, tz); this.car.vx = this.car.vz = 0; settle(this.car, 1); } else this.pl.tp(a - tz * sd * o, b + tx * sd * o, Math.atan2(-tz * sd, tx * sd)); this.sky.hour = hour ?? (this.sky.hour + .25) % 24; this.snapCam(); this.refill(); this.sky.force = 1; }); }
  focusWheel(delta) {
    // The initial B press previews the next stop. Count wheel notches from
    // the original setting so scrolling backwards moves back immediately.
    if(this.focusStart!=null) this.R.final.uniforms.uFocus.value=this.focusStart;
    this.focusStart=null;
    this.changeFocus(Math.sign(delta));
  }
  changeFocus(delta=1) {
    // Zero keeps everything sharp, negative asks for centre autofocus.
    const stops=[0,-1,1,2,4,8,16,40,5000];
    const u=this.R.final.uniforms.uFocus;
    u.value=stops[(stops.indexOf(u.value)+delta+stops.length)%stops.length];
    document.getElementById('vf-focus').textContent=u.value===0?'전체 선명':u.value<0?'중앙 초점':u.value>100?'무한대':u.value+' m';
  }
  photo() { if (this.mode === 'title' || this.story.dlg) return; this.free = !this.free;
    this.focusStart=null;
    this.R.final.uniforms.uFocus.value=0;
    this.changeFocus(0);
    document.getElementById('vf').hidden = !this.free; if (this.free) { this.fp = this.cam.position.clone(); this.pl.b.o.visible = this.mode === 'foot' || this.mode === 'sit'; this.ui.hud(false); } else { this.ui.hud(this.set.hud); this.snapCam(); this.cam.up.set(0, 1, 0); } }
  // ---------------------------------------------------------- camera
  cockpit(v) { let c = this.ckp; if (!c) { c = this.ckp = new THREE.Group(); const d = new Geo(), h = new Geo(), k = new Geo(); d.box(0, -.40, .80, .80, .10, .26); d.box(0, -.315, .90, .76, .02, .20); d.box(.36, -.285, .80, .19, .035, .09); for (const s of [-1, 1]) d.tube([s * .84, -.32, 1.12], [s * .74, .40, .52], .024, .028, 8); d.tube([-.74, .40, .52], [.74, .40, .52], .030, .030, 8); d.box(0, .285, .60, .11, .034, .012); for (const s of [-1, 1]) d.box(s * .87, -.40, .25, .045, .13, .95); k.add(new THREE.TorusGeometry(.185, .017, 10, 36), new THREE.Matrix4()); k.tube([0, 0, -.01], [0, 0, .04], .055, .05, 16, true); for (const a of [0, Math.PI, -Math.PI / 2]) k.tube([0, 0, .01], [Math.cos(a) * .18, Math.sin(a) * .18, 0], .016, .013, 6); h.quad([.78, -.31, 1.12], [-.78, -.31, 1.12], [-.72, -.39, 2.05], [.72, -.39, 2.05]); h.quad([-.78, -.31, 1.12], [.78, -.31, 1.12], [.72, -.39, 2.05], [-.72, -.39, 2.05]); c.add(new THREE.Mesh(d.build(), std({ color: 0x1b1c1e, roughness: .8 }, { key: 'std', snow: false }))); c.wh = new THREE.Mesh(k.build(), std({ color: 0x141416, roughness: .55 }, { key: 'std', snow: false })); c.wh.position.set(.0, -.30, .56); c.wh.rotation.order = 'YXZ'; c.add(c.wh); c.hd = new THREE.Mesh(h.build(), std({ color: 0xffffff, roughness: .3, metalness: .4 }, { key: 'std' })); c.add(c.hd); for (const m of c.children) m.frustumCulled = false; this.scene.add(c); } c.hd.material.color.copy(v.c); c.hd.visible = v.T.kind < 2; return c; }
  snapCam() { this.camSnap = 1; if (this.mode === 'foot') this.cy = this.pl.yaw; }
  camera(dt) { const c = this.cam; if (this.free) { const I = this.input(), s = Math.sin(this.cy), k = Math.cos(this.cy), sp = (this.keys.ShiftLeft ? 34 : 8) * dt, up = (this.keys.KeyE ? 1 : 0) - (this.keys.KeyQ ? 1 : 0); const ix = I.fx || 0, iz = I.fz || 0; this.fp.x += (s * iz - k * ix) * sp; this.fp.z += (k * iz + s * ix) * sp; this.fp.y += (up - Math.sin(this.cp) * iz) * sp; { const o = this.focus(), dx = this.fp.x - o.x, dz = this.fp.z - o.z, dy = this.fp.y - o.y, l = Math.hypot(dx, dy, dz), R = this.story.run ? 14 : 90; if (l > R) { this.fp.x = o.x + dx * R / l; this.fp.y = o.y + dy * R / l; this.fp.z = o.z + dz * R / l; } } this.fp.y = Math.max(heightAt(this.fp.x, this.fp.z) + .4, this.fp.y); c.position.copy(this.fp); c.lookAt(this.fp.x + s * Math.cos(this.cp), this.fp.y - Math.sin(this.cp), this.fp.z + k * Math.cos(this.cp)); return; }
    if (this.cine) { const C = this.cine; c.position.set(...C.p); const g = heightAt(C.p[0], C.p[2]) + .4; if (c.position.y < g) c.position.y = g; c.lookAt(...C.t); if (Math.abs(c.fov - C.f) > .01) { c.fov = this.fov = C.f; c.updateProjectionMatrix(); } if (this.ckp) this.ckp.visible = false; if (this.mode === 'foot') this.pl.b.o.visible = true; this.camSnap = 1; return; }
    const calm=this.motionPref?.matches;
    let tx, ty, tz, dist, h, fov=58, first=false, aim=0, roll=0;
    const v=this.car;
    if (this.mode === 'car') {
      const sp=Math.abs(v.fw), pace=sstep(2,30,sp);
      first=this.view===2;
      if (v.fw < -1.6) this.revT=(this.revT||0)+dt;
      else if (v.fw>-.3) this.revT=0;
      const back=this.revT>.42;
      this.freeT=(this.freeT||0)-dt;
      const follow=this.freeT<=0;
      // Look through the bend rather than swinging the entire boom on every input.
      const curve=follow && !first ? clamp((v.w||0)*v.fw/11,-1,1) : 0;
      this.bend=lerp(this.bend||0,curve,this.camSnap?1:1-Math.exp(-dt*6));
      if (follow && sp>1.2) {
        const heading=v.yaw+(back?Math.PI:0);
        this.cy+=angDiff(this.cy,heading)*(1-Math.exp(-dt*(2.6+sp*.11)));
        const grade=clamp((v.vy||0)/Math.max(5,sp),-.16,.16);
        const pitch=first ? .17 : .17-grade*.60+.03*(v.brake||0)*pace;
        this.cp=lerp(this.cp,pitch,1-Math.exp(-dt*2.6));
      }
      aim=.92*this.bend;
      roll=calm ? 0 : -.017*this.bend;
      tx=v.x; ty=v.y; tz=v.z;
      h=v.T.kind===3?2.7:v.T.kind===2?1.85:1.35;
      dist=[6,8.6,0][this.view]*(v.T.L/2.4)**.8+.72*pace;
      fov=58+clamp(sp/45)*(calm?4:17);
      if (first) h=v.T.kind===3?2:v.T.kind===0?1.18:1.42;
    } else if (this.mode === 'bus') {
      const bus=this.transit.rider.run.vehicle;
      tx=bus.x; ty=bus.y; tz=bus.z; first=this.view===2;
      h=first?2.02:2.3; dist=[13,18,0][this.view];
      this.freeT=(this.freeT||0)-dt;
      if(this.freeT<=0) this.cy+=angDiff(this.cy,bus.yaw)*(1-Math.exp(-dt*3.4));
    } else if (this.mode === 'train') { const o = this.train.cars[2]; tx = o.position.x; ty = o.position.y + 2; tz = o.position.z; h = 1.5; dist = 19; first = this.view === 2; if (first) { h = .4; } fov = 62; } else { const p = this.pl; tx = p.x; ty = p.y; tz = p.z; h = this.mode === 'sit' ? 1.15 : 1.52; dist = [3.5, 5.6, 0][this.view]; first = this.view === 2; if (this.mode === 'foot') {
        const stride = sstep(2.2,6.4,p.sp);
        if(!calm) fov += stride*5;
        if (!first) {
          dist += stride*.24;
          // Keep the runner framed through acceleration without steering the camera.
          tx += p.vx*.055; tz += p.vz*.055;
        }
      } }
    const s = Math.sin(this.cy), k = Math.cos(this.cy), cp = Math.cos(this.cp), sp2 = Math.sin(this.cp); const T = this.camT, kf = this.camSnap ? 1 : 1 - Math.exp(-dt * (this.mode === 'car' ? 22 : 16)); T.x = lerp(T.x, tx, kf); T.z = lerp(T.z, tz, kf); T.y = lerp(T.y, ty + h, this.camSnap ? 1 : 1 - Math.exp(-dt * 11)); if (this.mode === 'car') { T.x = tx; T.z = tz; }
    if (this.ckp) this.ckp.visible = false; if (first) { this.pl.b.o.visible = false; const ox = this.mode === 'car' ? .35 : 0, y = this.mode === 'car' ? v.yaw : this.cy, sx = Math.sin(y), sk = Math.cos(y), f = this.mode === 'car' ? (v.T.kind === 3 ? 4.9 : v.T.kind === 2 ? 2.25 : .95) : .1; c.position.set(T.x + sx * f + sk * ox, T.y + .06, T.z + sk * f - sx * ox); if (this.mode === 'car' && v.T.kind < 3) { const C = this.cockpit(v); C.visible = true; C.position.copy(c.position); C.quaternion.copy(v.q); C.children[0].position.x = C.hd.position.x = -.36; C.wh.rotation.set(-.42, 0, -(v.steer || 0) * 3.2); } c.lookAt(c.position.x + s * cp, c.position.y - sp2 + .1, c.position.z + k * cp); }
    else {
      const foot=this.mode==='foot', walls=[];
      if (foot || this.mode==='car') W.near(W.solids,T.x,T.z,o=>{
        if ((o.kind==='wall'||o.kind==='guard') && !o.off &&
            Math.abs(o.x-T.x)<dist+1 && Math.abs(o.z-T.z)<dist+1) walls.push(o);
      });
      const blocked=(x,y,z)=>{
        if (y<heightAt(x,z)+.28 && riverD(x,z)>=0) return true;
        for (const b of W.cellOf(W.bg,x,z)) {
          if (y<(b.top||b.y+(b.h||6))+.5 && y>b.lo-1 &&
              x>b.bb[0]-.3 && x<b.bb[2]+.3 && z>b.bb[1]-.3 && z<b.bb[3]+.3 &&
              polyD(b.p,x,z)<.26) return true;
        }
        for (const o of walls) {
          if ((x-o.x)**2+(z-o.z)**2 >= (o.r+.15)**2) continue;
          const base=o.y0??heightAt(o.x,o.z);
          if (y<(o.y1??base+o.h)+.1 && y>base-.5) return true;
        }
        if (foot) for (const vehicle of this.near||[]) {
          const dx=x-vehicle.x,dz=z-vehicle.z;
          if (dx*dx+dz*dz>64 || y<vehicle.y-.2) continue;
          const sn=Math.sin(vehicle.yaw),cs=Math.cos(vehicle.yaw);
          if (Math.abs(dx*cs-dz*sn)<vehicle.T.W+.2 &&
              Math.abs(dx*sn+dz*cs)<vehicle.T.L+.2 &&
              y<vehicle.y+(vehicle.T.kind===3?3.4:vehicle.T.kind?2.1:1.75)) return true;
        }
        return false;
      };
      const room=foot && !blocked(T.x-k*.5,T.y,T.z+s*.5);
      this.shoulder=room ? lerp(this.shoulder??.42,.42,1-Math.exp(-dt*6)) : 0;
      const px=T.x-k*this.shoulder,pz=T.z+s*this.shoulder;
      const steps=Math.max(8,Math.ceil(dist/.32));
      const test=d=>blocked(px-s*cp*d,T.y+sp2*d,pz-k*cp*d);
      let limit=dist;
      for (let i=1;i<=steps;i++) {
        let hi=dist*i/steps;
        if (!test(hi)) continue;
        let lo=dist*(i-1)/steps;
        for(let j=0;j<3;j++) {
          const mid=(lo+hi)*.5;
          if(test(mid)) hi=mid; else lo=mid;
        }
        limit=Math.max(.08,lo-.04);
        break;
      }
      // A hard bound on the inward stroke, a damped release past pillars.
      if(this.camSnap || !this.camD || limit<this.camD) {
        this.camD=limit;
        this.releaseDelay=limit<dist-.03 ? .075 : 0;
      } else {
        this.releaseDelay=Math.max(0,(this.releaseDelay||0)-dt);
        if (!this.releaseDelay) this.camD=lerp(this.camD,limit,1-Math.exp(-dt*4.3));
      }
      const d=this.camD;
      c.position.set(px-s*cp*d,T.y+sp2*d,pz-k*cp*d);
      // Raise the chase view above the roof in a tight parking space. The
      // offset tapers away as the camera clears the rear bumper.
      if(this.mode==='car' && d<v.T.L+1.4) {
        const lift=(1-sstep(v.T.L*.55,v.T.L+1.4,d))*(v.T.kind===3?2.0:1.24);
        const high=T.y+lift;
        if(high>c.position.y && !blocked(c.position.x,high,c.position.z)) c.position.y=high;
      }
      const floor=Math.max(heightAt(c.position.x,c.position.z),groundAt(c.position.x,c.position.z,T.y-.4))+.3;
      if (c.position.y<floor && riverD(c.position.x,c.position.z)>0) c.position.y=floor;
      if (foot) this.pl.b.o.visible=d>(this.pl.b.o.visible?1.03:1.18);
      aim*=sstep(1,5,d);
      c.lookAt(px+s*2+k*aim,T.y+(this.mode==='car' ? .12 : 0)-Math.tan(this.cp)*2,pz+k*2-s*aim);
      if (roll) c.rotateZ(roll);
    }
    this.shake=Math.max(0,this.shake-dt*2.4);
    if(this.shake>0 && !calm) {
      const a=Math.min(1.4,this.shake)**2*(first ? .018 : .040), t=this.shake;
      c.translateX(Math.sin(19*t)*a);
      c.translateY(Math.sin(26*t)*a*.7);
      c.rotateZ(Math.sin(15*t)*a*.19);
    }
    this.fov = lerp(this.fov || fov, fov, 1 - Math.exp(-dt * 4)); if (Math.abs(c.fov - this.fov) > .02) { c.fov = this.fov; c.updateProjectionMatrix(); } this.camSnap = 0; }
  // ---------------------------------------------------------- frame
  /** driving through a child-protection zone: a word on the way in, and a camera that means it. No police, only a letter. */
  childZone(dt) { const v = this.car; this.zc = Math.max(0, (this.zc || 0) - dt); if (!v || !W.zoneAt) { this.zin = -1; return; } const k = W.zoneAt(v.x, v.z); if (k !== this.zin) { if (k >= 0 && !(this.zs > 0)) { this.zs = 45; if (!this.story.run) this.ui.say('어린이보호구역입니다. 시속 30km 이하로 서행하세요.'); } this.zin = k; } this.zs = Math.max(0, (this.zs || 0) - dt);
    const kmh = Math.hypot(v.vx || 0, v.vz || 0) * 3.6; if (kmh < 41 || this.zc > 0) return; for (const c of W.cams || []) { const dx = v.x - c.x, dz = v.z - c.z, u = dx * c.tx + dz * c.tz, w = Math.abs(dx * -c.tz + dz * c.tx); if (Math.abs(u) > 2.5 || w > c.w + 1 || v.vx * c.tx + v.vz * c.tz < 5) continue; this.zc = 20; this.au.click(); if (this.story.run) { this.ui.toast('과속 단속', `${c.name} 앞 · 시속 ${Math.round(kmh)}km / 제한 30km`); return; } const f = Math.min(this.money, kmh > 70 ? 13000 : kmh > 50 ? 10000 : 7000); this.money -= f; this.ui.toast('과속 과태료', `${c.name} 앞 · 시속 ${Math.round(kmh)}km / 제한 30km   −${f.toLocaleString()}원`); return; } }
  update(dt) { { const F = this.focus(), L = this.lastF; if (L && this.mode !== 'train' && (Math.hypot(F.x - L[0], F.z - L[1]) > 45 || Math.abs(((this.sky.hour - L[2]) % 24 + 36) % 24 - 12) > .4)) this.refill(); else this.lastF = [F.x, F.z, this.sky.hour]; } this.childZone(dt);
    this.t += dt; this.transit.update(this,dt); const I = this.input(), p = this.pl, tr = this.traffic; this.jumpTap = 0; this.wave = Math.max(0, (this.wave || 0) - dt); this.talkT = Math.max(0, (this.talkT || 0) - dt); this.hurtT = Math.max(0, (this.hurtT || 0) - dt * 1.3); const near = tr.near(this.focus().x, this.focus().z, 400); this.near = near;
    this.train.update(dt); const T = this.train; if (T.arrive) { T.arrive = 0; } if (T.depart) { T.depart = 0; this.au.trainHorn(clamp(1.2 - Math.hypot(T.cars[0].position.x - this.cam.position.x, T.cars[0].position.z - this.cam.position.z) / 600)); }
    if (this.mode === 'foot') { let landed=false; const solid = [...near.filter(v => Math.hypot(v.x - p.x, v.z - p.z) < 14), ...tr.cars, ...this.movers, ...this.cop]; p.update(dt, I, this.cy, solid, (e, v) => { if (e === 'step') { const rd=roadD(p.x,p.z);
        if(!p.wade && (G.uSnow.value>.26 && rd>-.15 || G.uWet.value>=.42)) {
          const gait=p.b.g;
          const f=gait.ft[gait.support===1?'l':'r'];
          this.prints ||= new Footprints(this.scene);
          this.prints.plant(f,gait.support,p.b.k,rd);
        }
        this.au.step(p.wade ? 'water' : G.uSnow.value > .4 && rd > 0 ? 'snow' : rd > 2.6 && urbanAt(p.x, p.z) < .25 ? 'grass' : 'hard'); if (p.wade) for (let k = 0; k < 4; k++) this.puff(p.x, p.y + .3, p.z, { vy: 1.6, g: 6, l: .4, r: .06, a: .6, s: 2 }); else if (p.sp > 4 && G.uWet.value < .3 && G.uSnow.value < .32) this.puff(p.x, p.y + .05, p.z, { k: 2, l: .5, r: .14, a: .10, vy: .2 }); } else if (e === 'jump') this.au.step('grass'); else if (e === 'land') landed=true; else if (e === 'fall') { this.au.hit(6); this.shake = .8; p.tumble(p.vx, -1, p.vz, 1.6); this.hurt((v - 9) * 9); } });
      if (landed && p.ground && !p.down) {
        const rd=roadD(p.x,p.z);
        const snowy=G.uSnow.value>.26 && rd>-.15;
        this.au.step(p.wade?'water':snowy?'snow':'hard');
        if(!p.wade && (snowy || G.uWet.value>=.42)) {
          this.prints ||= new Footprints(this.scene);
          const feet=p.b.g.ft;
          this.prints.plant(feet.l,1,p.b.k,rd);
          this.prints.plant(feet.r,-1,p.b.k,rd);
        }
        if(p.wade || snowy || G.uWet.value>.55) {
          for(let i=0;i<5;i++) this.puff(p.x,p.y+.08,p.z,
            {vy:.75+p.impact*.65,g:5,l:.34,r:snowy ? .11 : .055,a:.26,s:2.2});
        }
      }
      if (!p.down) for (const c of [...tr.cars, ...this.movers, ...this.cop]) { if (c.sp < 4.5) continue; const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = dx * s + dz * k, l = dx * k - dz * s; if (Math.abs(l) < c.T.W + .4 && Math.abs(f) < c.T.L + .5 && this.t - (this.lastHit || -9) > 1.2) { this.lastHit = this.t; this.hurt(c.sp * 2.6); this.au.hit(c.sp); this.shake = 1.2; p.tumble(c.vx * .95 + k * Math.sign(l) * 1.8, Math.min(4.6, 1 + c.sp * .16), c.vz * .95 - s * Math.sign(l) * 1.8); } } if (T.hitTest(p.x, p.z, p.y)) this.hurt(100); }
    else if (this.mode === 'sit') { p.b.o.visible = true; p.b.o.position.set(this.seat.x + Math.sin(this.seat.yaw) * -.10, p.b.sitOn(this.seat), this.seat.z + Math.cos(this.seat.yaw) * -.10); p.b.o.rotation.y = this.seat.yaw; p.b.pose(dt, { sp: 0, sit: 1 }); this.hp = Math.min(100, this.hp + dt * 4); if (I.x || I.z) { this.mode = 'foot'; p.tp(this.seat.x + Math.sin(this.seat.yaw) * .8, this.seat.z + Math.cos(this.seat.yaw) * .8, this.seat.yaw); } }
    else if (this.mode === 'car') { const v = this.car; if (!v.manual) v.lights = G.uNight.value > .25 || G.uFogD.value.x > .0012; if (v.fuel <= 0) I.gas = 0; if (v.hp <= 0) { I.gas *= .25; if (Math.random() < dt * 22) this.puff(v.x + Math.sin(v.yaw) * 1.8, v.y + .9, v.z + Math.cos(v.yaw) * 1.8, { vy: 1.6, l: 1.8, r: .7, a: .42 }); } v.fuel = Math.max(0, v.fuel - dt * (I.gas * .0009 + .00004)); if (v.fuel > 0) this.nofuel = 0; if (v.fuel === 0 && !this.nofuel) { this.nofuel = 1; this.ui.say('기름이 떨어졌습니다. 가까운 주유소를 찾거나 다른 차로 갈아타세요.'); } drive(v, I, dt, [...tr.cars, ...near, ...this.movers, ...this.cop], (F, k, o) => { if (this.t - (this.lh || -9) >= .16) { if (o && this.story.onHit) this.story.onHit(o, F); else if (!o && this.story.onWall) this.story.onWall(F); } if (this.t - (this.lh || -9) < .16) return; this.lh = this.t; if (F > 1.6) { this.au.hit(F); this.shake = Math.max(this.shake, clamp(F / 11, 0, 1.4)); v.hp = Math.max(0, v.hp - Math.max(0, F - 4) * 1.15); if (F > 11) this.hurt((F - 11) * 2.2); for (let i = 0; i < Math.min(12, F * 1.3); i++) this.puff(v.x + Math.sin(v.yaw) * 2.1, v.y + .5, v.z + Math.cos(v.yaw) * 2.1, { k: 1, vy: 1 + Math.random() * 3, g: 9, l: .45, r: .035, a: 1, s: 7 }); } if (k === 'car' && o) { if (o.parked && F > 2) { o.parkedHit = 2; this.loose = this.loose || new Set(); this.loose.add(o); } if (F > (o.parked ? 8 : 5.5) && !o.skin1) this.crime(o.skin === 1 ? 1.4 : .35, '접촉 사고 뒤 도주'); } }); p.x = v.x; p.z = v.z; p.y = v.y; p.vx = v.vx; p.vz = v.vz; p.sp = v.sp; const s = Math.sin(v.yaw), k = Math.cos(v.yaw), sl = clamp((v.slip - 1.6) / 6) * (roadD(v.x, v.z) < .3 ? 1 : 0), br = v.brake > .5 && Math.abs(v.fw) > 7 ? .4 : 0, wet=G.uWet.value, snow=G.uSnow.value;
      const down=v.y<v.gy+.12, rear=v.T.wbz?.[1]??-v.T.wb/2;
      const spray=sstep(.4,.96,wet)*sstep(4,19,v.sp);
      const al=down?Math.max(sl,br)*.55*(1-snow*.5)*(1-.63*wet):0;
      for (let i=0;i<2;i++) {
        const u=(i?-1:1)*v.T.tr/2;
        const x=v.x+s*rear+k*u,z=v.z+k*rear-s*u;
        const packed=down && snow>.28 && v.sp>.35 && (snow>.65 || roadD(x,z)>-.2);
        this.skidMark(i,x,z,s,k,packed ? -(.32+.35*al) : al);
        if (!down) continue;
        if (spray>.02 && Math.random()<dt*28) {
          this.puff(x,v.y+.095,z,{l:.24+spray*.30,r:.18+.24*spray,a:.19*spray,vy:.7+spray,g:2,s:1.9});
        } else if(al>.15 && Math.random()<dt*38) {
          this.puff(x,v.y+.15,z,{l:1.1,r:.5,a:.40*al,vy:.7});
        }
        if(wet<.4 && snow<.32 && v.sp>5 && Math.random()<dt*24 && roadD(x,z)>.6)
          this.puff(x,v.y+.1,z,{k:2,l:1.1,r:.5,a:.20,vy:.8});
      }
      if (riverD(v.x, v.z) < 0 && roadD(v.x, v.z) > 1 && v.sp > 2 && Math.random() < dt * 40) this.puff(v.x, v.y + .4, v.z, { vy: 3, g: 7, l: .7, r: .14, a: .5, s: 5 }); if (T.hitTest(v.x, v.z, v.y)) { v.hp = 0; this.hurt(100); this.au.hit(20); } }
    if (this.loose) for (const o of this.loose) { drive(o, { steer: 0, gas: 0, brake: .6, hand: 1 }, dt, near.filter(q => q !== o && Math.hypot(q.x - o.x, q.z - o.z) < 8)); o.parkedHit -= dt; if (o.parkedHit < 0 && o.sp < .3) { this.loose.delete(o); this.traffic.unidx(o); this.traffic.parked.push(o); this.traffic.idx(o); o.brake = 0; } }
    tr.hour = this.crowd.hour = this.sky.hour; tr.calm = !!this.story.tn; p.inCar = this.mode !== 'foot' && this.mode !== 'sit';
    tr.update(dt, { x: p.x, z: p.z, vx: p.vx, vz: p.vz, inCar: p.inCar, cars: [...(this.car ? [this.car] : []), ...this.movers, ...this.cop] }, this.crowd.p); for (const c of tr.cars) if (c.honk) { if (Math.hypot(c.x - p.x, c.z - p.z) < 60) this.au.horn(.9 + c.id * .25); c.honk = 0; } this.crowd.update(dt, p, [...tr.cars.filter(c => Math.hypot(c.x - p.x, c.z - p.z) < 130), ...near.filter(c => Math.hypot(c.x - p.x, c.z - p.z) < 70), ...(this.car ? [this.car] : []), ...this.movers, ...this.cop], this.cam); this.crowd.feet.update(p.x, p.z); for (const n of this.crowd.p) { if (n.hitBy) { const c = n.hitBy; n.hitBy = null; if (c === this.car) { this.crime(1.15, '보행자 사고'); this.au.hit(n.hitSp * .6); } n.say = '아이고!'; n.sayT = 2; } }
    { const L = this.car ? [this.car] : [{ x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: p.vx, vz: p.vz, hw: .28, hl: .28 }]; for (const c of [...tr.cars, ...this.movers, ...this.cop]) if (Math.hypot(c.x - p.x, c.z - p.z) < 90) L.push(c); for (const c of L) if (c.T) { c.hw = c.T.W; c.hl = c.T.L; } for (const c of near) if (Math.hypot(c.x - p.x, c.z - p.z) < 13 && !(this.loose && this.loose.has(c))) L.push(c); this.props.step(dt, L, p.x, p.z); if (this.car) { const v = this.car; p.x = v.x; p.z = v.z; p.y = v.y; p.vx = v.vx; p.vz = v.vz; p.sp = v.sp; } if (this.car && this.car.righted) { this.car.righted = 0; this.ui.say('지나던 사람들이 차를 바로 세워 주었습니다.'); } }
    this.prints?.tick(dt);
    this.ownLights(); this.police(dt); this.jobs(dt); this.story.update(dt, I); if (this.map.tick(dt, p.x, p.z, !!this.car || this.mode==='bus') === 'arrive') { const wl = this.map.way && this.map.way.label; this.map.clearWay(); if (!this.story.cur || wl !== this.story.who) this.ui.say('목적지에 도착했습니다.'); this.au.ok(); }
    this.lm.forEach((o, i) => { const l = this.lamps[i], got = this.lampGot.has(i); o.visible = !got && Math.hypot(l.x - p.x, l.z - p.z) < 170; if (!o.visible) return; o.rotation.y += dt * 1.4; o.position.y = l.y + .55 + Math.sin(this.t * 2 + i) * .10; if (Math.hypot(l.x - p.x, l.z - p.z) < 1.7 && Math.abs(l.y - p.y) < 3) { this.lampGot.add(i); this.money += 3000; this.au.great(); this.ui.toast('광부의 안전등', `${this.lampGot.size} / 20   +3,000원`); this.save(); } }); this.stepParts(dt); this.sv = (this.sv || 12) - dt; if (this.sv < 0) { this.sv = 12; this.save(); } this.zones(dt, p); this.stuck(dt, I);
    const x = p.x, z = p.z, rv = riverD(x, z), pd = pondD(x, z), fl = this.lmk.fall ? Math.hypot(this.lmk.fall[0] - x, this.lmk.fall[2] - z) : 99; let td = 1e9; for (const o of T.cars) if (o.visible) td = Math.min(td, Math.hypot(o.position.x - x, o.position.z - z)); const X = W.xing; if (X && W.trainNear && Math.hypot(X.x - x, X.z - z) < 120 && (this.bl = (this.bl || 0) - dt) < 0) { this.bl = .42; this.au.bell(); } this.au.update({ dt, car: this.car, gas: this.car ? I.gas : 0, view: this.view === 2, air: this.car && this.car.y > this.car.gy + .1, wind: G.uWind.value, high: clamp((p.y - 120) / 250), water: Math.max(clamp(1 - Math.max(0, rv) / 26) * .8, clamp(1 - Math.max(0, pd) / 18) * .5, clamp(1 - fl / 60) * 1.8), rain: this.sky.w.rain, train: clamp(1 - td / 130) * clamp(T.v / 12), urban: urbanAt(x, z), day: G.uNight.value < .4, trees: clamp(landAt(x, z)[0] + .3), winter: this.sky.season === 'winter' }); }
  focus() { return this.mode === 'train' ? this.train.cars[2].position : this.car || this.pl; }
  zones(dt, p) { this.zt = (this.zt || 0) - dt; if (this.zt > 0) return; this.zt = .5; this.access.tick(p.x, p.z); roadD(p.x, p.z); let n = null, bd = 30; for (const s of W.cellOf(W.rg, p.x, p.z)) { if (!s[5].n) continue; const dx = s[2] - s[0], dz = s[3] - s[1], t = clamp(((p.x - s[0]) * dx + (p.z - s[1]) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(p.x - s[0] - dx * t, p.z - s[1] - dz * t) - s[4] - (s[5].maj ? 2 : 0); if (d < bd) { bd = d; n = s[5].n; } } this.street = n || (landAt(p.x, p.z)[0] > .5 ? '산길' : '골목길'); this.area = dongAt(p.x, p.z); }
}
