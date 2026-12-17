// Logical pixels, shared between the movement engine, renderer and tests.
export type Direction='up'|'down'|'left'|'right'
export type Point={x:number;y:number}
export type Rect=Point&{w:number;h:number}
export type Held={kind:'bowl'|'noodle';id:string}
export interface KitchenState {
 day:number;player:Point&{facing:Direction};held:Held|null;
 locations:Record<string,string>
}
export type StationKind='seat'|'rack'|'noodle'|'pot'|'broth'|'topping'|'prep'|'sink'|'bin'
export interface Station extends Rect {id:string;kind:StationKind;label:string;ingredient?:string}
export const MAP_WIDTH=640,MAP_HEIGHT=400
export const WALK_SPEED=112,RUN_SPEED=174
export const PLAYER_RADIUS=8,REACH=29
export const START:Point={x:124,y:296}
export const BAR:Rect={x:16,y:169,w:608,h:43}
export const PREP:Rect={x:267,y:260,w:106,h:26}
export const WALK_BOUNDS={minX:25,maxX:615,minY:220,maxY:325}
const lower=(id:string,kind:StationKind,label:string,x:number,ingredient?:string):Station=>({id,kind,label,x,y:334,w:41,h:48,ingredient})
export const stations:Station[]=[
 ...[90,245,395,550].map((x,i):Station=>({id:'seat'+(i+1),kind:'seat',label:(i+1)+'번 손님',x:x-33,y:178,w:66,h:34})),
 {id:'prep1',kind:'prep',label:'작업대 1',x:267,y:260,w:53,h:26},
 {id:'prep2',kind:'prep',label:'작업대 2',x:320,y:260,w:53,h:26},
 lower('sink','sink','세척',17),lower('bin','bin','폐기',60),lower('rack','rack','그릇',103),
 lower('noodle_thin','noodle','가는 면',146,'noodle_thin'),
 lower('noodle_medium','noodle','중간 면',189,'noodle_medium'),
 lower('pot1','pot','냄비 1',232),lower('pot2','pot','냄비 2',275),
 lower('broth_shoyu','broth','쇼유',318,'broth_shoyu'),lower('broth_shio','broth','시오',361,'broth_shio'),
 lower('chashu','topping','차슈',404,'chashu'),lower('menma','topping','멘마',447,'menma'),
 lower('scallion','topping','파',490,'scallion'),lower('egg','topping','달걀',533,'egg'),lower('nori','topping','김',576,'nori')
]
export const center=(r:Rect):Point=>({x:r.x+r.w/2,y:r.y+r.h/2})
export const stationById=(id:string)=>stations.find(s=>s.id===id)
export const directionKeys:Record<string,Point>={KeyW:{x:0,y:-1},ArrowUp:{x:0,y:-1},KeyS:{x:0,y:1},ArrowDown:{x:0,y:1},KeyA:{x:-1,y:0},ArrowLeft:{x:-1,y:0},KeyD:{x:1,y:0},ArrowRight:{x:1,y:0}}
export function walkable(p:Point){
 const b=WALK_BOUNDS
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<b.minX||p.x>b.maxX||p.y<b.minY||p.y>b.maxY)return false
 // Separate-axis movement permits smooth sliding along the prep island.
 return !(p.x>PREP.x-PLAYER_RADIUS&&p.x<PREP.x+PREP.w+PLAYER_RADIUS&&p.y>PREP.y-PLAYER_RADIUS&&p.y<PREP.y+PREP.h+PLAYER_RADIUS)
}
export const approach=(s:Station):Point=>({x:center(s).x,y:s.kind==='seat'?225:s.kind==='prep'?296:320})
export function distanceFrom(p:Point,r:Rect){
 return Math.hypot(Math.max(r.x-p.x,0,p.x-r.x-r.w),Math.max(r.y-p.y,0,p.y-r.y-r.h))
}
export function nearestStation(p:Point):Station|undefined {
 return stations.filter(s=>distanceFrom(p,s)<=REACH)
 .sort((a,b)=>Math.hypot(center(a).x-p.x,center(a).y-p.y)-Math.hypot(center(b).x-p.x,center(b).y-p.y))[0]
}
