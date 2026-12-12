import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
keys=sys.argv[1].split(','); pre=sys.argv[2]; W=int(sys.argv[3]) if len(sys.argv)>3 else 412; H=int(sys.argv[4]) if len(sys.argv)>4 else 915
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS)
    ctx=b.new_context(viewport={'width':W,'height':H},device_scale_factor=1,is_mobile=True,has_touch=True,service_workers='block')
    pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:300]) if m.type in ('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_function('window.S3D&&window.__app',timeout=90000); pg.wait_for_timeout(2000)
    for k in keys:
        race,sex=k.split('_')[:2]
        pg.evaluate('(([r,x])=>{const s=__app.st;s.race=r;s.sex=x;s.cls=s.cls||"Knight";s.frame="body";s.look={face:2,hair:1,skin:2,eyes:2,hcol:3,race:r,beard:2,horns:0};__app.show("look")})(%s)'%json.dumps([race,sex]))
        pg.wait_for_function('!document.getElementById("ld")',timeout=240000); pg.wait_for_timeout(9000)
        print('INFO',k,json.dumps(pg.evaluate('S3D.info()')),flush=True)
        pg.screenshot(path=pre+k+'.png',timeout=200000)
    print('ERRS','\n'.join(errs)[:3000])
    b.close()
