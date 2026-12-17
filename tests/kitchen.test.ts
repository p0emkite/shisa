import { describe,it,expect } from 'vitest'
import {initialState,transition,type Action} from '../src/engine/actions'
import {makeExpected} from '../src/engine/orders'
import {targetTime} from '../src/engine/quality'
import {cashBalance} from '../src/engine/economy'
import {ensureKitchen,spatialAction,moveKitchen,resetKitchen,validKitchen,heldBowl,atStation,nearest,interactionHint} from '../src/engine/kitchen'
import {approach,stationById,walkable,START,PREP,WALK_BOUNDS} from '../src/engine/kitchenLayout'
import type {GameState} from '../src/engine/state'
import {saveGame,loadGame,defaultSettings} from '../src/storage/save'
const act=(s:GameState,a:Action)=>{const r=transition(s,a);expect(r.result.ok).toBe(true);return r.state}
const start=()=>{const s=act(initialState(123),{type:'START_DAY'});ensureKitchen(s);return s}
const go=(s:GameState,id:string)=>{Object.assign(ensureKitchen(s).player,approach(stationById(id)!));expect(nearest(s)?.id).toBe(id);return s}
const use=(s:GameState,id:string,key:'use'|'discard'='use')=>{const r=spatialAction(go(s,id),key);expect(r.result.ok,r.result.message).toBe(true);expect(validKitchen(r.state)).toBe(true);return r.state}
function order(s:GameState,recipeId:string,seat=0){
 const id='test-'+recipeId;s.orders.push({id,guestId:'guest_friendly',seatId:s.seats[seat].id,createdAtMs:s.simTimeMs,deadlineMs:s.simTimeMs+100000,initialPatienceMs:100000,expected:makeExpected(recipeId),status:'waiting',stagedSideId:null});s.seats[seat].orderId=id;return id
}
function cook(s:GameState,id:string){
 const e=makeExpected(id)
 s=use(s,e.noodleId,'use');s=use(s,'pot1');s=use(s,'rack','use')
 s=act(s,{type:'TICK',deltaMs:targetTime(e.noodleId)});s=use(s,'pot1');s=use(s,e.brothId)
 for(const [i,q] of Object.entries(e.toppings))for(let x=0;x<q;x++)s=use(s,i)
 return s
}
describe('physical kitchen: movement and ownership',()=>{
 it('moves with normalized direction, sprint is faster, pause freezes',()=>{
  const a=start(),b=start(),c=start();moveKitchen(a,{x:1,y:0},100);moveKitchen(b,{x:1,y:1},100);moveKitchen(c,{x:1,y:0},100,true)
  const d=(s:GameState)=>Math.hypot(s.kitchen!.player.x-START.x,s.kitchen!.player.y-START.y)
  expect(d(a)).toBeCloseTo(d(b));expect(d(c)).toBeGreaterThan(d(a));const p={...a.kitchen!.player};a.paused=true;expect(moveKitchen(a,{x:1,y:0},100)).toBe(false);expect(a.kitchen!.player).toEqual(p)
 })
 it('blocks walls and prep island, prevents tunneling and allows horizontal detour',()=>{
  const s=start(),p=s.kitchen!.player;Object.assign(p,{x:PREP.x-10,y:PREP.y+10})
  moveKitchen(s,{x:1,y:0},250,true);expect(p.x).toBeLessThanOrEqual(PREP.x-8);expect(walkable(p)).toBe(true)
  moveKitchen(s,{x:0,y:1},250,true);moveKitchen(s,{x:1,y:0},250,true);expect(p.x).toBeGreaterThan(PREP.x)
  for(let i=0;i<30;i++)moveKitchen(s,{x:1,y:0},250,true);expect(p.x).toBeLessThanOrEqual(WALK_BOUNDS.maxX);expect(walkable(p)).toBe(true)
 })
 it('requires proximity and never acts while paused',()=>{
  const s=start();Object.assign(s.kitchen!.player,{x:70,y:272})
  expect(spatialAction(s,'use').result.ok).toBe(false)
  go(s,'rack');s.paused=true;expect(spatialAction(s,'use').result.ok).toBe(false)
 })
 it('reserves one raw noodle in hand; stock charged on pot only; return is free',()=>{
  let s=start(),n=s.inventory.noodle_medium
  s=use(s,'noodle_medium','use');expect(s.inventory.noodle_medium).toBe(n)
  expect(spatialAction(go(s,'rack'),'use').result.ok).toBe(false)
  s=use(s,'noodle_medium','use');expect(s.kitchen!.held).toBeNull();expect(s.inventory.noodle_medium).toBe(n)
  s=use(s,'noodle_medium','use');s=use(s,'pot1');expect(s.inventory.noodle_medium).toBe(n-1);expect(s.kitchen!.held).toBeNull()
  expect(spatialAction(s,'use').result.ok).toBe(false)
 })
 it('sets down and picks up same bowl with ingredients on a prep surface',()=>{
  let s=start();s=use(s,'rack','use');s=use(s,'broth_shoyu');const id=heldBowl(s)!.id;s=use(s,'prep1','use')
  expect(s.kitchen!.held).toBeNull();expect(atStation(s,'prep1')[0].brothId).toBe('broth_shoyu');expect(atStation(s,'prep1')[0].id).toBe(id)
  s=use(s,'rack','use');expect(spatialAction(go(s,'prep1'),'use').result.ok).toBe(false)
  s=use(s,'prep2','use');s=use(s,'prep1','use');expect(heldBowl(s)!.id).toBe(id)
  expect(heldBowl(s)!.brothId).toBe('broth_shoyu')
 })
 it('one interaction key toggles pickup/drop, reflects context and returns raw ingredients safely',()=>{
  let s=start();go(s,'rack');expect(interactionHint(s,nearest(s))).toContain('SPACE · 그릇 집기')
  s=use(s,'rack');expect(interactionHint(s,nearest(s))).toContain('SPACE · 빈 그릇 내려놓기')
  s=use(s,'rack');expect(s.kitchen!.held).toBeNull()
  const stock=s.inventory.noodle_medium;s=use(s,'noodle_medium');s=use(s,'bin')
  expect(s.kitchen!.held).toBeNull();expect(s.inventory.noodle_medium).toBe(stock)
 })
 it('uses two pots independently while carrying only one object',()=>{
  let s=start();s=use(s,'noodle_medium','use');s=use(s,'pot1');s=use(s,'noodle_thin','use');s=use(s,'pot2')
  expect(s.pots.map(p=>p.noodleId)).toEqual(['noodle_medium','noodle_thin']);expect(s.kitchen!.held).toBeNull()
  s=use(s,'pot2','discard');expect(s.pots[0].status).toBe('boiling');expect(s.pots[1].status).toBe('idle');expect(s.ledger.discardedFoodCost).toBeGreaterThan(0)
 })
 it('fails when noodles out of stock without creating an object',()=>{
  const s=start();s.inventory.noodle_thin=0;const r=spatialAction(go(s,'noodle_thin'),'use');expect(r.result.ok).toBe(false);expect(s.kitchen!.held).toBeNull()
 })
 it('keeps clean bowls in rack, rejects drop of partly cooked or dirty bowls',()=>{
  let s=start();s=use(s,'rack','use');s=use(s,'rack','use');expect(atStation(s,'rack')).toHaveLength(4)
  s=use(s,'rack','use');s=use(s,'broth_shio');expect(spatialAction(go(s,'rack'),'use').result.ok).toBe(false)
  s=use(s,'bin');expect(heldBowl(s)?.status).toBe('dirty');expect(spatialAction(go(s,'rack'),'use').result.ok).toBe(false)
 })
})
describe('physical service lifecycle',()=>{
 for(const id of ['shoyu','shio'])it('completes '+id+' and physically retrieves, washes, and reuses the bowl',()=>{
  let s=start(),oid=order(s,id,3);s=cook(s,id);const bowlId=heldBowl(s)!.id
  expect(spatialAction(go(s,'seat3'),'use').result.ok).toBe(false)
  s=use(s,'seat4');expect(s.receipts.find(r=>r.orderId===oid)?.score).toBe(100);expect(s.kitchen!.held).toBeNull();expect(s.kitchen!.locations[bowlId]).toBe('seat4');expect(s.bowls.find(b=>b.id===bowlId)?.status).toBe('served')
  expect(spatialAction(go(s,'seat4'),'use').result.ok).toBe(false)
  s=act(s,{type:'TICK',deltaMs:2000});s=use(s,'seat4','use');expect(heldBowl(s)?.status).toBe('dirty')
  s=use(s,'sink');expect(s.kitchen!.locations[bowlId]).toBe('sink');expect(spatialAction(go(s,'sink'),'use').result.ok).toBe(false)
  s=act(s,{type:'TICK',deltaMs:2000});s=use(s,'sink','use');expect(heldBowl(s)?.foodCost).toBe(0)
  s=use(s,'rack','use');expect(atStation(s,'rack')).toHaveLength(4);expect(cashBalance(s)).toBe(s.cash)
 })
 it('rejected dish stays dirty at that seat, order still waits, no double sale',()=>{
  let s=start();const id=order(s,'shio');s=cook(s,'shoyu');s=use(s,'seat1');expect(s.orders.find(o=>o.id===id)?.status).toBe('waiting');expect(atStation(s,'seat1')[0].status).toBe('dirty');expect(s.ledger.sales).toBe(0);expect(s.kitchen!.held).toBeNull()
 })
 it('occupied seat and sink cannot accept another bowl',()=>{
  let s=start();order(s,'shoyu');s=cook(s,'shoyu');s=use(s,'seat1');s=use(s,'rack','use');s=use(s,'broth_shio');expect(spatialAction(go(s,'seat1'),'use').result.message).toContain('회수')
  s=use(s,'bin');s=use(s,'sink');s=act(s,{type:'TICK',deltaMs:2000});s=use(s,'seat1','use');expect(spatialAction(go(s,'sink'),'use').result.ok).toBe(false)
 })
 it('preserves carried item, prep surface, location, and clock on save/reload',()=>{
  let s=start();s=use(s,'rack','use');s=use(s,'broth_shoyu');s=use(s,'prep1','use');s=use(s,'noodle_thin','use')
  const m=new Map<string,string>(),store={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>void m.set(k,v),removeItem:(k:string)=>void m.delete(k)}
  expect(saveGame(store,s,defaultSettings)).toBe(true);const loaded=loadGame(store).envelope!.state;expect(loaded.kitchen).toEqual(s.kitchen);expect(loaded.paused).toBe(true)
  expect(spatialAction(loaded,'use').result.ok).toBe(false)
 })
 it('migrates old saves without moving costs or losing bowls, rejects duplicate physical locations',()=>{
  let s=act(initialState(321),{type:'START_DAY'});s=act(s,{type:'SELECT_BOWL',bowlId:'bowl1'});s=act(s,{type:'ADD_BROTH',bowlId:'bowl1',brothId:'broth_shoyu'});const old=s.inventory.broth_shoyu
  ensureKitchen(s);expect(validKitchen(s)).toBe(true);expect(atStation(s,'prep1')[0].brothId).toBe('broth_shoyu');expect(s.inventory.broth_shoyu).toBe(old)
  s.kitchen!.locations.bowl2='prep1';expect(validKitchen(s)).toBe(false)
 })
 it('reset after settlement and new day preserves finance and restocks only clean bowls',()=>{
  let s=start();s=use(s,'noodle_medium','use');s=act(s,{type:'TICK',deltaMs:210000});resetKitchen(s);expect(s.phase).toBe('results');expect(s.kitchen!.held).toBeNull();expect(atStation(s,'rack')).toHaveLength(4)
  s=act(s,{type:'ADVANCE_DAY'});resetKitchen(s);expect(s.kitchen!.day).toBe(2);expect(validKitchen(s)).toBe(true);expect(s.cash).toBe(560)
 })
})
