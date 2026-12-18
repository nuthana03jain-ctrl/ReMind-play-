from pathlib import Path
from playwright.sync_api import sync_playwright
from shutil import which
import sys

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    for reduced in ('no-preference','reduce'):
        p=browser.new_page(viewport={'width':360,'height':680},reduced_motion=reduced)
        p.set_default_timeout(3000)
        if len(sys.argv)>1:
            p.context.set_offline(True)
            p.set_content(Path(sys.argv[1]).read_text())
        else:
            p.goto('http://127.0.0.1:3000/remind/play/')
        def click(act):
            p.click(f'[data-action="{act}"]')
        click('week:2')
        click('open:2')
        p.fill('#player-name','Mira')
        click('start')
        items=p.locator('li').all_text_contents()
        click('shop')
        click('review')
        assert items==p.locator('li').all_text_contents()
        click('shop')
        opts=p.locator('.shopping button').all_text_contents()
        def toggle(name):
            click('grocery:'+str(opts.index(name)))
        extra=next(name for name in opts if name not in items)
        for item in items[:-1]:
            toggle(item)
        toggle(extra)
        click('verify')
        p.wait_for_timeout(300)
        assert p.locator('#notice').count()==0
        assert p.locator('#feedback').evaluate('(el)=>getComputedStyle(el).position')=='static'
        box=p.locator('#feedback').bounding_box()
        assert 0<=box['y'] and box['y']+box['height']<680
        if len(sys.argv)>1 and reduced=='no-preference':
            p.screenshot(path='../scratch/try-again.png')
        toggle(extra)
        toggle(items[-1])
        click('verify')
        p.wait_for_timeout(600)
        assert p.locator('#notice div').count()==0
        assert p.locator('#confetti i').count()==(54 if reduced=='no-preference' else 0)
        if len(sys.argv)>1 and reduced=='no-preference':
            p.screenshot(path='../scratch/success.png')
        print(reduced,'passed')
