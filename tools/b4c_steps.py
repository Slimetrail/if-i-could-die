# Step shots: python3 b4c_steps.py outdir W H  -> b4c-<tag>-<step>.png, plus class swap before/after; reports quiz panel overflow
import json,sys
from playwright.sync_api import sync_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
out=sys.argv[1]; Wd=int(sys.argv[2]); Ht=int(sys.argv[3]); tag='portrait' if Wd<Ht else 'landscape'
RACE=sys.argv[4] if len(sys.argv)>4 else 'orc'; SEX=sys.argv[5] if len(sys.argv)>5 else 'm'; ONLY=sys.argv[6] if len(sys.argv)>6 else ''
if RACE!='orc': tag+='-'+RACE+'_'+SEX
def shot(pg,n,w=4500): pg.wait_for_timeout(w); pg.screenshot(path='%s/b4c-%s-%s.png'%(out,tag,n),timeout=300000); print('SHOT',n,flush=True)
def ok(pg): pg.click('.cc-foot [data-c=ok]'); pg.wait_for_timeout(700)
OVF='(()=>{const s=document.querySelector(".cc-right .cc-scroll");return s?[s.scrollHeight,s.clientHeight]:null})()'
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS); ctx=b.new_context(viewport={'width':Wd,'height':Ht},is_mobile=Wd<820,has_touch=True,service_workers='block'); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:300]))
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_function('window.S3D&&window.__app&&window.Create',timeout=120000); pg.wait_for_timeout(1000)
    pg.evaluate('document.querySelector("[data-act=new]").click()'); pg.wait_for_selector('.cc-right',timeout=30000)
    pg.click('[data-c=race][data-v=%s]'%RACE+''); pg.wait_for_timeout(300); pg.click('.cc-right [data-c=sex][data-v=%s]'%SEX)
    pg.wait_for_function('S3D.char.debug && S3D.char.debug().key==="%s_%s"'%(RACE,SEX),timeout=400000); shot(pg,'race',6000)
    ok(pg); pg.click('[data-c=cls][data-v=Barbarian]'); shot(pg,'class-before')
    if ONLY=='warrior':
        print('INFO',json.dumps(pg.evaluate('S3D.info()')));sys.exit(0)
    pg.click('[data-c=cls][data-v=Necromancer]'); shot(pg,'class-after')
    ok(pg)
    for q in range(8):
        if q==0: print('QUIZ overflow',pg.evaluate(OVF)); shot(pg,'quiz',3500)
        pg.click('.cc-right [data-c=ans] >> nth=0'); pg.wait_for_timeout(250)
        if q==0: shot(pg,'quiz-answered',1500)
        if q==0 and ONLY=='quiz':
            print('INFO',json.dumps(pg.evaluate('S3D.info()')));sys.exit(0)
        ok(pg)
    shot(pg,'look'); ok(pg); print('STATS overflow',pg.evaluate(OVF)); shot(pg,'stats'); ok(pg); print('REALM overflow',pg.evaluate(OVF)); shot(pg,'realm')
    print('INFO',json.dumps(pg.evaluate('S3D.info()')))
    print('\n'.join(errs)[:2000])
