from pathlib import Path
from playwright.sync_api import sync_playwright
from shutil import which
import sys

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    page=browser.new_page(viewport={'width':375,'height':800},reduced_motion='reduce')
    page.set_default_timeout(4000)
    page.add_style_tag(content='button{transition:none!important}')
    if len(sys.argv)>1:
        page.context.set_offline(True)
        page.set_content(Path(sys.argv[1]).read_text())
    else:
        page.goto('http://127.0.0.1:3000/remind/play/')
    page.evaluate('Math.random=()=>0.99999')
    def click(key):
        page.locator(f'[data-action="{key}"]').click()
    for game in range(4):
        click('week:'+str(1+game//2))
        for retry in (False,True):
            click('open:'+str(game))
            page.fill('#player-name','Mira')
            click('start')
            if game==0:
                if retry:
                    click('flip:0')
                    click('flip:1')
                    page.wait_for_selector('.back[data-action="flip:0"]')
                for i in range(4):
                    click(f'flip:{i}')
                    click(f'flip:{i+4}')
                expected=87 if retry else 100
            else:
                for r in range(3):
                    review=retry and r==0
                    if game==1:
                        click('hide')
                        click('show')
                        if review:
                            click('answer:1')
                        click('answer:0')
                    if game==2:
                        click('shop')
                        if review:
                            click('review')
                            click('shop')
                        for i in range(3+r):
                            click(f'grocery:{i}')
                        click('verify')
                    if game==3:
                        click('recall')
                        if review:
                            click('study')
                            click('recall')
                        for i in range(3+r):
                            click(f'tile:{i}')
                        click('check')
                    click('next')
                expected=82 if retry else 100
            assert f'{expected} points' in page.inner_text('.summary')
            print(game,expected,flush=True)
            click('exit')
