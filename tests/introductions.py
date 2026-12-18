from playwright.sync_api import sync_playwright
from shutil import which
from pathlib import Path
import sys
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    for scheme,width in [('dark',320),('light',390)]:
        p=browser.new_page(color_scheme=scheme,viewport={'width':width,'height':760},reduced_motion='reduce')
        p.set_default_timeout(2500)
        if len(sys.argv)>1:
            p.context.set_offline(True)
            p.set_content(Path(sys.argv[1]).read_text())
        else:
            p.goto('http://127.0.0.1:3000/remind/play/')
        def click(key):
            p.click(f'[data-action="{key}"]')
        for i in range(12):
            click(f'week:{i//2+1}')
            click(f'open:{i}')
            assert 'points' not in p.inner_text('.intro')
            assert p.locator('#player-name').evaluate("el=>getComputedStyle(el).backgroundColor")=='rgb(255, 255, 255)'
            p.fill('#player-name','Nuthana')
            options=p.locator('.mode-list label')
            for j in range(options.count()):
                options.nth(j).click()
                assert p.locator('input:checked').input_value()==str(j)
                assert p.locator('input:checked+span').evaluate('el=>getComputedStyle(el).color')=='rgb(255, 255, 255)'
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if len(sys.argv)>1 and i==2:
                options.nth(1).click()
                p.screenshot(path=f'../scratch/intro-{scheme}.png',full_page=True)
            click('exit')
        print(scheme,'12 intros passed',flush=True)
