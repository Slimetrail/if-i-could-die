# Per-character screenshots: python3 b3c_chars.py outdir key1,key2 [W H]
import json,sys,time
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
out=sys.argv[1]; keys=sys.argv[2].split(','); Wd=int(sys.argv[3]) if len(sys.argv)>3 else 412; Ht=int(sys.argv[4]) if len(sys.argv)>4 else 915
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS); ctx=b.new_context(viewport={'width':Wd,'height':Ht},is_mobile=True,has_touch=True,service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:300]) if m.type=='error' else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_function('window.S3D&&window.__app&&window.Create',timeout=90000); pg.wait_for_timeout(1000)
    pg.evaluate('document.querySelector("[data-act=new]").click()'); pg.wait_for_selector('.cc-right',timeout=20000)
    first=True
    for k in keys:
        r,s=k.split('_')
        if pg.evaluate('document.querySelector(".cc-right").classList.contains("shut")'): pg.click('.cc-tab.r'); pg.wait_for_timeout(400)
        pg.click('[data-c=race][data-v=%s]'%r); pg.wait_for_timeout(300)
        pg.click('.cc-right [data-c=sex][data-v=%s]'%s)
        pg.wait_for_function('document.getElementById("cld").hidden',timeout=300000)
        pg.click('.cc-tab.r'); pg.wait_for_timeout(400)
        pg.evaluate('S3D.char.setYaw(0)'); pg.wait_for_timeout(5000)
        pg.screenshot(path='%s/b3c-%s-front.png'%(out,k),timeout=300000)
        pg.evaluate('S3D.char.setYaw(0.75)'); pg.wait_for_timeout(5000)
        pg.screenshot(path='%s/b3c-%s-3q.png'%(out,k),timeout=300000)
        pg.evaluate('S3D.char.frame("face");S3D.char.setYaw(0.3)'); pg.wait_for_timeout(5000)
        pg.screenshot(path='%s/b3c-%s-face.png'%(out,k),timeout=300000)
        pg.evaluate('S3D.char.frame("body")')
        info=pg.evaluate('S3D.info()'); print(k,json.dumps({x:info[x] for x in ('triangles','calls')}),json.dumps(pg.evaluate('S3D.char.lights()')))
    print('\n'.join(errs)[:3000])
