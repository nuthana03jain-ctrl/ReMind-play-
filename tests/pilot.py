"""Local end-to-end checks. Never points at a hosted database."""
from playwright.sync_api import sync_playwright
from shutil import which
import os, secrets, subprocess, json
from pathlib import Path

key=secrets.token_hex(32)
root='http://127.0.0.1:3019/remind/play/'
proc=subprocess.Popen(['node','server/main.js'],env=dict(os.environ,LOCAL_TEST='1',PORT='3019',LOCAL_ADMIN_KEY=key,APP_ORIGIN='http://127.0.0.1:3019',LOCAL_DATA=''),stdout=subprocess.PIPE)
try:
    assert b'ready' in proc.stdout.readline()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=which('chromium'))
        admin=b.new_page()
        admin.set_default_timeout(6000)
        admin.on('pageerror',lambda e:print(e))
        admin.goto(root+'admin/')
        admin.route('**/api/emailLink',lambda r:r.fulfill(json={'ok':True}),times=1)
        admin.fill('[name=email]','test@example.org')
        admin.click('#emailLink')
        admin.wait_for_selector('#status:text("newest sign-in link")')
        admin.route('**/api/verifyLink',lambda r:r.fulfill(status=401,json={'error':'Denied'}),times=1)
        admin.goto(root+'admin/login#type=magiclink&access_token=mock.sample.test')
        admin.reload()
        admin.wait_for_selector('#status:text("invalid or expired")')
        assert '#' not in admin.url
        admin.fill('[name=email]','test@example.org')
        admin.click('details summary')
        admin.fill('[name=password]',key)
        admin.click('details .eye')
        assert admin.locator('[name=password]').get_attribute('type')=='text'
        admin.click('details .eye')
        admin.click('details button.primary')
        assert not admin.locator('#new [name=name]').count()
        admin.fill('[name=starts]','2020-01-01')
        admin.click('#new button')
        from datetime import datetime,timezone,timedelta
        today=datetime.now(timezone(timedelta(hours=5,minutes=30))).date().isoformat()
        admin.click('#schedule-box summary')
        assert admin.locator('#activity-picker option').count()==30
        admin.set_viewport_size({'width':360,'height':800})
        assert admin.locator('#activity-picker').bounding_box()['width']<360
        assert admin.locator('#schedule-box').evaluate('el=>el.scrollWidth<=el.clientWidth')
        admin.set_viewport_size({'width':1280,'height':800})
        def pick(value):
            admin.select_option('#activity-picker',value)
            assert admin.locator('#schedule form').count()==1
            return admin.locator(f'#schedule form[data-id="{value}"]')
        for game in ['memory-flip','find-the-connection']:
            slot=pick(game)
            slot.locator('[name=release]').fill(today)
            slot.locator('[value=save]').click()
            admin.wait_for_selector('#status:text("Game date saved")')
        pick('memory-flip').locator('[value=lock]').click()
        admin.wait_for_selector('#status:text("Game locked")')
        pick('memory-flip').locator('[value=unlock]').click()
        admin.wait_for_selector('#status:text("Game unlocked")')
        assert not admin.locator('#group,#new,#add,#invite').count()
        future=pick('resource-2-5')
        future.locator('[name=release]').fill('2099-12-01')
        future.locator('[value=save]').click()
        admin.wait_for_selector('[data-id="resource-2-5"] small:text("Scheduled")')
        for day in [1,5]:
            slot=pick(f'resource-1-{day}')
            slot.locator('[value=lock]').click()
            slot.locator('[value=unlock]').wait_for()
        admin.click('.reminders summary')
        admin.fill('#reminder-text','Hello & welcome')
        admin.evaluate('window.open=url=>window.shared=url')
        admin.click('#share-reminder')
        assert admin.evaluate('window.shared')=='https://wa.me/?text=Hello%20%26%20welcome'
        p=b.new_page(viewport={'width':375,'height':800},reduced_motion='reduce')
        p.set_default_timeout(6000)
        p.on('pageerror',lambda e:print(e))
        p.goto(root)
        p.fill('[name=password]','sample-value')
        p.click('.eye')
        assert p.input_value('[name=password]')=='sample-value' and p.locator('[name=password]').get_attribute('type')=='text'
        p.click('.eye')
        p.click('form button[type=button]:not(.eye)')
        p.fill('[name=name]','Mira')
        p.fill('[name=password]',key)
        p.click('form .primary')
        def click(k):
            p.click(f'[data-action="{k}"]')
        p.wait_for_selector('.privacy')
        click('week:1')
        assert not p.locator('[data-action=worksheet]').count()
        assert p.request.get(root+'videos/week-1-1.mp4').status==403
        click('week:2')
        assert '2099' in p.inner_text('.programme') and not p.locator('[data-action=worksheet]').count()
        admin.locator('[data-id="resource-1-5"] [value=unlock]').click()
        admin.wait_for_selector('#status:text("Worksheet unlocked")')
        p.reload()
        click('week:1')
        click('worksheet')
        p.wait_for_selector('.exercise')
        click('exit')
        assert not p.locator('[data-action=listing]').count()
        click('week:4')
        assert not p.locator('[data-action="open:7"]').count()
        click('open:6')
        assert p.input_value('#player-name')=='Mira'
        click('start')
        p.wait_for_selector('.clues')
        click('exit')
        p.click('dialog [value=yes]')
        click('week:4')
        click('open:6')
        click('start')
        p.wait_for_selector('.clues')
        p.reload()
        click('week:4')
        click('open:6')
        click('start')
        bank=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            "import {connections} from './remind/play/catalogue.js';console.log(JSON.stringify(connections[0]))"]))
        for i in range(3):
            p.wait_for_selector('.clues')
            clues=p.locator('.clues li').all_text_contents()
            answer=next(row[1] for row in bank if row[0]==clues)
            p.get_by_role('button',name=answer,exact=True).click()
            if i==2:p.route('**/api/finish',lambda r:r.abort(),times=1)
            click('next')
        p.wait_for_selector('[data-action=retry]')
        assert not p.locator('.summary').count()
        click('retry')
        assert '100 points' in p.inner_text('.summary')
        assert p.locator('main button').count()==1
        click('exit')
        p.wait_for_selector('.board tbody td:text("Mira")')
        click('signout')
        p.fill('[name=name]','Mira')
        p.fill('[name=password]',key)
        p.click('form .primary')
        p.wait_for_selector('.privacy')
        click('week:4')
        assert not p.locator('[data-action="open:6"]').count()
        p.reload()
        assert '1 of 12' in p.inner_text('.progress')
        admin.click('#refresh')
        admin.wait_for_selector('td:has-text("1/1")')
        admin.wait_for_selector('#standings td:text("Mira")')
        assert '100 / 1,200' in admin.inner_text('#standings')
        admin.click('[data-history]')
        assert 'completed' in admin.inner_text('#history')
        with admin.expect_download() as download:
            admin.click('#csv')
        assert 'Completed' in Path(download.value.path()).read_text()
        click('week:4')
        assert not p.locator('[data-action="open:6"]').count()
        click('week:1')
        click('open:0')
        click('start')
        p.wait_for_selector('[data-action="flip:0"]')
        assert not p.locator('[data-action=restart]').count()
        p.evaluate('''() => {
          const card=i=>document.querySelector('[data-action="flip:'+i+'"]')
          const known={}
          for(let i=0;i<8;i++){
            card(i).click()
            const img=card(i).querySelector('img')
            if(!img)throw Error('Card tap skipped')
            ;(known[img.src]??=[]).push(i)
          }
          for(const pair of Object.values(known).sort((a,b)=>Number(a.some(i=>card(i).disabled))-Number(b.some(i=>card(i).disabled)))){
            if(pair.every(i=>card(i).disabled))continue
            for(const i of pair)card(i).click()
          }
        }''')
        p.wait_for_selector('.summary')
        if os.environ.get('SHOT'):admin.screenshot(path=os.environ['SHOT'],full_page=True)
        print('Dashboard, self-registration, return sign-in, save retry, leaderboard, reload, history and export passed')
finally:
    proc.terminate()
    proc.wait()
