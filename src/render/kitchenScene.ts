import { ingredientName } from '../data/seed'
import type { Bowl,GameState } from '../engine/state'
import { timingWindow } from '../engine/quality'
import { atStation,heldBowl,nearest } from '../engine/kitchen'
import { MAP_WIDTH as W,MAP_HEIGHT as H,BAR,PREP,stations,center,type Rect,type Station } from '../engine/kitchenLayout'
import { sprite } from './assets'

const outline='#65544b',tile='#f5e9cf'
function rect(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function box(c:CanvasRenderingContext2D,r:Rect,base:string,edge=outline,shine?:string){
 rect(c,r.x,r.y,r.w,r.h,edge);rect(c,r.x+1,r.y+1,r.w-2,r.h-2,base);if(shine)rect(c,r.x+2,r.y+2,r.w-4,2,shine)
}
function text(c:CanvasRenderingContext2D,s:string,x:number,y:number,size=10,color='#574637',weight='bold'){
 c.font=weight+' '+size+'px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(s,Math.round(x),Math.round(y))
}
function art(c:CanvasRenderingContext2D,id:string,x:number,y:number,w:number,h=w){
 const im=sprite(id);if(im.complete&&im.naturalWidth)c.drawImage(im,Math.round(x),Math.round(y),w,h);else box(c,{x,y,w,h},'#d7c49b')
}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.fillStyle=color;c.beginPath();c.ellipse(Math.round(x),Math.round(y),rx,ry,0,0,Math.PI*2);c.fill()}
function bowl(c:CanvasRenderingContext2D,b:Bowl,x:number,y:number){
 // Separate layers use the actual contents, including incorrect toppings.
 ellipse(c,x,y+4,14,7,'#4b4137');ellipse(c,x,y+3,13,6,'#ded2b4');ellipse(c,x,y,13,7,'#fff8e8')
 ellipse(c,x,y,10,5,b.status==='dirty'?'#8d7155':b.brothId==='broth_shoyu'?'#9c5c36':b.brothId==='broth_shio'?'#ead093':'#eee9d7')
 if(b.noodleId)for(let i=0;i<4;i++)rect(c,x-7+i*3,y-2+(i%2),5,2,'#eed184')
 for(const [i,id] of Object.keys(b.toppings).entries())art(c,id,x-10+(i%3)*7,y-7+Math.floor(i/3)*5,10)
 if(b.status==='dirty'){rect(c,x-5,y-2,3,2,'#bb923f');rect(c,x+3,y+1,4,1,'#c8a074')}
}
function label(c:CanvasRenderingContext2D,s:Station){
 const {x}=center(s)
 rect(c,s.x+2,s.y+s.h-13,s.w-4,11,'#f8f0e1');text(c,s.label,x,s.y+s.h-7,9)
}
function stationArt(c:CanvasRenderingContext2D,s:GameState,st:Station,time:number,reduceMotion:boolean){
 const {x,y,w,h}=st,mid=x+w/2,at=atStation(s,st.id)
 if(st.kind==='seat'||st.kind==='prep')return
 box(c,{x,y,w,h},'#aeb7ae','#736e60','#d1dbcf')
 rect(c,x+2,y+h-13,w-4,10,'#8d988f')
 if(st.kind==='rack'){
  for(let i=0;i<Math.min(at.length,4);i++){ellipse(c,mid,y+26-i*5,12,5,'#6e6b59');ellipse(c,mid,y+24-i*5,11,4,'#f9edcd')}
  if(!at.length)ellipse(c,mid,y+17,12,5,'#969c8e')
  text(c,String(at.length),x+w-7,y+8,8,'#514d42')
 }else if(st.kind==='sink'){
  box(c,{x:x+4,y:y+8,w:w-8,h:23},'#7e9da1','#586e6e','#aac9c7')
  rect(c,x+8,y+4,3,12,'#e9f0e8');rect(c,x+8,y+4,12,3,'#e9f0e8')
  if(at[0])bowl(c,at[0],mid,y+21)
  if(at[0]?.status==='washing'){
   const f=Math.max(0,Math.min(1,((at[0].washEndsAtMs??time)-time)/2000))
   rect(c,x+4,y+32,w-8,3,'#5a6b65');rect(c,x+4,y+32,(w-8)*(1-f),3,'#bbebc4')
   if(!reduceMotion)for(let j=0;j<3;j++)ellipse(c,x+9+j*10,y+12+((Math.floor(time/80)+j*3)%9),2,2,'#e7ffff')
  }
 }else if(st.kind==='bin'){
  box(c,{x:x+9,y:y+7,w:w-18,h:24},'#9d9582','#665d4a','#c5b9a0')
  rect(c,x+6,y+6,w-12,5,'#615d4d');rect(c,mid-2,y+2,4,4,'#756d58')
 }else if(st.kind==='pot'){
  const p=s.pots.find(p=>p.id===st.id)!
  box(c,{x:x+4,y:y+8,w:w-8,h:24},'#7d8c84','#53645e','#c1cdc1')
  ellipse(c,mid,y+14,14,8,'#4e625b');ellipse(c,mid,y+13,12,6,p.status==='boiling'?'#ecd18c':'#93ada4')
  rect(c,x+2,y+14,4,6,'#504b43');rect(c,x+w-6,y+14,4,6,'#504b43')
  if(p.status==='boiling'){
   const elapsed=time-(p.startedAtMs??time),target=p.displayTargetMs??1,ready=Math.abs(elapsed-target)<=timingWindow(s.day)
   rect(c,x+4,y+32,w-8,4,'#524e43');rect(c,x+4,y+32,Math.min(1,elapsed/(target*1.5))*(w-8),4,ready?'#91d98e':elapsed>target?'#d16a54':'#edce7b')
   if(ready){rect(c,x+2,y+2,w-4,3,'#99d783');text(c,'!',mid,y-5,15,'#4d784a')}
   if(!reduceMotion)for(let j=0;j<3;j++)rect(c,x+11+j*8,y+9-(Math.floor(time/110+j*3)%9),2,4,'#fff6dc')
  }
 }else if(st.ingredient){
  box(c,{x:x+4,y:y+5,w:w-8,h:28},st.kind==='broth'?'#b1b5a7':st.kind==='noodle'?'#d0b98d':'#d4d7bf','#858273')
  art(c,st.ingredient,mid-13,y+6,26)
  const n=s.inventory[st.ingredient]??0
  rect(c,x+w-15,y+2,13,10,n===0?'#c87562':'#f7efd4')
  text(c,String(n),x+w-8.5,y+7,8,n===0?'#fff':'#685741')
 }
 label(c,st)
}
export function drawKitchen(c:CanvasRenderingContext2D,s:GameState,moving:boolean,reduceMotion=false){
 c.imageSmoothingEnabled=false
 const time=s.simTimeMs,k=s.kitchen!,active=nearest(s)
 rect(c,0,0,W,H,'#cdbd9e')
 box(c,{x:5,y:5,w:630,h:390},'#faf2e0','#766454','#fff9e9')
 // Floor tile pattern; thin pixel joints, warm neutral lobby and cool work zone.
 for(let y=10;y<169;y+=20)for(let x=10;x<630;x+=20){rect(c,x,y,20,20,((x+y)/20)%2?'#f7ecd4':tile);rect(c,x,y,20,1,'#e9d9bc');rect(c,x,y,1,20,'#e9d9bc')}
 rect(c,10,10,620,50,'#eccbc6');rect(c,10,9,620,5,'#c3a59a');rect(c,10,58,620,3,'#bc968e')
 text(c,'대기 공간',62,25,11,'#805952')
 for(let i=0;i<4;i++){box(c,{x:139+i*90,y:13,w:64,h:10},'#efd279','#a78a48','#fff0ad')}
 s.queue.forEach((g,i)=>{const ready=g.ticketReadyAtMs<=time;art(c,g.guestId,ready?147+i*90:575,ready?22:110,36);if(ready)rect(c,174+i*90,34,4,5,'#fff7e0')})
 // Large side glass doors, then compact ticket machine.
 box(c,{x:603,y:65,w:27,h:60},'#b8dfe2','#809b99','#e2f4f0')
 rect(c,604,94,25,3,'#7b979a')
 for(let y of [72,102]){rect(c,607,y,2,16,'#e3f7f4');rect(c,620,y+6,5,2,'#6f8b8e')}
 box(c,{x:603,y:130,w:26,h:34},'#d5d2b9','#8a8170','#e7e4cd')
 rect(c,607,134,18,8,'#5b746d')
 for(let i=0;i<8;i++)rect(c,607+i%4*5,145+Math.floor(i/4)*5,3,3,i<4?'#c5a360':'#9aa287')
 rect(c,610,157,12,3,'#796d55')
 // Small waiting plant and menu frame are fixture art, not interactive.
 box(c,{x:18,y:67,w:20,h:16},'#ad805c','#8e6349')
 for(let i=0;i<5;i++)rect(c,14+i*5,62+(i%2)*3,8,12,'#85a471')
 box(c,{x:18,y:91,w:48,h:33},'#ede2c2','#a69a79','#f8f0d7')
 text(c,'MENU',42,98,8,'#806444');art(c,'shoyu',22,103,18);art(c,'shio',43,103,18)
 // Four actual seats and customers.
 for(const [i,seat] of s.seats.entries()){
  const st=stations[i],x=center(st).x
  ellipse(c,x,160,20,5,'#c2ad90');box(c,{x:x-14,y:147,w:28,h:17},'#d48876','#95604e','#edb29a')
  const o=s.orders.find(o=>o.id===seat.orderId)
  if(o){art(c,o.guestId,x-22,112,44)
   if(o.status==='waiting'){
    // Recipe thumbnail and patience, visible even when the order ticket HUD is elsewhere.
    const frac=Math.max(0,(o.deadlineMs-time)/o.initialPatienceMs)
    box(c,{x:x-21,y:79,w:42,h:29},'#fff9e7','#b2a187');art(c,o.expected.recipeId,x-11,80,22)
    rect(c,x-18,103,36,3,'#d6c8ae');rect(c,x-18,103,36*frac,3,frac<.24?'#c86655':'#83ab72')
   }else text(c,'식사 중',x,97,9,'#81734f')
  }
 }
 box(c,BAR,'#d67c72','#99544d','#f4a99b');rect(c,BAR.x+2,BAR.y+BAR.h-6,BAR.w-4,4,'#b56057')
 for(const st of stations.filter(x=>x.kind==='seat')){
  const x=center(st).x
  box(c,{x:x-27,y:178,w:54,h:26},'#e69a86','#bc6e61','#f5b6a2')
  text(c,st.label.replace(' 손님',''),x,183,8,'#92554b')
  const b=atStation(s,st.id)[0];if(b)bowl(c,b,x,194)
  else {rect(c,x+20,191,3,11,'#a57752');rect(c,x+25,190,2,11,'#f7d687')}
 }
 // Kitchen floor and collision island. Keep aisles wide and all counters reachable.
 rect(c,10,214,620,176,'#e1ded0')
 for(let x=10;x<630;x+=18)for(let y=218;y<390;y+=18){rect(c,x,y,1,18,'#cfd0c2');rect(c,x,y,18,1,'#cfd0c2');if((x+y)%4===0)rect(c,x+7,y+9,1,1,'#bfc2b3')}
 box(c,PREP,'#b6b5a5','#807e70','#e5e3d3')
 for(const st of stations.filter(x=>x.kind==='prep')){
  const x=center(st).x;rect(c,st.x+3,st.y+3,st.w-6,st.h-6,'#c8c5af');const b=atStation(s,st.id)[0];if(b)bowl(c,b,x,st.y+12);else text(c,st.label,x,st.y+13,9,'#827e67')
 }
 stations.forEach(st=>stationArt(c,s,st,time,reduceMotion))
 if(active){
  c.strokeStyle='#f1b92a';c.lineWidth=2;c.strokeRect(active.x-2.5,active.y-2.5,active.w+5,active.h+5)
  rect(c,active.x,active.y-5,active.w,2,'#fff4a9')
 }
 // Live player: original white bandana, warm apron, directional eyes, two-frame steps.
 const p=k.player,x=Math.round(p.x),y=Math.round(p.y),step=moving&&!reduceMotion?Math.floor(performance.now()/115)%2:0
 ellipse(c,x,y+1,12,4,'#b5ad97')
 rect(c,x-8,y-11,6,10-step*3,'#5d5144');rect(c,x+2,y-11,6,7+step*3,'#5d5144')
 rect(c,x-10,y-23,20,15,'#896342');rect(c,x-8,y-22,16,13,'#c59458');rect(c,x-5,y-18,10,8,'#ffe6b0')
 rect(c,x-12,y-39,24,19,'#755b45');rect(c,x-11,y-38,22,17,'#f0c987')
 rect(c,x-13,y-41,26,8,'#746756');rect(c,x-12,y-40,24,6,'#fff7e2')
 rect(c,x-8,y-41,14,2,'#e6e0cf')
 if(p.facing==='up'){rect(c,x-8,y-33,16,5,'#e4b675');rect(c,x+8,y-35,7,4,'#f3ecda')}
 else {const eye=p.facing==='left'?-3:p.facing==='right'?3:0;rect(c,x-5+eye,y-29,2,3,'#55463a');rect(c,x+3+eye,y-29,2,3,'#55463a');rect(c,x-2+eye,y-24,4,1,'#9e7550')}
 const hand=heldBowl(s)
 if(hand){rect(c,x-15,y-15,5,6,'#ebc183');rect(c,x+10,y-15,5,6,'#ebc183');bowl(c,hand,x,y-10)}
 else if(k.held?.kind==='noodle')art(c,k.held.id,x-11,y-19,22)
 // Small visual player marker remains distinct from guest sprites.
 rect(c,x-3,y-46,6,3,'#ba7a38');rect(c,x-1,y-43,2,2,'#ba7a38')
}
