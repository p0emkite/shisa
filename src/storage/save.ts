import { isTrading, type GameState } from '../engine/state'
import { validKitchen } from '../engine/kitchen'
import { p1RecipeIds, seed } from '../data/seed'
export const SAVE_KEY='ramen-works.save.v1'
export const BACKUP_KEY=SAVE_KEY+'.backup'
export const TEMP_KEY=SAVE_KEY+'.tmp'
export interface Settings {sound:boolean;reduceMotion:boolean}
export interface SaveEnvelope {version:1;lastSavedAt:number;state:GameState;settings:Settings}
export const defaultSettings:Settings={sound:true,reduceMotion:false}
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
const integer=(n:unknown)=>Number.isInteger(n)&&Number(n)>=0
export function validState(x:unknown):x is GameState {
 if(!x||typeof x!=='object')return false
 const s=x as GameState
 if(s.schemaVersion!==1||!['prep','service','closing','results'].includes(s.phase)||!integer(s.cash)||!integer(s.day)||s.day<1||!integer(s.simTimeMs)||!integer(s.nextEntityId)||!integer(s.rngState)||s.rngState===0)return false
 if(!s.inventory||typeof s.inventory!=='object'||seed.ingredients.some(i=>!integer(s.inventory[i.id])))return false
 if(!Array.isArray(s.activeRecipeIds)||!s.activeRecipeIds.length||s.activeRecipeIds.some(id=>!p1RecipeIds.includes(id)))return false
 if(!Array.isArray(s.orders)||!Array.isArray(s.queue)||!Array.isArray(s.pots)||!Array.isArray(s.bowls)||!Array.isArray(s.seats)||!Array.isArray(s.receipts)||!Array.isArray(s.history)||!Array.isArray(s.purchasedUpgradeIds))return false
 if(s.pots.length!==seed.initial.pots||s.bowls.length!==seed.initial.cleanBowls||s.seats.length!==seed.initial.seats)return false
 if(!s.ledger||typeof s.ledger.settlementApplied!=='boolean'||['openingCash','sales','tips','foodUsedCost','discardedFoodCost','stockPurchases','upgradePurchases','paidOperatingCost','successfulOrders','perfectOrders','rejectedAttempts','expiredOrders','canceledOrders','qualitySum','servedWaitMsSum','turnedAway'].some(k=>!integer(s.ledger[k as keyof typeof s.ledger])))return false
 if(s.bowls.some(b=>!b||typeof b.id!=='string'||!['clean','assembling','served','dirty','washing'].includes(b.status)||!b.toppings||!integer(b.foodCost)))return false
 if(s.pots.some(p=>!p||!['idle','boiling'].includes(p.status)||typeof p.id!=='string'||(p.status==='boiling'&&(!p.noodleId||!integer(p.startedAtMs)||!integer(p.displayTargetMs)))))return false
 if(s.orders.some(o=>!o||typeof o.id!=='string'||!o.expected||!p1RecipeIds.includes(o.expected.recipeId)||!o.expected.toppings||!integer(o.deadlineMs)||!['waiting','served','expired','canceled'].includes(o.status)))return false
 if(s.queue.some(g=>!g||typeof g.id!=='string'||!g.expected||!p1RecipeIds.includes(g.expected.recipeId)||!integer(g.ticketReadyAtMs)))return false
 return validKitchen(s)
}
function parse(s:string|null):SaveEnvelope|null{if(!s)return null;try{const x=JSON.parse(s);if(x.version!==1||!validState(x.state))return null;return {...x,settings:{sound:x.settings?.sound!==false,reduceMotion:x.settings?.reduceMotion===true}}}catch{return null}}
export function saveGame(store:Store,state:GameState,settings:Settings):boolean{
 try{
  const payload=JSON.stringify({version:1,lastSavedAt:Date.now(),state,settings} satisfies SaveEnvelope)
  store.setItem(TEMP_KEY,payload);if(!parse(store.getItem(TEMP_KEY)))return false
  const existing=store.getItem(SAVE_KEY)
  if(parse(existing)&&existing)store.setItem(BACKUP_KEY,existing)
  store.setItem(SAVE_KEY,payload);store.removeItem(TEMP_KEY);return true
 }catch{return false}
}
export function loadGame(store:Store):{envelope:SaveEnvelope|null;recovered:boolean;corrupt:boolean}{
 try{
  const primary=store.getItem(SAVE_KEY),p=parse(primary);let recovered=false
  const envelope=p??parse(store.getItem(BACKUP_KEY))??parse(store.getItem(TEMP_KEY))
  if(!p&&envelope)recovered=true
  if(envelope&&isTrading(envelope.state))envelope.state.paused=true
  return {envelope,recovered,corrupt:!!primary&&!envelope}
 }catch{return {envelope:null,recovered:false,corrupt:true}}
}
export function clearSave(store:Store){try{for(const k of [SAVE_KEY,BACKUP_KEY,TEMP_KEY])store.removeItem(k)}catch{/* caller shows save failure if storage remains unavailable */}}
