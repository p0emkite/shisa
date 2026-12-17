let audio:AudioContext|undefined
export function playSound(kind:'tap'|'ready'|'success'|'fail'|'order',enabled:boolean){
 if(!enabled)return
 try{
  audio??=new AudioContext();if(audio.state==='suspended')void audio.resume()
  const c=audio, t=c.currentTime
  const notes={tap:[500],ready:[650,850],success:[523,659,784],fail:[260,220],order:[440,660]}[kind]
  notes.forEach((hz,i)=>{
   const osc=c.createOscillator(),gain=c.createGain();osc.type='sine';osc.frequency.value=hz
   const start=t+i*0.075;gain.gain.setValueAtTime(0.0001,start);gain.gain.exponentialRampToValueAtTime(0.035,start+0.01);gain.gain.exponentialRampToValueAtTime(0.0001,start+0.12);osc.connect(gain);gain.connect(c.destination);osc.start(start);osc.stop(start+0.13)
  })
 }catch{/* audio blocked or unsupported: all game cues remain visual */}
}
