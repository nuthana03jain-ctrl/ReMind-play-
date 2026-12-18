from playwright.sync_api import sync_playwright
from shutil import which
from pathlib import Path
import sys, subprocess, json

details=dict(json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import {sceneDetails} from './remind/play/catalogue.js';console.log(JSON.stringify(sceneDetails))"])))
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=which('chromium'))
    for n,w in enumerate([320,375,1200]):
        p=b.new_page(viewport={'width':w,'height':820},reduced_motion="reduce")
        p.set_default_timeout(3000)
        if len(sys.argv)>1:
            p.context.set_offline(True)
            p.set_content(Path(sys.argv[1]).read_text())
        else:
            p.goto('http://127.0.0.1:3000/remind/play/')
        def click(action):
            p.locator(f'[data-action="{action}"]').first.click()
        click('week:3')
        click('open:5')
        seen=[]
        for attempt in range(4):
            p.locator('.mode-list label').nth(n).click()
            p.fill('#player-name','Mira')
            click('start')
            title=p.inner_text('.scene-title')
            assert title not in seen
            seen.append(title)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            a,c=p.locator('.lake').all()
            if n==1 and len(sys.argv)>1:
                a.screenshot(path='../scratch/'+title+'.png')
            click('hint')
            changed=[i for i in range(7) if a.locator('button').nth(i).get_attribute('aria-label')!=c.locator('button').nth(i).get_attribute('aria-label')]
            assert len(changed)==3+n
            hinted=next(i for i in changed if details[title][i][3]==p.inner_text('#feedback'))
            changed.remove(hinted)
            changed.insert(0,hinted)
            for j,i in enumerate(changed):
                p.locator('[data-action="spot:'+str(i)+'"]').nth(j%3).click()
                assert p.locator('.found').count()==3*(j+1)
            click('next')
            assert f'{round(100*(28+n*12)/(34+n*12))} points' in p.inner_text('.summary')
            click('again')
        click('start')
        assert p.inner_text('.scene-title')==seen[0]
        click('restart')
        assert p.inner_text('.scene-title')==seen[1]
        print(w,'passed',flush=True)
