import { seed, p1RecipeIds } from '../data/seed'
import type { KitchenState } from './kitchenLayout'
export type Phase='prep'|'service'|'closing'|'results'
export type Firmness='normal'|'firm'|'soft'
export interface ExpectedRecipe { recipeId:string; noodleId:string;brothId:string;firmness:Firmness;toppings:Record<string,number>;sideId:string|null;orderPrice:number;customModifierIds:string[] }
export interface Order {id:string;guestId:string;seatId:string;createdAtMs:number;deadlineMs:number;initialPatienceMs:number;expected:ExpectedRecipe;status:'waiting'|'served'|'expired'|'canceled';stagedSideId:string|null}
export interface Pot {id:string;status:'idle'|'boiling';noodleId:string|null;startedAtMs:number|null;displayTargetMs:number|null}
export interface Bowl {id:string;status:'clean'|'assembling'|'served'|'dirty'|'washing';noodleId:string|null;actualBoilMs:number|null;brothId:string|null;toppings:Record<string,number>;washEndsAtMs:number|null;dirtyAtMs:number|null;foodCost:number}
export interface Seat {id:string;orderId:string|null;releaseAtMs:number|null}
export interface QueueGuest {id:string;guestId:string;ticketReadyAtMs:number;expected:ExpectedRecipe}
export interface Ledger {openingCash:number;sales:number;tips:number;foodUsedCost:number;discardedFoodCost:number;stockPurchases:number;upgradePurchases:number;paidOperatingCost:number;successfulOrders:number;perfectOrders:number;rejectedAttempts:number;expiredOrders:number;canceledOrders:number;qualitySum:number;servedWaitMsSum:number;settlementApplied:boolean;turnedAway:number}
export interface Receipt {orderId:string;recipeId:string;guestId:string;score:number;sales:number;tip:number;result:'served'|'expired'|'canceled'}
export interface DayResult {day:number;ledger:Ledger;endingCash:number}
export interface GameState {
 schemaVersion:1;phase:Phase;day:number;cash:number;inventory:Record<string,number>;activeRecipeIds:string[];purchasedUpgradeIds:string[];
 orders:Order[];pots:Pot[];bowls:Bowl[];seats:Seat[];queue:QueueGuest[];ledger:Ledger;receipts:Receipt[];history:DayResult[];
 simTimeMs:number;nextArrivalAtMs:number|null;closingDeadlineMs:number|null;rngState:number;nextEntityId:number;emergencyKitGrantedDay:number|null;
 selectedOrderId:string|null;selectedBowlId:string|null;paused:boolean;kitchen?:KitchenState
}
export const ledger=(cash:number):Ledger=>({openingCash:cash,sales:0,tips:0,foodUsedCost:0,discardedFoodCost:0,stockPurchases:0,upgradePurchases:0,paidOperatingCost:0,successfulOrders:0,perfectOrders:0,rejectedAttempts:0,expiredOrders:0,canceledOrders:0,qualitySum:0,servedWaitMsSum:0,settlementApplied:false,turnedAway:0})
export const emptyPot=(id:string):Pot=>({id,status:'idle',noodleId:null,startedAtMs:null,displayTargetMs:null})
export const emptyBowl=(id:string,status:Bowl['status']='clean'):Bowl=>({id,status,noodleId:null,actualBoilMs:null,brothId:null,toppings:{},washEndsAtMs:null,dirtyAtMs:null,foodCost:0})
export const emptySeat=(id:string):Seat=>({id,orderId:null,releaseAtMs:null})
export function initialState(rng=Date.now()):GameState{
 const n=seed.initial
 return {schemaVersion:1,phase:'prep',day:n.day,cash:n.cash,inventory:Object.fromEntries(seed.ingredients.map(x=>[x.id,x.initialStock])),activeRecipeIds:[...p1RecipeIds],purchasedUpgradeIds:[],orders:[],pots:Array.from({length:n.pots},(_,i)=>emptyPot('pot'+(i+1))),bowls:Array.from({length:n.cleanBowls},(_,i)=>emptyBowl('bowl'+(i+1))),seats:Array.from({length:n.seats},(_,i)=>emptySeat('seat'+(i+1))),queue:[],ledger:ledger(n.cash),receipts:[],history:[],simTimeMs:0,nextArrivalAtMs:null,closingDeadlineMs:null,rngState:(rng>>>0)||1,nextEntityId:1,emergencyKitGrantedDay:null,selectedOrderId:null,selectedBowlId:null,paused:false}
}
export const isTrading=(s:GameState)=>s.phase==='service'||s.phase==='closing'
export const orderFor=(s:GameState,id:string|null)=>s.orders.find(o=>o.id===id&&o.status==='waiting')
export const bowlFor=(s:GameState,id:string|null)=>s.bowls.find(b=>b.id===id)
export const dayTargetMs=seed.dayRules.serviceSec*1000
