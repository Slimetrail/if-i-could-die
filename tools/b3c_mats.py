import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS); pg=b.new_page(viewport={'width':412,'height':915}); errs=[]
    pg.on('console',lambda m: errs.append(m.type+': '+m.text[:300]) if m.type in ('error','warning') else None)
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_function('window.S3D&&window.__app',timeout=90000)
    r=pg.evaluate('''async(k)=>{const m=await S3D.char.preload(k.split("_")[0],k.split("_")[1]); const out={}; m.root.traverse(o=>{if(o.isMesh){out[o.name]=[o.material.name,o.material.type,!!o.material.map,o.visible,o.material.color?o.material.color.getHexString():null,o.geometry.attributes.uv?1:0]}}); return out}''',sys.argv[1])
    for k,v in r.items(): print(k,v)
    print('\n'.join(errs)[:2000])
