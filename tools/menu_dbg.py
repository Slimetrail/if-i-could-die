import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS)
    ctx=b.new_context(viewport={'width':412,'height':915},device_scale_factor=1,is_mobile=True,has_touch=True,service_workers='block')
    pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:300]))
    pg.goto('http://localhost:8123/index.html'); pg.wait_for_function('window.__MENU',timeout=60000); pg.wait_for_timeout(45000)
    for step,js in [('all',''),('nosea','__MENU.sea.visible=false'),('noclouds','__MENU.clouds.forEach(c=>c.visible=false)'),('noglow','__MENU.sunGlow.visible=false'),('nobloom','__MENU.fx.bloom.enabled=false')]:
        if js: pg.evaluate(js)
        pg.wait_for_timeout(2500); pg.screenshot(path='/tmp/dbg_'+step+'.png',timeout=150000)
        print(step)
    print('CAM',pg.evaluate('JSON.stringify(__MENU.camera.position)'))
    print('\n'.join(e for e in errs if 'T3' not in e)[:3000])
