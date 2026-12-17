import { ingredients,p1RecipeIds,seed } from '../data/seed'
import type { GameState } from './state'
export const cashBalance=(s:GameState)=>s.ledger.openingCash+s.ledger.sales+s.ledger.tips-s.ledger.stockPurchases-s.ledger.upgradePurchases-s.ledger.paidOperatingCost
export const operatingProfit=(s:GameState)=>s.ledger.sales+s.ledger.tips-s.ledger.foodUsedCost-s.ledger.paidOperatingCost
export function useIngredient(s:GameState,id:string):number {
 const i=ingredients.get(id);if(!i||!(s.inventory[id]>0))throw new Error('Invalid ingredient use')
 s.inventory[id]--;s.ledger.foodUsedCost+=i.unitCost;return i.unitCost
}
export function grantEmergency(s:GameState):boolean{
 const e=seed.emergency
 if(!e.enabled||s.cash>=e.triggerCashBelow||s.emergencyKitGrantedDay===s.day||!Object.entries(e.minimumServiceKit).some(([id,q])=>(s.inventory[id]??0)<q))return false
 for(const[id,q]of Object.entries(e.minimumServiceKit))s.inventory[id]=Math.max(s.inventory[id]??0,q)
 s.activeRecipeIds=['shoyu'];s.emergencyKitGrantedDay=s.day;return true
}
export function resetMenu(s:GameState){s.activeRecipeIds=[...p1RecipeIds]}
