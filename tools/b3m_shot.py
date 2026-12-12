import json,sys,time
from playwright.sync_api import sync_playwright
# usage: b3m_shot.py OUT.png [portrait|landscape] [waitms] [port] [js-before-shot]
out=sys.argv[1]; orient=sys.argv[2] if len(sys.argv)>2 else 'portrait'; wait=int(sys.argv[3]) if len(sys.argv)>3 else 40000
port=sys.argv[4] if len(sys.argv)>4 else '8131'; js=sys.argv[5] if len(sys.argv)>5 else ''
vp={'width':412,'height':915} if orient=='portrait' else {'width':915,'height':412}
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS)
    ctx=b.new_context(viewport=vp,device_scale_factor=1,is_mobile=True,has_touch=True,service_workers='block')
    pg=ctx.new_page()
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:4000]) if m.type in('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.on('requestfailed',lambda r: errs.append('reqfailed: '+r.url))
    t=time.time(); pg.goto('http://localhost:'+port+'/index.html')
    pg.wait_for_function('window.S3D',timeout=90000)
    pg.wait_for_timeout(wait)
    if js: print('JS',pg.evaluate(js)); pg.wait_for_timeout(3000)
    print('INFO',json.dumps(pg.evaluate('S3D.info()')))
    print('MENUINFO',json.dumps(pg.evaluate('window.__MENU && window.__MENU.stats ? window.__MENU.stats() : null')))
    pg.screenshot(path=out,timeout=300000)
    u=[]
    for e in errs:
        if e not in u: u.append(e)
    print('ERRS',len(errs),json.dumps(u)[:6000]); print('SECS',round(time.time()-t))
