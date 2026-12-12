import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
races=sys.argv[1].split(','); pre=sys.argv[2] if len(sys.argv)>2 else '/tmp/ch3-'
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS)
    ctx=b.new_context(viewport={'width':412,'height':915},device_scale_factor=1,is_mobile=True,has_touch=True,service_workers='block')
    pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:300]) if m.type in ('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.goto('http://localhost:8123/index.html'); pg.wait_for_function('window.S3D&&window.__app',timeout=60000); pg.wait_for_timeout(3000)
    for r in races:
        race,sex=r.split('_')
        pg.evaluate('(([r,x])=>{const s=__app.st;s.race=r;s.sex=x;s.cls=s.cls||"Duelist";s.frame="body";s.look={face:2,hair:1,skin:2,eyes:2,hcol:3,race:r};__app.show("look")})(%s)'%json.dumps([race,sex]))
        pg.wait_for_function('!document.getElementById("ld")',timeout=180000); pg.wait_for_timeout(8000)
        pg.evaluate('S3D.resetPerf&&S3D.resetPerf()'); pg.wait_for_timeout(4000)
        print('INFO',r,json.dumps(pg.evaluate('S3D.info()')), json.dumps(pg.evaluate('S3D.char.debug()')))
        pg.screenshot(path=pre+r+'.png',timeout=200000)
        pg.evaluate('__app.st.frame="face";__app.show("look")'); pg.wait_for_timeout(5000)
        pg.screenshot(path=pre+r+'-face.png',timeout=200000)
    print('ERRS','\n'.join(errs)[:3000])
