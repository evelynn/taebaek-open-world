"""Keyboard and touch checks on two real map features near Taebaek Station."""
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT


def check(browser, url):
    errors = []
    page = browser.new_page(viewport={"width": 840, "height": 450}, has_touch=True,
                            reduced_motion="reduce")
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(300000)
    page.add_init_script("localStorage.setItem('taebaek-q','mobile')")
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("self.ready || self.bootFailed", polling=500)
    assert page.evaluate("!!self.ready"), page.locator("#lt").inner_text()
    # Stop the render loop, then advance the production controller in fixed steps.
    page.evaluate("""()=>{
      self.GLLOST=true;
      document.getElementById('b-new').click();
    }""")
    for kind, label, x, z, yaw in [
        ('vault', '넘기', -14.30774, -1264.13810, 0),
        ('climb', '오르기', -31.90641, -1230.41922, 2.62802)
    ]:
        hint = page.evaluate("""([x,z,yaw])=>{
          const g=GAME,p=g.pl;
          g.cy=yaw;
          p.tp(x,z,yaw);
          g.jumpTap=0;
          p.update(.016,g.input(),yaw,[],()=>{});
          g.syncTouch();
          return [p.actionHint,document.getElementById('tj').textContent];
        }""", [x,z,yaw])
        assert hint == [kind, label], hint
        if kind == 'vault':
            page.keyboard.down('Space')
        else:
            page.locator('#tj').tap()
        result = page.evaluate("""()=>{
          const g=GAME,p=g.pl, events=[],y=p.y;
          const update=inp=>p.update(.016,inp,g.cy,[],e=>events.push(e));
          update(g.input());
          const started=p.action?.kind;
          for(let i=0;i<100;i++)update({x:0,z:0});
          return [started,events,p.ground,p.y-y];
        }""")
        page.keyboard.up('Space')
        print(kind,result,flush=True)
        assert result[:3] == [kind, ['jump','land'], True], result
        assert abs(result[3]-(.92 if kind == 'climb' else .145)) < .05
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=ROOT)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            check(browser,f'http://127.0.0.1:{server.server_port}/')
            browser.close()
        server.shutdown()
