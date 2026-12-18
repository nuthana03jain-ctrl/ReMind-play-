"""Run with a local static server listening on port 3000."""
from playwright.sync_api import sync_playwright
from shutil import which

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(3500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:3000/remind/play/')

    def click(action):
        page.locator(f'[data-action="{action}"]').click()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), action

    def buttons(action):
        return page.locator(f'[data-action^="{action}:"]')

    def answer(correct):
        opts = buttons('answer').all_text_contents()
        assert correct in opts, (opts,correct)
        click('answer:'+str((opts.index(correct)+1)%4))
        assert 'try again' in page.inner_text('#feedback')
        click('answer:'+str(opts.index(correct)))

    for width in [1440, 768, 375, 320]:
        page.set_viewport_size({'width':width,'height':740})
        for week in range(1,7):
            click('week:'+str(week))
            assert page.locator('article').count()==2
    page.add_style_tag(content='button{transition:none!important}')
    for game in [0,1,2,3,4]:
        click('week:'+str(game//2+1))
        for level in range(2 if game==4 else 3):
            click('open:'+str(game))
            page.locator('.mode-list label').nth(level).click()
            page.fill('#player-name','Mira')
            click('start')
            click('restart')
            click('exit')
            page.locator('dialog .primary').click()
            click('open:'+str(game))
            page.locator('.mode-list label').nth(level).click()
            click('start')
            if game==0:
                count=8+4*level
                assert buttons('flip').count()==count
                # Discover unseen cards by playing, then match known pairs.
                seen={}
                for i in range(0,count,2):
                    for j in (i,i+1):
                        click(f'flip:{j}')
                        seen.setdefault(buttons('flip').nth(j).locator('img').get_attribute('src'),[]).append(j)
                    if not page.inner_text('#feedback'):
                        assert page.locator('#notice').count()==0
                        page.wait_for_selector('.back[data-action="flip:'+str(i)+'"]')
                for pair in seen.values():
                    assert len(pair)==2
                    if buttons('flip').nth(pair[0]).is_enabled():
                        for i in pair:
                            click(f'flip:{i}')
            else:
                for r in range(6 if game==4 else 3):
                    if game==1:
                        before=set(page.locator('.object').all_text_contents())
                        assert len(before)==4+r+level
                        click('hide')
                        click('show')
                        missing,=before-set(page.locator('.object').all_text_contents())
                        answer(next(x for x in buttons('answer').all_text_contents() if x.replace(' ','')==missing))
                    if game==2:
                        items=page.locator('.shopping li').all_text_contents()
                        assert len(items)==3+level+r
                        click('shop')
                        choices=buttons('grocery').all_text_contents()
                        def toggle(name):
                            click('grocery:'+str(choices.index(name)))
                        extra=next(x for x in choices if x not in items)
                        for item in items[:-1]:
                            toggle(item)
                        toggle(extra)
                        click('verify')
                        assert 'swap' in page.inner_text('#feedback')
                        toggle(extra)
                        toggle(items[-1])
                        click('verify')
                    if game==3:
                        marked=page.locator('.chosen').evaluate_all('els=>els.map(e=>e.dataset.action)')
                        assert len(marked)==3+r+level
                        click('recall')
                        click('check')
                        assert 'adjusting' in page.inner_text('#feedback')
                        for act in marked:
                            click(act)
                        click('check')
                    if game==4:
                        word=page.inner_text('.word')
                        if level:
                            answer(str(len(word.split())))
                        else:
                            ink=page.locator('.word').get_attribute('style').split(':')[1]
                            name={'#b52929':'Red','#194cba':'Blue','#137044':'Green','#7c299f':'Purple'}[ink]
                            assert name.upper()!=word
                            answer(name)
                    click('next')
            page.wait_for_selector('[data-action="again"]')
            click('again')
            click('exit')
            print('Passed',game,level,flush=True)
    page.reload()
    page.wait_for_selector('.progress')
    assert '5 of 12 completed' in page.inner_text('.progress')
    assert not errors, errors
