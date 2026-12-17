"""Real Chromium smoke test for the P1 browser build. Requires Python playwright and Chromium."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.getenv('RAMEN_QA_DIR', str(ROOT.parent/'ramen_qa')))
OUT.mkdir(parents=True,exist_ok=True)
BASE=os.getenv('RAMEN_TEST_URL','http://127.0.0.1:4173/')
KEY='ramen-works.save.v1'
def action(p,a,id=None):
    q=f'[data-action="{a}"]'+(f'[data-id="{id}"]' if id else '')
    p.locator(q).first.click()
def save(p):return p.evaluate(f'JSON.parse(localStorage.getItem("{KEY}")).state')
def tick(p,t):p.clock.run_for(t)
def serve_first(p):
    card=p.locator('[data-action="order"].selected')
    assert card.count()==1, 'One selected order expected'
    st=save(p);oid=card.get_attribute('data-id')
    # State checkpoints might lag by <2s; inspect actual order via label if required.
    order=next((o for o in st['orders'] if o['id']==oid),None)
    if order is None:
        action(p,'order',oid);order=next(o for o in save(p)['orders'] if o['id']==oid)
    e=order['expected']
    bid=next(b['id'] for b in save(p)['bowls'] if b['status']=='clean')
    action(p,'bowl',bid)
    action(p,'noodle',e['noodleId'])
    action(p,'pot','pot1')
    tick(p,6000 if e['noodleId']=='noodle_medium' else 4500)
    print('pot at ready:',p.locator('[data-pot-status="pot1"]').inner_text(),flush=True)
    action(p,'pot','pot1')
    action(p,'broth',e['brothId'])
    for iid,qty in e['toppings'].items():
        for _ in range(qty):action(p,'topping',iid)
    action(p,'serve')
    data=save(p);receipt=next(r for r in data['receipts'] if r['orderId']==oid)
    assert receipt['result']=='served' and receipt['score']>=95,receipt
    tick(p,2100)
    action(p,'wash',bid)
    tick(p,2100)
    assert p.locator(f'[data-action="bowl"][data-id="{bid}"]').count()==1
    print('Served and washed',e['recipeId'],receipt,flush=True)
    return receipt
with sync_playwright() as w:
    def launch(): return w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu'])
    if os.getenv("RAMEN_MOBILE_ONLY")!="1":
        browser=launch()
        page=browser.new_page(viewport={'width':1280,'height':720})
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.clock.install()
        page.goto(BASE,wait_until='networkidle')
        page.screenshot(path=OUT/'title-desktop.png',full_page=True)
        action(page,'new')
        assert page.get_by_text('오늘의 메뉴').count()==1
        page.screenshot(path=OUT/'prep-desktop.png',full_page=True)
        action(page,'start');tick(page,6200)
        page.screenshot(path=OUT/'service-desktop.png',full_page=True)
        seen=set()
        for _ in range(8):
            if page.locator('[data-action="order"].selected').count()==0:tick(page,20000)
            if page.locator('[data-action="order"].selected').count()==0:break
            r=serve_first(page);seen.add(r['recipeId'])
            if seen=={'shoyu','shio'}:break
        assert seen=={'shoyu','shio'},seen
        # Persist partially cooked pot and reload
        action(page,'noodle','noodle_medium');action(page,'pot','pot1');tick(page,2100)
        before=save(page)
        page.reload(wait_until='networkidle')
        action(page,'continue')
        assert page.get_by_role('dialog').count()==1
        restored=save(page)
        assert restored['pots'][0]['status']=='boiling',restored['pots']
        action(page,'resume')
        tick(page,210000)
        assert page.get_by_text('영업 종료',exact=False).count()>=1
        final=save(page)
        assert final['phase']=='results' and final['ledger']['settlementApplied'], (final['phase'], final['simTimeMs'], final['paused'], final['ledger'])
        page.reload(wait_until='networkidle'); action(page,'continue')
        assert save(page)['phase']=='results', 'settlement must persist immediately'
        l=final['ledger']
        assert final['cash']==l['openingCash']+l['sales']+l['tips']-l['stockPurchases']-l['upgradePurchases']-l['paidOperatingCost']
        page.screenshot(path=OUT/'results-desktop.png',full_page=True)
        action(page,'advance')
        assert save(page)['day']==2
        assert not errors,errors
        print('PASS desktop: both ramen, wash, reload, closing, settlement, day 2; cash',final['cash'],flush=True)
        browser.close()
    for width,height in [(360,640),(390,844),(430,932)]:
        browser=launch()
        m=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,device_scale_factor=1)
        errs=[];m.on('pageerror',lambda e:errs.append(str(e)))
        m.on('dialog',lambda d:d.accept())
        m.clock.install();m.goto(BASE,wait_until='networkidle');m.locator('[data-action=new]').tap();m.locator('[data-action=start]').tap();tick(m,6200)
        assert m.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
        m.screenshot(path=OUT/f'mobile-{width}.png',full_page=True)
        if width==390:
            serve_first(m)
            assert not errs,errs
        print('PASS mobile viewport',width,height,flush=True)
        browser.close()
    print('MOBILE BROWSER SMOKE TESTS PASSED' if os.getenv('RAMEN_MOBILE_ONLY')=='1' else 'ALL BROWSER SMOKE TESTS PASSED',flush=True)
