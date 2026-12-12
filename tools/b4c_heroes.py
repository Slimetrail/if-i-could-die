# Front shot per hero: python3 b4c_heroes.py outdir W H key1 key2 ...
import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
out=sys.argv[1]; Wd=int(sys.argv[2]); Ht=int(sys.argv[3]); keys=sys.argv[4:]
tag='portrait' if Wd<Ht else 'landscape'
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS); ctx=b.new_context(viewport={'width':Wd,'height':Ht},is_mobile=Wd<820,has_touch=True,service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_function('window.S3D&&window.__app&&window.Create',timeout=120000); pg.wait_for_timeout(1000)
    pg.evaluate('document.querySelector("[data-act=new]").click()'); pg.wait_for_selector('.cc-right',timeout=30000)
    for k in keys:
        race,sex=k.rsplit('_',1)
        pg.click('[data-c=race][data-v=%s]'%race); pg.wait_for_timeout(300); pg.click('.cc-right [data-c=sex][data-v=%s]'%sex)
        pg.wait_for_function('S3D.char.debug && S3D.char.debug().key==="%s"'%k,timeout=400000)
        pg.evaluate('S3D.char.setYaw(0)'); pg.wait_for_timeout(5000)
        pg.screenshot(path='%s/b4c-hero-%s-%s-front.png'%(out,k,tag),timeout=300000)
        print('SHOT',k,json.dumps(pg.evaluate('S3D.info()')),flush=True)
    print('\n'.join(errs)[:2000])
