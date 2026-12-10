let context, loop, step=0;
const roots=[130.81,155.56,116.54,103.83];
const lead=[0,7,12,7,3,0,10,7,0,7,15,12,3,7,10,0];
const notes={
  move:[220],rotate:[400,530],hold:[330,450],lock:[110,72],clear:[392,523,659],
  recognized:[660,880],combo:[466,587,698,932],attack:[190,125,85],count:[330],start:[523,659],
  won:[523,659,784,1047],lost:[330,247,165]
};
export function unlock() {
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  try{context??=new Audio();context.resume().catch(()=>{});}
  catch{/* Browser audio is optional. */}
}
function tone(f,volume,length,delay=0,type='triangle') {
  if(!f||!context||context.state!=='running'||!volume)return;
  const now=context.currentTime+delay,oscillator=context.createOscillator(),gain=context.createGain();
  oscillator.type=type;oscillator.frequency.value=f;
  gain.gain.setValueAtTime(.0001,now);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),now+.012);
  gain.gain.exponentialRampToValueAtTime(.0001,now+length);
  oscillator.connect(gain).connect(context.destination);oscillator.start(now);oscillator.stop(now+length);
}
export function effect(event,volume) {
  const short=event==='move'||event==='rotate'||event==='lock';
  notes[event]?.forEach((f,i)=>tone(f,volume*(event==='move'?.025:.095),short?.062:.18,i*(short?.04:.072)));
}
export function music(enabled,volume) {
  clearInterval(loop);
  if(!enabled||!volume)return;
  loop=setInterval(()=>{
    const beat=step%16, root=roots[Math.floor(step/16)%roots.length];
    if(beat%4===0)tone(root*.5,volume*.085,.24,0,'sine');
    if(beat%2===0||beat===7||beat===15)tone(root*2**(lead[beat]/12)*2,volume*.036,.15);
    if(beat%8===4)tone(root*1.5,volume*.045,.28,0,'sine');
    step++;
  },145);
}
