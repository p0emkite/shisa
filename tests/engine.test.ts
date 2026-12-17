import {describe,it,expect} from 'vitest'
import {seed,validateSeed,recipes,p1RecipeIds} from '../src/data/seed'
import {transition,initialState,type Action} from '../src/engine/actions'
import {makeExpected} from '../src/engine/orders'
import {evaluate,targetTime} from '../src/engine/quality'
import {emptyBowl,type GameState,type Bowl} from '../src/engine/state'
import {cashBalance,operatingProfit,grantEmergency} from '../src/engine/economy'
import {loadGame,saveGame,defaultSettings,SAVE_KEY,BACKUP_KEY,validState} from '../src/storage/save'
function step(s:GameState,a:Action){const r=transition(s,a);expect(r.result.ok).toBe(true);return r.state}
function start(rng=123){return step(initialState(rng),{type:'START_DAY'})}
function fakeOrder(s:GameState,recipeId='shoyu'){
 const id='test-order'
 s.orders.push({id,guestId:'guest_friendly',seatId:s.seats[0].id,createdAtMs:s.simTimeMs,deadlineMs:s.simTimeMs+100000,initialPatienceMs:100000,expected:makeExpected(recipeId),status:'waiting',stagedSideId:null})
 s.seats[0].orderId=id;s.selectedOrderId=id;return id
}
function makeCooked(s:GameState,recipeId='shoyu',extraMs=0,omit:string|null=null){
 const r=recipes.get(recipeId)!
 s=step(s,{type:'SELECT_BOWL',bowlId:'bowl1'})
 s=step(s,{type:'START_BOIL',potId:'pot1',noodleId:r.noodleId})
 s=step(s,{type:'TICK',deltaMs:targetTime(r.noodleId)+extraMs})
 s=step(s,{type:'TRANSFER_NOODLE',potId:'pot1',bowlId:'bowl1'})
 s=step(s,{type:'ADD_BROTH',bowlId:'bowl1',brothId:r.brothId})
 for(const[id,count]of Object.entries(r.toppings)){if(id===omit)continue;for(let i=0;i<count;i++)s=step(s,{type:'ADD_TOPPING',bowlId:'bowl1',toppingId:id})}
 return s
}
const perfectBowl=(r='shoyu'):Bowl=>{const e=makeExpected(r);return {...emptyBowl('b','assembling'),noodleId:e.noodleId,actualBoilMs:targetTime(e.noodleId),brothId:e.brothId,toppings:{...e.toppings}}}
describe('P0 seed validation and P1 scope',()=>{
 it('validates all ingredient and recipe references, costs and unlocks',()=>expect(validateSeed()).toEqual([]))
 it('starts from seed data, only 2 initial menus and four seats/bowls',()=>{const s=initialState();expect(s.activeRecipeIds).toEqual(p1RecipeIds);expect(s.cash).toBe(seed.initial.cash);expect(s.seats).toHaveLength(4);expect(s.bowls).toHaveLength(4);expect(s.pots).toHaveLength(2)})
 it('keeps deterministic order generation with saved RNG',()=>{const a=step(start(300),{type:'TICK',deltaMs:60000}),b=step(start(300),{type:'TICK',deltaMs:60000});expect(a.orders).toEqual(b.orders);expect(a.queue).toEqual(b.queue);expect(a.rngState).toEqual(b.rngState)})
 it('creates a ticket at 5s then seats after ticket processing',()=>{let s=step(start(),{type:'TICK',deltaMs:5000});expect(s.queue).toHaveLength(1);expect(s.orders).toHaveLength(0);s=step(s,{type:'TICK',deltaMs:800});expect(s.queue).toHaveLength(0);expect(s.orders).toHaveLength(1);expect(s.orders[0].createdAtMs).toBe(5800)})
 it('handles large and split ticks equivalently for arrivals',()=>{let a=start(77),b=start(77);a=step(a,{type:'TICK',deltaMs:60000});for(let i=0;i<60;i++)b=step(b,{type:'TICK',deltaMs:1000});expect(a.orders).toEqual(b.orders);expect(a.queue).toEqual(b.queue)})
})
describe('Cooking, quality and accounting',()=>{
 it('boiling consumes one noodle, rejects duplicate busy action',()=>{let s=start();const old=s.inventory.noodle_medium;s=step(s,{type:'START_BOIL',potId:'pot1',noodleId:'noodle_medium'});expect(s.inventory.noodle_medium).toBe(old-1);const r=transition(s,{type:'START_BOIL',potId:'pot1',noodleId:'noodle_medium'});expect(r.result.code).toBe('POT_BUSY');expect(r.state).toBe(s)})
 it('cooks two independent noodles, transferring requires a selected clean bowl',()=>{let s=step(start(),{type:'START_BOIL',potId:'pot1',noodleId:'noodle_medium'});s=step(s,{type:'START_BOIL',potId:'pot2',noodleId:'noodle_thin'});s=step(s,{type:'TICK',deltaMs:4500});expect(transition(s,{type:'TRANSFER_NOODLE',potId:'pot2',bowlId:'bowl1'}).result.code).toBe('BOWL_NOT_READY');s=step(s,{type:'SELECT_BOWL',bowlId:'bowl1'});s=step(s,{type:'TRANSFER_NOODLE',potId:'pot2',bowlId:'bowl1'});expect(s.bowls[0].actualBoilMs).toBe(4500);expect(s.pots[0].status).toBe('boiling')})
 it('perfect shoyu pays 65 + 6, uses 28 cost exactly once',()=>{let s=start();const o=fakeOrder(s);s=makeCooked(s);const r=transition(s,{type:'SERVE_ORDER',orderId:o,bowlId:'bowl1'});expect(r.result.quality).toMatchObject({score:100,accepted:true,sales:65,tip:6});s=r.state;expect(s.cash).toBe(671);expect(s.ledger.foodUsedCost).toBe(28);expect(s.ledger.sales).toBe(65);expect(s.ledger.tips).toBe(6);expect(cashBalance(s)).toBe(s.cash)})
 it('perfect shio pays 70 + 7, recipe cost 31',()=>{let s=start();const o=fakeOrder(s,'shio');s=makeCooked(s,'shio');const r=transition(s,{type:'SERVE_ORDER',orderId:o,bowlId:'bowl1'});expect(r.result.quality).toMatchObject({score:100,sales:70,tip:7});expect(r.state.ledger.foodUsedCost).toBe(31)})
 it('not enough scallion results in 88 score, 58 payment, no tip',()=>{let s=start();const o=fakeOrder(s);s=makeCooked(s,'shoyu',0,'scallion');const r=transition(s,{type:'SERVE_ORDER',orderId:o,bowlId:'bowl1'});expect(r.result.quality).toMatchObject({score:88,accepted:true,sales:58,tip:0})})
 it('uses exact timing and firmness formula',()=>{let b=perfectBowl();b.actualBoilMs=7400;expect(evaluate(makeExpected('shoyu'),b,2,1).score).toBe(89);expect(targetTime('noodle_medium','firm')).toBe(4800)})
 it('incorrect broth hard rejects with no money, keeps order open and dirties bowl',()=>{let s=start();const o=fakeOrder(s);s=makeCooked(s);s.bowls[0].brothId='broth_shio';const r=transition(s,{type:'SERVE_ORDER',orderId:o,bowlId:'bowl1'});expect(r.result.quality?.accepted).toBe(false);expect(r.state.cash).toBe(600);expect(r.state.orders[0].status).toBe('waiting');expect(r.state.bowls[0].status).toBe('dirty');expect(r.state.ledger.discardedFoodCost).toBe(28)})
 it('wrong side is a hard reject if future content is used',()=>{const exp=makeExpected('shoyu');exp.sideId='side_tea';expect(evaluate(exp,perfectBowl(),1,1).accepted).toBe(false)})
 it('blocks repeated serving, repeated broth, missing or zero stock',()=>{let s=start();const id=fakeOrder(s);s=makeCooked(s);expect(transition(s,{type:'ADD_BROTH',bowlId:'bowl1',brothId:'broth_shoyu'}).result.ok).toBe(false);s=step(s,{type:'SERVE_ORDER',orderId:id,bowlId:'bowl1'});expect(transition(s,{type:'SERVE_ORDER',orderId:id,bowlId:'bowl1'}).state.cash).toBe(671);s.inventory.noodle_medium=0;expect(transition(s,{type:'START_BOIL',potId:'pot1',noodleId:'noodle_medium'}).result.code).toBe('NO_STOCK')})
 it('served bowl becomes dirty after eating, single wash slot releases in 2 seconds',()=>{let s=start();const id=fakeOrder(s);s=makeCooked(s);s=step(s,{type:'SERVE_ORDER',orderId:id,bowlId:'bowl1'});expect(s.bowls[0].status).toBe('served');s=step(s,{type:'TICK',deltaMs:2000});expect(s.bowls[0].status).toBe('dirty');s=step(s,{type:'WASH_BOWL',bowlId:'bowl1'});expect(transition(s,{type:'WASH_BOWL',bowlId:'bowl1'}).result.ok).toBe(false);s=step(s,{type:'TICK',deltaMs:2000});expect(s.bowls[0].status).toBe('clean')})
 it('discard tracks consumed cost only once; empty bowl reverts clean',()=>{let s=start();s=step(s,{type:'SELECT_BOWL',bowlId:'bowl1'});s=step(s,{type:'DISCARD_BOWL',bowlId:'bowl1'});expect(s.bowls[0].status).toBe('clean');s=step(s,{type:'START_BOIL',potId:'pot1',noodleId:'noodle_medium'});s=step(s,{type:'DISCARD_POT',potId:'pot1'});expect(s.ledger.foodUsedCost).toBe(7);expect(s.ledger.discardedFoodCost).toBe(7);expect(s.cash).toBe(600)})
 it('purchases only in prep, no negative cash or invalid quantities',()=>{let s=initialState();expect(transition(s,{type:'BUY_STOCK',ingredientId:'noodle_medium',packs:NaN}).result.ok).toBe(false);s=step(s,{type:'BUY_STOCK',ingredientId:'noodle_medium',packs:1});expect(s.cash).toBe(565);expect(s.inventory.noodle_medium).toBe(20);expect(cashBalance(s)).toBe(s.cash);expect(transition(s,{type:'BUY_STOCK',ingredientId:'broth_miso',packs:1}).result.ok).toBe(false);s=step(s,{type:'START_DAY'});expect(transition(s,{type:'BUY_STOCK',ingredientId:'noodle_medium',packs:1}).result.ok).toBe(false)})
 it('emergency kit replenishes minimum only once per day',()=>{let s=initialState();s.cash=0;s.inventory.noodle_medium=0;expect(grantEmergency(s)).toBe(true);expect(s.inventory.noodle_medium).toBe(3);s.inventory.noodle_medium=0;expect(grantEmergency(s)).toBe(false)})
})
describe('Clock, closing and persistence',()=>{
 it('pause freezes clock, then resume continues',()=>{let s=start();s=step(s,{type:'PAUSE'});expect(transition(s,{type:'TICK',deltaMs:30000}).state.simTimeMs).toBe(0);s=step(s,{type:'RESUME'});s=step(s,{type:'TICK',deltaMs:5000});expect(s.simTimeMs).toBe(5000)})
 it('expires at the exact deadline before serving',()=>{let s=start();const id=fakeOrder(s);s.orders[0].deadlineMs=3000;s=step(s,{type:'TICK',deltaMs:3000});expect(s.orders[0].status).toBe('expired');expect(transition(s,{type:'SERVE_ORDER',orderId:id,bowlId:'bowl1'}).result.ok).toBe(false)})
 it('never exceeds seats/queue and ends after grace; charges overhead once',()=>{let s=start(77);s=step(s,{type:'TICK',deltaMs:180000});expect(s.phase).toBe('closing');expect(s.queue).toHaveLength(0);s=step(s,{type:'TICK',deltaMs:30000});expect(s.phase).toBe('results');expect(s.ledger.settlementApplied).toBe(true);expect(s.cash).toBe(560);expect(s.ledger.paidOperatingCost).toBe(40);expect(cashBalance(s)).toBe(s.cash);expect(transition(s,{type:'SETTLE_DAY'}).state.cash).toBe(560);expect(s.orders.every(o=>o.status!=='waiting')).toBe(true)})
 it('advances day, retains inventory/cash, resets clean bowls and ledger',()=>{let s=step(start(),{type:'TICK',deltaMs:210000});const cash=s.cash;s=step(s,{type:'ADVANCE_DAY'});expect(s.day).toBe(2);expect(s.phase).toBe('prep');expect(s.cash).toBe(cash);expect(s.ledger.openingCash).toBe(cash);expect(s.bowls.every(b=>b.status==='clean')).toBe(true);expect(s.activeRecipeIds).toEqual(p1RecipeIds)})
 it('accounting separates purchases and input cost',()=>{let s=initialState();s=step(s,{type:'BUY_STOCK',ingredientId:'noodle_medium',packs:1});s=step(s,{type:'START_DAY'});const id=fakeOrder(s);s=makeCooked(s);s=step(s,{type:'SERVE_ORDER',orderId:id,bowlId:'bowl1'});s=step(s,{type:'TICK',deltaMs:210000});expect(s.cash).toBe(596);expect(operatingProfit(s)).toBe(3);expect(cashBalance(s)).toBe(s.cash)})
 it('save restores exact active cooking state paused, recovers valid backup',()=>{const m=new Map<string,string>();const storage={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>void m.set(k,v),removeItem:(k:string)=>void m.delete(k)}
  let s=start();s=step(s,{type:'START_BOIL',potId:'pot1',noodleId:'noodle_medium'});s=step(s,{type:'TICK',deltaMs:2100});expect(validState(s)).toBe(true);expect(saveGame(storage,s,defaultSettings)).toBe(true);expect(saveGame(storage,s,defaultSettings)).toBe(true);const loaded=loadGame(storage).envelope!.state;expect(loaded.simTimeMs).toBe(2100);expect(loaded.paused).toBe(true);expect(loaded.pots).toEqual(s.pots);expect(m.has(BACKUP_KEY)).toBe(true);m.set(SAVE_KEY,'corrupt');expect(loadGame(storage).recovered).toBe(true)
 })
})
