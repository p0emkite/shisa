import './styles.css'
import { seed,recipes,guests,p1Ingredients,p1Recipes,ingredientName,recipeName,tierP1 } from './data/seed'
import { initialState,transition,type Action } from './engine/actions'
import { dayTargetMs, isTrading,orderFor,bowlFor,type Bowl,type GameState,type Order } from './engine/state'
import { cashBalance,operatingProfit } from './engine/economy'
import { timingWindow } from './engine/quality'
import { loadGame,saveGame,clearSave,defaultSettings,type Settings } from './storage/save'
import { assetUrl,preloadAssets } from './render/assets'
import { drawScene,seatX } from './render/pixelScene'
import { playSound } from './render/audio'
import { esc,gold,timeLabel,seconds } from './ui/format'
const VERSION='0.0.1'
const app=document.querySelector<HTMLDivElement>('#app')!
let loaded:ReturnType<typeof loadGame>
const store:Pick<Storage,'getItem'|'setItem'|'removeItem'>={getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)}
loaded=loadGame(store)
let state:GameState=loaded.envelope?.state??initialState()
let settings:Settings=loaded.envelope?.settings??defaultSettings
let hasSave=!!loaded.envelope
let titleScreen=true,settingsOpen=false
let selectedNoodle=p1Ingredients.find(i=>i.category==='noodle'&&i.id==='noodle_medium')?.id??p1Ingredients[0].id
let notice=loaded.recovered?'백업 저장본을 복구했어요.':loaded.corrupt?'저장 파일을 읽지 못했어요. 새 게임으로 시작할 수 있어요.':''
let noticeKind='neutral',noticeUntil=0,saveError=false
let lastSave=performance.now(),lastFrame=performance.now(),acc=0
let canvas:HTMLCanvasElement|null=null,ctx:CanvasRenderingContext2D|null=null
let lastSignature='',lastCue=new Map<string,boolean>()
preloadAssets([...p1Ingredients.map(i=>i.id),...p1Recipes.map(r=>r.id),...seed.guests.filter(g=>g.unlockDay===1).map(g=>g.id),'chef'])
const img=(id:string,cls='sprite',alt='')=>`<img class="${cls}" src="${esc(assetUrl(id))}" alt="${esc(alt)}" draggable="false">`
const button=(action:string,label:string,options:{id?:string;extra?:string;cls?:string;disabled?:boolean;title?:string}={})=>`<button type="button" class="${esc(options.cls??'button')}" data-action="${action}" ${options.id?`data-id="${esc(options.id)}"`:''} ${options.extra?`data-extra="${esc(options.extra)}"`:''} ${options.disabled?'disabled':''} ${options.title?`title="${esc(options.title)}"`:''}>${label}</button>`
const selectedOrder=()=>orderFor(state,state.selectedOrderId)
const selectedBowl=()=>bowlFor(state,state.selectedBowlId)
const scene=()=>`<canvas class="shop-scene" id="shop-scene" width="480" height="270" aria-label="라멘 매장. 위쪽 대기 공간, 오른쪽 식권 자판기와 출입문, 아래쪽 바테이블과 주방."></canvas>`
const word=(b:Bowl)=>({clean:'빈 그릇',assembling:'조리 중',served:'식사 중',dirty:'세척 필요',washing:'세척 중'}[b.status])
function setNotice(message:string,kind='neutral'){notice=message;noticeKind=kind;noticeUntil=performance.now()+4500}
function persist(){saveError=!saveGame(store,state,settings);if(!saveError)hasSave=true;lastSave=performance.now()}
function dispatch(a:Action){
 const r=transition(state,a)
 if(!r.result.ok){if(r.result.message)setNotice(r.result.message,'bad');playSound('fail',settings.sound);render();return false}
 state=r.state
 if(r.result.message)setNotice(r.result.message,r.result.quality?(r.result.quality.accepted?'good':'bad'):'neutral')
 if(a.type!=='SELECT_ORDER'&&a.type!=='SELECT_BOWL')playSound(r.result.quality?(r.result.quality.accepted?'success':'fail'):'tap',settings.sound)
 persist();render();return true
}
function titleView(){return `
 <main class="title-page"><section class="title-hero">
 <div class="title-copy"><div class="brand-tag">RAMEN WORKS <span>v${VERSION}</span></div><h1>작은<br><em>라멘 가게</em></h1><p>정성껏 삶은 면 한 그릇.<br>오늘도 따뜻한 라멘 한 그릇을 완성해요.</p>
 <div class="title-actions">${hasSave?button('continue','이어하기 <span class="arrow">→</span>',{cls:'button primary big'}):''}${button('new','새 게임 <span class="arrow">→</span>',{cls:hasSave?'button secondary big':'button primary big'})}${button('settings','설정',{cls:'button quiet'})}</div>
 ${notice?`<p class="notice-inline">${esc(notice)}</p>`:''}
 <div class="prototype-note">수직 시제품 · 쇼유 / 시오 · 로컬 저장</div></div>
 <div class="title-art"><div class="shop-sign"><span>拉麵</span><small>RAMEN</small></div>${scene()}<div class="title-menu">${p1Recipes.map(r=>`<div>${img(r.id,'ramen-title')}<span>${esc(r.nameKo)} <b>${gold(r.basePrice)}</b></span></div>`).join('')}</div></div>
 </section></main>`}
function header(){
 const live=isTrading(state)
 const limit=state.phase==='closing'?(state.closingDeadlineMs??dayTargetMs):dayTargetMs
 return `<header class="topbar"><div class="brand"><span class="logo-mark">麵</span><div><b>RAMEN WORKS</b><small>DAY ${state.day.toString().padStart(2,'0')}</small></div></div>
 <div class="hud">
 ${live?`<div class="hud-item time"><small>${state.phase==='closing'?'마감 처리':'영업 시간'}</small><b id="time-display">${timeLabel(limit-state.simTimeMs)}</b></div><div class="hud-item"><small>오늘 매출</small><b><span id="sales-display">${gold(state.ledger.sales)}</span><small class="target"> / ${gold(tierP1.salesTarget)}</small></b><div class="thin-progress"><i id="sales-progress" style="width:${Math.min(100,state.ledger.sales/tierP1.salesTarget*100)}%"></i></div></div>`:''}
 <div class="hud-item cash"><small>보유 금액</small><b id="cash-display">${gold(state.cash)}</b></div>
 </div><div class="top-actions">${live?button('pause','Ⅱ',{cls:'icon-button',title:'일시정지'}):''}${button('settings','⚙',{cls:'icon-button',title:'설정'})}</div></header>`
}
function stockCount(id:string){return state.inventory[id]??0}
function recipeDetails(id:string){const r=recipes.get(id)!;return [ingredientName(r.noodleId),ingredientName(r.brothId),...Object.entries(r.toppings).map(([i,q])=>ingredientName(i)+(q>1?' ×'+q:''))]}
function prepView(){
 const low=p1Recipes.filter(r=>[r.noodleId,r.brothId,...Object.keys(r.toppings)].some(id=>stockCount(id)<3))
 return `${header()}<main class="prep-page"><section class="prep-hero panel"><div><span class="eyebrow">DAY ${state.day} · 영업 준비</span><h1>어서 오세요!</h1><p>메뉴와 식재료를 확인하고 오늘 영업을 시작하세요.</p><div class="goal"><span>매출 목표</span><strong>${gold(tierP1.salesTarget)}</strong></div>${button('start','영업 시작 <span class="arrow">→</span>',{cls:'button primary big'})}<div class="hint-small">3분 영업 · 재고는 다음 날로 이월됩니다.</div></div><div class="prep-scene">${scene()}</div></section>
 <section class="prep-grid"><div class="panel menu-panel"><div class="section-heading"><h2>오늘의 메뉴</h2><span>2종</span></div>${p1Recipes.map(r=>`<article class="menu-card">${img(r.id,'menu-ramen',r.nameKo)}<div><h3>${esc(r.nameKo)} <b>${gold(r.basePrice)}</b></h3><p>${esc(recipeDetails(r.id).join(' · '))}</p><small>원가 ${gold(r.estimatedFoodCost)}</small></div></article>`).join('')}<div class="subtle">메뉴 확장과 커스텀 주문은 다음 개발 단계에서 열립니다.</div></div>
 <div class="panel stock-panel"><div class="section-heading"><h2>식재료 재고</h2><span>5개 묶음 구매</span></div><div class="stock-list">${p1Ingredients.map(i=>`<div class="stock-row">${img(i.id,'ingredient-icon')}<span class="stock-name">${esc(i.nameKo)}</span><b class="${stockCount(i.id)<3?'low':''}">${stockCount(i.id)}개</b>${button('buy','+'+i.purchasePack+' · '+gold(i.unitCost*i.purchasePack),{id:i.id,cls:'button small secondary',disabled:state.cash<i.unitCost*i.purchasePack})}</div>`).join('')}</div>${low.length?`<div class="stock-alert">재료 부족: ${esc(low.map(r=>r.nameKo).join(', '))} 조리 재고를 확인하세요.</div>`:''}</div></section>
 <div class="prep-foot">P1 시제품에서는 동일한 두 메뉴로 다음 영업일을 반복합니다.</div></main>`
}
function orderCard(seat:GameState['seats'][number],i:number){
 const o=state.orders.find(o=>o.id===seat.orderId),customer=o?guests.get(o.guestId):null
 if(!o)return `<div class="order-card empty"><div class="order-num">${i+1}번 자리</div><span class="empty-text">빈 자리</span></div>`
 if(o.status!=='waiting')return `<div class="order-card finishing"><div class="order-num">${i+1}번 자리</div><div class="finished-guest">${img(o.guestId,'guest-icon')}<span>${o.status==='served'?'식사 중':'퇴장 중'}</span></div></div>`
 const expected=o.expected,sel=state.selectedOrderId===o.id
 const remaining=o.deadlineMs-state.simTimeMs
 return `<button type="button" data-action="order" data-id="${o.id}" class="order-card ${sel?'selected':''}" aria-pressed="${sel}"><div class="order-head"><span class="order-num">${i+1}번</span><span class="guest-name">${esc(customer?.placeholderNameKo??'손님')}</span><span class="patience-time" data-patience="${o.id}">${Math.ceil(remaining/1000)}초</span></div><div class="order-body">${img(expected.recipeId,'order-ramen')}<div><strong>${esc(recipeName(expected.recipeId))}</strong><small>${esc(ingredientName(expected.noodleId))} · ${esc(ingredientName(expected.brothId))}</small><div class="order-toppings">${Object.entries(expected.toppings).map(([id,q])=>`<span>${esc(ingredientName(id))}${q>1?' ×'+q:''}</span>`).join('')}</div></div></div><div class="patience-bar"><i data-patience-bar="${o.id}" style="width:${Math.max(0,remaining/o.initialPatienceMs*100)}%"></i></div></button>`
}
function potView(p:GameState['pots'][number],i:number){
 const boiling=p.status==='boiling',elapsed=state.simTimeMs-(p.startedAtMs??state.simTimeMs),target=p.displayTargetMs??1
 return `<div class="pot-card ${boiling?'boiling':''}"><button type="button" class="pot-main" data-action="pot" data-id="${p.id}"><div class="pot-symbol"><span class="pot-lid"></span><span class="pot-body"></span><span class="pot-handle"></span>${boiling?'<i class="steam">♨</i>':''}</div><div class="pot-text"><b>냄비 ${i+1}</b><span data-pot-label="${p.id}">${boiling?esc(ingredientName(p.noodleId))+' · '+seconds(elapsed):'누르면 삶기 시작'}</span></div></button>
 ${boiling?`<div class="pot-timing"><div class="timing-track"><span class="target-zone" style="left:${Math.max(0,(target-timingWindow(state.day))/(target*1.65)*100)}%;width:${2*timingWindow(state.day)/(target*1.65)*100}%"></span><i data-pot-bar="${p.id}"></i></div><div class="pot-caption" data-pot-status="${p.id}">삶는 중 · ${seconds(target)} 목표</div>${button('discard-pot','버리기',{id:p.id,cls:'mini-button'})}</div>`:''}</div>`
}
function bowlView(b:Bowl,i:number){
 const selected=state.selectedBowlId===b.id
 const enabled=b.status==='clean'||b.status==='assembling'||b.status==='dirty'
 return `<button type="button" class="bowl-slot ${b.status} ${selected?'selected':''}" data-action="${b.status==='dirty'?'wash':'bowl'}" data-id="${b.id}" ${enabled?'':'disabled'} aria-label="${i+1}번 그릇 ${word(b)}"><span class="bowl-symbol ${b.brothId?'has-broth':''}"><i></i></span><b>${i+1}</b><small ${b.status==='washing'?`data-wash="${b.id}"`:''}>${b.status==='dirty'?'세척하기':word(b)}</small></button>`
}
function ingredientButton(id:string,kind:'broth'|'topping'){
 const sel=selectedBowl(),disabled=!sel||sel.status!=='assembling'||!stockCount(id)||(kind==='broth'&&!!sel.brothId)||(kind==='topping'&&(sel.toppings[id]??0)>=seed.timing.maxToppingQuantity)
 return `<button type="button" data-action="${kind}" data-id="${id}" class="ingredient-btn" ${disabled?'disabled':''}>${img(id,'ingredient-icon')}<span>${esc(ingredientName(id))}</span><small>${stockCount(id)}</small></button>`
}
function bowlSummary(b:Bowl|undefined){
 if(!b)return '<span class="empty-plate">빈 그릇을 선택해 주세요.</span>'
 return `<div class="bowl-preview"><span class="mini-dish ${b.brothId==='broth_shoyu'?'soy':b.brothId==='broth_shio'?'salt':''}">${b.noodleId?'<i class="noodle-lines"></i>':''}${Object.entries(b.toppings).map(([id,q],i)=>img(id,'dish-topping t'+i,'')+(q>1?`<sup>×${q}</sup>`:'')).join('')}</span></div><div class="dish-summary"><strong>${b.id.replace('bowl','')}번 그릇</strong><small>${b.noodleId?esc(ingredientName(b.noodleId))+' ('+seconds(b.actualBoilMs??0)+')':'면 없음'} · ${b.brothId?esc(ingredientName(b.brothId)):'육수 없음'}</small><small>${Object.entries(b.toppings).map(([id,q])=>esc(ingredientName(id))+' ×'+q).join(' · ')||'토핑 없음'}</small></div>`
}
function serviceView(){
 const o=selectedOrder(),b=selectedBowl()
 return `${header()}<main class="game-layout"><section class="left-column">
 <div class="shop-panel panel"><div class="section-heading"><h2>영업 중인 가게</h2><div class="hall-count"><span id="queue-count">대기 ${state.queue.length}</span><span id="seat-count">좌석 ${state.seats.filter(x=>x.orderId).length}/${state.seats.length}</span></div></div>${scene()}<div class="shop-footer"><span><i class="dot"></i> 식권 자판기를 거쳐 입장</span><span>오늘 ${state.ledger.successfulOrders}그릇 서빙</span></div></div>
 <div class="panel orders-panel"><div class="section-heading"><h2>주문표</h2><span>${state.orders.filter(x=>x.status==='waiting').length}건 대기</span></div><div class="orders-grid">${state.seats.map(orderCard).join('')}</div><div class="order-foot">${o?`<span><b>${esc(recipeName(o.expected.recipeId))}</b> · ${gold(o.expected.orderPrice)} · ${esc(ingredientName(o.expected.noodleId))}</span>${button('cancel','주문 취소',{id:o.id,cls:'mini-button danger-text'})}`:'<span>손님이 착석하면 주문이 표시됩니다.</span>'}</div></div>
 </section><section class="panel workbench">
 <div class="section-heading workbench-heading"><h2>조리대</h2><span class="work-selected">${o?'선택 '+esc(recipeName(o.expected.recipeId)):'주문 대기 중'}</span></div>
 <div class="station"><h3><span class="step-no">1</span> 면 삶기 <small>초록 구간에서 건지기</small></h3><div class="noodle-choices">${p1Ingredients.filter(x=>x.category==='noodle').map(i=>button('noodle',img(i.id,'inline-icon')+`<span>${esc(i.nameKo)}</span><small>${stockCount(i.id)}</small>`,{id:i.id,cls:'noodle-choice '+(i.id===selectedNoodle?'selected':'')})).join('')}</div><div class="pots">${state.pots.map(potView).join('')}</div></div>
 <div class="station bowls-station"><h3><span class="step-no">2</span> 그릇 선택·세척 <small>더러운 그릇을 눌러 세척</small></h3><div class="bowls">${state.bowls.map(bowlView).join('')}</div></div>
 <div class="station"><h3><span class="step-no">3</span> 육수와 토핑</h3><div class="ingredients-group"><div class="broths">${p1Ingredients.filter(x=>x.category==='broth').map(x=>ingredientButton(x.id,'broth')).join('')}</div><div class="toppings">${p1Ingredients.filter(x=>x.category==='topping').map(x=>ingredientButton(x.id,'topping')).join('')}</div></div></div>
 <div class="serve-section"><div class="plate-info">${bowlSummary(b)}</div><div class="serve-actions">${button('discard-bowl','비우기',{cls:'button secondary',disabled:!b})}${button('serve','서빙하기 <span class="arrow">→</span>',{cls:'button primary serve-btn',disabled:!o||!b||!b.noodleId||!b.brothId})}</div><div class="action-guidance">${!o?'첫 손님이 식권을 구매 중이에요.':!b?'깨끗한 그릇을 먼저 골라 주세요.':!b.noodleId?'면을 고르고 냄비를 눌러 삶기 시작하세요.':!b.brothId?'주문에 맞는 육수와 토핑을 넣으세요.':'주문표와 구성을 비교한 후 서빙하세요.'}</div></div>
 </section></main>`
}
function resultsView(){
 const l=state.ledger,goal=l.sales>=tierP1.salesTarget
 const stats=[['매출',l.sales],['팁',l.tips],['식재료 사용 원가',-l.foodUsedCost],['운영비',-l.paidOperatingCost]]
 return `${header()}<main class="results-page"><section class="panel results-main"><div class="results-intro"><span class="eyebrow">DAY ${state.day} · 영업 종료</span><h1>${goal?'목표 달성!':'오늘도 수고했어요!'}</h1><p>${goal?'오늘의 매출 목표를 달성했습니다.':'내일은 더욱 맛있는 한 그릇을 만들어 봐요.'}</p></div><div class="result-hero"><div><small>오늘 매출</small><strong>${gold(l.sales)}</strong><span>목표 ${gold(tierP1.salesTarget)}</span></div><div><small>영업 순손익</small><strong class="${operatingProfit(state)<0?'low':''}">${gold(operatingProfit(state))}</strong><span>현재 현금 ${gold(state.cash)}</span></div></div><div class="result-stats"><div><small>성공 주문</small><b>${l.successfulOrders}</b></div><div><small>완벽 조리</small><b>${l.perfectOrders}</b></div><div><small>평균 품질</small><b>${l.successfulOrders?Math.round(l.qualitySum/l.successfulOrders):0}</b></div><div><small>대기 만료</small><b>${l.expiredOrders}</b></div></div><div class="result-breakdown">${stats.map(([k,v])=>`<div><span>${k}</span><b>${gold(Number(v))}</b></div>`).join('')}<div><span>재료 낭비 원가 (사용 원가에 포함)</span><b>${gold(l.discardedFoodCost)}</b></div><div><span>재조리 / 취소 / 대기열 이탈</span><b>${l.rejectedAttempts} / ${l.canceledOrders} / ${l.turnedAway}</b></div><div class="cash-check"><span>현금 흐름 검증</span><b>${cashBalance(state)===state.cash?'✓ 일치':'오류'}</b></div></div>${button('advance','다음 영업일 <span class="arrow">→</span>',{cls:'button primary big'})}</section>
 <section class="panel receipt-panel"><div class="section-heading"><h2>오늘의 주문 기록</h2><span>${state.receipts.length}건</span></div>${state.receipts.length?state.receipts.map(r=>`<div class="receipt-row">${img(r.recipeId,'ingredient-icon')}<div><b>${esc(recipeName(r.recipeId))}</b><small>${esc(guests.get(r.guestId)?.placeholderNameKo??'손님')}</small></div><span class="receipt-score ${r.result==='served'?'':'low'}">${r.result==='served'?r.score+'점':r.result==='expired'?'만료':'취소'}</span><b>${gold(r.sales+r.tip)}</b></div>`).join(''):'<p class="subtle">완료된 주문이 없습니다.</p>'}</section></main>`
}
function overlay(){
 if(settingsOpen||(!titleScreen&&isTrading(state)&&state.paused)){
  return `<div class="overlay"><section class="modal panel" role="dialog" aria-modal="true" aria-label="설정과 일시정지"><h2>${isTrading(state)&&state.paused&&!titleScreen?'잠시 멈춤':'설정'}</h2><p>${isTrading(state)&&state.paused&&!titleScreen?'면 삶기와 손님 대기 시간도 함께 멈췄어요.':'기기별 설정은 로컬에 저장됩니다.'}</p><label class="setting-row"><span>효과음</span><input type="checkbox" data-setting="sound" ${settings.sound?'checked':''}></label><label class="setting-row"><span>애니메이션 줄이기</span><input type="checkbox" data-setting="reduceMotion" ${settings.reduceMotion?'checked':''}></label>${!titleScreen&&isTrading(state)&&state.paused?button('resume','영업 계속하기',{cls:'button primary big'}):button('close-settings','닫기',{cls:'button primary big'})}${!titleScreen?button('title','타이틀로 돌아가기',{cls:'button quiet'}):''}<small>v${VERSION} · 로컬 저장</small></section></div>`
 }return ''
}
function updateNotice(){
 const el=document.querySelector<HTMLDivElement>('#notice')
 if(!el)return
 if(!notice||noticeUntil&&performance.now()>noticeUntil){el.hidden=true;return}
 el.hidden=false;el.className='notice '+noticeKind;el.textContent=notice
}
function render(){
 app.innerHTML=(titleScreen?titleView():state.phase==='prep'?prepView():state.phase==='results'?resultsView():serviceView())+
  `<div id="notice" class="notice" role="status" hidden></div>`+
  (saveError?'<div class="save-warning">저장 공간에 접근하지 못했어요. 새로고침 전에 주의하세요.</div>':'')+overlay()
 document.body.classList.toggle('playing',!titleScreen&&isTrading(state))
 canvas=document.querySelector<HTMLCanvasElement>('#shop-scene');ctx=canvas?.getContext('2d')??null
 if(ctx)drawScene(ctx,titleScreen||state.phase==='prep'?null:state,state.simTimeMs,settings.reduceMotion)
 if(canvas&&!titleScreen&&isTrading(state))canvas.addEventListener('click',e=>{
  if(state.paused)return;const r=canvas!.getBoundingClientRect(),x=(e.clientX-r.left)*480/r.width,y=(e.clientY-r.top)*270/r.height
  if(y<128||y>211)return
  const seat=state.seats.reduce((best,cur,i)=>Math.abs(x-seatX(i,state.seats.length))<Math.abs(x-seatX(state.seats.indexOf(best),state.seats.length))?cur:best)
  if(seat.orderId&&orderFor(state,seat.orderId))dispatch({type:'SELECT_ORDER',orderId:seat.orderId})
 })
 lastSignature=signature();updateNotice();updateLive()
}
function signature(){return [state.phase,state.paused,state.selectedOrderId,state.selectedBowlId,state.orders.map(o=>o.id+o.status).join(','),state.seats.map(s=>s.orderId).join(','),state.pots.map(x=>x.status).join(','),state.bowls.map(x=>x.status).join(','),state.queue.map(x=>x.id).join(',')].join('|')}
function updateLive(){
 if(titleScreen||!isTrading(state))return
 const time=document.querySelector('#time-display');if(time)time.textContent=timeLabel((state.phase==='closing'?state.closingDeadlineMs??dayTargetMs:dayTargetMs)-state.simTimeMs)
 for(const el of document.querySelectorAll<HTMLElement>('[data-patience]')){const o=orderFor(state,el.dataset.patience??null);if(o){el.textContent=Math.max(0,Math.ceil((o.deadlineMs-state.simTimeMs)/1000))+'초';el.classList.toggle('urgent',o.deadlineMs-state.simTimeMs<15000)}}
 for(const el of document.querySelectorAll<HTMLElement>('[data-patience-bar]')){const o=orderFor(state,el.dataset.patienceBar??null);if(o){const f=Math.max(0,(o.deadlineMs-state.simTimeMs)/o.initialPatienceMs);el.style.width=(f*100)+'%';el.classList.toggle('urgent',f<0.25)}}
 for(const p of state.pots){
  if(p.status!=='boiling'||p.startedAtMs===null) {lastCue.delete(p.id); continue}
  const elapsed=state.simTimeMs-p.startedAtMs,target=p.displayTargetMs??1,window=timingWindow(state.day),inWindow=Math.abs(elapsed-target)<=window
  const label=document.querySelector<HTMLElement>('[data-pot-label="'+p.id+'"]'),bar=document.querySelector<HTMLElement>('[data-pot-bar="'+p.id+'"]'),status=document.querySelector<HTMLElement>('[data-pot-status="'+p.id+'"]')
  if(label)label.textContent=ingredientName(p.noodleId)+' · '+seconds(elapsed)
  if(bar){bar.style.width=Math.min(100,elapsed/(target*1.65)*100)+'%';bar.className=inWindow?'ready':elapsed>target+window?'over':'under'}
  if(status){status.textContent=inWindow?'✓ 지금 건지기!':elapsed>target+window?'⚠ 너무 익고 있어요': '삶는 중 · '+seconds(target)+' 목표';status.className='pot-caption '+(inWindow?'ready':elapsed>target+window?'over':'')}
  if(inWindow&&!lastCue.get(p.id)&&!state.paused){playSound('ready',settings.sound);lastCue.set(p.id,true)}
 }
 for(const el of document.querySelectorAll<HTMLElement>('[data-wash]')){const b=bowlFor(state,el.dataset.wash??null);if(b?.washEndsAtMs!==null&&b?.washEndsAtMs!==undefined)el.textContent=seconds(b.washEndsAtMs-state.simTimeMs)}
}
app.addEventListener('click',event=>{
 const el=(event.target as Element).closest<HTMLElement>('[data-action]');if(!el||el.hasAttribute('disabled'))return
 const action=el.dataset.action,id=el.dataset.id??''
 const b=selectedBowl(),o=selectedOrder()
 switch(action){
 case 'new': if(hasSave&&!confirm('기존 진행 기록을 삭제하고 새 게임을 시작할까요?'))return;clearSave(store);state=initialState();titleScreen=false;settingsOpen=false;notice='';persist();render();break
 case 'continue': if(!hasSave)return;titleScreen=false;render();break
 case 'start':dispatch({type:'START_DAY'});break
 case 'buy':dispatch({type:'BUY_STOCK',ingredientId:id,packs:1});break
 case 'advance':dispatch({type:'ADVANCE_DAY'});break
 case 'settings':settingsOpen=true;if(!titleScreen&&isTrading(state)&&!state.paused){const r=transition(state,{type:'PAUSE'});state=r.state;persist()}render();break
 case 'close-settings':settingsOpen=false;render();break
 case 'pause':settingsOpen=true;dispatch({type:'PAUSE'});break
 case 'resume':settingsOpen=false;acc=0;lastFrame=performance.now();dispatch({type:'RESUME'});break
 case 'title':settingsOpen=false;if(isTrading(state)&&!state.paused)state=transition(state,{type:'PAUSE'}).state;persist();titleScreen=true;render();break
 case 'order':dispatch({type:'SELECT_ORDER',orderId:id});break
 case 'bowl':dispatch({type:'SELECT_BOWL',bowlId:id});break
 case 'wash':dispatch({type:'WASH_BOWL',bowlId:id});break
 case 'noodle':if(!state.paused){selectedNoodle=id;playSound('tap',settings.sound);render()}break
 case 'pot':{const p=state.pots.find(p=>p.id===id);if(p?.status==='idle')dispatch({type:'START_BOIL',potId:id,noodleId:selectedNoodle,orderId:o?.id});else if(b)dispatch({type:'TRANSFER_NOODLE',potId:id,bowlId:b.id});else{setNotice('면을 담을 깨끗한 그릇을 선택하세요.','bad');updateNotice()}break}
 case 'discard-pot':if(confirm('삶는 면을 버릴까요?'))dispatch({type:'DISCARD_POT',potId:id});break
 case 'broth':if(b)dispatch({type:'ADD_BROTH',bowlId:b.id,brothId:id});break
 case 'topping':if(b)dispatch({type:'ADD_TOPPING',bowlId:b.id,toppingId:id});break
 case 'discard-bowl':if(b&&(!b.foodCost||confirm('그릇의 재료를 버릴까요?')))dispatch({type:'DISCARD_BOWL',bowlId:b.id});break
 case 'serve':if(b&&o)dispatch({type:'SERVE_ORDER',orderId:o.id,bowlId:b.id});break
 case 'cancel':if(confirm('이 주문을 취소할까요?'))dispatch({type:'CANCEL_ORDER',orderId:id});break
 }
})
app.addEventListener('change',event=>{const el=event.target as HTMLInputElement,k=el.dataset.setting;if(k==='sound'||k==='reduceMotion'){settings={...settings,[k]:el.checked};if(hasSave)persist()}})
function pauseOnBlur(){if(!titleScreen&&isTrading(state)&&!state.paused){state=transition(state,{type:'PAUSE'}).state;settingsOpen=false;persist();render()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseOnBlur()})
window.addEventListener('blur',pauseOnBlur)
window.addEventListener('pagehide',()=>{if(hasSave){if(isTrading(state)&&!state.paused)state=transition(state,{type:'PAUSE'}).state;persist()}})
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!titleScreen&&isTrading(state)){if(state.paused){settingsOpen=false;dispatch({type:'RESUME'})}else{settingsOpen=true;dispatch({type:'PAUSE'})}}})
let lastLive=0
function frame(now:number){
 const delta=Math.min(250,Math.max(0,now-lastFrame));lastFrame=now
 if(!titleScreen&&isTrading(state)&&!state.paused){
  const previousPhase=state.phase
  acc+=delta
  while(acc>=50&&isTrading(state)&&!state.paused){state=transition(state,{type:'TICK',deltaMs:50}).state;acc-=50}
  if(signature()!==lastSignature)render()
  if(state.phase!==previousPhase||now-lastSave>2000)persist()
 }else acc=0
 if(now-lastLive>65){updateLive();updateNotice();lastLive=now}
 if(ctx)drawScene(ctx,titleScreen||state.phase==='prep'?null:state,state.simTimeMs,settings.reduceMotion)
 requestAnimationFrame(frame)
}
render();requestAnimationFrame(frame)
