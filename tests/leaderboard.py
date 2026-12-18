from playwright.sync_api import sync_playwright
from shutil import which

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which("chromium"))
    page=browser.new_page(viewport={"width":320,"height":740})
    page.set_default_timeout(3000)
    page.add_init_script("window.now=0;performance.now=()=>window.now")
    page.goto("http://127.0.0.1:3000/remind/play/")
    def click(action):
        page.locator(f'[data-action="{action}"]').click()
    for name,seconds,wrong in [('A',8,0),('B',6,0),('C',4,1)]:
        page.evaluate("name=>localStorage.setItem('remind-player-v1',name)",name)
        page.reload()
        click('week:3')
        click('open:4')
        page.locator('.mode-list label').nth(1).click()
        page.fill('#player-name',name)
        click('start')
        for r in range(6):
            count=len(page.inner_text('.word').split())
            options=page.locator('[data-action^="answer:"]').all_text_contents()
            if wrong and r==0:
                click('answer:'+str(options.index(str(count%4+1))))
            page.evaluate('(s)=>window.now+=s*1000/6',seconds)
            click('answer:'+str(options.index(str(count))))
            click('next')
        click('exit')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.reload()
    page.wait_for_selector('.board tbody tr')
    assert page.locator('.board select').count()==0
    assert page.locator('tbody td:nth-child(2)').all_text_contents()==['B','A','C']
    assert page.locator('tbody td:nth-child(3)').all_text_contents()==['100','100','91']
    assert page.locator('tbody td:last-child').all_text_contents()==['6.00 s','8.00 s','4.00 s']
    page.evaluate('''() => {
      const key="remind-local-scores-v5"
      const entries=JSON.parse(localStorage.getItem(key))
      const run=(player,id,level,points,ms)=>({player,id,level,points,ms})
      entries.push(run("a","colour-confusion",0,100,7000),
                   run("A","memory-flip",0,100,18000),
                   run("A","memory-flip",1,40,1000),
                   run("D","colour-confusion",0,100,6000))
      localStorage.setItem(key,JSON.stringify(entries))
    }''')
    page.reload()
    page.wait_for_selector('.board tbody tr')
    assert page.locator('tbody tr').all_text_contents()
    assert page.locator('tbody td:first-child').all_text_contents()==['A','B','D','C']
    assert page.locator('tbody tr').first.locator('td').all_text_contents()==['A','A','200','2/12','25.00 s']
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    click('week:1')
    click('jumpProgress')
    assert page.locator('.board').evaluate('e=>e===document.activeElement')
    click('period:1')
    assert page.locator('.board tbody td:nth-child(3)').all_text_contents()==['100']
    click('week:3')
    assert page.locator('.board tbody td:nth-child(3)').all_text_contents()==['100','100','100','91']
    click('period:0')
    assert page.locator('.board tbody td:nth-child(3)').first.inner_text()=='200'
    print('Weekly and all-time progress, ties and best scores passed')
