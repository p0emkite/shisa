import { ingredientName,ingredients } from '../data/seed'
import { transition,type Action,type Transition,type ActionResult } from './actions'
import { isTrading,bowlFor,orderFor,type Bowl,type GameState } from './state'
import { START,WALK_SPEED,RUN_SPEED,walkable,nearestStation,type KitchenState,type Point,type Station } from './kitchenLayout'

export function createKitchen(s:GameState):KitchenState{
 // v0.0.1 saves didn't record positions. Preserve each bowl's contents/status;
 // put dirty/served bowls at distinct counter locations and unfinished ones on worktops.
 const k:KitchenState={day:s.day,player:{...START,facing:'down'},held:null,locations:{}}
 const freeSeats=s.seats.map(x=>x.id),freePrep=['prep1','prep2']
 for(const b of s.bowls){
  if(b.status==='washing')k.locations[b.id]='sink'
  else if(b.status==='served'||b.status==='dirty')k.locations[b.id]=freeSeats.shift()??'rack'
  else if(b.status==='assembling')k.locations[b.id]=freePrep.shift()??'rack'
  else k.locations[b.id]='rack'
 }
 return k
}
export function ensureKitchen(s:GameState):KitchenState{
 if(!s.kitchen||s.kitchen.day!==s.day)s.kitchen=createKitchen(s)
 return s.kitchen
}
export function resetKitchen(s:GameState){s.kitchen=createKitchen(s)}
export function validKitchen(s:GameState):boolean{
 const k=s.kitchen;if(k===undefined)return true // migration from 0.0.1
 if(!k||k.day!==s.day||!k.player||!walkable(k.player)||!['up','down','left','right'].includes(k.player.facing)||!k.locations||typeof k.locations!=='object')return false
 if(Object.keys(k.locations).length!==s.bowls.length||s.bowls.some(b=>!['rack','held','sink','prep1','prep2',...s.seats.map(x=>x.id)].includes(k.locations[b.id])))return false
 const loc=Object.values(k.locations)
 if(new Set(loc.filter(l=>l!=='rack')).size!==loc.filter(l=>l!=='rack').length)return false
 if(k.held===null)return !loc.includes('held')
 if(!k.held||typeof k.held.id!=='string')return false
 if(k.held.kind==='noodle')return ingredients.get(k.held.id)?.category==='noodle'&&!loc.includes('held')
 return k.held.kind==='bowl'&&k.locations[k.held.id]==='held'&&s.bowls.some(b=>b.id===k.held?.id&&['assembling','dirty','clean'].includes(b.status))
}
export function moveKitchen(s:GameState,d:Point,ms:number,run=false):boolean{
 if(!isTrading(s)||s.paused||!Number.isFinite(ms)||ms<=0||!Number.isFinite(d.x)||!Number.isFinite(d.y))return false
 const k=ensureKitchen(s),p=k.player,len=Math.hypot(d.x,d.y);if(!len)return false
 if(Math.abs(d.x)>=Math.abs(d.y))p.facing=d.x<0?'left':'right';else p.facing=d.y<0?'up':'down'
 const oldX=p.x,oldY=p.y,dist=Math.min(ms,250)*(run?RUN_SPEED:WALK_SPEED)/1000
 // Substeps prevent tunneling even after a long animation frame.
 const steps=Math.max(1,Math.ceil(dist/3)),dx=d.x/len*dist/steps,dy=d.y/len*dist/steps
 for(let i=0;i<steps;i++){
  const x=p.x+dx,y=p.y+dy
  if(walkable({x,y:p.y}))p.x=x
  if(walkable({x:p.x,y}))p.y=y
 }
 return oldX!==p.x||oldY!==p.y
}
export const heldBowl=(s:GameState):Bowl|undefined=>s.kitchen?.held?.kind==='bowl'?bowlFor(s,s.kitchen.held.id):undefined
export const atStation=(s:GameState,id:string)=>s.bowls.filter(b=>s.kitchen?.locations[b.id]===id)
export const nearest=(s:GameState)=>s.kitchen?nearestStation(s.kitchen.player):undefined
const response=(state:GameState,ok:boolean,message:string,code=ok?'OK':'SPATIAL_INVALID'):Transition=>({state,result:{ok,code,message}})
export function interactionHint(s:GameState,st:Station|undefined):string {
 if(!st)return '시설 가까이 이동하세요.'
 const held=s.kitchen?.held,b=heldBowl(s),at=atStation(s,st.id)[0]
 switch(st.kind){
  case 'noodle':return held?.kind==='noodle'?'SPACE · 면 돌려놓기':held?'손이 비어 있어야 해요':'SPACE · 면 집기'
  case 'rack':return b?(b.status==='dirty'||b.foodCost?'깨끗한 빈 그릇만 반납 가능':'SPACE · 빈 그릇 내려놓기'):held?'먼저 생면을 반납하세요':at?'SPACE · 그릇 집기':'빈 그릇이 없어요'
  case 'pot':{const p=s.pots.find(x=>x.id===st.id)!;return p.status==='boiling'?(b?.status==='assembling'&&!b.noodleId?'SPACE · 면 건지기':'빈 그릇 필요 · Q 면 폐기'):(held?.kind==='noodle'?'SPACE · 면 삶기':'생면을 가져오세요')}
  case 'broth':case 'topping':return b?.status==='assembling'?'SPACE · '+st.label+' 담기':'그릇을 가져오세요'
  case 'seat':return at?(at.status==='served'?'식사 중 · 잠시 기다리세요':held?'빈손으로 그릇을 회수하세요':'SPACE · 사용한 그릇 회수'):b?'SPACE · 서빙':'완성된 라멘을 가져오세요'
  case 'sink':return at?(at.status==='washing'?'세척 중…':held?'빈손으로 그릇을 회수하세요':'SPACE · 깨끗한 그릇 집기'):b?.status==='dirty'?'SPACE · 세척 시작':'더러운 그릇을 가져오세요'
  case 'prep':return at?(held?'작업대에 그릇이 있어요':'SPACE · 그릇 집기'):b?'SPACE · 그릇 내려놓기':'빈 작업대'
  case 'bin':return b?.status==='assembling'?'SPACE · 내용물 폐기':held?.kind==='noodle'?'SPACE · 생면 반납':'폐기할 그릇을 가져오세요'
 }
}
export function spatialAction(prev:GameState,key:'use'|'discard'):Transition{
 if(!isTrading(prev)||prev.paused)return response(prev,false,'영업 중에만 조작할 수 있어요')
 const s=structuredClone(prev),k=ensureKitchen(s),st=nearestStation(k.player)
 const fail=(m:string)=>response(prev,false,m)
 if(!st)return fail('시설 가까이 이동하세요')
 const held=k.held,b=heldBowl(s),at=atStation(s,st.id)
 const ok=(m:string)=>response(s,true,m)
 const engine=(a:Action,after?:(next:GameState,result:ActionResult)=>void):Transition=>{
  const r=transition(s,a);if(!r.result.ok)return {...r,state:prev};after?.(r.state,r.result);return r
 }
 const take=(bowl:Bowl)=> {
  if(held)return fail('이미 물건을 들고 있어요')
  if(!['clean','assembling','dirty'].includes(bowl.status))return fail('아직 그릇을 집을 수 없어요')
  const place=(next:GameState)=>{const w=next.kitchen!;w.held={kind:'bowl',id:bowl.id};w.locations[bowl.id]='held'}
  if(bowl.status==='dirty'){place(s);s.selectedBowlId=null;return ok('사용한 그릇을 회수했어요')}
  return engine({type:'SELECT_BOWL',bowlId:bowl.id},place)
 }
 const drop=(id:string)=>{k.locations[b!.id]=id;k.held=null;s.selectedBowlId=null;return ok('그릇을 내려놓았어요')}
 if(key==='discard'){
  return st.kind==='pot'&&s.pots.find(p=>p.id===st.id)?.status==='boiling'?engine({type:'DISCARD_POT',potId:st.id}):fail('Q는 삶는 면을 폐기할 때 사용해요')
 }
 // One context-sensitive interaction: pickup and cooking are not separate modes.
 switch(st.kind){
  case 'noodle':
   if(held?.kind==='noodle'){k.held=null;return ok('생면을 보관대에 돌려놓았어요')}
   if(held)return fail('먼저 들고 있는 물건을 내려놓으세요')
   if(!st.ingredient||!(s.inventory[st.ingredient]>0))return fail('면 재고가 부족해요')
   k.held={kind:'noodle',id:st.ingredient};return ok(ingredientName(st.ingredient)+'을 집었어요')
  case 'rack':
   if(b){
    if(b.status==='dirty'||b.foodCost)return fail('빈 깨끗한 그릇만 보관할 수 있어요')
    if(b.status==='assembling')return engine({type:'DISCARD_BOWL',bowlId:b.id},next=>{next.kitchen!.held=null;next.kitchen!.locations[b.id]='rack'})
    return drop('rack')
   }
   if(held)return fail('먼저 생면을 내려놓으세요')
   return at.length?take(at.find(x=>x.status==='clean')??at[0]):fail('빈 그릇이 없어요')
  case 'prep':
   if(b)return at.length?fail('작업대에 이미 그릇이 있어요'):drop(st.id)
   return at.length?take(at[0]):fail('작업대가 비어 있어요')
  case 'pot':{
   const p=s.pots.find(p=>p.id===st.id)!
   if(p.status==='idle'){
    if(held?.kind!=='noodle')return fail('생면을 먼저 가져오세요')
    return engine({type:'START_BOIL',potId:p.id,noodleId:held.id},next=>{next.kitchen!.held=null})
   }
   if(!b||b.status!=='assembling')return fail('깨끗한 그릇을 들고 면을 건지세요')
   return engine({type:'TRANSFER_NOODLE',potId:p.id,bowlId:b.id})
  }
  case 'broth':case 'topping':
   if(!b||b.status!=='assembling')return fail('조리할 그릇을 먼저 집으세요')
   return st.kind==='broth'?engine({type:'ADD_BROTH',bowlId:b.id,brothId:st.ingredient!}):engine({type:'ADD_TOPPING',bowlId:b.id,toppingId:st.ingredient!})
  case 'seat':{
   const seat=s.seats.find(x=>x.id===st.id),o=orderFor(s,seat?.orderId??null)
   if(at.length)return held?fail('빈손으로 손님의 그릇을 회수하세요'):take(at[0])
   if(!o)return fail('대기 중인 주문이 없는 자리예요')
   if(!b||b.status!=='assembling'||!b.noodleId||!b.brothId)return fail('면과 육수를 담은 그릇을 가져오세요')
   return engine({type:'SERVE_ORDER',orderId:o.id,bowlId:b.id},next=>{next.kitchen!.held=null;next.kitchen!.locations[b.id]=st.id})
  }
  case 'sink':
   if(at.length)return held?fail('세척대가 차 있어요. 빈손으로 세척한 그릇을 회수하세요'):take(at[0])
   if(!b||b.status!=='dirty')return fail('사용한 그릇을 가져오세요')
   return engine({type:'WASH_BOWL',bowlId:b.id},next=>{next.kitchen!.held=null;next.kitchen!.locations[b.id]='sink'})
  case 'bin':
   if(held?.kind==='noodle'){k.held=null;return ok('생면을 반납했어요')}
   if(!b||b.status!=='assembling')return fail('조리 중인 그릇을 가져오세요')
   return engine({type:'DISCARD_BOWL',bowlId:b.id})
  default:return fail('상호작용할 수 없는 시설이에요')
 }
}
