# End-to-end flow test for the build-3 creator: New Game -> Race -> Class -> Questions -> Appearance -> Stats -> Kingdom -> Begin.
# Usage: python3 tools/b3c_flow.py [port]   (serves wt-chars on that port beforehand)
import json,sys,time
from playwright.sync_api import sync_playwright
PORT=sys.argv[1] if len(sys.argv)>1 else '8124'
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
CREATE=('race','cls','quiz','look','stats','realm')
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS); ctx=b.new_context(viewport={'width':412,'height':915},is_mobile=True,has_touch=True,service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' else None)
    pg.goto('http://localhost:%s/index.html'%PORT); pg.wait_for_function('window.S3D&&window.__app&&window.Create',timeout=120000)
    pg.evaluate('document.querySelector("[data-act=new]").click()'); pg.wait_for_selector('.cc-right',timeout=30000)
    seen=[]; steps=0
    while steps<40:
        steps+=1; scr=pg.evaluate('__app.st.screen'); seen.append(scr)
        if scr not in CREATE: break
        if scr=='race': pg.evaluate('document.querySelector("[data-c=race][data-v=human]").click()')
        elif scr=='cls': pg.evaluate('(document.querySelector("[data-c=cls]")||{click(){}}).click()')
        elif scr=='quiz': pg.evaluate('(document.querySelector("[data-c=ans]")||{click(){}}).click()')
        elif scr=='realm': pg.evaluate('var c=document.querySelector("[data-c=count]");if(c)c.click();var r=document.querySelector("[data-c=realm]");if(r)r.click();')
        pg.wait_for_timeout(400)
        ok=pg.query_selector('[data-c=ok]')
        if ok is None or ok.is_disabled(): print('STUCK at',scr,'confirm disabled'); break
        pg.evaluate('document.querySelector("[data-c=ok]").click()'); pg.wait_for_timeout(700)
    final=pg.evaluate('__app.st.screen'); cc=pg.evaluate('!!document.querySelector(".cc")')
    print('PATH',' > '.join(seen)); print('FINAL',final,'creator-visible',cc)
    print('RESULT','PASS' if final not in CREATE and (not cc or final=='begin') and not [e for e in errs if e.startswith('pageerror')] else 'FAIL')
    print('\n'.join(errs)[:2000])
