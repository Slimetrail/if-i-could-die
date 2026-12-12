import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
pre=sys.argv[1]
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS); ctx=b.new_context(viewport={'width':412,'height':915},is_mobile=True,has_touch=True,service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:300]) if m.type in ('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_function('window.S3D&&window.__app&&window.Create',timeout=90000); pg.wait_for_timeout(1500)
    pg.evaluate('document.querySelector("[data-act=new]").click()'); pg.wait_for_selector('.cc-right',timeout=20000)
    pg.click('[data-c=race][data-v=tiefling]'); pg.wait_for_function('document.getElementById("cld").hidden',timeout=240000); pg.wait_for_timeout(8000)
    pg.screenshot(path=pre+'race.png',timeout=300000)
    s=pg.evaluate('''()=>{const s=__app.st;s.cls="Illusion";s.deck=__app.drawEight();s.ans=[0,1,2,3,0,1,2,3];s.perm=s.deck.map(()=>[0,1,2,3]);s.qi=7;s.look=null;__app.show("look");return 1}''')
    pg.wait_for_timeout(9000); pg.screenshot(path=pre+'look.png',timeout=300000)
    print('INFO',json.dumps(pg.evaluate('S3D.info()')))
    print('\n'.join(errs)[:3000])
