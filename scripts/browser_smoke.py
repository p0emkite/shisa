"""Chromium smoke: real keyboard movements and proximity interactions on built v0.0.3.
Set RAMEN_TEST_URL to the built standalone HTML or served dist. No game state mutation.
"""
import json, os, re, math
from pathlib import Path
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.getenv('RAMEN_QA_DIR', str(ROOT.parent/'ramen_qa')))
OUT.mkdir(parents=True,exist_ok=True)
BASE=os.getenv('RAMEN_TEST_URL','http://127.0.0.1:4173/')
KEY='ramen-works.save.v1'
MAP={'sink':(37.5,320),'bin':(80.5,320),'rack':(123.5,320),'noodle_thin':(166.5,320),'noodle_medium':(209.5,320),'pot1':(252.5,320),'pot2':(295.5,320),'broth_shoyu':(338.5,320),'broth_shio':(381.5,320),'chashu':(424.5,320),'menma':(467.5,320),'scallion':(510.5,320),'egg':(553.5,320),'nori':(596.5,320),'prep1':(293.5,296),'prep2':(346.5,296),**{f'seat{i+1}':(x,225) for i,x in enumerate([90,245,395,550])}}
def action(p,a):p.locator(f'[data-action="{a}"]').first.click()
def save(p):return p.evaluate(f'JSON.parse(localStorage.getItem("{KEY}")).state')
def tick(p,t):p.clock.run_for(max(1,round(t)))
def pos(p):return p.locator('#shop-scene').evaluate('(c)=>[Number(c.dataset.playerX), Number(c.dataset.playerY)]')
def near(p):return p.locator('#interaction-status').get_attribute('data-station')
def press(p,key):p.keyboard.press(key);tick(p,80)
def axis(p,index,to):
    for _ in range(4):
        cur=pos(p)[index];delta=to-cur
        if abs(delta)<=4:return
        key=('d' if delta>0 else 'a') if index==0 else ('s' if delta>0 else 'w')
        p.keyboard.down('Shift');p.keyboard.down(key)
        tick(p,abs(delta)/174*1000)
        p.keyboard.up(key);p.keyboard.up('Shift');tick(p,90)
    assert abs(pos(p)[index]-to)<8,(pos(p),index,to)
def go(p,id):
    x,y=MAP[id];cx,cy=pos(p)
    # Route around the island with keyboard motion, not programmatic repositioning.
    if y<=230:
        if cy>235:
            if cy<294:axis(p,1,320)
            axis(p,0,245 if cx<320 else 395)
            axis(p,1,225)
        axis(p,0,x);axis(p,1,y)
    else:
        if cy<245:
            axis(p,0,245 if cx<320 else 395)
        axis(p,1,320);axis(p,0,x)
        if y<315:axis(p,1,y)
    assert near(p)==id,(id,near(p),pos(p))
def use(p,id,key='Space'):
    go(p,id);press(p,key)
def choose_order(p):
    for _ in range(12):
        cards=p.locator('[data-order-id]')
        if cards.count():return cards.first.get_attribute('data-order-id')
        tick(p,2500)
    raise AssertionError('no pending order')
def serve_first(p):
    oid=choose_order(p);tick(p,2100)
    st=save(p);o=next(x for x in st['orders'] if x['id']==oid)
    e=o['expected']
    use(p,e['noodleId'],'Space');assert save(p)['kitchen']['held']['kind']=='noodle'
    use(p,'pot1');assert save(p)['pots'][0]['status']=='boiling'
    use(p,'rack','Space');bid=save(p)['kitchen']['held']['id']
    go(p,'pot1')
    elapsed=float(re.search(r'([0-9.]+)초', p.locator('[data-pot-label="pot1"]').inner_text()).group(1))*1000
    target=save(p)['pots'][0]['displayTargetMs']
    if elapsed<target:tick(p,target-elapsed)
    assert '건지기' in p.locator('[data-pot-status="pot1"]').inner_text(),(target,elapsed,p.locator('[data-pot-status="pot1"]').inner_text())
    press(p,'Space');assert next(b for b in save(p)['bowls'] if b['id']==bid)['noodleId']==e['noodleId']
    use(p,e['brothId'])
    for iid,qty in e['toppings'].items():
        for _ in range(qty):use(p,iid)
    use(p,o['seatId'])
    receipt=next(r for r in save(p)['receipts'] if r['orderId']==oid)
    assert receipt['result']=='served' and receipt['score']>=95,receipt
    print('Served with keyboard',e['recipeId'],receipt,flush=True)
    tick(p,2100);use(p,o['seatId'],'Space')
    assert next(b for b in save(p)['bowls'] if b['id']==bid)['status']=='dirty'
    use(p,'sink');tick(p,2100);use(p,'sink','Space');assert next(b for b in save(p)['bowls'] if b['id']==bid)['foodCost']==0
    use(p,'rack','Space');assert save(p)['kitchen']['locations'][bid]=='rack'
    print('Recovered, washed, and returned',bid,flush=True)
    return receipt
with sync_playwright() as w:
    def launch():return w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu'])
    if os.getenv('RAMEN_MOBILE_ONLY')!='1':
        browser=launch();p=browser.new_page(viewport={'width':1280,'height':720})
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.clock.install(time=datetime(2026,12,17,7,0,tzinfo=timezone.utc))
        p.goto(BASE,wait_until='networkidle');action(p,'new');action(p,'start');tick(p,6200)
        p.screenshot(path=OUT/'v003-service-desktop.png',full_page=True)
        assert p.locator('[data-action="pot"]').count()==0
        # Directional keys and pause behavior, then use the WASD path.
        x,y=pos(p);p.keyboard.down('ArrowRight');tick(p,250);p.keyboard.up('ArrowRight');tick(p,100);assert pos(p)[0]>x+15
        press(p,'Escape');assert p.get_by_role('dialog').count()==1
        x,y=pos(p);p.keyboard.down('ArrowLeft');tick(p,400);p.keyboard.up('ArrowLeft');assert pos(p)==(x,y) or pos(p)==[x,y]
        press(p,'Escape');assert p.get_by_role('dialog').count()==0
        go(p,'rack');press(p,'e');assert save(p)['kitchen']['held']['kind']=='bowl'
        press(p,'Space');assert save(p)['kitchen']['held'] is None
        seen=set()
        for _ in range(6):
            r=serve_first(p);seen.add(r['recipeId'])
            if seen=={'shoyu','shio'}:break
        assert seen=={'shoyu','shio'},seen
        # Carry an actual object, then reload and restore the exact map ownership.
        use(p,'rack','Space');use(p,'prep1','Space');use(p,'noodle_thin','Space');before=save(p)
        p.reload(wait_until='networkidle');action(p,'continue')
        assert p.get_by_role('dialog').count()==1
        after=save(p);assert after['kitchen']==before['kitchen'];action(p,'resume')
        p.screenshot(path=OUT/'v003-carry-desktop.png',full_page=True)
        if os.getenv('RAMEN_INTERACTION_ONLY')!='1':
            # Closing runs normally even after player has a carried object.
            tick(p,210000);final=save(p)
            assert final['phase']=='results' and final['ledger']['settlementApplied']
            assert final['kitchen']['held'] is None
            l=final['ledger'];assert final['cash']==l['openingCash']+l['sales']+l['tips']-l['stockPurchases']-l['upgradePurchases']-l['paidOperatingCost']
            p.screenshot(path=OUT/'v003-results-desktop.png',full_page=True)
            action(p,'advance');assert save(p)['day']==2
            assert not errors,errors
            print('PASS desktop: keyboard, both menus, carry, wash, pause, reload, settlement, day 2',flush=True)
        else:
            assert not errors,errors
            print('PASS desktop: one interaction key, both menus, carry, wash, pause, reload, E alias',flush=True)
        browser.close()
    for width,height in [(360,640),(390,844),(430,932)]:
        browser=launch();m=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,device_scale_factor=1)
        errors=[];m.on('pageerror',lambda e:errors.append(str(e)));m.on('dialog',lambda d:d.accept())
        m.clock.install();m.goto(BASE,wait_until='networkidle');m.locator('[data-action=new]').tap();m.locator('[data-action=start]').tap();tick(m,6200)
        assert m.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert m.locator('.touch-controls').is_visible();assert m.locator('[data-action=touch-carry]').count()==0;m.screenshot(path=OUT/f'v003-mobile-{width}.png',full_page=True)
        if width==390:
            # Playwright touch via CDP: hold the genuine virtual control, then tap Carry.
            cdp=m.context.new_cdp_session(m);btn=m.locator('[data-dir="ArrowDown"]');r=btn.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
            old=pos(m);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]});tick(m,220);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});tick(m,120)
            assert pos(m)[1]>old[1]+10,(old,pos(m))
            assert near(m)=='rack',near(m);m.locator('[data-action=touch-use]').tap();assert save(m)['kitchen']['held']['kind']=='bowl'
        assert not errors,errors
        print('PASS mobile viewport',width,height,flush=True);browser.close()
    print('ALL BROWSER SMOKE TESTS PASSED',flush=True)
