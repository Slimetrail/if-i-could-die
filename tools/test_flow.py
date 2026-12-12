import json,sys,time
from playwright.sync_api import sync_playwright
SH='/workspace/projects/if-i-could-die/build-app-shots/'
R={}
errs=[];
def note(k,v):
    R[k]=v; print(k,'=>',v,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(headless=True)
    ctx=b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page()
    pg.on('console',lambda m: errs.append(('console.'+m.type,m.text)) if m.type in('error','warning') else None)
    pg.on('pageerror',lambda e: errs.append(('pageerror',str(e))))
    pg.on('requestfailed',lambda r: errs.append(('reqfailed',r.url)))
    pg.goto('http://localhost:8123/index.html')
    pg.wait_for_function('window.SlimeSplash')
    pg.wait_for_timeout(400)
    note('splash_state_at_400ms',pg.evaluate('SlimeSplash.state()'))
    pg.screenshot(path=SH+'01-intro-logo.png')
    t0=time.time()
    pg.wait_for_function('SlimeSplash.state()==="done"',timeout=8000)
    note('splash_done_after_s',round(time.time()-t0+0.4,2))
    note('splash_sound_attempted',pg.evaluate('(function(){var a=SlimeSplash.audio();return a?{paused:a.paused,t:a.currentTime,src:a.src.split("/").pop()}:null})()'))
    pg.wait_for_timeout(300)
    note('menu_visible',pg.is_visible('text=New Game'))
    note('continue_disabled_no_save',pg.evaluate('document.querySelector("[data-act=cont]").disabled'))
    pg.screenshot(path=SH+'02-menu.png')
    # sw
    pg.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    pg.wait_for_function('navigator.serviceWorker.controller||true')
    pg.reload(); pg.wait_for_function('navigator.serviceWorker.controller!==null',timeout=8000)
    note('sw_controls_page',True)
    pg.wait_for_function('SlimeSplash.state()==="done"',timeout=8000)
    pg.click('[data-act=update]'); pg.wait_for_timeout(1800)
    note('update_status_text',pg.inner_text('#updst'))
    pg.screenshot(path=SH+'03-menu-update-checked.png')
    pg.click('[data-act=settings]'); pg.screenshot(path=SH+'04-settings-stub.png'); pg.click('[data-act=menu]')
    def targets(label):
        bad=pg.evaluate('''()=>[...document.querySelectorAll("#app button, #app input")].filter(e=>e.offsetParent&&!e.disabled).map(e=>{const r=e.getBoundingClientRect();return [e.className.slice(0,20)+"|"+(e.textContent||"").trim().slice(0,16),Math.round(r.width),Math.round(r.height)]}).filter(x=>x[1]<48||x[2]<48)''')
        R.setdefault('small_targets',{})[label]=bad
    targets('menu')
    pg.click('[data-act=new]'); pg.wait_for_selector('text=How many kingdoms'); targets('count')
    pg.screenshot(path=SH+'05-kingdom-count.png')
    pg.click('[data-act=count][data-v="4"]'); pg.click('[data-act=next]')
    pg.wait_for_selector('text=Where do you start'); targets('realm')
    note('kingdoms',pg.evaluate('__app.st.kingdoms'))
    pg.screenshot(path=SH+'06-kingdom-pick.png')
    pg.click('[data-act=realm][data-v=dwarf]'); pg.click('[data-act=next]')
    pg.wait_for_selector('text=Choose your race'); targets('race')
    pg.click('[data-act=race][data-v=tiefling]'); pg.wait_for_timeout(100)
    pg.screenshot(path=SH+'07-race.png'); pg.click('[data-act=next]')
    pg.wait_for_selector('text=Choose your class'); targets('class')
    pg.click('[data-act=cls][data-v=Illusion]'); pg.screenshot(path=SH+'08-class.png'); pg.click('[data-act=next]')
    pg.wait_for_selector('text=Question 1 of 8'); targets('quiz')
    pg.screenshot(path=SH+'09-question-1.png')
    picks=[]
    for i in range(8):
        pg.wait_for_selector('text=Question %d of 8'%(i+1))
        btns=pg.query_selector_all('.opt')
        k=(i*3+1)%4
        txt=btns[k].inner_text()
        btns[k].click()
        if i==3: pg.screenshot(path=SH+'10-question-4-selected.png')
        pg.wait_for_timeout(450)
    pg.wait_for_selector('text=Your starting stats'); pg.wait_for_timeout(1000); targets('stats')
    pg.screenshot(path=SH+'11-stats.png')
    info=pg.evaluate('''()=>{const s=__app.st;const D=DATA,E=Engine;const f=E.finalStats(D.Q,s.deck.map((q,i)=>({q,a:s.ans[i]})),s.race,s.cls);
      const shown=[...document.querySelectorAll(".stat .val")].map(e=>+e.textContent);
      const lean=E.leanOf(D.Q,s.deck.map((q,i)=>({q,a:s.ans[i]})));
      return {deck:s.deck,ans:s.ans,lean,eng:f.map(x=>x.total),shown,sumQ:f.reduce((a,x)=>a+x.fromAnswers,0),sumAll:f.reduce((a,x)=>a+x.total,0)}}''')
    note('stats_info',info)
    pg.click('[data-act=next]'); pg.wait_for_selector('text=Your appearance'); targets('look')
    pg.screenshot(path=SH+'12-appearance-tiefling.png')
    pg.click('[data-act=sex][data-v=f]'); pg.click('[data-act=stepf][data-f=face][data-d="1"]'); pg.click("[data-act=stepf][data-f=hair][data-d=\"1\"]");pg.click("[data-act=stepf][data-f=hair][data-d=\"1\"]"); pg.click('[data-f=skin][data-v="4"]'); pg.click('[data-f=eyes][data-v="2"]')
    pg.screenshot(path=SH+'13-appearance-changed.png')
    pg.evaluate('document.querySelector(".body").scrollTop=9999'); pg.screenshot(path=SH+'14-appearance-scrolled.png')
    pg.click('[data-act=next]'); pg.wait_for_selector('text=Ready to begin'); targets('begin')
    pg.screenshot(path=SH+'15-begin.png')
    pg.click('[data-act=begin]'); pg.wait_for_selector('text=Play comes next'); pg.screenshot(path=SH+'16-begin-dialog.png')
    pg.click('#modal [data-act=closedlg]')
    # dragon + dwarf + orc looks
    for race,cls,shot in (('dragon','Knight','17-appearance-dragon'),('orc','Barbarian','18-appearance-orc'),('elf','Hunter','19-appearance-elf'),('human','Crook','20-appearance-human'),('dwarf','Knight','21-appearance-dwarf')):
        pg.evaluate('''([r,c])=>{const s=__app.st;s.race=r;s.cls=c;s.look={face:3,hair:2,skin:3,eyes:3,hcol:3,race:r};s.name="Test";__app.show("look")}''',[race,cls]); pg.wait_for_timeout(150)
        pg.screenshot(path=SH+shot+'.png')
    # reload and continue
    pg.reload(); pg.wait_for_function('SlimeSplash.state()==="done"',timeout=8000)
    note('continue_enabled_after_save',not pg.evaluate('document.querySelector("[data-act=cont]").disabled'))
    pg.click('[data-act=cont]'); pg.wait_for_selector('text=Ready to begin'); pg.screenshot(path=SH+'22-continue-loads-begin.png')
    # offline
    ctx.set_offline(True)
    pg2=ctx.new_page(); e2=[]
    pg2.on('console',lambda m: e2.append(m.text) if m.type=='error' else None)
    pg2.goto('http://localhost:8123/index.html')
    pg2.wait_for_function('window.SlimeSplash',timeout=8000)
    pg2.wait_for_function('SlimeSplash.state()==="done"',timeout=8000)
    note('offline_menu_loaded',pg2.is_visible('text=New Game'))
    note('offline_logo_loaded',pg2.evaluate('fetch("slimesplash/logo3-neon-chosen-v1.jpg").then(r=>r.ok)'))
    note('offline_sound_loaded',pg2.evaluate('fetch("slimesplash/logo-sound-3-neon-glow.mp3").then(r=>r.ok)'))
    pg2.click('[data-act=new]'); pg2.click('[data-act=confirmnew]') if pg2.query_selector('[data-act=confirmnew]') else None
    pg2.wait_for_selector('text=How many kingdoms'); note('offline_flow_ok',True)
    pg2.screenshot(path=SH+'23-offline-kingdom-count.png')
    note('offline_console_errors',e2)
    note('offline_update_text',(pg2.click('text=Cancel') if False else None))
    b.close()
note('errors_online',errs)
json.dump(R,open('/tmp/iicdiw_result.json','w'),indent=1)
