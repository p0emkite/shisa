export const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
export const gold=(n:number)=>Math.trunc(n).toLocaleString('ko-KR')+'G'
export const timeLabel=(ms:number)=>{const s=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
export const seconds=(ms:number)=>Math.max(0,ms/1000).toFixed(1)+'초'
