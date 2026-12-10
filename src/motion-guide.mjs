export const gestureGuide = [
  ['left','Move Left','Lean toward the left edge of the camera preview.','Moves the piece one column left. Holding the lean repeats the move.'],
  ['right','Move Right','Lean toward the right edge of the camera preview.','Moves the piece one column right. Holding the lean repeats the move.'],
  ['ccw','Rotate Left','Lift your left hand above your left shoulder. Keep your right hand down.','Turns the piece counterclockwise when there is space.'],
  ['cw','Rotate Right','Lift your right hand above your right shoulder. Keep your left hand down.','Turns the piece clockwise when there is space.'],
  ['down','Soft Drop','Stretch both arms straight out at shoulder height.','Lowers the piece a row at a time while you hold the pose.'],
  ['drop','Hard Drop','Lift both hands above your shoulders together.','Drops the piece straight to the landing outline and locks it.'],
  ['hold','Hold','Cross your wrists in front of your upper chest, just below shoulder height.','Stores or swaps the piece. You can hold again after the current piece locks.'],
  ['down','Soft Drop','Bend into a squat so your shoulders and hips lower together. Stand back up to stop.','Lowers the piece a row at a time while you hold the squat.','squat'],
  ['drop','Hard Drop','Make a small jump so your shoulders and hips rise together. The rise triggers the drop.','Drops the piece to the landing outline and locks it.','jump']
];
const links=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
const joints=[0,11,12,13,14,15,16,23,24,25,26,27,28];
const visible=point=>point&&(point.visibility??1)>=.55&&Number.isFinite(point.x)&&Number.isFinite(point.y);

export function drawPose(canvas,video,points) {
  canvas.hidden=!points?.some(visible);
  const width=video.videoWidth,height=video.videoHeight;
  if(!width||!height||canvas.hidden)return;
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,width,height);
  const lineWidth=Math.max(2,width/130);
  ctx.lineWidth=lineWidth;
  ctx.lineCap='round';
  ctx.strokeStyle='#78f2d1';
  ctx.beginPath();
  for(const [from,to] of links) {
    const a=points[from],b=points[to];
    if(!visible(a)||!visible(b))continue;
    ctx.moveTo(a.x*width,a.y*height);ctx.lineTo(b.x*width,b.y*height);
  }
  ctx.stroke();
  ctx.fillStyle='#effffd';
  for(const index of joints) {
    const point=points[index];
    if(!visible(point))continue;
    ctx.beginPath();ctx.arc(point.x*width,point.y*height,lineWidth*1.05,0,2*Math.PI);ctx.fill();
  }
}

const demos=new Map();
let frameId=0;
function silhouette(canvas,pose,t) {
  const ctx=canvas.getContext('2d');
  const lean=pose==='left'?-12*t:pose==='right'?12*t:0;
  const height=pose==='squat'?12*t:pose==='jump'?-10*t:0;
  const chest=[44+lean,28+height],hips=[44+lean*.45,48+height];
  const shoulders=[[35+lean,30+height],[53+lean,30+height]];
  let elbows=[[31,42],[57,42]],hands=[[29,53],[59,53]];
  if(['cw','drop'].includes(pose)){elbows[0]=[26,31];hands[0]=[27,53-38*t];}
  if(['ccw','drop'].includes(pose)){elbows[1]=[62,31];hands[1]=[61,53-38*t];}
  if(pose==='down'){elbows=[[26,42-12*t],[62,42-12*t]];hands=[[29-8*t,53-23*t],[59+8*t,53-23*t]];}
  if(pose==='hold'){elbows=[[26,43],[62,43]];hands=[[29+22*t,53-17*t],[59-22*t,53-17*t]];}
  const ground=pose==='jump'?height:0;
  const knee=pose==='squat'?t*6:0;
  ctx.clearRect(0,0,88,88);
  ctx.strokeStyle='#304c4d';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(19,80);ctx.lineTo(69,80);ctx.stroke();
  ctx.lineWidth=6;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#8de9cc';
  ctx.beginPath();
  const path=(...points)=>{ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);};
  path(chest,hips);
  shoulders.forEach((shoulder,i)=>path(chest,shoulder,elbows[i],hands[i]));
  path(hips,[37-knee,62+ground+height*.22],[34,76+ground]);
  path(hips,[51+knee,62+ground+height*.22],[54,76+ground]);
  ctx.stroke();ctx.fillStyle='#c7ffed';ctx.beginPath();ctx.arc(44+lean,17+height,6,0,2*Math.PI);ctx.fill();
}
const animate=new IntersectionObserver(entries=>{
  for(const entry of entries) {
    const canvas=entry.target;
    if(entry.isIntersecting)demos.set(canvas,canvas.dataset.pose);
    else demos.delete(canvas);
  }
  if(demos.size&&!frameId)frameId=requestAnimationFrame(drawDemos);
});
function drawDemos(now) {
  frameId=0;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.reduceMotion==='true';
  const t=reduce?1:(1-Math.cos(now/1700*2*Math.PI))/2;
  for(const [canvas,pose] of demos) {
    if(!canvas.isConnected){demos.delete(canvas);animate.unobserve(canvas);continue;}
    silhouette(canvas,pose,t);
  }
  if(demos.size)frameId=requestAnimationFrame(drawDemos);
}
export function gestureList(target) {
  const note=document.createElement('p');
  note.className='standing-note';
  note.textContent='For standing alternatives, turn off Upper body only, then calibrate while standing with your hips, knees and ankles in view.';
  for(const [action,name,movement,result,standing] of gestureGuide) {
    const item=document.createElement('article');
    item.className='gesture-card';
    item.dataset.gesture=action;
    if(standing)item.classList.add('standing-gesture');
    const demo=document.createElement('canvas');
    demo.width=demo.height=88;
    demo.dataset.pose=standing??action;
    demo.setAttribute('aria-hidden','true');
    const copy=document.createElement('div');
    const instruction=document.createElement('strong');instruction.textContent=movement;
    const meaning=document.createElement('p');meaning.textContent=name+' · '+result;
    copy.append(instruction,meaning);item.append(demo,copy);
    if(standing&&!target.querySelector('.standing-note'))target.append(note);
    target.append(item);silhouette(demo,demo.dataset.pose,1);animate.observe(demo);
  }
}
export function pulseGesture(action) {
  for(const row of document.querySelectorAll('[data-gesture]')) row.classList.toggle('recognized',row.dataset.gesture===action);
}
