import { preferences,changeRenderer } from './backend.js';
import { modes as hdrModes } from './hdr.js';
import { shopHours } from './hours.js';
import {prepareRoute,directions} from './guidance.js';
import { events } from './seasonScenes.js';
// ui.js — HUD, panels, touch controls
import { clamp, lerp, G } from './core.js';
import { W } from './world.js';
import { PRESETS } from './render.js';
import { mapGestures } from './mobile.js';
const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const won = n => Math.round(n).toLocaleString('ko-KR');
const SEASON = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }, WEATHER = { clear: '맑음', cloudy: '흐림', rain: '비', snow: '눈', fog: '안개' };
export class UI {
  constructor(g) { this.g = g; g.map.traffic=g.traffic; g.ui = this; this.open = null; this.q = []; this.bind(); this.mv = { x: 0, z: 0, k: .3, dpr: 1 }; }
  bind() {
    $('tabs').addEventListener('keydown',e=>{
      if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key)) return;
      const list=[...$('tabs').querySelectorAll('button')];
      const i=list.indexOf(e.target);
      if(i<0) return;
      e.preventDefault();
      const next=e.key==='Home'?0:e.key==='End'?list.length-1:
        (i+list.length+(e.key==='ArrowRight'?1:-1))%list.length;
      list[next].focus(); list[next].click();
    });
    $('panel').addEventListener('keydown', e => { if (e.key !== 'Tab') return; const f = [...$('panel').querySelectorAll('button,input,a[href]')].filter(b => !b.disabled && b.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { f[f.length - 1].focus(); e.preventDefault(); } else if (!e.shiftKey && i === f.length - 1) { f[0].focus(); e.preventDefault(); } }); $('dlg').addEventListener('click', () => this.g.story.tap()); $('card').addEventListener('click', () => this.g.story.hideCard()); $('vs').addEventListener('click', () => this.g.story.shutter()); $('vf-focus').addEventListener('click', () => this.g.changeFocus()); $('vf-wipe').addEventListener('click', () => this.g.R.lens.wipe()); $('vx').addEventListener('click', () => this.g.photo()); $('prompt').addEventListener('click', () => { const p = this.g.prompt(); if (p) p[3] === 'unstick' ? this.g.unstick() : p[0] === 'F' ? this.g.toggleCar() : this.g.interact(); }); $('panel').addEventListener('click', e => { if (e.target.id === 'panel') this.close(); }); $('x').addEventListener('click', () => this.close()); for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => this.show(b.dataset.tab)); const c = $('big'); mapGestures(this,c); c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * .0014), e); }, { passive: false }); $('zin').addEventListener('click', () => this.zoom(1.4)); $('zout').addEventListener('click', () => this.zoom(1 / 1.4)); $('go').addEventListener('click', () => { const p = this.pk; if (!p) return; this.g.map.setPin(p); this.g.au.ok(); this.drawBig(); $('pick').hidden = true; }); $('fly').addEventListener('click', () => { const p = this.pk; if (p) { $('pick').hidden = true; const event=p[0]==='festival'&&events[this.g.sky.season].find(e=>e[0]===p[1]);
      if(event && this.g.mode==='foot' && !this.g.car && !this.g.noTravel()) {
        this.close();
        this.fade(()=>this.g.fest.arrive(event));
      } else this.g.travel(...this.g.map.approach(p),event?.[4]); } }); $('clr').addEventListener('click', () => { this.g.map.clearWay(); this.drawBig(); }); }
  start() { document.body.dataset.mode = 'play'; $('title').hidden = true; $('hud').hidden = false; }
  zoom(f, e) { const m = this.mv, r = $('big').getBoundingClientRect(), cx = e ? e.clientX - r.left - r.width / 2 : 0, cy = e ? e.clientY - r.top - r.height / 2 : 0, k = clamp(m.k * f, .15, 5.2); m.x += cx / m.k - cx / k; m.z += cy / m.k - cy / k; m.k = k; this.drawBig(); }
  drawBig() { const c = $('big'), r = c.getBoundingClientRect(), d = Math.min(this.g.qk==='mobile'?1.3:2, devicePixelRatio || 1); if (!r.width) return; if (c.width !== Math.round(r.width * d) || c.height !== Math.round(r.height * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); } this.mv.dpr = d;
    const metres=[10,20,50,100,200,500,1000].find(m=>m*this.mv.k>=44);
    const scale=$('mapScale');
    scale.style.width=metres*this.mv.k+'px';
    scale.textContent=metres+' m';
    $('doorKey').hidden=this.mv.k<1.45;
    const f = this.g.focus(); this.g.map.big(c, this.mv, { x: f.x, z: f.z, head: this.g.car ? this.g.car.yaw : this.g.pl.yaw, marks: [...(this.g.job ? [{ x: this.g.job.x, z: this.g.job.z, c: '#d06a22', t: '!' }] : []), ...this.g.story.marks(),...events[this.g.sky.season].map(([name,,x,z])=>({x,z,name,c:'#9d3542',t:'축'}))] }); }
  pickMap(e) { const r = $('big').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = 20; for (const [a, c, p] of this.g.map.hit || []) { const d = Math.hypot(a - x, c - y); if (d < bd) { bd = d; b = p; } } const wx = (x - r.width / 2) / this.mv.k + this.mv.x, wz = (y - r.height / 2) / this.mv.k + this.mv.z; this.pk = b || this.g.map.entranceAt(wx,wz,this.mv.k) || [0, '지도에서 고른 곳', wx, wz];
    const preview = $('streetPreview');
    const street = this.pk[0] === 'streetView';
    const place = W.poi.includes(this.pk);
    const key = encodeURIComponent(street ? this.pk[4] : this.pk[4] >= 0 ? 'b' + this.pk[4] : this.pk[1]);
    preview.hidden = !(place || street);
    if (!preview.hidden) {
      const image = preview.querySelector('img');
      image.src = street ? 'resource/review/' + key + '.png' : 'resource/places/' + key + '.jpg';
      preview.querySelector('span').textContent = street ? '거리 비교 ↗' : '360° 현장 대조 ↗';
      image.alt = this.pk[1] + ' 게임 화면';
      preview.href = (street ? 'resource/review/' : 'resource/places/') + 'index.html#' + key;
    }
    const [tx,tz] = this.g.map.destination(this.pk);
    $('pname').textContent = this.pk[1]; const f = this.g.focus(); $('pdist').textContent = '직선거리 ' + (Math.hypot(tx - f.x, tz - f.z) / 1000).toFixed(2) + 'km'; $('pick').hidden = false; const no = this.g.noTravel(); $('fly').disabled = !!no; $('fly').title = no; }
  show(tab, a) { const g = this.g; if (g.mode === 'title' && tab !== 'save') return; if (!this.open) this.back = document.activeElement; $('note').hidden = true; this.open = tab; $('panel').hidden = false; if(document.pointerLockElement) { g.menuUnlock=true; document.exitPointerLock(); } g.keys = {}; g.resetTouch?.(); g.touch.x = g.touch.z = g.touch.jump = 0; if (g.mode !== 'train') g.au.hush(); for (const b of document.querySelectorAll('[data-tab]')) { b.setAttribute('aria-selected', b.dataset.tab === tab); b.tabIndex=b.dataset.tab===tab?0:-1; } $('tabs').hidden = g.mode === 'title' || tab === 'shop' || tab === 'bus' || tab === 'lift'; $('mapw').hidden = tab !== 'map'; $('body').hidden = tab === 'map'; const B = $('body'); B.textContent = ''; B.scrollTop=0; g.au.click(); if (tab === 'map') { $('pick').hidden = true; const f = g.focus(); this.mv.x = f.x; this.mv.z = f.z; this.mv.k = innerWidth < 700 ? .34 : .5; requestAnimationFrame(() => this.drawBig()); } else if (tab === 'menu') this.menu(B); else if (tab === 'story') this.g.story.ui(B); else if (tab === 'biz') this.g.story.uiBiz(B); else if (tab === 'rec') this.g.story.uiRec(B); else if (tab === 'time') this.time(B); else if (tab === 'set') this.settings(B); else if (tab === 'save') this.saves(B); else if (tab === 'bus') this.bus(B, a); else if (tab === 'lift') { this.h(B, a.name, '어느 층으로 갈까요?'); for (const [n, p] of a.to) this.row(B, n, n === '지상' ? '번영로 앞' : n === '전망대' ? '지상 33m' : '태백문화예술회관 방면', '타기', () => this.g.ride(p, n)); } requestAnimationFrame(() => { if (this.open !== tab || $('panel').contains(document.activeElement) && document.activeElement !== document.body) return; const f = $('tabs').hidden ? $('body').querySelector('button:not(:disabled)') || $('x') : document.querySelector(`[data-tab="${tab}"]`); f && f.focus({ preventScroll: true, focusVisible: false }); }); }
  close(quiet) {
    if(!this.open) return;
    const g=this.g;
    this.open=null;
    $('panel').hidden=true;
    g.keys={};
    g.resetTouch?.();
    const previous=this.back;
    this.back=null;
    const target=previous?.isConnected && previous!==document.body && previous.offsetParent!==null ? previous : $('c');
    target.focus({preventScroll:true});
    if(g.mode!=='title' && !g.menuUnlock) g.relock?.();
    g.au.click();
    if(!quiet) g.save();
  }
  h(B, t, s) { B.append(el('h2', '', t)); if (s) B.append(el('p', 'sub', s)); }
  row(B, t, s, b, fn, dis) { const r = el('div', 'row'), l = el('div'); l.append(el('b', '', t)); if (s) l.append(el('span', '', s)); const k = el('button', 'btn', b); k.disabled = !!dis; k.addEventListener('click', fn); r.append(l, k); B.append(r); return k; }
  menu(B) { const g = this.g; this.h(B, '할 일', `가진 돈 ${won(g.money)}원`); if(document.body.dataset.touch) this.row(B,'캐릭터와 그래픽','남녀 선택 및 모바일 화질','설정',()=>this.show('set'));
    this.row(B, '사진 찍기', '카메라를 들고 태백 12경을 담습니다. 한 장면에 1만 원입니다', '카메라', () => { this.close(); g.photo(); }); this.row(B, '배달 일', '식당에 들어가면 받을 수 있습니다', '식당 찾기', () => { const f = g.focus(), s = g.shops.filter(s => s.kind === 'food').sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0]; g.map.setWay(s.x, s.z, s.name); this.close(); this.say(s.name + '까지 길을 표시했습니다.'); }); if (g.car && g.car.skin === 2 && !g.job) this.row(B, '택시 영업', '손님을 태우고 시간 안에 내려 줍니다', '영업 시작', () => { this.close(); g.taxiJob(); }); else this.row(B, '택시 영업', '주황 띠를 두른 흰 택시에 타면 시작할 수 있습니다', '택시 부르기', () => { if (g.car) return this.say('차에서 내린 뒤에 부를 수 있습니다.'); const f = g.focus(), k = g.story.stand('sedan', f, { skin: 2 }); g.map.setWay(k.x, k.z, '택시'); this.close(); this.say('빈 택시가 가까운 길가에 와 있습니다.'); }); this.row(B, '움직일 수 없을 때', '좁은 틈에 끼었거나 차가 빠졌으면 가까운 길가로 옮겨 드립니다', '길가로', () => { this.close(); g.unstick(); }); if (g.job) this.row(B, '지금 하는 일', '그만두면 보수를 받지 못합니다', '그만두기', () => { g.quitJob(); this.close(); }); B.append(el('h3', '', `명소 도장 ${g.stamps.size} / ${g.stampN}`)); const s = el('div', 'stamps'); const N = { station: '태백역', pond: '황지연못', tower: '위령탑', cityhall: '시청', temple: '심원사', view: '연화정', market: '자유시장', terminal: '버스터미널', 연화폭포: '연화폭포', 잠봉: '잠봉', 학봉: '학봉', 문곡역: '문곡역', 벽화마을: '벽화마을', tbridge: '타워브릿지' }; for (const k in N) s.append(el('i', g.stamps.has(k) ? 'got' : '', N[k])); B.append(s); B.append(el('h3', '', `광부의 안전등 ${g.lampGot.size} / 20`)); const l = el('div', 'lamps'); for (let i = 0; i < 20; i++) l.append(el('i', g.lampGot.has(i) ? 'got' : '')); B.append(l); B.append(el('p', 'note', '봉우리와 정자, 등산로, 골목 끝을 찾아보세요. 가까이 가면 불빛이 보입니다.')); B.append(el('h3', '', '조작'));
    if(document.body.dataset.touch) B.append(el('p','note','왼쪽 스틱을 밀어 이동하고 끝까지 밀면 달립니다. 달리면서 점프하거나, 장애물 앞에서 넘기·오르기를 누르세요. 빈 화면을 끌어 둘러보세요. 운전할 때는 스틱으로 방향을 잡고 가속과 제동을 누릅니다. 지도에서는 두 손가락으로 확대하거나 축소할 수 있습니다.'));
    const T = [['WASD', '이동 · 운전'], ['마우스', '시점 (고정이 안 되면 누른 채 끌기)'], ['Shift', '달리기 · 가속'], ['Space', '점프 · 낮은 담 넘기 · 턱 오르기 (운전 시 주차 브레이크)'], ['Shift + 이동 + Space', '달리며 멀리 뛰기'], ['E', '말 걸기 · 들어가기 · 버스 노선 보기'], ['F', '차 타고 내리기 · 승차 대기 취소 · 하차 요청'], ['V', '시점 거리'], ['H', '경적 · 손 흔들기'], ['R', '라디오'], ['L', '전조등 · 안전등'], ['B','안전등 좁게 · 넓게'], ['N','렌즈 닦기'], ['사진 B','초점 변경 · B + 휠로 거리 조절'], ['G', '택시 영업'], ['J', '이야기와 경주'], ['Q', '눈뭉치 던지기 (겨울)'], ['T', '시간 · 날씨'], ['K', '빠른 저장'], ['X', '끼었을 때 길가로'], ['M', '지도'], ['P', '사진 모드'], ['U', '화면 표시 끄기'], ['Esc', '메뉴']]; const t = el('dl', 'keys'); for (const [a, b] of T) { const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); t.append(d); } B.append(t); B.append(el('p', 'note', '게임패드: 왼쪽 스틱 이동, 오른쪽 스틱 시점, RT·LT 가속과 제동, A 점프·사이드브레이크, X 말 걸기, Y 차 타기, 시작 단추 메뉴')); }
  chips(B, t, o, cur, fn) { B.append(el('h3', '', t)); const w = el('div', 'chips'); w.setAttribute('role', 'group'); w.setAttribute('aria-label', t); for (const k in o) { const b = el('button', 'chip', o[k]); b.setAttribute('aria-pressed', k === cur); b.addEventListener('click', () => { for (const c of w.children) c.setAttribute('aria-pressed', c === b); fn(k); }); w.append(b); } B.append(w); }
  range(B, t, min, max, step, v, fn, fmt) { const l = el('label', 'range'), s = el('span', '', t), o = el('output', '', fmt(v)), i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = v; i.id = 'r-' + t; i.addEventListener('input', () => { o.textContent = fmt(+i.value); fn(+i.value); }); l.append(s, o, i); B.append(l); }
  time(B) { const s = this.g.sky; this.h(B, '시간과 날씨'); this.range(B, '시각', 0, 23.9, .1, s.hour, v => { s.hour = v; s.force = 1; }, v => this.clock(v)); this.chips(B, '계절', SEASON, s.season, k => { s.setSeason(k); if (k !== 'winter' && s.weather === 'snow') s.setWeather('clear'); s.force = 2; this.show('time'); }); this.chips(B, '날씨', WEATHER, s.weather, k => { if (k === 'snow') s.setSeason('winter'); if (k === 'rain' && s.season === 'winter') s.setSeason('spring'); s.setWeather(k); s.force = 2; if (k === 'snow' || k === 'rain') this.show('time'); }); this.chips(B, '시간 흐름', { 0: '멈춤', 1: '하루 24분', 2: '하루 6분' }, s.speed === 0 ? '0' : s.speed > .05 ? '2' : '1', k => s.speed = [0, 1 / 60, 1 / 15][k]); 
    this.h(B,'계절 축제');
    for (const entry of events[s.season]) this.row(B,entry[0],entry[1],'바로 가기',()=>{
      const g=this.g, reason=g.noTravel();
      if (reason) return this.say(reason);
      if (g.mode!=='foot'||g.car) return g.travel(entry[2],entry[3],entry[4]);
      this.close();
      this.fade(()=>g.fest.arrive(entry));
    });
  }
  settings(B) { const g = this.g; this.h(B, '설정'); 
    if(g.pl.b.rag) B.append(el('p','note','일어선 뒤 캐릭터를 바꿀 수 있습니다.'));
    else this.chips(B,'캐릭터',{m:'남성',f:'여성'},g.pl.avatar,id=>{
      if(g.changeAvatar(id)) g.save();
    });
    if(g.R.backendMode){
      const status=el('p','note',g.R.backendStatus);
      status.id='renderer-state';status.setAttribute('role','status');
      let next=g.R.backendMode;
      const apply=el('button','chip','저장 후 다시 시작');
      apply.hidden=true;
      this.chips(B,'3D 렌더러',preferences,next,mode=>{
        next=mode;apply.hidden=next===g.R.backendMode;
      });
      apply.onclick=()=>{if(g.mode!=='title')g.save();changeRenderer(next);};
      B.append(status,el('p','note','WebGPU는 지원 화면에서 HDR을 사용할 수 있습니다. 실내와 식생 등 일부 표현이 다릅니다. 성능은 같은 화질에서 비교해 보세요.'),apply);
    }
    const display=g.R.display;
    if(display) {
      this.chips(B,'HDR 출력',hdrModes,display.mode,k=>display.select(k));
      const state=el('p','note',display.status);
      state.id='hdr-state';
      state.setAttribute('role','status');
      B.append(state,el('p','note','자동은 밝은 빛을 최대 4배, 은은하게는 최대 2배까지 표현합니다. 사진은 SDR로 저장됩니다.'));
    }
    this.chips(B,'렌즈 빗방울',{on:'켜기',off:'끄기'},g.set.glass===false?'off':'on',k=>g.set.glass=k==='on');
    if(g.mode==='foot') this.chips(B,'안전등',{off:'끄기',wide:'넓게',spot:'좁게'},!g.torch?'off':g.spot?'spot':'wide',k=>{g.torch=k!=='off';g.spot=k==='spot';});
    this.chips(B,'성능 표시',{off:'끄기',on:'켜기'},g.stats.active?'on':'off',k=>g.stats.show(k==='on'));
    this.chips(B,'그래픽',Object.fromEntries(Object.entries(PRESETS).map(([k,v])=>[k,v.name])),g.qk,k=>g.setQ(k)); B.append(el('p', 'note', '모바일은 초당 30프레임을 목표로 해상도를 조절합니다. 나무와 간판 품질은 다시 열 때 적용됩니다.')); this.range(B, '시점 속도', .3, 2.5, .1, g.set.sens, v => g.set.sens = v, v => v.toFixed(1) + '배'); this.chips(B, '위아래 시점', { 0: '기본', 1: '반대로' }, g.set.inv ? '1' : '0', k => g.set.inv = k === '1'); this.range(B, '소리', 0, 1, .05, g.au.vol, v => g.au.setVol(v), v => Math.round(v * 100) + '%'); this.range(B, '라디오 소리', 0, 1, .05, g.au.mus, v => g.au.mus = v, v => Math.round(v * 100) + '%'); B.append(el('h3', '', '자료')); const p = el('p', 'note'); p.append('도로, 하천, 철도, 시설 위치는 '); const a = el('a', '', 'OpenStreetMap 기여자'); a.href = 'https://www.openstreetmap.org/copyright'; a.target = '_blank'; a.rel = 'noopener'; p.append(a, '의 지도(ODbL)에서, 땅의 높낮이는 공개 고도 타일(Terrain Tiles, SRTM 등)에서 가져왔습니다. 건물 약 6,080채의 윤곽과 층수, 높이, 구조, 용도, 지은 해는 국토교통부 GIS건물통합정보(2026년 12월)를 따랐습니다. 이 자료에 없는 약 300채는 '); const lk = (u, t) => { const e = el('a', '', t); e.href = u; e.target = '_blank'; e.rel = 'noopener'; return e; }; p.append(lk('https://overturemaps.org', 'Overture Maps Foundation'), ' 건물 자료(ODbL)로 채웠고, 지붕색과 숲의 종류는 ', lk('https://s2maps.eu', 'Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)'), ' 위성 영상에서 읽었습니다(', lk('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'), ', 수정함). 가게 이름과 업종은 소상공인시장진흥공단 상가(상권)정보(2026년 9월)의 약 1,790곳을 건물에 맞춰 달았습니다. 층 정보가 없는 가게는 업종으로 층을 짐작했고, 간판 색과 글씨, 가게 안, 외벽 마감, 지붕 모양, 등록되지 않은 건물의 층수, 사람과 이야기는 지어낸 것입니다. 사람 모형은 ', lk('http://www.makehumancommunity.org', 'MakeHuman'), ' 기본 자료(CC0), 표면 사진은 ambientCG와 Poly Haven(CC0), 차와 역·시청·문화예술회관·문곡역·황지연못 다리 모형은 공개된 사진을 보고 직접 만든 것입니다. 차는 국산차 급별 치수에 맞춘 창작 디자인입니다. 물리 계산은 ', lk('https://rapier.rs', 'Rapier'), '(Apache-2.0)를 씁니다.'); B.append(p); }
  /** saving: quick place, five places with a picture of the moment, and a backup that leaves the browser */
  saves(B) { const g = this.g, title = g.mode === 'title', a = g.slots(), ago = t => { const m = Math.round((Date.now() - t) / 60000), d = new Date(t); return m < 1 ? '방금' : m < 60 ? m + '분 전' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, again = () => this.show('save'); this.h(B, title ? '불러오기' : '저장', title ? '이어서 할 저장을 고르세요' : '지금 있는 곳, 타고 있는 차, 돈과 도장, 계절과 날씨까지 그대로 저장합니다');
    const line = d => `${SEASON[d.se] || ''} ${WEATHER[d.w] || ''} ${this.clock(d.h ?? 12)} · ${won(d.m)}원 · 도장 ${d.s.length} · 안전등 ${d.l.length}${d.car ? ' · 차량 탑승 중' : ''}`, sure = (b, t, fn) => { const o = b.textContent; b.addEventListener('click', () => { if (b.dataset.sure) return fn(); b.dataset.sure = 1; b.textContent = t; setTimeout(() => { delete b.dataset.sure; b.textContent = o; }, 3000); }); };
    if (g.saved && g.valid(g.saved)) { const r = el('div', 'slot auto'), t = el('div'); t.append(el('b', '', '자동 저장'), el('span', '', `${g.saved.where || '태백'} · ${line(g.saved)}`), el('span', '', `${g.saved.at ? ago(g.saved.at) + ' 저장 · ' : ''}12초마다, 창을 닫을 때도 저장합니다`)); r.append(t); if (title) { const k = el('button', 'btn', '이어서 하기'); k.addEventListener('click', () => g.loadData(g.saved)); r.append(k); } B.append(r); }
    for (let i = 0; i < 6; i++) { const s = a[i], ok = s && g.valid(s.d); if (title && !ok) continue; const r = el('div', 'slot'), pic = el('div', 'pic'), t = el('div'), k = el('div', 'acts2'); if (ok && /^data:image\/jpeg;base64,/.test(s.img || '')) { const m = el('img'); m.src = s.img; m.alt = ''; pic.append(m); } t.append(el('b', '', `${i ? '저장 ' + i : '빠른 저장'}${ok ? ' · ' + (s.d.where || '태백') : ''}`)); if (ok) t.append(el('span', '', line(s.d)), el('span', '', ago(s.d.at) + ' 저장')); else t.append(el('span', '', i ? '비어 있습니다' : 'K 키로 바로 저장합니다')); if (!title) { const b = el('button', 'btn', '저장'), go = () => { const fine = g.saveSlot(i); this.saves2(fine); again(); }; ok ? sure(b, '덮어쓸까요?', go) : b.addEventListener('click', go); k.append(b); } if (ok) { const b = el('button', 'btn', '불러오기'); title ? b.addEventListener('click', () => g.loadData(s.d)) : sure(b, '불러올까요?', () => g.loadData(s.d)); const x = el('button', 'btn alt', '지우기'); sure(x, '지울까요?', () => { g.dropSlot(i); again(); }); k.append(b, x); } r.append(pic, t, k); B.append(r); }
    B.append(el('h3', '', '백업과 옮기기')); B.append(el('p', 'note', '브라우저 기록을 지우면 저장도 함께 사라집니다. 파일이나 저장 코드로 보관하면 다른 기기에서도 이어서 할 수 있습니다.')); const w = el('div', 'chips'), inp = el('input'); inp.type = 'file'; inp.accept = '.json,.txt,application/json'; inp.hidden = true; const ta = el('textarea', 'code'); ta.rows = 3; ta.spellcheck = false; ta.setAttribute('aria-label', '저장 코드'); ta.placeholder = '저장 코드를 여기에 붙여 넣으세요'; const cur = () => title ? g.saved : g.snap(), use = d => { if (!d) { this.say('저장 자료를 읽지 못했습니다. 코드가 끝까지 들어갔는지 확인해 주세요.'); g.au.bad(); return; } g.loadData(d); };
    if (!title || g.saved) { const b1 = el('button', 'chip', '파일로 내보내기'); b1.addEventListener('click', () => { const u = URL.createObjectURL(new Blob([JSON.stringify(cur())], { type: 'application/json' })), l = el('a'); l.href = u; l.download = `taebaek-save-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); ta.value = g.code(cur()); this.say('파일로 내보냈습니다. 받아지지 않으면 아래 저장 코드를 복사해 두세요.'); }); const b2 = el('button', 'chip', '저장 코드 복사'); b2.addEventListener('click', async () => { ta.value = g.code(cur()); ta.focus(); ta.select(); let ok = false; try { await navigator.clipboard.writeText(ta.value); ok = true; } catch { try { ok = document.execCommand('copy'); } catch { } } this.say(ok ? '저장 코드를 복사했습니다.' : '코드를 골라 두었습니다. 복사해 보관하세요.'); }); w.append(b1, b2); }
    const b3 = el('button', 'chip', '파일에서 가져오기'); b3.addEventListener('click', () => inp.click()); inp.addEventListener('change', async () => { const f = inp.files[0]; if (f && f.size < 2e5) use(g.uncode(await f.text())); inp.value = ''; }); const b4 = el('button', 'chip', '코드로 불러오기'); b4.addEventListener('click', () => use(g.uncode(ta.value))); w.append(b3, b4); B.append(w, ta, inp); }
  saves2(ok) { this.toast(ok ? '저장했습니다' : '이 창에서만 저장됩니다', ok ? '언제든 불러올 수 있습니다' : '저장 코드를 복사해 두면 안전합니다', !ok); }
  directory(spot, visit) {
    this.show('shop');
    const B = $('body');
    B.textContent = '';
    this.h(B, '층별 안내', '방문할 점포를 선택하세요.');
    for (const t of spot.tenants) {
      const floor = t.floor < 0 ? '지하 ' + Math.abs(t.floor) : t.floor;
      const hours=shopHours(t,this.g.sky.hour);
      this.row(B, t.name, floor + '층 · '+hours.label, hours.open?'방문':'영업시간', () => visit({ ...t, x: spot.x, z: spot.z }));
    }
  }
  closedShop(s,hours) {
    this.show('shop');
    const B=$('body'), g=this.g;
    B.textContent='';
    this.h(B,s.name,'영업 종료 · 게임 내 영업시간 '+hours.label);
    const busy=!!g.noTravel() || g.mode!=='foot' || !!g.story.lock;
    this.row(B,hours.next+' 개점',busy?'자유롭게 걸어 다닐 때 기다릴 수 있습니다.':'게임 시간을 개점 시각으로 옮깁니다.','기다리기',()=>{
      if (g.noTravel() || g.mode!=='foot' || g.story.lock) return;
      if (hours.tomorrow) g.sky.day++;
      g.sky.hour=hours.start;
      g.sky.force=2;
      g.crowd.ar=g.crowd.pl=null;
      g.save();
      g.visitShop(s);
    },busy);
  }
  shop(s, items) { this.show('shop'); const B = $('body'), g = this.g; B.textContent = ''; this.h(B, s.name, `${shopHours(s,g.sky.hour).label} · 가진 돈 ${won(g.money)}원 · 체력 ${Math.round(g.hp)}`); for (const it of items) this.row(B, it[0], it[3] + (it[2] ? ` · 체력 +${it[2]}` : ''), it[1] ? won(it[1]) + '원' : '확인', () => { if (g.buy(it, s) && this.open === 'shop') this.shop(s, items); }, it[1] > g.money); if (s.type === 'shop' && !['bank', 'heal', 'stay', 'bath', 'play'].includes(s.kind)) { B.append(el('h3', '', '일거리')); this.row(B, s.kind === 'food' ? '배달 한 건' : '심부름 한 건', '시간 안에 도착하면 웃돈이 붙습니다', '배달 시작', () => { this.close(); g.deliver(s); }); } }
  bus(B, s) {
    const g=this.g;
    this.h(B,s.name,'모의 순환 노선 · 승차 시 1,500원 · 도착하면 자동 승차 · F로 대기 취소 또는 다음 정류장 하차 요청');
    for (const {line,part,eta} of g.transit.arrivals(s)) {
      this.h(B,line.number+'번 '+line.name,(eta?'약 '+eta+'초 후 도착':'정차 중')+' · 배차 약 '+Math.round(line.interval)+'초');
      let time=0;
      for(let i=0;i<line.legs.length-1;i++){
        const leg=line.legs[(line.legs.indexOf(part)+i)%line.legs.length];
        time+=leg.duration;
        this.row(B,leg.to.name,(i+1)+'정거장 · 약 '+Math.ceil(time/60)+'분','승차 대기',()=>g.transit.wait(g,s,line,leg.to));
      }
    }
  }
  clock(h) { const H = Math.floor(h), m = Math.floor((h - H) * 60); return `${H < 12 ? '오전' : '오후'} ${H % 12 || 12}:${String(m).padStart(2, '0')}`; }
  say(t, who) { if (this.open) { const n = $('note'); n.textContent = t; n.hidden = false; clearTimeout(this.nt); this.nt = setTimeout(() => n.hidden = true, 3600); } const s = $('say'); s.textContent = ''; if (who) s.append(el('b', '', who)); s.append(el('span', '', t)); s.dataset.on = 1; clearTimeout(this.st); this.st = setTimeout(() => s.dataset.on = 0, 2600 + t.length * 75); }
  toast(a, b, bad) { const t = el('div', 'toast' + (bad ? ' bad' : '')); t.append(el('b', '', a), el('span', '', b)); $('toasts').append(t); setTimeout(() => t.dataset.off = 1, 3400); setTimeout(() => t.remove(), 3900); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); }
  goal(t) { $('goal').textContent = t; }
  zone(a, b, small) { const z = $('zone'); z.className = small ? 'small' : ''; z.textContent = ''; z.append(el('b', '', a), el('span', '', b)); z.dataset.on = 1; clearTimeout(this.zt); this.zt = setTimeout(() => z.dataset.on = 0, small ? 2000 : 4200); }
  radio(n) { const r = $('radio'); r.textContent = n; r.dataset.on = 1; clearTimeout(this.rt); this.rt = setTimeout(() => r.dataset.on = 0, 2600); }
  hud(on) { $('hud').dataset.off = on ? 0 : 1; }
  fade(fn) { const f = this.g.R.final.uniforms.uFade, t0 = performance.now(); this.fading = 1; const a = () => { const t = (performance.now() - t0) / 420; f.value = Math.min(1, t); if (t < 1) requestAnimationFrame(a); else { fn(); const t1 = performance.now() + 250, b = () => { const q = clamp((performance.now() - t1) / 600); f.value = 1 - q; if (q < 1) requestAnimationFrame(b); else this.fading = 0; }; b(); } }; a(); }
  tick(dt) { // cheap per-frame HUD work; text only when it changes
    const g = this.g; if (g.mode === 'title') return; g.syncTouch?.(); const f = g.focus(), c = g.car; this.mt = (this.mt || 0) - dt; if (this.mt <= 0) { this.mt = g.qk==='mobile' ? 1/12 : 1/30; g.map.mini($('mini'), { x: f.x, z: f.z, yaw: g.cy, head: c ? c.yaw : g.pl.yaw, fast: c && Math.abs(c.fw) > 14, marks: [...g.cop.map(v => ({ x: v.x, z: v.z, c: Math.floor(g.t * 4) % 2 ? '#1d3f91' : '#c0261c', t: '', r: 6 })), ...(g.job ? [{ x: g.job.x, z: g.job.z, c: '#d06a22', t: '!' }] : []), ...g.train.cars.filter(o => o.visible).slice(0, 1).map(o => ({ x: o.position.x, z: o.position.z, c: '#27508a', t: '열', r: 8 })), ...g.story.marks()] }); }
    const S = (i, t) => { const e = $(i); if (e._t !== t) { e._t = t; e.textContent = t; } }; const pin=g.map.way, route=$('bearing');
    route.hidden=!pin;
    const hint=$('maneuver');
    if(!pin) {
      hint.hidden=true;
      this.routeData=this.path=this.dest=null;
    } else {
      const path=g.map.route;
      this.navTime=(this.navTime||0)-dt;
      if(this.path!==path || this.dest!==pin || this.navTime<=0) {
        if(this.path!==path) this.routeData=prepareRoute(path);
        this.path=path;
        this.dest=pin;
        this.navTime=.10;
        this.nav=directions(this.routeData,f,pin,Math.abs(c?.fw||f.sp||0),!!c);
        S('waypoint',pin.label||'목적지');
        const metres=Math.round(this.nav.distance);
        S('distance',metres>=1000?(metres/1000).toFixed(2)+' km':metres+' m');
        hint.hidden=!this.nav.hint;
        S('maneuver',this.nav.hint);
      }
      const deg=Math.round((g.cy-this.nav.angle)*180/Math.PI);
      if(this.bearing!==deg) {
        this.bearing=deg;
        $('needle').style.transform='rotate('+deg+'deg)';
      }
    }
    S('street', g.street || ''); S('area', (g.area || '') + ' · 해발 ' + Math.round(f.y + W.Y0) + 'm'); S('money', won(g.money) + '원'); S('clock', this.clock(g.sky.hour)); const base = { spring: 11, summer: 23, autumn: 9, winter: -6 }[g.sky.season], temp = Math.round(base + Math.sin((g.sky.hour - 9) / 24 * 6.283) * 5 - (f.y - 60) / 160 - g.sky.w.rain * 3); S('wx', `${WEATHER[g.sky.weather]} ${temp}°`); $('hp').style.width = g.hp + '%'; $('st').style.width = (c ? c.fuel : g.pl.stam) * 100 + '%'; S('stl', c ? '연료' : '기력'); const w = Math.ceil(g.heat - .01); if (this.hw !== w) { this.hw = w; const h = $('heat'); h.hidden = w <= 0; h.textContent = ''; for (let i = 0; i < 5; i++) h.append(el('i', i < w ? 'on' : '')); h.setAttribute('aria-label', '수배 ' + w + '단계'); }
    const dash=$('spd');
    dash.hidden=!c;
    if(c) {
      const speed=Math.abs(c.fw||0)*3.6;
      const fuel=Math.round(100*clamp(c.fuel??1)), health=Math.round(clamp(c.hp??100,0,100));
      S('kmh',String(Math.round(speed)));
      S('gear',speed<1?'정차':c.fw<0?'R':'D');
      S('tank',fuel+'%');
      S('condition',health+'%');
      $('tank').classList.toggle('alert',fuel<=15);
      $('condition').classList.toggle('alert',health<=25);
      const value=Math.round(clamp(speed/180)*100);
      if(this.gauge!==value){
        this.gauge=value;
        dash.style.setProperty('--speed',value+'%');
      }
    }
    const J = g.job, sT = g.story.timer, sR = g.story.raceHud; $('job').hidden = !(sT || sR) && (!J || (J.time === undefined && J.t !== 'race')); if (sR) S('job', `${sR.pos}위 · ${sR.T.toFixed(1)}초`); else if (sT) S('job', `남은 시간 ${Math.floor(Math.max(0, sT.t) / 60)}:${String(Math.floor(Math.max(0, sT.t) % 60)).padStart(2, '0')}`); else if (J) S('job', J.t === 'race' ? `${J.T.toFixed(1)}초 · ${J.i} / ${J.cp.length}` : J.time !== undefined ? `남은 시간 ${Math.max(0, J.time).toFixed(0)}초` : ''); this.pt = (this.pt || 0) - dt; if (this.pt < 0) { this.pt = .12; const p = this.open || this.fading || g.story.dlg || g.cine || g.pl.action ? null :
      g.mode==='foot' && !g.free && !g.story.lock && !g.story.slow && g.pl.actionHint ?
        [g.gp?'A':'Space',g.pl.actionHint==='vault'?'장애물 넘기':'턱에 올라가기'] : g.prompt();
      const e = $('prompt'), k = p ? p[0] + p[1] : ''; if (this.pk2 !== k) { this.pk2 = k; e.hidden = !p; if (p) { e.textContent = ''; e.append(el('kbd', '', document.body.dataset.touch ? (p[0] === 'F' ? '차' : p[0]==='Space' ? (g.pl.actionHint==='vault'?'넘기':'오르기') : '행동') : p[0]), el('span', '', p[1])); } } } // speech over heads
    const sp = $('bubbles'); let n = 0; for (const p of g.crowd.p) { if (!(p.sayT > 0) || !p.say) continue; const v = g.tmp.set(p.x, p.y + 2, p.z).project(g.cam); if (v.z > 1 || Math.abs(v.x) > 1) continue; let b = sp.children[n]; if (!b) sp.append(b = el('div')); b.textContent = p.say; b.style.transform = `translate(-50%,-100%) translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px)`; b.hidden = false; if (++n > 4) break; } for (let i = n; i < sp.children.length; i++) sp.children[i].hidden = true; }
}
