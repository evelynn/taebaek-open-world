import { setupRenderer, fallback } from './backend.js';
import { portraits } from './traveller.js';
import { diagnostics } from './diagnostics.js';
// main.js — boot order, input wiring, the frame loop
import { THREE, G, V3, SHADE, makeNoise, clamp, lerp, canvasTex } from './core.js';
import { loadWorld, W, heightAt, roadD } from './world.js';
import { Sky } from './sky.js';
import { Terrain } from './terrain.js';
import { Buildings } from './buildings.js';
import { Roads, Rivers, Rail } from './infra.js';
import { Trees } from './trees.js';
import { Clutter } from './clutter.js';
import { bakeDetail, bakeSky, loadPhotos } from './detail.js';
import { GI } from './gi.js';
import { Mirror } from './mirror.js';
import { initPhys, PH, dropCar } from './phys.js';
import { Festival } from './festival.js';
import {events} from './seasonScenes.js';
import {highland} from './highland.js';
import { Korea } from './korea.js';
import { Overpass } from './overpass.js';
import { Edges } from './edges.js';
import { Trim } from './trim.js';
import { Schools } from './schools.js';
import { TownLights } from './lights.js';
import { Landmarks } from './landmarks.js';
import { Fleet, Traffic, Train, makeVehicle, drive } from './vehicles.js';
import { Crowd, Player, Figure, dressAll, loadPeople } from './people.js';
import { FOLK } from './rooms.js';
import { Render, PRESETS } from './render.js';
import { Mem, sunMap } from './mem.js';
import { first, rest } from './later.js';
import { watchContext } from './lost.js';
import { eye } from './town.js';
import { Air } from './air.js';
import { MapUI } from './map.js';
import { Audio_ } from './audio.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { isTouch, touchControls, phonePacer } from './mobile.js';

function checkpoint() {
  if (self.bootFailed) throw new Error('Startup stopped');
  self.bootProgress();
}
const V2 = new THREE.Vector2(), $ = i => document.getElementById(i), T0 = performance.now();
let progress=0;
const bar = (v, t) => { if (self.bootFailed) return; self.bootProgress(); progress=v=Math.max(progress,v); $('bar').parentNode.setAttribute('aria-valuenow',Math.round(100*v)); $('bar').style.width = v * 100 + '%'; $('percent').value = Math.round(v * 100) + '%'; if (t) $('lt').textContent = t; };
// A task boundary lets the browser paint and handle touch without waiting
// for a full animation interval on every batch.
const yieldBuild = async () => {
  if (typeof globalThis.scheduler?.yield === 'function') await globalThis.scheduler.yield();
  else await new Promise(resolve=>setTimeout(resolve,0));
  checkpoint();
};
const breathe = async () => { await new Promise(r => setTimeout(r, 16)); checkpoint(); };
const T_ = (n, f) => { const a = performance.now(), r = f(); performance.measure(n, { start: a, end: performance.now() }); return r; };
// Keep deterministic construction order, yielding only when a slice has used its budget.
async function buildInSlices(name, steps) {
  let start=performance.now();
  for(const _ of steps) {
    if(performance.now()-start<12) continue;
    performance.measure(name,{start,end:performance.now()});
    await yieldBuild();
    start=performance.now();
  }
  performance.measure(name,{start,end:performance.now()});
}
async function boot() {
  let qk = '', auto = 0; try { qk = localStorage.getItem('taebaek-q') || ''; } catch { } if (self.safeStart) qk = 'mobile'; if (!Object.prototype.hasOwnProperty.call(PRESETS,qk)) qk = isTouch() ? 'mobile' : (auto = 1, 'mid'); if (self.__TEST) qk = self.__Q || 'high'; let q = { ...PRESETS[qk] };
  checkpoint();
  portraits();
  await breathe();
  const canvas = $('c');
  let game;
  watchContext(canvas, () => game);
  const backend={q};
  await setupRenderer(backend);
  const R=new Render(canvas,q,backend),scene=R.scene;
  let r=R.r;
  if (!R.gpu && !r.capabilities.isWebGL2) throw new Error('webgl2');
  W.lowq = !!q.pixels;
  bar(.02, '지도를 펼치는 중'); const fonts = Promise.race([Promise.all(['64px "Black Han Sans"', '64px "Do Hyeon"', '64px "Jua"', '900 64px "Noto Sans KR"', '700 64px "Noto Sans KR"'].map(f => document.fonts.load(f, '태백역황지연못').catch(() => { }))), new Promise(r => setTimeout(r, 4500))]);
  const physP = initPhys().catch(e => console.warn('physics engine', e)); const photoP = !R.gpu && q.det > 600 ? loadPhotos() : Promise.resolve({}); await Promise.all([loadWorld(v => bar(.02 + v * .18, v>=.4 ? '도로와 지형을 맞추는 중' : '지도를 펼치는 중'), yieldBuild), loadPeople()]); const photos = await photoP; bar(.21, '산줄기를 세우는 중'); await breathe(); G.uNoise.value = T_('makeNoise', () => makeNoise(512));
  const sky = T_('newSkyscener', () => new Sky(scene, r, q)); if(!R.gpu)sunMap(sky.sun, q.sh, r); sky.shR = q.shR; sky.pen = q.pen; let sv; try { sv = JSON.parse(localStorage.getItem('taebaek-v1')); } catch { } if (!Game.valid(sv)) sv = null; sky.setSeason(sv?.se || 'autumn'); sky.setWeather('clear');
  if(!R.gpu)T_('bakeDetailrqde', () => bakeDetail(r, q.det, photos)); await yieldBuild(); const ter = T_('newTerrainscen', () => new Terrain(scene, r, q)); bar(.27, '집을 짓는 중'); await fonts; await breathe(); const B = T_('newBuildingssc', () => new Buildings(scene, q, true));
  await B.populate(v=>{ bar(.27+v*.09,'집을 짓는 중'); return yieldBuild(); });
  bar(.37, '철길을 놓는 중'); await breathe(); const sp = W.poi.find(p => p[0] === 'station'); W.stationAt = (x, z, r = 108) => Math.hypot(x - sp[2], z - sp[3]) < r; const rail = new Rail(scene); const lmk = T_('newLandmarkssc', () => (W.lowq = q.trees < .5, W.pondQuality=q.mir, new Landmarks(scene, B, rail))); bar(.38,'태백의 명소를 세우는 중');
  await buildInSlices('landmarks',lmk.build());
  bar(.44,'건물 외벽과 간판을 붙이는 중');
  await buildInSlices('facades',B.finish());
   G.uFx.value = q.ao || q.bloom ? 1 : 0; bar(.49, '길을 닦는 중'); await breathe(); const roads = new Roads(scene);
  await buildInSlices('roads',roads.build());
  const ovp = T_('newOverpass', () => new Overpass(scene));
  await yieldBuild();
  if(!R.gpu)T_('bakeSkyrqsky', () => bakeSky(r, q.sky));
  await yieldBuild();
  const rivers = T_('newRiversscene', () => new Rivers(scene));
  await yieldBuild();
  bar(.53,'거리와 정원을 꾸미는 중');
  const clutter = W.clutter = new Clutter();
  await buildInSlices('clutter',clutter.build(scene));
  const edges = W.edges = T_('newEdges', () => new Edges(scene));
  await yieldBuild();
  const trim = T_('newTrimscene', () => new Trim(scene));
  await yieldBuild();
  const sch = W.schools = T_('newSchools', () => new Schools(scene));
  await yieldBuild();
  const kor = T_('newKorea', () => new Korea(scene, roads)), _nm = ovp.names?.forEach(([n, x, y, z, a]) => lmk.board(canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#4a3a22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#a98c55'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#d9bd80'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 62px "Noto Serif KR","Noto Sans KR",serif'; c.fillText(n, w / 2, h / 2 + 4); }), x, y, z, .56, .28, a));
  await yieldBuild();
  const town = T_('newTownLightss', () => new TownLights(scene, [...roads.lamps, ...lmk.arcL, ...W.lotL || []])); lmk.rocks(rivers.rocks, rivers.rocksS); rivers.rocks.finish(); rivers.rocksS.finish(); bar(.62, '나무를 심는 중'); await breathe(); const trees = T_('newTreesscener', () => new Trees(scene, r, q)); bar(.67, '사람들을 부르는 중'); await breathe();
  const fleet = new Fleet(scene);
  await yieldBuild();
  const traffic = new Traffic(roads, q.cars), train = new Train(scene, rail); train.setStops(lmk.stops); train.track = lmk.plat > 0 ? 2.1 : -2.1; train.track *= 1; train.d = lmk.stops[0] - 420; const crowd = new Crowd(scene, q.peds), pl = new Player(scene,sv?.avatar), map = new MapUI(), au = new Audio_();
  const g = new Game({ saved: sv, town, kor, scene, cam: R.cam, R, sky, traffic, fleet, train, rail, crowd, pl, map, au, lmk, roads, q, qk }); g.sedan = v => { const i = traffic.cars.indexOf(v); const k = makeVehicle('sedan', v.x, v.z, v.yaw, { skin: 2 }); Object.assign(k, { R: v.R, dir: v.dir, d: v.d, lane: v.lane, want: v.want, sp: v.sp, next: null }); traffic.cars[i] = k; return k; }; g.setQ = (k, px) => { g.qk = k; try { localStorage.setItem('taebaek-q', k); } catch { } q = g.q = { ...PRESETS[k] }; if (px) q.px = px; R.setQuality(q); sky.setBudget(q); W.lowq=!!q.pixels; g.gi?.quality(q); lmk.pondQuality(q.mir); g.mir && g.mir.set(q); if(!R.gpu)sunMap(sky.sun, q.sh, r); sky.shR = q.shR; sky.pen = q.pen; traffic.n = q.cars; crowd.n = q.peds; }; g.stats = diagnostics(r, T0); const ui = new UI(g); const fest = T_('newFestival', () => new Festival(scene, g)); g.fest = fest; touchControls(g);
  W.inView = (x, z) => { const c = R.cam, e = c.matrixWorld.elements, dx = x - c.position.x, dz = z - c.position.z, l = Math.hypot(dx, dz) || 1, fl = Math.hypot(e[8], e[10]) || 1; return (dx * -e[8] + dz * -e[10]) / l / fl > .52; };
  let locked = false, everLocked = false, told = false; const fine = matchMedia('(pointer:fine)').matches, drag1 = () => { if (told || everLocked || !fine) return; told = true; setTimeout(() => ui.say('화면을 누른 채 끌면 시점이 돌아갑니다'), 1200); }; const lock = () => { if (!fine || !canvas.requestPointerLock) return drag1(); try { const p = canvas.requestPointerLock(); p && p.catch && p.catch(drag1); } catch { drag1(); } };
  document.addEventListener('pointerlockerror', drag1); document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === canvas; if (on) everLocked = true; else if (g.menuUnlock) g.menuUnlock=false; else if (locked && !ui.open && g.mode !== 'title' && !document.hidden && !g.story.opts) g.free ? g.photo() : ui.show('menu'); locked = on; }); g.relock = () => { if (everLocked) lock(); };
  game = g; document.addEventListener('visibilitychange', () => { if (au.c) document.hidden ? au.c.suspend() : au.c.resume(); });
  W.parkedNear = (x, z, r) => traffic.near(x, z, r); W.walkLeft = (s, i, t) => roads.walkLeft(s, i, t); W.carsNear = (x, z, r) => traffic.near(x, z, r).concat(traffic.cars.filter(c => Math.hypot(c.x - x, c.z - z) < r));
  await physP; checkpoint(); const dressed = dressAll(), rooms = async all => { await Promise.race([dressed, new Promise(r => setTimeout(r, 8000))]); if (self.bootFailed || !W.rooms) return; await Promise.race([Figure.ready(FOLK).catch(e => console.warn('figures', e)), new Promise(r => setTimeout(r, 8000))]); if (self.bootFailed) return; try { W.rooms.bake(r, Figure, all); } catch (e) { console.warn('rooms', e); } }; if (self.__TEST && !R.gpu) await rooms(true); /* in play the clothes go on loading and the shop interiors are baked once the title is up */ g.PH = PH; g.dropCar = dropCar;
  let mir,gi;
  const initGL=()=>{
    mir=g.mir=new Mirror(r,scene,sky,q);
    gi=g.gi=new GI(sky,q);
    if(self.__TEST)g.giReady=gi.prepare();
  };
  if(!R.gpu)initGL();
  else {
    // Only allocate legacy resources if an active GPU device is lost.
    // Reuse the same world, player and camera without a navigation or save.
    R.restoreGL=()=>{
      const prev=R.final.uniforms,cam=R.cam,mode=R.backendMode,status=R.backendStatus;
      const legacy=new Render(canvas,q);
      Object.assign(R,legacy,{scene,cam,backendMode:mode,backendStatus:status,gpu:null});
      R.final.uniforms.uEye.value=cam.position;
      for(const key in prev)if(R.final.uniforms[key])R.final.uniforms[key].value=prev[key].value;
      r=R.r;
      sky.r=r;sky.pmrem=new THREE.PMREMGenerator(r);sky.initTerrainShadow();sky.envDirty=true;sky.force=2;
      sunMap(sky.sun,q.sh,r);
      bakeDetail(r,q.det,photos);ter.restoreGL(r,q);bakeSky(r,q.sky);trees.late?.(r);
      initGL();gi.start();rooms(false).catch(e=>console.warn('rooms',e));
    };
    R.gpu.onFailure=error=>fallback(R,error);
    if(R.gpu.error)fallback(R,R.gpu.error);
  }
  let mem; const pack = () => { mem = g.mem = T_('newMem', () => new Mem(scene, r, !!R.gpu)); }; if (self.__TEST) pack();
  if (self.__TEST&&!R.gpu) W.upTex = t => { r.initTexture(t); r.getContext().finish(); }; // pictures taken in one go: do not let the uploads pile up
  { const d = ter.nt; if (d) d.onUpdate = () => { d.image.data = null; d.onUpdate = null; }; } // CPU copy no longer needed again
  const mirP = new V3(), air = new Air(scene, q); const fr = new THREE.Frustum(), M = new THREE.Matrix4(), foc = new V3(), dir = new V3(); let last = performance.now(), slow = 0, fps = 60;
  const world = (dt, f) => { const c = R.cam; c.updateMatrixWorld(); fr.setFromProjectionMatrix(M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); c.getWorldDirection(dir); foc.set(f.x, f.y, f.z); const hx = dir.x, hz = dir.z, l = Math.hypot(hx, hz) || 1; foc.x += hx / l * sky.shR * .55; foc.z += hz / l * sky.shR * .55; sky.update(dt, c, foc); R.snowfall=sky.w.snowfall; SHADE.look(sky.shL, sky.sun.target.position, sky.shR); air.update(dt, c, sky, R); mem.update(c, sky.force); if (!R.gpu && mir.n && !R.dry && !(self.__TEST && !sky.force) && (g.mode !== 'title' || self.__TEST && sky.force)) mir.update(self.__TEST ? c.position : mirP.set(f.x, f.y + (g.car ? 2.1 : 1.6), f.z), dt, self.__TEST ? [ter, trees] : [ter], [sky.dome, sky.precip, air.smoke, air.birds, pl.b.o], !!self.__TEST); ter.update(c, fr); for (const k in B.props) B.props[k].update(c, fr); gi?.update(c.position, dt); roads.update(dt, c, fr, G.uTime.value); rivers.update(c, fr); rail.update(dt, c, fr, G.uTime.value, W.trainNear); R.gpu || R.dry || self.__TEST && !sky.force || lmk.reflect(r, scene, sky, trees, c); trees.update(c, fr); clutter.update(c, fr); trim.update(c, fr); edges.update(c, fr); kor.update(c, fr, G.uTime.value); fest.update(dt, c); town.update(r.getDrawingBufferSize(V2).y / 720); lmk.update(G.uTime.value, c, fr); B.signs.update(c); const list = [...g.near || [], ...traffic.cars, ...g.movers, ...g.cop].filter(v=>g.view!==2 || v!==g.transit.rider?.run.vehicle); if (g.car) list.unshift(g.car); fleet.draw(g.car && g.view === 2 && g.car.T.kind < 3 ? list.filter(v => v !== g.car) : list, c, dt, traffic.parked); if(!R.gpu) R.farShadow(sky, foc); };
  const opening=highland(g,sky,R);
  const picker=$('avatar-choice');
  const choose=id=>{
    g.newAvatar=id==='f'?'f':'m';
    for(const btn of picker.querySelectorAll('button'))
      btn.setAttribute('aria-pressed',String(btn.dataset.avatar===g.newAvatar));
  };
  let preferred;
  try { preferred=localStorage.getItem('taebaek-avatar'); } catch {}
  choose(preferred || pl.avatar);
  picker.addEventListener('click',e=>{
    const btn=e.target.closest('button[data-avatar]');
    if(!btn) return;
    choose(btn.dataset.avatar);
    g.store('taebaek-avatar',g.newAvatar);
  });
  const pace=phonePacer();
  let entering=false;
  const frame = dt => { g.pads(dt); eye(R.cam); if (g.mode === 'title') { const focus=opening.camera(R.cam,dt);


    g.near = []; g.train.update(dt); if (!focus.remote) traffic.update(dt, { ...focus, inCar: true, cars: [] }, []); world(dt,focus); } else { if (!ui.open || g.mode === 'train') g.update(ui.open ? dt * .25 : dt); g.camera(dt); world(ui.open === 'time' || !ui.open ? dt : 0, g.focus()); ui.tick(dt); } const u = R.final.uniforms; u.uHurt.value = clamp(g.hurtT * .8 + (g.hp < 30 && g.mode !== 'title' ? (30 - g.hp) / 60 : 0)); u.uSpeed.value = g.mode==='car' || g.mode==='bus' ? clamp((Math.abs(g.car?.fw ?? g.transit.rider?.run.vehicle?.sp ?? 0)-6)/14) : 0; u.uWarm.value = clamp(1 - Math.abs(sky.lightDir.y - .16) * 3.2) * (1 - sky.night) * .8; R.glass=g.mode!=='title' && g.set.glass!==false; R.draw(dt, sky.exposure);
    if(g.free) document.getElementById('vf-wipe').hidden=R.lens.amount<.06;
    opening.afterDraw();
    if (document.body.dataset.entering) delete document.body.dataset.entering;
  };
  let bn = 0, bt = 0; const loop = now => { if (self.bootFailed) return; requestAnimationFrame(loop); if (document.hidden || self.GLLOST || (!R.gpu && r.getContext().isContextLost())) { last = now; return; } if(entering || R.gpu?.busy)return; if(!pace(now,q,(px,pixels)=>{
      q.px=px;
      q.pixels=pixels;
      R.setQuality(q);
    })) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now; fps = lerp(fps, 1 / Math.max(dt, .001), .05); if (auto && g.mode === 'title') { bn++; if (bn === 30) bt = now; if (bn === 120) { const ms = (now - bt) / 90; if (auto === 1 && ms < 18) { auto = 2; g.setQ('high'); bn = 0; } else { if (auto === 2 && ms > 19.5) g.setQ('mid'); auto = 0; } } }
    if (!q.pixels && g.t > 6 && !g.asked && fps < 42) { slow += dt; if (slow > 3.5 && !(g.qk === 'low' && q.px <= .75)) { g.asked = 1; const p0 = Math.min(devicePixelRatio || 1, q.px); if (p0 > .95) g.setQ(g.qk, Math.max(.85, p0 * .8)); else if (g.qk !== 'low') { const k = g.qk === 'high' ? 'mid' : 'low'; g.setQ(k, 1); ui.say(`화면이 느려서 그래픽을 ‘${PRESETS[k].name}’으로 낮췄습니다. 메뉴의 설정에서 되돌릴 수 있습니다.`); } else g.setQ('low', .75); setTimeout(() => { g.asked = 0; slow = 0; fps = 60; }, 4000); } } else slow = Math.max(0, slow - dt); frame(dt); g.stats.frame(now, q.name + (R.display?.active ? ' · HDR' : ' · SDR')); };
  let resizeTimer;
  addEventListener('resize',()=>{
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>{
      R.setQuality(q);
      if(ui.open==='map') ui.drawBig();
    },q.pixels?140:0);
  });
  addEventListener('keydown', e => {
    if (ui.open && e.code==='Escape') {
      e.preventDefault();
      if (!e.repeat) ui.close();
      return;
    }
    if (e.code === 'F3' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) g.stats.show(!g.stats.active);
      return;
    }
    if (e.repeat) { if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); return; } if (e.target.matches && e.target.matches('input,textarea')) { if (e.code === 'Escape') ui.close(); return; } if (g.mode === 'title') { if (e.code === 'Escape' && ui.open) ui.close(); return; } g.key(e.code, true, e); }); addEventListener('keyup', e => { g.keys[e.code] = false; }); addEventListener('blur', () => g.keys = {});
  for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { if (g.mode !== 'title' && !au.on) au.start(); }, true);
  let drag = null;
  const releaseDrag=()=>{ drag=null; };
  for(const name of ['blur','resize','pagehide']) addEventListener(name,releaseDrag);
  addEventListener('pointercancel',e=>{if(drag?.[2]===e.pointerId)releaseDrag();});
  document.addEventListener('visibilitychange',releaseDrag);
  canvas.addEventListener('pointerdown', e => { if (drag || ui.open || g.mode === 'title') return; if (g.story.tap()) return; if (g.free && locked) g.story.shutter(); if (e.pointerType === 'mouse' && !locked) lock(); drag = [e.clientX, e.clientY, e.pointerId, e.clientX, e.clientY]; }); addEventListener('pointermove', e => { if (document.pointerLockElement === canvas) g.mouse(e.movementX, e.movementY); else if (!ui.open && drag && e.pointerId === drag[2]) { const k = e.pointerType === 'touch' ? 2.4 : 1.6; g.mouse((e.clientX - drag[0]) * k, (e.clientY - drag[1]) * k); drag[0] = e.clientX; drag[1] = e.clientY; } }); addEventListener('pointerup', e => { if (drag && e.pointerId === drag[2]) { if (g.free && !locked && Math.hypot(e.clientX - drag[3], e.clientY - drag[4]) < 6) g.story.shutter(); drag = null; } }); addEventListener('wheel', e => { if (g.free) { if(g.keys.KeyB){g.focusWheel(e.deltaY);return;} R.cam.fov = clamp(R.cam.fov + e.deltaY * .02, 12, 95); g.fov = R.cam.fov; R.cam.updateProjectionMatrix(); } else if (!ui.open && g.mode !== 'title' && Math.abs(e.deltaY) > 30) g.view = clamp(g.view + (e.deltaY > 0 ? (g.view === 2 ? -2 : g.view === 0 ? 1 : 0) : (g.view === 1 ? -1 : g.view === 0 ? 2 : 0)), 0, 2); }, { passive: true });
  const go = resume => {
    if (g.mode !== 'title') return;
    au.start();
    opening.begin(resume);
    if (!resume) g.changeAvatar(g.newAvatar);
    g.begin(resume);
    canvas.focus();
    lock();
    // Let the browser paint the HUD and acknowledge the click before the
    // first street frame, which may compile additional shaders on WebGL.
    document.body.dataset.entering = '1';
    entering = true;
    requestAnimationFrame(() => { entering = false; });
  };
  $('b-new').addEventListener('click', () => go(false)); g.resume = d => { ui.close(1); g.saved = d; go(true); }; $('b-load').addEventListener('click', () => ui.show('save')); if (g.saved || g.slots().some(s => g.valid(s?.d))) $('b-load').hidden = false; addEventListener('pagehide', () => g.save()); document.addEventListener('visibilitychange', () => { if (document.hidden) g.save(); }); if (g.valid(g.saved)) { $('b-new').textContent = '처음부터'; $('b-new').classList.add('alt'); $('b-cont').classList.remove('alt'); $('b-cont').parentNode.prepend($('b-cont')); $('b-cont').hidden = false; $('b-cont').addEventListener('click', () => go(true)); }
  function festivalList() {
    const list=$('fest-list');
    list.replaceChildren();
    for (const entry of events[sky.season]) {
      const btn=document.createElement('button');
      for (const [tag,label] of [['b',entry[0]],['span',entry[1]],['em','여기서 시작 ›']]) {
        const el=document.createElement(tag);
        el.textContent=label;
        btn.append(el);
      }
      btn.onclick=()=>{ go(false); fest.arrive(entry); };
      list.append(btn);
    }
  }
  festivalList();
  for (const b of document.querySelectorAll('[data-season]')) { b.setAttribute('aria-pressed', b.dataset.season === sky.season); b.addEventListener('click', () => { for (const c of document.querySelectorAll('[data-season]')) c.setAttribute('aria-pressed', c === b); sky.setSeason(b.dataset.season); opening.season(); festivalList(); }); }
  checkpoint();
  const H = self.claude && self.claude.hot; if (H && H.snapshot) H.snapshot(() => ({ play: g.mode !== 'title', x: g.pl.x, z: g.pl.z, h: sky.hour }));  W.onKnock = (o, s) => g.au.hit(clamp(s * .35, 1.5, 6)); W.lightOf = (s, i, t) => roads.light(s, i, t); g.world = world; g.air = air; g.frame = frame; g.hAt = heightAt; g.roadD = roadD; self.GG = G; g.drv = drive; g.W = W; self.GAME = g; sky.force = q.pixels ? 1 : 2;  console.info('scene built in', Math.round(performance.now() - T0), 'ms;', trees.count, 'trees,', W.b.length, 'buildings');
  if (self.__TEST) self.bootDone();
  else {
    document.body.dataset.wait = 1;
    bar(.69, '숲과 산길을 준비하는 중');
    const paint = async () => {
      await breathe();
      T_('treeCards', () => trees.late?.(r));
      await breathe();
      bar(.71,'지형을 그래픽 메모리에 정리하는 중');
      pack();
      await breathe();
      bar(.74,'카메라와 그림자를 맞추는 중');
      R.dry = true;
      try { frame(.016); } finally { R.dry = false; }
      await breathe();
      // Optional interior shaders must never hold the first picture hostage.
      bar(.75,'빛과 재질을 준비하는 중');
      if(!R.gpu){
        const t0 = performance.now();
        await first(r, R.rt, scene, R.cam, !!q.pixels, ratio=>{
          bar(.75+.19*ratio,'빛과 재질을 준비하는 중');
          return yieldBuild();
        });
        checkpoint();
        performance.measure('compile', { start: t0, end: performance.now() });
      }
      if (!q.pixels) sky.force = 2;
      bar(.96,'첫 화면을 그리는 중');
      await breathe();
      T_('firstFrame', () => frame(.016));
      if (!R.gpu && r.getContext().isContextLost()) throw new Error('WebGL context lost');
      checkpoint();
      bar(1,'준비 완료');
      await breathe();
      delete document.body.dataset.wait;
      g.stats.ready();
      R.startDisplay();
      self.bootDone();
      requestAnimationFrame(t => { last = t; loop(t); });
      const t1 = performance.now(), go = () => {
        if (self.bootFailed) return;
        if (document.hidden || (auto && g.mode === 'title' && performance.now() - t1 < 4500))
          return setTimeout(go, 500);
        if (!q.pixels && !R.gpu) {
          (W.warm = () => rest(r, () => R.rt, scene, R.cam, () => self.GLLOST))();
          Promise.resolve().then(() => W.rooms?.prime(r, R.rt, R.cam)).catch(e => console.warn('room shaders', e));
        }
        if(!R.gpu)rooms(false).catch(e => console.warn('rooms', e));
      };
      if(!R.gpu)setTimeout(() => { if (!self.bootFailed) gi.start(); }, 600);
      setTimeout(go, q.pixels ? 3500 : 800);
    };
    paint().catch(e => {
      console.error(e);
      self.bootFail('첫 화면을 그리지 못했습니다. 저사양으로 다시 시작해 주세요.', true);
    });
  }
  if (H && H.ready) H.ready(d => { if (d && d.play) { g.saved = { ...(g.saved || {}), x: d.x, z: d.z, h: d.h, q: g.quest }; g.begin(true); } });
}
if (!self.bootFailed) boot().catch(e => {
  console.error(e);
  const unavailable = /webgl/i.test(e.message) && !self.GLLOST;
  self.bootFail(unavailable
    ? 'WebGL 2를 시작할 수 없습니다. 브라우저의 그래픽 가속을 확인하거나 최신 Chrome, Edge, Safari에서 열어 주세요.'
    : '게임을 준비하지 못했습니다. (' + e.message + ')', !unavailable);
});
