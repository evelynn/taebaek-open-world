// lost.js — when the graphics card drops the page (memory, driver reset, sleep): say so, save, and come back by itself on a lighter setting
const KEY = 'taebaek-gl', $ = i => document.getElementById(i), DOWN = { high: 'mid', mid: 'low', low: 'mobile', mobile: 'mobile' };
const read = () => { try { const d = JSON.parse(sessionStorage.getItem(KEY)); return d && Date.now() - d.t < 6e5 ? d : null; } catch { return null; } };
export function watchContext(canvas, g, name) {
  let gone = false; canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); if (gone) return; gone = true; self.GLLOST = 1; const play = g.mode !== 'title'; try { g.save(); } catch { } const was = read(), n = (was ? was.n : 0) + 1, q = DOWN[g.qk] || 'low'; let kept = false; try { localStorage.setItem('taebaek-q', q); sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), n, play, q, from: g.qk })); kept = true; } catch { }
    const l = $('load'), b = $('bar'); if (b) b.parentNode.hidden = true; $('title').hidden = true; l.hidden = false; const auto = kept && n < 4 && !self.__TEST; $('lt').textContent = '그래픽 장치 연결이 끊겼습니다. ' + (play && kept ? '진행 상황은 저장했습니다. ' : '') + (auto ? (g.qk === q ? '잠시 뒤 이어서 시작합니다.' : `그래픽을 ‘${name(q)}’으로 낮춰 잠시 뒤 이어서 시작합니다.`) : '다른 탭이나 프로그램을 닫고 다시 불러와 주세요.');
    if (!$('again')) { const k = document.createElement('button'); k.id = 'again'; k.className = 'big'; k.textContent = '지금 다시 불러오기'; k.onclick = () => location.reload(); l.append(k); }
    if (auto) { const go = () => document.hidden ? document.addEventListener('visibilitychange', go, { once: true }) : location.reload(); setTimeout(go, 2500); } }); }
/** after such a reload: straight back to where the player stood */
export function comeBack(g, ui, name) { const d = read(); if (!d) return false; if (d.back) return false; try { sessionStorage.setItem(KEY, JSON.stringify({ ...d, back: 1 })); } catch { } if (!d.play || !g.saved) return false; g.begin(true); setTimeout(() => ui.say(d.from === d.q ? '그래픽 장치가 다시 연결되어 저장한 곳에서 이어집니다.' : `그래픽을 ‘${name(d.q)}’으로 낮춰 이어서 시작했습니다. 메뉴의 설정에서 되돌릴 수 있습니다.`), 1500); return true; }
