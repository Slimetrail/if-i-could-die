import json,sys
from playwright.sync_api import sync_playwright
out=sys.argv[1]; dsf=float(sys.argv[2]) if len(sys.argv)>2 else 1; wait=int(sys.argv[3]) if len(sys.argv)>3 else 40000
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS)
    ctx=b.new_context(viewport={'width':412,'height':915},device_scale_factor=dsf,is_mobile=True,has_touch=True,service_workers='block')
    pg=ctx.new_page()
    pg.on('console',lambda m: errs.append(m.type+': '+m.text) if m.type in('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)))
    pg.on('requestfailed',lambda r: errs.append('reqfailed: '+r.url))
    pg.goto('http://localhost:8123/index.html')
    pg.wait_for_function('window.S3D',timeout=60000)
    pg.wait_for_timeout(wait)
    print('INFO',json.dumps(pg.evaluate('S3D.info()'))); print('T3',pg.evaluate('JSON.stringify(window.__t3)'))
    pg.screenshot(path=out,timeout=200000)
    print('ERRS',json.dumps(errs)[:3000])
