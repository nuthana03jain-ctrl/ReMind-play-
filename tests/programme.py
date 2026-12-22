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
        assert not page.locator('.programme .day > span').count()
        assert page.locator('.programme .video-day h3').all_text_contents()==['Why Do I Keep Forgetting?' if week==1 else 'Video 1','Simple Tricks to Remember More' if week==1 else 'Video 2']
        for offset in range(2):
            assert page.locator(f'.programme .day:nth-child({2+2*offset}) [data-action="open:{2*(week-1)+offset}"]').count()==1
        assert page.locator('.library article').count()==4
        assert page.locator('.board table').is_visible()
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        page.click('[data-action=worksheet]')
        assert not page.locator('.board').count()
        assert page.locator('.exercise').count()==3
        assert f'Week {week}' in page.inner_text('.sheet').title()
        assert page.pdf(format='A4').startswith(b'%PDF')
        page.click('#back')
        assert page.locator('#back').is_hidden()
    browser.close()
    server.shutdown()
    print('Six weeks and printable worksheets passed')
