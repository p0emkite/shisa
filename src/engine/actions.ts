import { ingredients,p1Ingredients,seed,tierP1 } from '../data/seed'
import { initialState,emptyBowl,emptyPot,emptySeat,isTrading,dayTargetMs,orderFor,bowlFor,ledger,type GameState,type Bowl,type Order } from './state'
import { targetTime,evaluate,type QualityResult } from './quality'
import { arrival,randInt,seatGuests } from './orders'
import { useIngredient,grantEmergency,resetMenu } from './economy'
export type Action =
 | {type:'START_DAY'|'ADVANCE_DAY'|'PAUSE'|'RESUME'|'SETTLE_DAY'}
 | {type:'TICK';deltaMs:number}
 | {type:'BUY_STOCK';ingredientId:string;packs:number}
 | {type:'SELECT_ORDER';orderId:string}
 | {type:'SELECT_BOWL'|'DISCARD_BOWL'|'WASH_BOWL';bowlId:string}
 | {type:'START_BOIL';potId:string;noodleId:string;orderId?:string}
 | {type:'TRANSFER_NOODLE';potId:string;bowlId:string}
 | {type:'DISCARD_POT';potId:string}
 | {type:'ADD_BROTH';bowlId:string;brothId:string}
 | {type:'ADD_TOPPING';bowlId:string;toppingId:string}
 | {type:'SERVE_ORDER';orderId:string;bowlId:string}
 | {type:'CANCEL_ORDER';orderId:string}
export type ActionResult={ok:boolean;code:string;message?:string;quality?:QualityResult}
export type Transition={state:GameState;result:ActionResult}
const failed=(s:GameState,code:string,message:string):Transition=>({state:s,result:{ok:false,code,message}})
const success=(s:GameState,message?:string,quality?:QualityResult):Transition=>({state:s,result:{ok:true,code:'OK',message,quality}})
const active=(s:GameState)=>isTrading(s)&&!s.paused
function dischargeSeat(s:GameState,o:Order){const seat=s.seats.find(x=>x.id===o.seatId);if(seat)seat.releaseAtMs=s.simTimeMs+seed.timing.seatReleaseSec*1000}
function closeOrder(s:GameState,o:Order,status:'expired'|'canceled'){
 if(o.status!=='waiting')return
 o.status=status;if(status==='expired')s.ledger.expiredOrders++;else s.ledger.canceledOrders++
 s.receipts.push({orderId:o.id,recipeId:o.expected.recipeId,guestId:o.guestId,score:0,sales:0,tip:0,result:status});dischargeSeat(s,o)
}
function clearSelection(s:GameState){
 if(!orderFor(s,s.selectedOrderId))s.selectedOrderId=s.orders.find(o=>o.status==='waiting')?.id??null
 if(!s.bowls.some(b=>b.id===s.selectedBowlId&&b.status==='assembling'))s.selectedBowlId=null
}
function settle(s:GameState){
 if(s.ledger.settlementApplied)return
 for(const o of s.orders)if(o.status==='waiting')closeOrder(s,o,'expired')
 s.ledger.turnedAway+=s.queue.length;s.queue=[]
 for(const p of s.pots)if(p.status==='boiling')s.ledger.discardedFoodCost+=ingredients.get(p.noodleId!)?.unitCost??0
 for(const b of s.bowls)if(b.status==='assembling')s.ledger.discardedFoodCost+=b.foodCost
 s.pots=s.pots.map(p=>emptyPot(p.id));s.bowls=s.bowls.map(b=>emptyBowl(b.id));s.seats=s.seats.map(e=>emptySeat(e.id))
 s.ledger.paidOperatingCost=Math.min(seed.dayRules.fixedOperatingCost,s.cash);s.cash-=s.ledger.paidOperatingCost
 s.ledger.settlementApplied=true;s.phase='results';s.paused=false;s.selectedBowlId=null;s.selectedOrderId=null;s.nextArrivalAtMs=null
 s.history.push({day:s.day,ledger:{...s.ledger},endingCash:s.cash})
}
function tick(s:GameState,delta:number){
 const dest=s.simTimeMs+delta
 // Tick at exact internal event boundaries. Fixed step callers also remain deterministic across frame rates.
 while(s.simTimeMs<dest&&isTrading(s)){
  const boundaries:number[]=[dest]
  if(s.phase==='service'){boundaries.push(dayTargetMs);if(s.nextArrivalAtMs!==null)boundaries.push(s.nextArrivalAtMs);if(s.queue[0])boundaries.push(s.queue[0].ticketReadyAtMs)}
  if(s.closingDeadlineMs!==null)boundaries.push(s.closingDeadlineMs)
  for(const o of s.orders)if(o.status==='waiting')boundaries.push(o.deadlineMs)
  for(const seat of s.seats)if(seat.releaseAtMs!==null)boundaries.push(seat.releaseAtMs)
  for(const b of s.bowls){if(b.washEndsAtMs!==null)boundaries.push(b.washEndsAtMs);if(b.dirtyAtMs!==null)boundaries.push(b.dirtyAtMs)}
  s.simTimeMs=Math.min(...boundaries.filter(t=>t>s.simTimeMs))
  for(const o of s.orders)if(o.status==='waiting'&&o.deadlineMs<=s.simTimeMs)closeOrder(s,o,'expired')
  for(const seat of s.seats)if(seat.releaseAtMs!==null&&seat.releaseAtMs<=s.simTimeMs){seat.orderId=null;seat.releaseAtMs=null}
  for(let i=0;i<s.bowls.length;i++){const b=s.bowls[i];if(b.status==='washing'&&b.washEndsAtMs!==null&&b.washEndsAtMs<=s.simTimeMs)s.bowls[i]=emptyBowl(b.id);else if(b.status==='served'&&b.dirtyAtMs!==null&&b.dirtyAtMs<=s.simTimeMs)s.bowls[i]=emptyBowl(b.id,'dirty')}
  if(s.phase==='service'&&s.simTimeMs>=dayTargetMs){s.phase='closing';s.closingDeadlineMs=dayTargetMs+seed.dayRules.lastOrderGraceSec*1000;s.nextArrivalAtMs=null;s.ledger.turnedAway+=s.queue.length;s.queue=[]}
  if(s.phase==='service'){
   if(s.nextArrivalAtMs!==null&&s.simTimeMs>=s.nextArrivalAtMs){
    arrival(s);s.nextArrivalAtMs=s.simTimeMs+randInt(s,tierP1.arrivalIntervalSec[0],tierP1.arrivalIntervalSec[1])*1000
   }
   seatGuests(s)
  }
  if(s.phase==='closing'&&(s.simTimeMs>=(s.closingDeadlineMs??Infinity)||!s.orders.some(o=>o.status==='waiting')))settle(s)
  clearSelection(s)
 }
}
export function transition(prev:GameState,a:Action):Transition{
 const fail=(code:string,msg:string)=>failed(prev,code,msg)
 const s=structuredClone(prev)
 switch(a.type){
 case 'TICK': if(!active(prev)||!Number.isFinite(a.deltaMs)||a.deltaMs<=0||a.deltaMs>300000)return fail('INVALID_TICK','시간이 멈춰 있어요');tick(s,Math.round(a.deltaMs));return success(s)
 case 'PAUSE': if(!isTrading(s)||s.paused)return fail('INVALID_PHASE','지금은 멈출 수 없어요');s.paused=true;return success(s)
 case 'RESUME': if(!isTrading(s)||!s.paused)return fail('INVALID_PHASE','이미 영업 중이에요');s.paused=false;return success(s)
 case 'START_DAY': if(s.phase!=='prep')return fail('INVALID_PHASE','영업 준비를 먼저 해 주세요');grantEmergency(s);s.phase='service';s.paused=false;s.nextArrivalAtMs=seed.dayRules.firstArrivalSec*1000;return success(s,'영업 시작! 식권을 구매한 손님을 기다려요.')
 case 'SETTLE_DAY': if(s.phase!=='closing'||s.orders.some(o=>o.status==='waiting'))return fail('INVALID_PHASE','아직 정산할 수 없어요');settle(s);return success(s)
 case 'ADVANCE_DAY': if(s.phase!=='results'||!s.ledger.settlementApplied)return fail('INVALID_PHASE','정산 후 다음 날로 이동하세요');s.day++;s.phase='prep';s.ledger=ledger(s.cash);s.receipts=[];s.orders=[];s.queue=[];s.simTimeMs=0;s.nextArrivalAtMs=null;s.closingDeadlineMs=null;s.paused=false;resetMenu(s);grantEmergency(s);return success(s)
 case 'BUY_STOCK': {
  if(s.phase!=='prep')return fail('INVALID_PHASE','준비 시간에만 구매할 수 있어요')
  const i=p1Ingredients.find(x=>x.id===a.ingredientId);if(!i||!Number.isInteger(a.packs)||a.packs<1||a.packs>100)return fail('INVALID_INPUT','구매 수량을 확인해 주세요')
  const quantity=i.purchasePack*a.packs,cost=i.unitCost*quantity;if(s.cash<cost)return fail('INSUFFICIENT_CASH','소지금이 부족해요')
  s.cash-=cost;s.ledger.stockPurchases+=cost;s.inventory[i.id]+=quantity;return success(s,i.nameKo+' '+quantity+'개 구매')
 }
 }
 if(!active(s))return fail('INVALID_PHASE','영업 중에만 조작할 수 있어요')
 const bowl=(id:string)=>bowlFor(s,id)
 const has=(id:string,category:string)=>p1Ingredients.some(i=>i.id===id&&i.category===category)&&s.inventory[id]>0
 const assembling=(b:Bowl|undefined):b is Bowl=>!!b&&b.status==='assembling'
 switch(a.type){
 case 'SELECT_ORDER': if(!orderFor(s,a.orderId))return fail('ORDER_INACTIVE','이미 끝난 주문이에요');s.selectedOrderId=a.orderId;return success(s)
 case 'SELECT_BOWL': {const b=bowl(a.bowlId);if(!b||!['clean','assembling'].includes(b.status))return fail('BOWL_NOT_READY','깨끗하거나 조리 중인 그릇을 골라 주세요');if(b.status==='clean')b.status='assembling';s.selectedBowlId=b.id;return success(s)}
 case 'START_BOIL': {
  const p=s.pots.find(p=>p.id===a.potId)
  if(!p||p.status!=='idle')return fail('POT_BUSY','이미 면을 삶고 있어요')
  if(!has(a.noodleId,'noodle'))return fail('NO_STOCK','면 재고를 확인해 주세요')
  const expected=orderFor(s,a.orderId??s.selectedOrderId)?.expected
  useIngredient(s,a.noodleId);p.status='boiling';p.noodleId=a.noodleId;p.startedAtMs=s.simTimeMs;p.displayTargetMs=targetTime(a.noodleId,expected?.firmness);return success(s,'면 삶기 시작')
 }
 case 'TRANSFER_NOODLE': {
  const p=s.pots.find(p=>p.id===a.potId),b=bowl(a.bowlId)
  if(!p||p.status!=='boiling'||p.startedAtMs===null||!p.noodleId)return fail('POT_EMPTY','삶고 있는 면이 없어요')
  if(!assembling(b)||b.noodleId!==null)return fail('BOWL_NOT_READY','면이 없는 조리 그릇을 선택하세요')
  b.noodleId=p.noodleId;b.actualBoilMs=s.simTimeMs-p.startedAtMs;b.foodCost+=ingredients.get(p.noodleId)!.unitCost
  s.pots[s.pots.indexOf(p)]=emptyPot(p.id);return success(s,'면을 건졌어요')
 }
 case 'DISCARD_POT':{const p=s.pots.find(x=>x.id===a.potId);if(!p||p.status!=='boiling')return fail('POT_EMPTY','버릴 면이 없어요');s.ledger.discardedFoodCost+=ingredients.get(p.noodleId!)!.unitCost;s.pots[s.pots.indexOf(p)]=emptyPot(p.id);return success(s,'삶던 면을 버렸어요')}
 case 'ADD_BROTH': {const b=bowl(a.bowlId);if(!assembling(b)||b.brothId)return fail('BOWL_NOT_READY','육수가 없는 그릇을 골라 주세요');if(!has(a.brothId,'broth'))return fail('NO_STOCK','육수 재고를 확인해 주세요');b.brothId=a.brothId;b.foodCost+=useIngredient(s,a.brothId);return success(s)}
 case 'ADD_TOPPING':{const b=bowl(a.bowlId);if(!assembling(b))return fail('BOWL_NOT_READY','먼저 그릇을 선택하세요');if(!has(a.toppingId,'topping'))return fail('NO_STOCK','토핑 재고를 확인해 주세요');const qty=b.toppings[a.toppingId]??0;if(qty>=seed.timing.maxToppingQuantity)return fail('TOO_MUCH','더 담을 수 없어요');b.toppings[a.toppingId]=qty+1;b.foodCost+=useIngredient(s,a.toppingId);return success(s)}
 case 'DISCARD_BOWL':{const b=bowl(a.bowlId);if(!assembling(b))return fail('BOWL_NOT_READY','조리 중인 그릇을 선택하세요');s.ledger.discardedFoodCost+=b.foodCost;s.bowls[s.bowls.indexOf(b)]=emptyBowl(b.id,b.foodCost?'dirty':'clean');clearSelection(s);return success(s,'그릇을 비웠어요')}
 case 'WASH_BOWL':{const b=bowl(a.bowlId);if(!b||b.status!=='dirty')return fail('BOWL_NOT_DIRTY','사용한 그릇을 골라 주세요');if(s.bowls.filter(x=>x.status==='washing').length>=seed.initial.washSlots)return fail('WASH_BUSY','세척대가 사용 중이에요');b.status='washing';b.washEndsAtMs=s.simTimeMs+seed.timing.washDurationSec*1000;return success(s,'그릇 세척 중')}
 case 'CANCEL_ORDER':{const o=orderFor(s,a.orderId);if(!o)return fail('ORDER_INACTIVE','이미 끝난 주문이에요');closeOrder(s,o,'canceled');clearSelection(s);return success(s,'주문 취소')}
 case 'SERVE_ORDER': {
  const o=orderFor(s,a.orderId),b=bowl(a.bowlId)
  if(!o||o.deadlineMs<=s.simTimeMs)return fail('ORDER_INACTIVE','이미 끝난 주문이에요')
  if(!assembling(b)||!b.foodCost)return fail('BOWL_NOT_READY','완성할 그릇을 선택하세요')
  const quality=evaluate(o.expected,b,s.day,(o.deadlineMs-s.simTimeMs)/o.initialPatienceMs,o.stagedSideId)
  if(!quality.accepted){
   s.ledger.rejectedAttempts++;s.ledger.discardedFoodCost+=b.foodCost
   s.bowls[s.bowls.indexOf(b)]=emptyBowl(b.id,'dirty');clearSelection(s)
   return success(s,'재조리 필요 · '+quality.reasons.join(', '),quality)
  }
  o.status='served';s.cash+=quality.sales+quality.tip;s.ledger.sales+=quality.sales;s.ledger.tips+=quality.tip;s.ledger.successfulOrders++;s.ledger.qualitySum+=quality.score;s.ledger.servedWaitMsSum+=s.simTimeMs-o.createdAtMs;if(quality.score>=seed.quality.tipMinScore)s.ledger.perfectOrders++
  s.receipts.push({orderId:o.id,recipeId:o.expected.recipeId,guestId:o.guestId,score:quality.score,sales:quality.sales,tip:quality.tip,result:'served'})
  b.status='served';b.dirtyAtMs=s.simTimeMs+seed.timing.seatReleaseSec*1000;dischargeSeat(s,o);clearSelection(s)
  return success(s,quality.label+'! +'+(quality.sales+quality.tip)+'G',quality)
 }
 default: return fail('INVALID_INPUT','지원하지 않는 조작이에요')
 }
}
export {initialState}
