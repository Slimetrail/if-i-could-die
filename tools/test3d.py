
import json,sys,time
from playwright.sync_api import sync_playwright
SH='/workspace/projects/if-i-could-die/build-app-shots/'
R={}; errs=[]
def note(k,v): R[k]=v; print(k,'=>',json.dumps(v)[:400],flush=True)
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=document-user-activation-required']
def hook(pg):
    pg.on('console',lambda m: errs.append(('console.'+m.type,m.text)) if m.type in('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append(('pageerror',str(e))))
    pg.on('requestfailed',lambda r: errs.append(('reqfailed',r.url)))
def shot(pg,n,wait=0):
    if wait: pg.wait_for_timeout(wait)
    pg.screenshot(path=SH+n); 
import atexit
atexit.register(lambda: print('ERRS',json.dumps(errs)[:3000]))
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=ARGS)
    ctx=b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); hook(pg)
    pg.goto('http://localhost:8123/index.html')
    pg.wait_for_function('window.SlimeSplash')
    pg.wait_for_timeout(300)
    note('intro_state_300ms',pg.evaluate('SlimeSplash.state()'))
    note('tap_to_start_visible',pg.evaluate('(()=>{const t=document.querySelector(".slsplash-tap");return !!t&&getComputedStyle(t).display!=="none"&&getComputedStyle(t).visibility!=="hidden"})()'))
    shot(pg,'3d-01-intro.png')
    t0=time.time(); pg.wait_for_function('SlimeSplash.state()==="done"',timeout=10000); note('intro_done_s',round(time.time()-t0+0.3,2))
    note('intro_audio',pg.evaluate('(()=>{const a=SlimeSplash.audio();return a?{paused:a.paused,src:a.src.split("/").pop()}:null})()'))
    pg.wait_for_function('window.S3D',timeout=20000)
    pg.wait_for_timeout(9000)
    note('menu_canvas',pg.evaluate('!!document.querySelector("#menu3d canvas")'))
    note('update_btn_visible',pg.is_visible('#updbtn'))
    note('menu_info',pg.evaluate('S3D.info()'))
    shot(pg,'3d-02-menu.png')
    # wait for SW, then reload paths
    pg.wait_for_function('navigator.serviceWorker&&navigator.serviceWorker.controller!==null||(location.reload(),false)',timeout=60000) if False else None
    pg.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    pg.wait_for_timeout(15000)
    pg.reload(); pg.wait_for_function('window.SlimeSplash')
    note('reload_intro_skipped',pg.evaluate('window.__introSkipped'))
    t0=time.time(); pg.wait_for_function('SlimeSplash.state()==="done"',timeout=5000); note('reload_intro_gone_s',round(time.time()-t0,2))
    note('sw_controls',pg.evaluate('!!navigator.serviceWorker.controller'))
    pg.tap('[data-act=new]'); pg.wait_for_timeout(300)
    note('reload_first_tap_reached_game',pg.evaluate('__app.st.screen'))
    # update-button reload path: press Update (no new version -> status text). Then simulate the controllerchange reload
    pg.evaluate('__app.show("menu")'); pg.tap('[data-act=update]'); pg.wait_for_timeout(2500); note('update_status',pg.inner_text('#updst'))
    pg.evaluate('location.reload()'); pg.wait_for_function('window.SlimeSplash'); t0=time.time()
    pg.wait_for_function('SlimeSplash.state()==="done"',timeout=5000); note('update_reload_intro_gone_s',round(time.time()-t0,2))
    pg.tap('[data-act=new]'); pg.wait_for_timeout(300); note('update_reload_first_tap',pg.evaluate('__app.st.screen'))
    # flow
    def small():
        return pg.evaluate('''()=>[...document.querySelectorAll("#app button, #app input")].filter(e=>e.offsetParent&&!e.disabled).map(e=>{const r=e.getBoundingClientRect();return [(e.textContent||e.ariaLabel||"").trim().slice(0,16),Math.round(r.width),Math.round(r.height)]}).filter(x=>x[1]<48||x[2]<48)''')
    sm={}
    sm['race']=small(); shot(pg,'3d-03-race.png')
    pg.tap('[data-act=race][data-v=tiefling]'); shot(pg,'3d-03b-race-picked.png',200); pg.tap('[data-act=next]')
    sm['cls']=small(); pg.tap('[data-act=cls][data-v=Duelist]') if pg.query_selector('[data-act=cls][data-v=Duelist]') else pg.locator('[data-act=cls]').first.tap()
    shot(pg,'3d-04-class.png',200); pg.tap('[data-act=next]')
    for i in range(8):
        pg.wait_for_selector('text=Question %d of 8'%(i+1)); sm['quiz']=small()
        if i==0:
            shot(pg,'3d-05-question.png')
            note('quiz_has_letters_or_tags_or_digits',pg.evaluate('(()=>{const t=[...document.querySelectorAll(".opt")].map(e=>e.innerText).join("|")+document.querySelector(".stem").innerText;return /\\[|\\]|\\b[ABCD]\\)|\\d/.test(t)?t:false})()'))
        pg.locator('[data-act=ans]').nth(i%4).tap(); pg.wait_for_timeout(450)
    pg.wait_for_selector('text=Your appearance')
    pg.wait_for_function('!document.getElementById("ld")',timeout=60000); pg.wait_for_timeout(4000)
    sm['look']=small()
    pg.evaluate('S3D.resetPerf()'); pg.wait_for_timeout(5000); note('char_info',pg.evaluate('S3D.info()'))
    shot(pg,'3d-06-appearance-tiefling.png')
    pg.locator('[data-act=stepf][data-f=hair][data-d="1"]').tap(); pg.wait_for_timeout(3500); shot(pg,'3d-06b-face-camera.png')
    for k in range(4): shot(pg,'3d-06c-hair-motion-%d.png'%k,250)
    pg.evaluate('__app.st.sex="f";__app.show("look")'); pg.wait_for_timeout(3500); shot(pg,'3d-06d-tiefling-female.png')
    for race in ['human','dwarf','elf','dragon','orc']:
        pg.evaluate('(r=>{const s=__app.st;s.race=r;s.sex="m";s.frame="body";s.look={face:2,hair:1,skin:3,eyes:2,hcol:4,race:r};__app.show("look")})("%s")'%race)
        pg.wait_for_function('!document.getElementById("ld")',timeout=60000); pg.wait_for_timeout(3500)
        shot(pg,'3d-07-appearance-%s.png'%race)
        pg.evaluate('__app.st.frame="face";__app.show("look")'); pg.wait_for_timeout(3000); shot(pg,'3d-07-face-%s.png'%race)
    pg.evaluate('(()=>{const s=__app.st;s.race="tiefling";s.frame="body";s.look={face:0,hair:2,skin:1,eyes:1,hcol:1,race:"tiefling"};__app.show("look")})()')
    pg.wait_for_timeout(3000); pg.tap('[data-act=next]')
    pg.wait_for_selector('text=Your starting stats'); pg.wait_for_timeout(900); sm['stats']=small(); shot(pg,'3d-08-stats.png')
    pg.tap('[data-act=next]'); pg.wait_for_selector('text=Your starting kingdom'); pg.wait_for_timeout(3000); sm['realm']=small()
    note('kingdoms',pg.evaluate('__app.st.kingdoms')); shot(pg,'3d-09-kingdom.png')
    for r in pg.evaluate('__app.st.kingdoms'):
        pg.tap('[data-act=realm][data-v=%s]'%r); pg.wait_for_timeout(2200); shot(pg,'3d-09-kingdom-%s.png'%r)
    r0=pg.evaluate('__app.st.kingdoms[0]'); pg.tap('[data-act=hist][data-v=%s]'%r0); pg.wait_for_timeout(300)
    note('panel_open',pg.evaluate('(()=>{const w=document.getElementById("hwin");return {open:!document.getElementById("hpanel").hidden,scrolls:w.scrollHeight>w.clientHeight,chars:w.textContent.length,more:!document.getElementById("hmore").hidden,realmUnchanged:__app.st.realm}})()'))
    shot(pg,'3d-09h-history-panel.png'); pg.evaluate('document.getElementById("hwin").scrollTop=99999'); pg.wait_for_timeout(200); shot(pg,'3d-09i-history-panel-end.png')
    note('panel_more_hidden_at_end',pg.evaluate('document.getElementById("hmore").hidden'))
    pg.tap('[data-act=histclose]'); pg.wait_for_timeout(200)
    note('fonts',pg.evaluate('[document.fonts.check("16px \'Atkinson Hyperlegible\'"),document.fonts.check("700 20px Cinzel"),getComputedStyle(document.querySelector(".hdr .ttl b")).fontFamily]'))
    note('kingdom_info',pg.evaluate('S3D.info()'))
    pg.tap('[data-act=next]'); pg.wait_for_selector('text=Ready to begin'); pg.wait_for_timeout(500); sm['begin']=small(); shot(pg,'3d-10-begin.png')
    note('small_targets',sm)
    # offline fresh launch: new page, offline, cached models
    pg.close()
    ctx.set_offline(True)
    pg2=ctx.new_page(); hook(pg2); pg2.goto('http://localhost:8123/index.html'); pg2.wait_for_function('window.SlimeSplash')
    note('offline_new_session_intro_skipped',pg2.evaluate('window.__introSkipped'))
    pg2.wait_for_function('SlimeSplash.state()==="done"',timeout=10000)
    pg2.tap('[data-act=new]'); pg2.tap('[data-act=race][data-v=dragon]'); pg2.tap('[data-act=next]'); pg2.locator('[data-act=cls]').first.tap(); pg2.tap('[data-act=next]')
    for i in range(8): pg2.wait_for_selector('text=Question %d of 8'%(i+1)); pg2.locator('[data-act=ans]').first.tap(); pg2.wait_for_timeout(450)
    pg2.wait_for_function('!document.getElementById("ld")',timeout=60000); pg2.wait_for_timeout(2500); shot(pg2,'3d-11-offline-dragon.png')
    note('offline_ok',True)
    b.close()
note('errors',errs)
json.dump(R,open('/tmp/test3d.json','w'),indent=1)
