import { guests,seed } from '../data/seed'
import { isTrading,type GameState } from '../engine/state'
import { sprite } from './assets'
export const sceneWidth=480, sceneHeight=270
const ink='#76634e', dark='#49372e', wall='#f9f1dc'
function rect(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function box(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string,border=ink){rect(c,x,y,w,h,border);rect(c,x+1,y+1,w-2,h-2,color)}
function pixelSprite(c:CanvasRenderingContext2D,id:string,x:number,y:number,w:number,h=w){const i=sprite(id);if(i.complete&&i.naturalWidth)c.drawImage(i,Math.round(x),Math.round(y),w,h);else{box(c,x+4,y+4,w-8,h-8,'#dfc58b')}}
function txt(c:CanvasRenderingContext2D,text:string,x:number,y:number,color=dark,size=8){c.fillStyle=color;c.font='bold '+size+'px monospace';c.textAlign='center';c.fillText(text,x,y)}
export function seatX(i:number,n:number){return 45+(i+0.5)*385/n}
export function drawScene(c:CanvasRenderingContext2D,s:GameState|null,time:number,reduceMotion=false){
 c.imageSmoothingEnabled=false
 rect(c,0,0,480,270,'#eee0c4');rect(c,8,7,464,256,ink);rect(c,11,10,458,250,wall)
 for(let y=13;y<255;y+=14)for(let x=13;x<468;x+=14) if((x+y)%3===0)rect(c,x,y,1,1,'#dfcda9')
 // White-walled waiting strip, front signage, open circulation.
 rect(c,13,12,454,39,'#f3d6c8');rect(c,13,12,454,4,'#b7a18a');rect(c,13,49,454,3,'#cd9e8d')
 for(let i=0;i<4;i++){box(c,175+i*29,13,28,11,'#ebca69','#a1884b');rect(c,176+i*29,14,26,2,'#f7e4a0')}
 txt(c,'W A I T',78,26,'#956c63',8);txt(c,'WAITING',78,36,'#956c63',6)
 // right-side large glass double entry (vertical edge in plan)
 box(c,438,54,29,90,'#bed8dc','#858e88');box(c,440,57,25,40,'#d5ebec','#9caca9');box(c,440,99,25,42,'#d5ebec','#9caca9')
 for(let y of [62,103]){rect(c,442,y,2,15,'#effbfa');rect(c,457,y+6,4,2,'#829b9e')}
 rect(c,437,95,32,3,'#8ea5a4')
 // Ticket vending machine immediately below the door, with buttons and slot.
 box(c,438,150,27,35,'#d9dacb','#777e76');rect(c,441,153,21,6,'#3e5556')
 for(let row=0;row<3;row++)for(let col=0;col<4;col++)box(c,440+col*6,161+row*5,5,4,row===0?'#e5ce76':'#ede0c8','#9a8a68')
 rect(c,447,177,11,3,'#6c7771');rect(c,440,184,24,2,'#8c8e7d')
 // A modest mat, plant and floor shadows
 box(c,414,87,19,22,'#d9c6a1','#bda782');for(let y=90;y<107;y+=4)rect(c,416,y,15,1,'#c3ad85')
 box(c,19,22,12,12,'#9f7455');for(let x=16;x<34;x+=4)rect(c,x,19+(x%3),6,8,'#7f9c67')
 // Real queue: separate guests with ticket machine animation.
 if(s&&isTrading(s)){
  s.queue.forEach((g,i)=>{
   const ready=g.ticketReadyAtMs<=s.simTimeMs
   pixelSprite(c,g.guestId,ready?120+i*51:406,ready?18:147,27)
   if(ready){rect(c,143+i*51,26,3,5,'#fff4ca')}
  })
 }
 const n=s?.seats.length??seed.initial.seats
 for(let i=0;i<n;i++){
  const x=seatX(i,n);box(c,x-13,164,26,20,'#db8c78','#80584b');rect(c,x-10,181,3,7,'#7c5947');rect(c,x+8,181,3,7,'#7c5947')
  const seat=s?.seats[i],order=seat?.orderId?s?.orders.find(o=>o.id===seat.orderId):null
  if(order){pixelSprite(c,order.guestId,x-17,141+(reduceMotion?0:Math.floor(time/420+i)%2),34);if(order.status==='waiting'){
    const frac=Math.max(0,(order.deadlineMs-(s?.simTimeMs??0))/order.initialPatienceMs);box(c,x-16,134,32,5,'#eee4c9','#8a755a');rect(c,x-15,135,Math.round(30*frac),3,frac<0.25?'#c25c4f':'#85a86c');if(order.id===s?.selectedOrderId){rect(c,x-19,137,3,4,'#dcaf53');rect(c,x+16,137,3,4,'#dcaf53')}
   }else if(order.status==='served'){pixelSprite(c,order.expected.recipeId,x-12,178,24);rect(c,x+16,141,3,3,'#e9b354')}
  }
 }
 // One and only one long coral-red customer counter.
 box(c,13,190,454,21,'#d47770','#8e4e44');rect(c,14,191,452,3,'#f3ab9b');rect(c,15,208,450,2,'#a95a55')
 for(let x of [27,228,425]){box(c,x,195,9,10,'#926b47','#674a37');rect(c,x+2,193,1,8,'#f1cc82');rect(c,x+5,192,1,9,'#f9d494')}
 // Kitchen: individual functional stations; distinct from customer bar.
 rect(c,14,213,453,45,'#d2cfc1')
 for(let x=18;x<460;x+=16)rect(c,x,254,14,1,'#b9b4a4')
 // sink
 box(c,17,218,74,39,'#aab9b8','#6e817f');box(c,22,222,49,22,'#768b8d','#6e817f');rect(c,27,224,39,16,'#92acaa');rect(c,55,216,3,11,'#e1e7df');rect(c,55,216,12,3,'#e1e7df')
 // two stock pots and two cooking positions
 for(let i=0;i<2;i++){const x=105+i*55;box(c,x,218,42,33,'#b5b8ad','#777a71');box(c,x+6,224,30,21,i?'#e4c480':'#93603b','#535f58');rect(c,x+3,225,3,7,'#62675f');rect(c,x+36,225,3,7,'#62675f');rect(c,x+10,224,20,2,'#e6ddc5')}
 for(let i=0;i<2;i++){const x=216+i*40,p=s?.pots[i];box(c,x,218,36,35,'#acb6ad','#697970');box(c,x+5,222,26,25,'#667873','#52625d');rect(c,x+11,221,15,22,p?.status==='boiling'?'#e9cc84':'#949d91')
 if(p?.status==='boiling'&&!reduceMotion){for(let j=0;j<3;j++)rect(c,x+8+j*7,216-((Math.floor(time/110)+j*3)%7),2,3,'#fff2d5')}
 }
 // Topping drawers / bowl stack.
 box(c,300,218,93,38,'#a9b3a9','#758278')
 const tops=['chashu','menma','scallion','egg','nori'];tops.forEach((id,i)=>{const x=303+i*17;box(c,x,221,16,31,'#c2c9b4','#839080');pixelSprite(c,id,x,226,16)})
 box(c,398,218,67,38,'#b9c1b3','#798777')
 for(let j=0;j<3;j++){rect(c,403+j*15,225,13,10,'#827d68');rect(c,404+j*15,224,11,8,'#fff4df');rect(c,405+j*15,225,9,5,'#ddd4ba')}
 // chef silhouette behind counter, away from the controls
 pixelSprite(c,'chef',181,207,35)
}
