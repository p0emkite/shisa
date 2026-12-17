import './styles.css'
import { seed,recipes,guests,p1Ingredients,p1Recipes,ingredientName,recipeName,tierP1 } from './data/seed'
import { initialState,transition,type Action } from './engine/actions'
import { dayTargetMs, isTrading,orderFor,bowlFor,type Bowl,type GameState,type Order } from './engine/state'
import { cashBalance,operatingProfit } from './engine/economy'
import { timingWindow } from './engine/quality'
import { loadGame,saveGame,clearSave,defaultSettings,type Settings } from './storage/save'
import { assetUrl,preloadAssets } from './render/assets'
import { drawKitchen } from './render/kitchenScene'
import { MAP_WIDTH,MAP_HEIGHT,directionKeys } from './engine/kitchenLayout'
import { ensureKitchen,resetKitchen,moveKitchen,spatialAction,heldBowl,nearest,interactionHint } from './engine/kitchen'
import { playSound } from './render/audio'
import { esc,gold,timeLabel,seconds } from './ui/format'
const VERSION='0.0.2'
const app=document.querySelector<HTMLDivElement>('#app')!
let loaded:ReturnType<typeof loadGame>
const store:Pick<Storage,'getItem'|'setItem'|'removeItem'>={getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)}
loaded=loadGame(store)
let state:GameState=loaded.envelope?.state??initialState()
let settings:Settings=loaded.envelope?.settings??defaultSettings
let hasSave=!!loaded.envelope
let titleScreen=true,settingsOpen=false
const pressed=new Set<string>()
const touchDirections=new Map<number,string>()
let moving=false
if(isTrading(state))ensureKitchen(state)
const previewState=initialState(1);ensureKitchen(previewState)
let notice=loaded.recovered?'백업 저장본을 복구했어요.':loaded.corrupt?'저장 파일을 읽지 못했어요. 새 게임으로 시작할 수 있어요.':''
let noticeKind='neutral',noticeUntil=0,saveError=false
let lastSave=performance.now(),lastFrame=performance.now(),acc=0
let canvas:HTMLCanvasElement|null=null,ctx:CanvasRenderingContext2D|null=null
let lastSignature='',lastCue=new Map<string,boolean>()
preloadAssets([...p1Ingredients.map(i=>i.id),...p1Recipes.map(r=>r.id),...seed.guests.filter(g=>g.unlockDay===1).map(g=>g.id),'chef'])
const img=(id:string,cls='sprite',alt='')=>`<img class="${cls}" src="${esc(assetUrl(id))}" alt="${esc(alt)}" draggable="false">`
const button=(action:string,label:string,options:{id?:string;extra?:string;cls?:string;disabled?:boolean;title?:string}={})=>`<button type="button" class="${esc(options.cls??'button')}" data-action="${action}" ${options.id?`data-id="${esc(options.id)}"`:''} ${options.extra?`data-extra="${esc(options.extra)}"`:''} ${options.disabled?'disabled':''} ${options.title?`title="${esc(options.title)}"`:''}>${label}</button>`
const scene=()=>`<canvas class="shop-scene" id="shop-scene" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" aria-label="라멘 매장. WASD 또는 방향키 이동, E 물건 집기 및 내려놓기, 스페이스 조리 및 서빙."></canvas>`
function setNotice(message:string,kind='neutral'){notice=message;noticeKind=kind;noticeUntil=performance.now()+4500}
function persist(){saveError=!saveGame(store,state,settings);if(!saveError)hasSave=true;lastSave=performance.now()}
function dispatch(a:Action){
 const r=transition(state,a)
 if(!r.result.ok){if(r.result.message)setNotice(r.result.message,'bad');playSound('fail',settings.sound);render();return false}
 state=r.state
 if(a.type==='START_DAY'||a.type==='ADVANCE_DAY'){resetKitchen(state);pressed.clear();touchDirections.clear()}
 if(r.result.message)setNotice(r.result.message,r.result.quality?(r.result.quality.accepted?'good':'bad'):'neutral')
 if(a.type!=='SELECT_ORDER'&&a.type!=='SELECT_BOWL')playSound(r.result.quality?(r.result.quality.accepted?'success':'fail'):'tap',settings.sound)
 persist();render();return true
}
function titleView(){return `
 <main class="title-page"><section class="title-hero">
 <div class="title-copy"><div class="brand-tag">RAMEN WORKS <span>v${VERSION}</span></div><h1>작은<br><em>라멘 가게</em></h1><p>정성껏 삶은 면 한 그릇.<br>오늘도 따뜻한 라멘 한 그릇을 완성해요.</p>
 <div class="title-actions">${hasSave?button('continue','이어하기 <span class="arrow">→</span>',{cls:'button primary big'}):''}${button('new','새 게임 <span class="arrow">→</span>',{cls:hasSave?'button secondary big':'button primary big'})}${button('settings','설정',{cls:'button quiet'})}</div>
 ${notice?`<p class="notice-inline">${esc(notice)}</p>`:''}
 <div class="prototype-note">이동형 조리 시제품 · 쇼유 / 시오 · 로컬 저장</div></div>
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
 const e=o.expected,remaining=o.deadlineMs-state.simTimeMs
 return `<div class="order-card ticket" data-order-id="${esc(o.id)}"><div class="order-head"><span class="order-num">${i+1}번</span><span class="guest-name">${esc(customer?.placeholderNameKo??'손님')}</span><span class="patience-time" data-patience="${o.id}">${Math.ceil(remaining/1000)}초</span></div><div class="order-body">${img(e.recipeId,'order-ramen')}<div><strong>${esc(recipeName(e.recipeId))}</strong><small>${esc(ingredientName(e.noodleId))} · ${esc(ingredientName(e.brothId))}</small><div class="order-toppings">${Object.entries(e.toppings).map(([id,q])=>`<span>${esc(ingredientName(id))}${q>1?' ×'+q:''}</span>`).join('')}</div></div></div><div class="patience-bar"><i data-patience-bar="${o.id}" style="width:${Math.max(0,remaining/o.initialPatienceMs*100)}%"></i></div></div>`
}
function bowlSummary(b:Bowl|undefined){
 if(!b){const h=state.kitchen?.held;return h?.kind==='noodle'?`${img(h.id,'carry-icon')}<div class="dish-summary"><strong>${esc(ingredientName(h.id))}</strong><small>냄비에서 SPACE로 삶기</small></div>`:'<span class="empty-plate">빈손 · E로 집기</span>'}
 return `<div class="bowl-preview"><span class="mini-dish ${b.brothId==='broth_shoyu'?'soy':b.brothId==='broth_shio'?'salt':''}">${b.noodleId?'<i class="noodle-lines"></i>':''}${Object.keys(b.toppings).map((id,i)=>img(id,'dish-topping t'+i,'')).join('')}</span></div><div class="dish-summary"><strong>${b.status==='dirty'?'사용한 그릇':b.foodCost?'조리 중인 그릇':'빈 그릇'}</strong><small>${b.noodleId?esc(ingredientName(b.noodleId)):'면 없음'} · ${b.brothId?esc(ingredientName(b.brothId)):'육수 없음'}</small><small>${Object.entries(b.toppings).map(([id,q])=>esc(ingredientName(id))+' ×'+q).join(' · ')||'토핑 없음'}</small></div>`
}
function potHud(p:GameState['pots'][number],i:number){
 const boiling=p.status==='boiling',target=p.displayTargetMs??1,window=timingWindow(state.day)
 return `<div class="pot-monitor"><div><b>냄비 ${i+1}</b><small data-pot-label="${p.id}">${boiling?esc(ingredientName(p.noodleId)):'비어 있음'}</small></div>${boiling?`<div class="timing-track"><span class="target-zone" style="left:${Math.max(0,(target-window)/(target*1.65)*100)}%;width:${2*window/(target*1.65)*100}%"></span><i data-pot-bar="${p.id}"></i></div><div class="pot-caption" data-pot-status="${p.id}">삶는 중</div>`:'<div class="pot-caption">생면 투입 대기</div>'}</div>`
}
function serviceView(){
 ensureKitchen(state)
 return `${header()}<main class="action-layout">
 <div class="ticket-rail">${state.seats.map(orderCard).join('')}</div>
 <section class="action-stage panel"><div class="stage-top"><span>대기 <b id="queue-count">${state.queue.length}</b> · 좌석 <b>${state.seats.filter(x=>x.orderId).length}/4</b></span><span>${state.phase==='closing'?'마감 처리 중':'영업 중'} · ${state.ledger.successfulOrders}그릇 서빙</span></div>
 <div class="map-holder">${scene()}</div>
 <div class="action-hud"><div class="carry-panel"><div class="hud-label">들고 있는 물건</div><div class="carried-item">${bowlSummary(heldBowl(state))}</div></div>
 <div id="interaction-status" class="interaction-status" aria-live="off"><div class="hud-label" id="station-name">시설 가까이 이동</div><strong id="station-hint">WASD 또는 방향키로 이동</strong></div>
 <div class="pot-monitors">${state.pots.map(potHud).join('')}</div></div>
 </section>
 <div class="keyboard-guide"><span><kbd>WASD</kbd> / <kbd>↑↓←→</kbd> 이동</span><span><kbd>E</kbd> 집기·놓기</span><span><kbd>SPACE</kbd> 조리·서빙·세척</span><span><kbd>SHIFT</kbd> 달리기</span><span><kbd>Q</kbd> 면 폐기</span><span><kbd>ESC</kbd> 일시정지</span></div>
 <div class="touch-controls"><div class="dpad"><button data-dir="ArrowUp" class="dir-up" aria-label="위로 이동">▲</button><button data-dir="ArrowLeft" class="dir-left" aria-label="왼쪽 이동">◀</button><button data-dir="ArrowDown" class="dir-down" aria-label="아래로 이동">▼</button><button data-dir="ArrowRight" class="dir-right" aria-label="오른쪽 이동">▶</button></div><div class="touch-actions"><button data-action="touch-carry">E<br><small>집기·놓기</small></button><button data-action="touch-use" class="use">SPACE<br><small>상호작용</small></button><button data-action="touch-discard" class="touch-q">Q 폐기</button></div></div>
 </main>`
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
 if(ctx)drawKitchen(ctx,!titleScreen&&isTrading(state)?state:previewState,false,settings.reduceMotion)
 lastSignature=signature();updateNotice();updateLive()
}
function signature(){return [state.phase,state.paused,state.selectedOrderId,state.selectedBowlId,state.orders.map(o=>o.id+o.status).join(','),state.seats.map(s=>s.orderId).join(','),state.pots.map(x=>x.status).join(','),state.bowls.map(x=>x.status).join(','),state.queue.map(x=>x.id).join(',')].join('|')}
function interact(key:'carry'|'use'|'discard'){
 if(titleScreen||!isTrading(state)||state.paused||settingsOpen)return
 const r=spatialAction(state,key)
 if(r.result.ok){state=r.state;persist()}
 if(r.result.message)setNotice(r.result.message,r.result.ok?(r.result.quality&&!r.result.quality.accepted?'bad':'good'):'bad')
 playSound(r.result.quality?(r.result.quality.accepted?'success':'fail'):r.result.ok?'tap':'fail',settings.sound)
 render()
}
function clearControls(){pressed.clear();touchDirections.clear();moving=false}
function updateLive(){
 if(titleScreen||!isTrading(state))return
 const k=ensureKitchen(state),st=nearest(state)
 const status=document.querySelector<HTMLElement>('#interaction-status')
 if(status){status.dataset.station=st?.id??'';status.classList.toggle('near',!!st)}
 const name=document.querySelector('#station-name'),hint=document.querySelector('#station-hint')
 if(name)name.textContent=st?.label??'주방'
 if(hint)hint.textContent=interactionHint(state,st)
 if(canvas){canvas.dataset.playerX=k.player.x.toFixed(2);canvas.dataset.playerY=k.player.y.toFixed(2);canvas.dataset.held=k.held?.id??''}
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
 switch(action){
 case 'new': if(hasSave&&!confirm('기존 진행 기록을 삭제하고 새 게임을 시작할까요?'))return;clearSave(store);state=initialState();resetKitchen(state);clearControls();titleScreen=false;settingsOpen=false;notice='';persist();render();break
 case 'continue': if(!hasSave)return;titleScreen=false;if(isTrading(state))ensureKitchen(state);render();break
 case 'start':dispatch({type:'START_DAY'});break
 case 'buy':dispatch({type:'BUY_STOCK',ingredientId:id,packs:1});break
 case 'advance':dispatch({type:'ADVANCE_DAY'});break
 case 'settings':clearControls();settingsOpen=true;if(!titleScreen&&isTrading(state)&&!state.paused){const r=transition(state,{type:'PAUSE'});state=r.state;persist()}render();break
 case 'close-settings':settingsOpen=false;render();break
 case 'pause':clearControls();settingsOpen=true;dispatch({type:'PAUSE'});break
 case 'resume':settingsOpen=false;acc=0;lastFrame=performance.now();dispatch({type:'RESUME'});break
 case 'title':settingsOpen=false;if(isTrading(state)&&!state.paused)state=transition(state,{type:'PAUSE'}).state;persist();titleScreen=true;render();break
 case 'touch-carry':interact('carry');break
 case 'touch-use':interact('use');break
 case 'touch-discard':interact('discard');break
 }
})
app.addEventListener('change',event=>{const el=event.target as HTMLInputElement,k=el.dataset.setting;if(k==='sound'||k==='reduceMotion'){settings={...settings,[k]:el.checked};if(hasSave)persist()}})
function pauseOnBlur(){clearControls();if(!titleScreen&&isTrading(state)&&!state.paused){state=transition(state,{type:'PAUSE'}).state;settingsOpen=false;persist();render()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseOnBlur()})
window.addEventListener('blur',pauseOnBlur)
window.addEventListener('pagehide',()=>{if(hasSave){if(isTrading(state)&&!state.paused)state=transition(state,{type:'PAUSE'}).state;persist()}})
window.addEventListener('keydown',e=>{
 if(titleScreen||!isTrading(state))return
 if(e.code==='Escape'){e.preventDefault();if(e.repeat)return;clearControls();if(state.paused){settingsOpen=false;acc=0;lastFrame=performance.now();dispatch({type:'RESUME'})}else{settingsOpen=true;dispatch({type:'PAUSE'})}return}
 if(state.paused||settingsOpen)return
 if(e.code in directionKeys||['Space','KeyE','KeyQ','ShiftLeft','ShiftRight'].includes(e.code)){
  e.preventDefault()
  if(directionKeys[e.code]||e.code.startsWith('Shift'))pressed.add(e.code)
  else if(!e.repeat)interact(e.code==='KeyE'?'carry':e.code==='KeyQ'?'discard':'use')
 }
})
window.addEventListener('keyup',e=>{pressed.delete(e.code);if(!titleScreen&&isTrading(state)&&(e.code in directionKeys||['Space','KeyE','KeyQ'].includes(e.code)))e.preventDefault()})
app.addEventListener('pointerdown',e=>{
 const el=(e.target as HTMLElement).closest<HTMLElement>('[data-dir]')
 if(!el||state.paused||!isTrading(state))return
 e.preventDefault();touchDirections.set(e.pointerId,el.dataset.dir!);try{el.setPointerCapture(e.pointerId)}catch{/* optional */}
})
window.addEventListener('pointerup',e=>touchDirections.delete(e.pointerId))
window.addEventListener('pointercancel',e=>touchDirections.delete(e.pointerId))
let lastLive=0
function frame(now:number){
 const delta=Math.min(250,Math.max(0,now-lastFrame));lastFrame=now
 if(!titleScreen&&isTrading(state)&&!state.paused){
  const previousPhase=state.phase
  const keys=new Set([...pressed,...touchDirections.values()]);const directions=[...keys].map(k=>directionKeys[k]).filter(Boolean)
  const d={x:Math.sign(directions.reduce((a,v)=>a+v.x,0)),y:Math.sign(directions.reduce((a,v)=>a+v.y,0))}
  moving=moveKitchen(state,d,delta,keys.has('ShiftLeft')||keys.has('ShiftRight'))
  acc+=delta
  while(acc>=50&&isTrading(state)&&!state.paused){state=transition(state,{type:'TICK',deltaMs:50}).state;acc-=50}
  if(state.phase==='results'){resetKitchen(state);clearControls()}
  if(signature()!==lastSignature)render()
  if(state.phase!==previousPhase||now-lastSave>2000)persist()
 }else {acc=0;moving=false}
 if(now-lastLive>65){updateLive();updateNotice();lastLive=now}
 if(ctx)drawKitchen(ctx,!titleScreen&&isTrading(state)?state:previewState,moving,settings.reduceMotion)
 requestAnimationFrame(frame)
}
render();requestAnimationFrame(frame)
