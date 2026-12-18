"""Check 20 isolated Chromium sessions against the frontend only."""
import asyncio, json, subprocess, sys
from pathlib import Path
from shutil import which
from playwright.async_api import async_playwright

bank=json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import {connections} from './remind/play/catalogue.js';console.log(JSON.stringify(connections))"]))
questions={tuple(row[0]):row for group in bank for row in group}
assert len(questions)==18 and all(len(set([r[1],*r[2]]))==4 for r in questions.values())

async def run(browser,i):
    p=await browser.new_page(viewport={'width':[320,375,1280][i%3],'height':820},reduced_motion='reduce')
    p.set_default_timeout(15000)
    errors=[]
    p.on('pageerror', lambda e:errors.append(str(e)))
    if len(sys.argv)>1:
        await p.context.set_offline(True)
        await p.set_content(Path(sys.argv[1]).read_text())
    else:
        await p.goto('http://127.0.0.1:3000/remind/play/')
    async def click(action):
        await p.locator(f'[data-action="{action}"]').click()
    await click('week:4')
    await click('open:6')
    await p.locator('.mode-list label').nth(i%3).click()
    await p.fill('#player-name',f'Player {i}')
    await click('start')
    await click('restart')
    seen=set()
    for r in range(3):
        clues=tuple(await p.locator('.clues li').all_text_contents())
        row=questions[clues]
        assert row in bank[i%3] and clues not in seen
        seen.add(clues)
        assert await p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if len(sys.argv)>1 and i==1 and r==0:
            await p.screenshot(path='../scratch/connection.png',full_page=True)
        if r==0 and i%2:
            await click('clue')
            assert await p.inner_text('#feedback')==row[3]
            await p.get_by_role('button',name=row[2][0],exact=True).click()
            assert 'try again' in await p.inner_text('#feedback')
        await p.get_by_role('button',name=row[1],exact=True).click()
        assert row[4] in await p.inner_text('main')
        await click('next')
    assert str(82 if i%2 else 100)+' points' in await p.inner_text('.summary')
    await click('board')
    assert await p.inner_text('tbody td:nth-child(2)')==f'Player {i}'
    assert not errors,errors
    await p.close()

async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path=which('chromium'))
        count=3 if len(sys.argv)>1 else 20
        await asyncio.gather(*(run(b,i) for i in range(count)))
        print(count,'frontend sessions completed')
asyncio.run(main())
