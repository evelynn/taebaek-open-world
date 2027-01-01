"""Run against the local checkout only. Requires Python Playwright and Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def check(browser, preset, url):
    page = browser.new_page(viewport={"width": 800, "height": 450}, has_touch=preset == "mobile")
    page.set_default_timeout(240000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.add_init_script("""localStorage.setItem('taebaek-q','%s');
      localStorage.setItem('taebaek-v1',JSON.stringify({x:0,z:-1220,s:[],l:[],m:50000,
        avatar:'f',se:'autumn',car:{t:'sedan'}}));""" % preset)
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("self.ready || self.bootFailed", polling=500)
    assert page.evaluate("!!self.ready"), page.locator("#lt").inner_text()
    assert page.locator("#b-cont").is_visible()
    assert page.locator("#load").is_hidden()
    assert page.locator("#load [role=progressbar]").get_attribute("aria-valuenow") == "100"
    print(preset, page.evaluate("""()=>({heap:performance.memory?.usedJSHeapSize,
      renderer:GAME.R.r.info.memory, elapsed:performance.now()})"""), flush=True)
    assert page.evaluate("""()=>{
      const click=id=>document.getElementById(id).click();
      click('view-city');
      const labels=[];
      for(let i=0;i<3;i++) {
        click('pano-prev');
        const s=GAME.sky;
        s.setWeather(['rain','snow','clear'][i]);
        s.force=2;
        GAME.frame(.016);
        const p=s.precip;
        if(p.visible!==(i<2) || p.geometry.instanceCount!==(i<2?s.budget.drops:0))
          throw Error('Weather instance budget mismatch on '+s.weather);
        if(i<2 && p.material.uniforms.uFlake.value!==i)
          throw Error('Unexpected precipitation type on '+s.weather);
        labels.push(document.getElementById('pano-name').textContent);
      }
      click('pano-exit');
      return labels;
    }""") == ['태백산 능선','함백산 능선','매봉산 능선']
    assert page.evaluate("""()=>{
      const g=GAME;
      document.getElementById('b-cont').click();
      return [g.mode,g.pl.avatar,g.car?.fuel,g.valid(g.snap())];
    }""") == ["car", "f", 0.5, True]
    assert page.evaluate("""()=>{
      const g=GAME, c=g.car, previous=c.fw, el=id=>document.getElementById(id);
      c.fw=-5; g.ui.tick(.016); c.fw=previous;
      const valid=!el('spd').hidden && el('kmh').textContent==='18' &&
        el('gear').textContent==='R' && el('tank').textContent==='50%';
      g.ui.show('set');
      const hdr=document.querySelector('[aria-label="HDR 출력"]');
      if(!hdr || !el('hdr-state')) return false;
      const buttons=hdr.querySelectorAll('button');
      buttons[2].click();
      if(g.R.display.active || localStorage.getItem('taebaek-hdr')!=='off') return false;
      buttons[0].click();
      if(g.R.display.mode!=='auto') return false;
      g.ui.show('menu');
      el('x').click();
      if(!el('panel').hidden) return false;
      g.ui.show('map');
      const m=g.ui.mv;
      m.x=0;m.z=-1190;
      g.ui.zoom(100);
      const details=m.k===5.2 && !el('doorKey').hidden && el('mapScale').textContent==='10 m';
      g.ui.zoom(.025);
      const overview=m.k===.15 && el('doorKey').hidden;
      if(!details || !overview)return false;
      dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));
      return valid && el('panel').hidden;
    }""")
    assert page.evaluate("""()=>{
      const g=GAME, d=g.snap();
      if (g.loadData({...d,st:{cars:[{t:'unknown'}]}})) return false;
      g.apply({...d,car:null});
      g.save();
      g.ui.tick(.016);
      return document.getElementById('spd').hidden && g.mode==='foot' && g.valid(JSON.parse(localStorage.getItem('taebaek-v1')));
    }""")
    assert page.evaluate("""()=>{
      const g=GAME, body=document.getElementById('body');
      g.ui.show('rec');
      const tours=[...body.querySelectorAll('button')].filter(b=>b.textContent==='길 안내');
      if(tours.length!==3) return false;
      tours[0].click();
      if(!g.map.way?.label.includes('사진 여행')) return false;
      g.sky.hour=23;
      const day=g.sky.day;
      g.visitShop({type:'shop',kind:'food',name:'시험 식당'});
      const wait=[...body.querySelectorAll('button')].find(b=>b.textContent==='기다리기');
      if(!wait || wait.disabled) return false;
      wait.click();
      const opened=g.sky.day===day+1 && g.sky.hour===9.5 && body.textContent.includes('09:30');
      g.ui.close();
      return opened;
    }""")
    assert page.evaluate("""()=>{
      const g=GAME, focus=g.R.final.uniforms.uFocus;
      g.torch=false;
      g.key('KeyB',true);
      if(!g.torch || !g.spot) return false;
      g.key('KeyB',true);
      if(!g.torch || g.spot) return false;
      g.photo();
      document.getElementById('vf-focus').click();
      if(!g.free || focus.value!==-1) return false;
      g.key('KeyB',true);
      if(focus.value!==1) return false;
      g.focusWheel(-1);
      if(focus.value!==0) return false;
      g.focusWheel(1);
      if(focus.value!==-1) return false;
      g.keys.KeyB=false;
      g.R.lens.update(1,1);
      document.getElementById('vf-wipe').click();
      document.getElementById('vx').click();
      return !g.free && focus.value===0 && g.R.lens.amount===0 && g.R.lens.hold>0;
    }""")
    page.keyboard.press('F3')
    page.wait_for_function("document.querySelector('#performance-panel')?.textContent.includes('FPS')", polling=500)
    print(page.locator('#performance-panel').inner_text(), flush=True)
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'])
            for quality in os.getenv("PRESETS", "mobile,low").split(","):
                assert quality in {"mobile", "low", "mid", "high"}
                check(browser, quality, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
        server.shutdown()
