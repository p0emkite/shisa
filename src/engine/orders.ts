import { p1Guests,recipes,seed,tierP1 } from '../data/seed'
import type { GameState,ExpectedRecipe } from './state'
// Stateful xorshift32; deterministic given saved RNG state.
export function random(s:GameState):number {
 let x=s.rngState|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.rngState=x>>>0;return s.rngState/4294967296
}
export function randInt(s:GameState,min:number,max:number):number{return min+Math.floor(random(s)*(max-min+1))}
export function entity(s:GameState,prefix:string){return prefix+(s.nextEntityId++)}
export const QUEUE_LIMIT=4
export const TICKET_MS=800
export function makeExpected(recipeId:string):ExpectedRecipe {
 const r=recipes.get(recipeId);if(!r)throw new Error('Unknown recipe')
 return {recipeId,noodleId:r.noodleId,brothId:r.brothId,firmness:'normal',toppings:{...r.toppings},sideId:null,orderPrice:r.basePrice,customModifierIds:[]}
}
export function arrival(s:GameState):void {
 // P1 holds the first-day content and tier; queues are added per confirmed shop layout.
 if(s.queue.length>=QUEUE_LIMIT){s.ledger.turnedAway++;return}
 const guest=p1Guests[randInt(s,0,p1Guests.length-1)]
 const weights=s.activeRecipeIds.map(id=>Math.max(0,guest.recipeWeights[id]??0)),total=weights.reduce((a,b)=>a+b,0)
 let recipeId=s.activeRecipeIds[0]
 if(total===0)recipeId=s.activeRecipeIds[randInt(s,0,s.activeRecipeIds.length-1)]
 else {let roll=random(s)*total;for(let i=0;i<weights.length;i++){roll-=weights[i];if(roll<0){recipeId=s.activeRecipeIds[i];break}}}
 s.queue.push({id:entity(s,'guest'),guestId:guest.id,ticketReadyAtMs:s.simTimeMs+TICKET_MS,expected:makeExpected(recipeId)})
}
export function seatGuests(s:GameState):void {
 if(s.phase!=='service')return
 for(const seat of s.seats){
  if(seat.orderId!==null)continue
  const g=s.queue[0];if(!g||g.ticketReadyAtMs>s.simTimeMs)break
  s.queue.shift()
  const guest=seed.guests.find(x=>x.id===g.guestId)!
  const patience=Math.round(guest.patienceSec*tierP1.patienceMultiplier*1000)
  const id=entity(s,'order')
  s.orders.push({id,guestId:g.guestId,seatId:seat.id,createdAtMs:s.simTimeMs,deadlineMs:s.simTimeMs+patience,initialPatienceMs:patience,expected:g.expected,status:'waiting',stagedSideId:null})
  seat.orderId=id;seat.releaseAtMs=null
 }
}
