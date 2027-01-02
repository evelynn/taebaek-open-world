"""Check a real desktop click on a fresh profile and the first playable frame."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from threading import Thread
from playwright.sync_api import sync_playwright
from smoke import QuietHandler, ROOT


def check(browser, url):
    # No touch emulation, saved quality or save slot. Desktop defaults to
    # postprocessing on the title frame, before display detection starts.
    page = browser.new_page(viewport={"width": 850, "height": 550})
    page.set_default_timeout(240000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text)
            if msg.type == "error" or "WebGPU unavailable" in msg.text else None)
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("self.ready || self.bootFailed", polling=500)
    assert page.evaluate("""() => !!self.ready && GAME.mode === 'title' &&
        GAME.R.gpu?.post.valid && GAME.R.q.taa && GAME.R.q.bloom"""), errors
    page.locator("#b-new", has_text="태백역에서 시작").click()
    page.wait_for_function("""() => GAME.mode === 'foot' && GAME.t > 0 && !document.body.dataset.entering &&
        document.querySelector('#title').hidden && !document.querySelector('#hud').hidden""")
    start = page.evaluate("GAME.R.gpu.clock")
    page.wait_for_function("t => GAME.R.gpu?.clock > t", arg=start)
    assert not errors, errors
    print("Desktop WebGPU title, new game, HUD and render loop passed")
    page.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=[
                "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-features=Vulkan",
                "--enable-unsafe-webgpu", "--use-vulkan=swiftshader", "--disable-vulkan-surface"])
            check(browser, f"http://127.0.0.1:{server.server_port}/?renderer=webgpu")
            browser.close()
        server.shutdown()
