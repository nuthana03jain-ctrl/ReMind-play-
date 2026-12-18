from playwright.sync_api import sync_playwright
from shutil import which

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=browser.new_page(viewport={'width':320,'height':760}, reduced_motion='reduce')
    p.set_default_timeout(4000)
    p.goto('http://127.0.0.1:3000/remind/play/')
    def click(key):
        p.locator(f'[data-action="{key}"]').click()
    def name(value):
        p.fill('#player-name',value)
        click('start')
    for i in range(12):
        click(f'week:{i//2+1}')
        click(f'open:{i}')
        assert p.locator('#player-name').input_value()==''
        name(['','   ','123','---'][i%4])
        assert p.inner_text('#name-error') and not p.locator('[data-action="restart"]').count()
        click('exit')
    click('week:3')
    click('open:4')
    p.locator('.mode-list label').nth(1).click()
    name('  मीरा  ')
    for _ in range(6):
        count=len(p.inner_text('.word').split())
        p.get_by_role('button',name=str(count),exact=True).click()
        click('next')
    assert 'मीरा, you earned 100 points!' in p.inner_text('.summary')
    assert 'Completion +' not in p.inner_text('main')
    p.reload()
    assert '1 of 12' in p.inner_text('.progress')
    click('open:0')
    assert p.input_value('#player-name')=='मीरा'
    name('Nina')
    click('exit')
    p.click('dialog .primary')
    assert '0 of 12' in p.inner_text('.progress')
    print('Name validation, recall, Unicode and separate progress passed')
