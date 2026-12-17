import raw from './ramen_game_seed_v1.0.json'
export interface Ingredient { id:string; nameKo:string; category:'noodle'|'broth'|'topping'|'side'; unitCost:number; unlockDay:number; initialStock:number; purchasePack:number }
export interface Recipe { id:string; nameKo:string; unlockDay:number; noodleId:string; brothId:string; toppings:Record<string,number>; basePrice:number; enabledInitially:boolean; estimatedFoodCost:number }
export interface Guest { id:string; placeholderNameKo:string; patienceSec:number; recipeWeights:Record<string,number>; unlockDay:number; customOrderProbability:number; sideOrderProbability:number }
export interface Tier { fromDay:number; arrivalIntervalSec:number[]; patienceMultiplier:number; maxCustomModifiers:number; salesTarget:number }
interface Seed {
  schemaVersion:number; specVersion:string; currency:string;
  initial:{cash:number;day:number;pots:number;seats:number;cleanBowls:number;washSlots:number;activeRecipes:string[]};
  dayRules:{serviceSec:number;lastOrderGraceSec:number;firstArrivalSec:number;fixedOperatingCost:number;tiers:Tier[];settlementOncePerDay:boolean;manualCancelAllowed:boolean;pauseWhenHidden:boolean};
  ingredients:Ingredient[];recipes:Recipe[];guests:Guest[];sides:{ingredientId:string;price:number}[];
  noodleTimingMs:Record<string,number>;firmnessMultipliers:Record<string,number>;
  timing:{perfectWindowMs:number;day1PerfectWindowMs:number;penaltyPer100msOutsideWindow:number;maxTimingPenalty:number;washDurationSec:number;seatReleaseSec:number;maxToppingQuantity:number};
  quality:{missingToppingPenaltyPerUnit:number;excessToppingPenaltyPerUnit:number;bands:{minimum:number;paymentMultiplier:number;label:string}[];minAcceptScore:number;tipMinScore:number;tipMinPatienceFraction:number;tipFraction:number;wrongNoodleOrBrothHardReject:boolean;wrongSideHardReject:boolean;customExtraPriceMultiplier:number};
  emergency:{enabled:boolean;triggerCashBelow:number;minimumServiceKit:Record<string,number>;oncePerDay:boolean;replenishToMinimum:boolean;sellable:boolean;triggerIfAnyBelowMinimum:boolean;allowShoyuOnlyMenu:boolean};
  upgrades:{id:string;nameKo:string;cost:number;unlockDay:number;requires:string[];effect:{set:Record<string,number>}}[];
  customModifiers:{id:string;kind:string;ingredientId?:string;value?:string;delta?:number}[];
}
export const seed = raw as unknown as Seed
export const ingredients = new Map(seed.ingredients.map(x=>[x.id,x]))
export const recipes = new Map(seed.recipes.map(x=>[x.id,x]))
export const guests = new Map(seed.guests.map(x=>[x.id,x]))
export const p1RecipeIds = [...seed.initial.activeRecipes]
export const p1Recipes = p1RecipeIds.map(id=>recipes.get(id)!)
export const p1Ingredients = seed.ingredients.filter(x=>x.unlockDay===1 && x.category!=='side')
export const p1Guests = seed.guests.filter(x=>x.unlockDay===1)
export const tierP1 = seed.dayRules.tiers[0]
export const ingredientName=(id:string|null|undefined)=>id ? ingredients.get(id)?.nameKo ?? id : '—'
export const recipeName=(id:string)=>recipes.get(id)?.nameKo ?? id
export function validateSeed(s:Seed=seed):string[] {
  const errors:string[]=[]
  const unique=(xs:{id:string}[],label:string)=>{if(new Set(xs.map(x=>x.id)).size!==xs.length)errors.push(label+' ID 중복')}
  unique(s.ingredients,'ingredient');unique(s.recipes,'recipe');unique(s.guests,'guest');unique(s.upgrades,'upgrade');unique(s.customModifiers,'modifier')
  const im=new Map(s.ingredients.map(x=>[x.id,x])),rm=new Map(s.recipes.map(x=>[x.id,x])),um=new Map(s.upgrades.map(x=>[x.id,x]))
  for(const x of s.ingredients){if(!Number.isInteger(x.unitCost)||x.unitCost<0||!Number.isInteger(x.initialStock)||x.initialStock<0||!Number.isInteger(x.purchasePack)||x.purchasePack<1)errors.push(x.id+' 잘못된 값')}
  for(const r of s.recipes){const n=im.get(r.noodleId),b=im.get(r.brothId);if(n?.category!=='noodle'||b?.category!=='broth'||!s.noodleTimingMs[r.noodleId])errors.push(r.id+' 면/육수 데이터 오류');let cost=(n?.unitCost??0)+(b?.unitCost??0);for(const[id,q]of Object.entries(r.toppings)){const t=im.get(id);if(t?.category!=='topping'||!Number.isInteger(q)||q<1||q>s.timing.maxToppingQuantity)errors.push(r.id+' 토핑 오류');cost+=(t?.unitCost??0)*q;if(t&&t.unlockDay>r.unlockDay)errors.push(r.id+' 해금 오류')};if(cost!==r.estimatedFoodCost||r.basePrice<=cost||(n&&n.unlockDay>r.unlockDay)||(b&&b.unlockDay>r.unlockDay))errors.push(r.id+' 원가/가격/해금 오류')}
  for(const g of s.guests){if(g.patienceSec<=0||Object.entries(g.recipeWeights).some(([id,w])=>!rm.has(id)||w<0))errors.push(g.id+' 손님 데이터 오류')}
  for(const id of s.initial.activeRecipes)if(!rm.get(id)?.enabledInitially)errors.push(id+' 초기 메뉴 오류')
  for(const x of s.sides)if(im.get(x.ingredientId)?.category!=='side')errors.push(x.ingredientId+' 사이드 오류')
  for(const x of s.customModifiers)if(x.kind==='toppingDelta'&&im.get(x.ingredientId??'')?.category!=='topping')errors.push(x.id+' 옵션 오류')
  for(const u of s.upgrades)for(const id of u.requires)if(!um.has(id)||um.get(id)!.unlockDay>u.unlockDay)errors.push(u.id+' 선행 조건 오류')
  return errors
}
const errors=validateSeed();if(errors.length)throw new Error(errors.join('\n'))
