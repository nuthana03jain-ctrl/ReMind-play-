"""Run from project root. Check mobile navigation and worksheet printing."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from shutil import which
from playwright.sync_api import sync_playwright

with ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=which('chromium'))
    page=browser.new_page(viewport={'width':360,'height':760})
    page.set_default_timeout(3500)
    page.on('pageerror',lambda err:print(err))
    page.goto(f'http://127.0.0.1:{server.server_port}/?week=4')
    assert page.inner_text('.weeks [aria-pressed=true]')=='Week 4'
    for week in range(1,7):
        page.click(f'[data-action="week:{week}"]')
        assert page.locator('.library article').count()==2
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        page.click('[data-action=worksheet]')
        assert page.locator('.exercise').count()==3
        assert f'Week {week}' in page.inner_text('.sheet').title()
        assert page.pdf(format='A4').startswith(b'%PDF')
        page.click('[data-action=exit]')
    browser.close()
    server.shutdown()
    print('Six weeks and printable worksheets passed')
