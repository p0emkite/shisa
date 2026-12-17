import { seed, ingredientName } from '../data/seed'
import type { Bowl, ExpectedRecipe } from './state'
export interface QualityResult {score:number;accepted:boolean;sales:number;tip:number;label:string;reasons:string[]}
export const targetTime=(noodleId:string,firmness='normal')=>Math.round((seed.noodleTimingMs[noodleId]??0)*(seed.firmnessMultipliers[firmness]??1))
export const timingWindow=(day:number)=>day===1?seed.timing.day1PerfectWindowMs:seed.timing.perfectWindowMs
export function evaluate(expected:ExpectedRecipe,bowl:Bowl,day:number,patienceFraction:number,stagedSideId:string|null=null):QualityResult{
 const q=seed.quality
 let hard=false
 const reasons:string[]=[]
 if(bowl.noodleId!==expected.noodleId||bowl.actualBoilMs===null){hard=true;reasons.push('면 종류가 달라요')}
 if(bowl.brothId!==expected.brothId){hard=true;reasons.push('육수가 달라요')}
 if(stagedSideId!==expected.sideId){hard=true;reasons.push('사이드 주문이 달라요')}
 const diff=Math.abs((bowl.actualBoilMs??0)-targetTime(expected.noodleId,expected.firmness))
 const cost=Math.min(seed.timing.maxTimingPenalty,Math.ceil(Math.max(0,diff-timingWindow(day))/100*seed.timing.penaltyPer100msOutsideWindow))
 if(cost>0)reasons.push(bowl.actualBoilMs!==null&&bowl.actualBoilMs>targetTime(expected.noodleId,expected.firmness)?'면이 너무 익었어요':'면이 덜 익었어요')
 let missing=0,excess=0
 for(const id of new Set([...Object.keys(expected.toppings),...Object.keys(bowl.toppings)])){const delta=(bowl.toppings[id]??0)-(expected.toppings[id]??0);if(delta<0){missing-=delta;reasons.push(ingredientName(id)+' 부족')}else if(delta>0){excess+=delta;reasons.push(ingredientName(id)+' 과다')}}
 const score=hard?0:Math.max(0,Math.min(100,100-cost-q.missingToppingPenaltyPerUnit*missing-q.excessToppingPenaltyPerUnit*excess))
 const band=q.bands.find(x=>score>=x.minimum)
 const accepted=!hard&&score>=q.minAcceptScore&&!!band
 return {score,accepted,sales:accepted?Math.floor(expected.orderPrice*band!.paymentMultiplier):0,tip:accepted&&score>=q.tipMinScore&&patienceFraction>=q.tipMinPatienceFraction?Math.floor(expected.orderPrice*q.tipFraction):0,label:accepted?({perfect:'완벽',great:'훌륭',good:'좋음',pass:'보통'}[band!.label]??band!.label):'재조리 필요',reasons}
}
