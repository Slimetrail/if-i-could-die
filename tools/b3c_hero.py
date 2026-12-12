# Hero (drop-in GLB) check shots: python3 b3c_hero.py outdir prefix [W H]
import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
out=sys.argv[1]; pre=sys.argv[2]; Wd=int(sys.argv[3]) if len(sys.argv)>3 else 412; Ht=int(sys.argv[4]) if len(sys.argv)>4 else 915
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS); ctx=b.new_context(viewport={'width':Wd,'height':Ht},is_mobile=Wd<820,has_touch=True,service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:300]) if m.type=='error' else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_function('window.S3D&&window.__app&&window.Create',timeout=120000); pg.wait_for_timeout(1000)
    pg.evaluate('document.querySelector("[data-act=new]").click()'); pg.wait_for_selector('.cc-right',timeout=30000)
    pg.click('[data-c=race][data-v=human]'); pg.wait_for_timeout(300); pg.click('.cc-right [data-c=sex][data-v=m]')
    pg.wait_for_function('S3D.char.debug && S3D.char.debug().key==="human_m"',timeout=400000)
    pg.wait_for_timeout(6000)
    pg.screenshot(path='%s/%s-race.png'%(out,pre),timeout=300000)
    if Wd<820: pg.click('.cc-tab.r'); pg.wait_for_timeout(600)
    for nm,js in [('front','S3D.char.setYaw(0)'),('3q','S3D.char.setYaw(0.7)'),('back','S3D.char.setYaw(3.14)'),('face','S3D.char.frame("face");S3D.char.setYaw(0.35)')]:
        pg.evaluate(js); pg.wait_for_timeout(5000); pg.screenshot(path='%s/%s-%s.png'%(out,pre,nm),timeout=300000)
    pg.evaluate('S3D.char.frame("body")'); pg.wait_for_timeout(3000)
    print('INFO',json.dumps(pg.evaluate('S3D.info()')),'lights',pg.evaluate('S3D.char.lights()'))
    print('\n'.join(errs)[:3000])
