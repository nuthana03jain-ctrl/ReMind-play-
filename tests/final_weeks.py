"""Exercise the new activities against a local server or an offline HTML bundle."""
import sys, json, subprocess
from shutil import which
from pathlib import Path
from playwright.sync_api import sync_playwright
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import * as c from './remind/play/catalogue.js';console.log(JSON.stringify(c))"]))
offline=len(sys.argv)>1
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=browser.new_page(viewport={'width':320,'height':740},reduced_motion='reduce')
    p.set_default_timeout(3500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    if offline:
        p.context.set_offline(True)
        p.set_content(Path(sys.argv[1]).read_text())
    else:
        p.goto('http://127.0.0.1:3000/remind/play/')
    def loc(key):
        return p.locator(f'[data-action="{key}"]')
    def click(key):
        loc(key).click()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),key
    def begin(i,level=0):
        click('week:'+str(i//2+1))
        click('open:'+str(i))
        p.locator('.mode-list label').nth(level).click()
        p.fill('#player-name','Mira')
        click('start')
        click('restart')
        click('exit')
        p.locator('dialog .primary').click()
        click('open:'+str(i))
        p.locator('.mode-list label').nth(level).click()
        click('start')
        if offline and not level:
            p.screenshot(path=f'../scratch/game-{i}.png',full_page=True)
    def done(ranked):
        assert p.locator('.summary').count()==1
        assert bool(loc('board').count())==ranked
        click('again')
        click('exit')
    def answer(value):
        options=p.locator('[data-action^="answer:"]').all_text_contents()
        click('answer:'+str(options.index(value)))
    for level,bank in enumerate(data['sequences']):
        begin(7,level)
        used=set()
        for r in range(3):
            sequence=' '.join(p.locator('.series span').all_text_contents()[:-1])
            assert sequence not in used
            used.add(sequence)
            _,correct,other,hint,reason=next(x for x in bank if x[0]==sequence)
            if not r:
                click('clue')
                assert hint==p.inner_text('#feedback')
                answer(other[0])
                assert reason==p.inner_text('#feedback')
            answer(correct)
            assert reason in p.inner_text('main')
            click('next')
        assert '82 points' in p.inner_text('.summary')
        done(True)
    print('Patterns passed',flush=True)
    for level in range(3):
        begin(8,level)
        for r in range(3):
            clue=p.inner_text('.panel p')
            word=next(w for w,c in data['wordBank'][level] if clue==c)
            click('letter:0')
            click('erase')
            if r==0:click('wordHint')
            for ch in word[int(r==0):]:
                p.get_by_role('button',name=ch,exact=True,disabled=False).first.click()
            click('wordCheck')
            assert word in p.inner_text('.panel')
            click('next')
        assert '82 points' in p.inner_text('.summary')
        done(True)
        begin(9,level)
        for r in range(3):
            if r==0:
                click('pictureHint')
                assert p.locator('.suggest').count()==2
            for _ in range((level+2)**2):
                if loc('next').count():break
                tiles=p.locator('.mosaic button').evaluate_all("els=>els.map(el=>Number(el.ariaLabel.split('piece ')[1])-1)")
                n=next(i for i,x in enumerate(tiles) if x!=i)
                click(f'piece:{n}')
                click('piece:'+str(tiles.index(n)))
            assert p.locator('.restored').count()==1
            click('next')
        assert '82 points' in p.inner_text('.summary')
        done(True)
        begin(10,level)
        count=(level+3)**2
        for r in range(3):
            seq=list(range(1,count+1))
            if r==1:seq.reverse()
            if r==2:seq=[n*2 for n in seq]
            assert sorted(map(int,p.locator('.rush button').all_text_contents()))==sorted(seq)
            if not r:
                click('number:'+str(seq[1]))
                click('rushHint')
                assert p.locator('.rush .suggest').inner_text()==str(seq[0])
            for n in seq:
                assert p.inner_text('#target')=='Tap '+str(n)
                click('number:'+str(n))
            click('next')
        assert str(round(100*(36*count-12)/(36*count-6)))+' points' in p.inner_text('.summary')
        done(True)
        print('New games passed',level,flush=True)
    for level,(_,puzzles) in enumerate(data['rooms']):
        begin(11,level)
        code=''
        for i,puzzle in enumerate(puzzles):
            code+=puzzle[2]
            if level==0 and i==0:
                click('clue')
                click('guide')
            else: answer(puzzle[2])
            assert code==''.join(p.locator('.code span').all_text_contents()).strip('·')
            click('next' if i<3 else 'door')
        p.fill('#lock input','0000')
        p.locator('#lock button').click()
        assert 'order' in p.inner_text('#feedback')
        p.fill('#lock input',code)
        p.locator('#lock button').click()
        click('complete')
        assert ('79 points' if level==0 else '90 points') in p.inner_text('.summary')
        done(True)
    assert '5 of 12 completed' in p.inner_text('main')
    assert not errors,errors
    print('Both rooms passed')
