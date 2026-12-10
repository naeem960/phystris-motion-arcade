import {Game, dayKey, hash, modes} from './engine.mjs';
import {renderer,preview,themeNames,applyTheme} from './render.mjs';
import {Gestures,measure} from './gestures.mjs';
import {Camera} from './camera.mjs';
import {unlock,effect,music} from './audio.mjs';
import {read,write,defaults} from './storage.mjs';
import {setupOnline} from './online.mjs';

const $=id=>document.getElementById(id);
const view=renderer($('board'));
const prefs={...defaults,...read('settings',{})};
let records=read('scores',[]);
applyTheme(prefs.theme);
let mode='classic', game, phase='ready', input='keyboard', selected='keyboard';
let camera, gestures, calibrationAt, lastValid, recoverAt, flashAt=-Infinity, cameraMessage='';
let usedSources=new Set(), countEnd=0, lastCount=0, clock=performance.now(), debt=0, dirty=true;
let onlineState=null, skipCalibration=false, testingMotion=false, previousOnlineId='';
const motionNames={left:'Move left',right:'Move right',ccw:'Rotate left',cw:'Rotate right',drop:'Hard drop',down:'Soft drop',hold:'Hold'};
const held=new Map();
const online=setupOnline({
  onState(result){
    onlineState=result;
    $('restart').disabled=$('pause').disabled=$('camera-toggle').disabled=true;
    mode=result.mode;
    $('mode-name').textContent=result.kind==='battle'?'Battle':formatMode();
    const id=result.code+':'+result.round;
    if(result.game){
      if(id===previousOnlineId && result.game.board.flat().filter(x=>x===8).length>game.board.flat().filter(x=>x===8).length)effect('attack',prefs.sound);
      if(id===previousOnlineId && result.game.lines>game.lines){flashAt=performance.now();effect('clear',prefs.sound);}
      game=Object.assign(Object.create(Game.prototype),result.game);status();dirty=true;
    }
    if(result.end){
      if(phase!=='online-ended'){held.clear();music(false,0);effect(result.end.winner===result.self?'won':'lost',prefs.sound);}
      phase='online-ended';
      const title=result.kind==='trial'?'Run complete':result.end.winner===result.self?'Victory':result.end.winner?'Defeat':'Draw';
      overlay(title,game.score.toLocaleString()+' points','','');
    }else if(!result.start || result.now<result.start){
      phase='online-wait';
      overlay(result.start?String(Math.max(1,Math.ceil((result.start-result.now)/1000))):'Private room',
        result.start?'Match starts soon':'Share the room code, then ready up.','','');
    }else if(phase!=='playing'){
      unlock();music(true,prefs.music);phase='playing';$('overlay').hidden=true;held.clear();
    }
    previousOnlineId=id;testingMotion=false;
  },
  onLeave(){
    onlineState=null;
    $('restart').disabled=$('pause').disabled=$('camera-toggle').disabled=false;
    music(false,0);held.clear();ready();
  },
  motionReady:()=>!!(camera&&gestures?.base&&performance.now()-lastValid<1000),
  tryMotion:()=>{testingMotion=true;startCamera();}
});
const repeatable=new Set(['left','right','down']);
const keys={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',ArrowUp:'cw',KeyX:'cw',KeyZ:'ccw',Space:'drop',KeyC:'hold'};
const reduced=()=>prefs.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
const timeLabel=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(x=>String(x).padStart(2,'0')).join(':');
const feedback=message=>{ if (cameraMessage!==message) { cameraMessage=message;$('tracking').textContent=message; } };
const currentRecords=()=>records.filter(r=>r.mode===mode && r.input===input && (mode!=='daily' || r.day===dayKey()));
const formatMode=()=>modes[mode].name;

function status() {
  $('score').textContent=String(game.score).padStart(6,'0');
  $('best').textContent=Math.max(0,...currentRecords().map(r=>r.score));
  $('level').textContent=String(game.level).padStart(2,'0');
  $('lines').textContent=String(game.lines).padStart(2,'0');
  $('time').textContent=timeLabel(game.elapsed);
  $('combo').textContent=game.combo>0 ? 'Combo ×'+(game.combo+1) : '';
  const progress={
    classic:'Next level in '+(6-game.lines%6)+' lines',
    chill:'Next level in '+(6-game.lines%6)+' lines',
    workout:'Movement bonus '+Math.min(8,game.activity)+'/8',
    sprint:'Goal '+game.lines+'/20 lines',
    daily:dayKey()+' · '+game.lines+'/12 lines',
    survival:'Garbage in '+(5-game.placed%5)+' pieces',
    practice:'Gravity off'
  };
  $('mode-progress').textContent=progress[mode]??'';
  preview($('hold'),game.held);
  document.querySelectorAll('.previews canvas').forEach((canvas,i)=>preview(canvas,game.queue[i]));
}
function overlay(title,info,button,alternate='') {
  $('overlay').hidden=false;
  $('overlay-label').textContent=formatMode();
  $('overlay-title').textContent=title;
  $('overlay-info').textContent=info;
  $('play').hidden=!button;
  $('play').textContent=button;
  $('camera-play').hidden=!alternate;
  $('camera-play').textContent=alternate;
}
function seed() { return mode==='daily' ? hash(dayKey()) : crypto.getRandomValues(new Uint32Array(1))[0]; }
function ready() {
  usedSources.clear();
  stopCamera();
  phase='ready';game=new Game({mode,seed:seed()});input=selected='keyboard';
  const stack=['0011000000','0017005500','3317705500','3336776500','2466666507'];
  stack.forEach((row,i)=>{game.board[game.height-stack.length+i]=[...row].map(Number);});
  game.piece={id:2,x:3,y:4,cells:[[1,0],[0,1],[1,1],[2,1]]};
  $('mode-name').textContent=formatMode();
  overlay('Ready to play?','Move your body or use the keys. Stack blocks and clear complete rows.','▶  Play now','Use camera');
  flashAt=-Infinity;status();dirty=true;
}
function begin(source=selected) {
  unlock();input=source;selected=source;usedSources.clear();
  game=new Game({mode,seed:seed()});status();flashAt=-Infinity;dirty=true;
  if (source!=='motion') stopCamera();
  countdown();
}
function countdown() {
  phase='count';countEnd=performance.now()+1600;lastCount=0;
  overlay('Get ready','','');
}
function pause(auto=false) {
  if (onlineState || !['count','playing'].includes(phase)) return;
  held.clear();music(false,0);phase=auto?'tracking':'paused';recoverAt=0;
  overlay(auto?'Tracking paused':'Paused',auto?'Return to your neutral pose to resume.':'Take your time.','',auto?'Play without camera':'');
  if (!auto) { $('play').hidden=false;$('play').textContent='Resume'; }
}
function finish() {
  phase='ended';held.clear();music(false,0);
  const won=game.state==='won';
  const prior=currentRecords();
  const personalBest=mode==='sprint'?won&&game.elapsed<Math.min(Infinity,...prior.filter(r=>r.won).map(r=>r.ms)):
    game.score>Math.max(0,...prior.map(r=>r.score));
  records=[{score:game.score,activity:game.totalMotion,combo:game.combo,lines:game.lines,ms:Math.floor(game.elapsed),mode,input,won,day:dayKey()},...records].slice(0,240);
  write('scores',records);status();stopCamera();
  effect(won?'won':'lost',prefs.sound);
  overlay(won?'Challenge cleared':'Game over',game.score.toLocaleString()+' points · '+game.lines+' lines · '+timeLabel(game.elapsed),'Play again',input==='motion'?'Use camera':'');
  if(personalBest)$('overlay-label').textContent='NEW PERSONAL BEST';
}
function changed(event,now) {
  if (!event) return;
  if (event==='clear') flashAt=now;
  if(!reduced()&&['rotate','lock','clear'].includes(event)){
    const effectNode=$('board');
    effectNode.animate(event==='rotate'?[{filter:'brightness(1.12)'},{filter:'none'}]:[{transform:'translateY(1px)'},{transform:'none'}],{duration:120});
  }
  effect(event==='clear'&&game.combo>0?'combo':event,prefs.sound);
  dirty=true;status();
  if (game.state!=='playing') finish();
}
function act(action,source='keyboard') {
  if (phase!=='playing' || $('dialog').open) return;
  if(onlineState){online.action(action,source);return;}
  usedSources.add(source);
  input=usedSources.size>1?'mixed':source;
  changed(game.action(action,source==='motion'),performance.now());
}
function stopCamera() {
  camera?.stop(); camera=null;
  $('video').hidden=true;$('camera-placeholder').hidden=false;
  $('camera-toggle').textContent='Enable camera';
  feedback('Camera off');
  $('camera-expand').hidden=true;$('recognition').textContent='';
}
function startCamera(recalibrate=false) {
  unlock();
  if (onlineState) return;
  if (!recalibrate) stopCamera();
  skipCalibration=false;
  $('recognition').textContent='';
  selected='motion';phase='calibrate';held.clear();music(false,0);
  gestures=new Gestures({...prefs,upper: prefs.upper || mode==='chill'});
  calibrationAt=performance.now();lastValid=0; recoverAt=0;
  $('video').style.transform=prefs.mirrored?'scaleX(-1)':'none';
  $('video').hidden=false;$('camera-placeholder').hidden=true;
  $('camera-toggle').textContent='Camera off';
  overlay('Find your neutral pose','Face the camera, keep your shoulders visible and rest your hands.','Play without camera','Skip calibration');
  feedback('Waiting for camera…');
  if (recalibrate) return;
  camera=new Camera($('video'),onPose,error=>{
    stopCamera();
    feedback(error.name==='NotAllowedError'?'Camera permission denied.':error.message);
    phase='ready';
    overlay('Camera unavailable','Check your browser permissions or use the keyboard and touch controls.','▶  Play now','Try camera again');
  });
  $('camera-expand').hidden=false;
  camera.start();
}
function onPose(points,now,aspect) {
  const frame=measure(points ?? [],aspect);
  if (frame) lastValid=now;
  if (phase==='calibrate') {
    if(frame)gestures.lastFrame=frame;
    feedback(!frame?'Show both shoulders and improve lighting.':gestures.upper || frame.full?'Hold still with hands lowered.':'Partial view. Upper-body gestures still work.');
    if (skipCalibration&&frame)gestures.setBase(frame);
    if (gestures.base || gestures.calibrate(frame,aspect)) {
      phase='tutorial';feedback('Tracking ready');
      overlay('Motion controls ready','Try a gesture to see it recognized.','Start motion game',testingMotion?'Return to online':'Use keyboard');
    } else if (frame) gestures.lastFrame=frame;
    return;
  }
  const action=gestures.update(frame,now,aspect);
  if (!frame) { $('recognition').textContent=''; feedback('Looking for your pose…');recoverAt=0;return; }
  feedback('Tracking · '+(frame.full && !gestures.upper?'Full body':'Upper body'));
  if (phase==='tracking') {
    if (!gestures.neutral || action) { recoverAt=0;return; }
    recoverAt ||= now;
    if (now-recoverAt>700) countdown();
  }
  if (action) {
    $('recognition').textContent=motionNames[action];
    act(action,'motion');
  }
}
$('play').addEventListener('click',()=>{
  if (phase==='paused') countdown();
  else if (phase==='tutorial') begin('motion');
  else if (phase==='calibrate') begin('keyboard');
  else begin(phase==='ended' && input==='touch'?'touch':'keyboard');
});
$('camera-play').addEventListener('click',()=>{
  if (phase==='tracking' || phase==='tutorial') {
    if(phase==='tracking') { stopCamera();input='mixed';selected='keyboard';countdown(); }
    else if(testingMotion){testingMotion=false;dialog('online');}
    else begin('keyboard');
  } else if (phase==='calibrate') {
    skipCalibration=true;
    if(gestures.lastFrame)gestures.setBase(gestures.lastFrame);
    $('overlay-info').textContent='Show your shoulders. The first clear frame sets your neutral position.';
    $('camera-play').hidden=true;
  } else startCamera();
});
$('camera-toggle').addEventListener('click',()=>{
  if(camera){
    if(phase==='calibrate' || phase==='tutorial') ready();
    else { const resume=phase==='tracking';stopCamera();input='mixed';selected='keyboard';if(resume)countdown(); }
  }else startCamera();
});
$('camera-expand').addEventListener('click',()=>{
  const expanded=$('video').closest('.camera-card').classList.toggle('expanded');
  $('camera-expand').textContent=expanded?'Collapse preview':'Expand preview';
});
$('pause').addEventListener('click',()=>phase==='paused'?countdown():pause());
$('restart').addEventListener('click',()=>selected==='motion'&&camera&&gestures.base?begin('motion'):begin(selected==='touch'?'touch':'keyboard'));

function press(id,action,source) {
  if (held.has(id) || phase!=='playing') return;
  act(action,source);
  if (repeatable.has(action)) held.set(id,{action,source,at:performance.now()+245});
}
addEventListener('keydown',event=>{
  if ($('dialog').open || ['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)) return;
  if (event.code==='Escape' || event.code==='KeyP') {
    if (!event.repeat) phase==='paused'?countdown():pause();
    return;
  }
  const action=keys[event.code];
  if (!action || event.code==='Space' && event.target.tagName==='BUTTON') return;
  if (phase==='playing') {
    event.preventDefault();
    if (!event.repeat) press(event.code,action,'keyboard');
  }
});
addEventListener('keyup',event=>held.delete(event.code));
addEventListener('blur',()=>{held.clear(); if(phase==='playing')pause();});
document.querySelectorAll('[data-action]').forEach(button=>{
  button.addEventListener('pointerdown',event=>{
    event.preventDefault();button.setPointerCapture(event.pointerId);
    press(event.pointerId,button.dataset.action,'touch');
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>button.addEventListener(type,event=>held.delete(event.pointerId)));
  button.addEventListener('click',event=>{if(event.detail===0)act(button.dataset.action,'touch');});
});
$('close').addEventListener('click',()=>$('dialog').close());
document.querySelectorAll('[data-dialog]').forEach(button=>button.addEventListener('click',()=>dialog(button.dataset.dialog)));

const panels={
  help:['How to play','<p>Fill complete rows to clear them. The outline shows where your piece will land. Hold stores one piece until the next piece locks.</p><p><strong>Keyboard</strong> — arrows to move and soft drop, ↑ or X to rotate clockwise, Z to rotate back, Space to drop, C to hold and P to pause.</p><p><strong>Camera</strong> — lean to move, raise either hand to rotate, raise both hands to drop, cross your wrists to hold and extend both arms sideways to soft drop. Turn off Upper body only to also use a squat or small jump when your legs are visible.</p><p>Use the on-screen controls to play by touch. Practice mode has no automatic gravity.</p>'],
  privacy:['Privacy','<p>Camera access starts only after you enable it. Pose estimation runs in your browser. In solo and standard online play, the camera stays local. In opt-in friend rooms, WebRTC shares live media directly with the other player. Microphones start muted. The game does not record media.</p><p>Solo scores and settings stay on this device. Online scores and match history are stored by the game service. The pose model and runtime are fetched from Google and jsDelivr. The fonts are fetched from Google Fonts.</p>'],
  credits:['Credits','<p>An independently implemented motion arcade game inspired by the PhysTris project concept. Game visuals, effects and music were created for this build.</p><p>Pose estimation uses Google MediaPipe Tasks Vision. Typefaces include Barlow Condensed, DM Sans and Space Mono.</p>']
};
function dialog(kind) {
  if(onlineState && kind==='modes')return;
  pause();
  const target=$('dialog-content');
  $('dialog-title').textContent=panels[kind]?.[0] ?? {modes:'Game modes',scores:'Local scores',settings:'Settings',online:'Online play',rankings:'Global rankings',profile:'Player profile'}[kind];
  target.replaceChildren();
  if(panels[kind]) target.innerHTML=panels[kind][1];
  if(kind==='online') online.lobby(target,$('dialog'));
  if(kind==='rankings') online.rankings(target);
  if(kind==='profile') online.profile(target);
  if(kind==='modes') for(const [id,config] of Object.entries(modes)){
    const button=document.createElement('button');
    button.className='mode-row secondary';
    const title=document.createElement('strong'), detail=document.createElement('span');
    title.textContent=config.name;detail.textContent=config.detail;
    button.append(title,detail);target.append(button);
    button.onclick=()=>{mode=id;$('dialog').close();ready();};
  }
  if(kind==='scores'){
    const chooser=document.createElement('select');
    chooser.setAttribute('aria-label','Score mode');
    for(const [id,config] of Object.entries(modes)) chooser.add(new Option(config.name,id));
    chooser.value=mode;
    const filter=document.createElement('select');
    filter.setAttribute('aria-label','Score input');
    for(const [name,id] of [['Keyboard','keyboard'],['Touch','touch'],['Motion','motion'],['Mixed','mixed']])filter.add(new Option(name,id));
    filter.value=input;
    const list=document.createElement('ol');list.className='log';
    function update(){
      list.replaceChildren();
      const ranking=records.filter(r=>r.mode===chooser.value && r.input===filter.value && (r.mode!=='daily'||r.day===dayKey()) && (r.mode!=='sprint'||r.won));
      ranking.sort((a,b)=>chooser.value==='sprint'?a.ms-b.ms:b.score-a.score);
      if(!ranking.length){const item=document.createElement('li');item.textContent='No finished runs for this selection.';list.append(item);}
      for(const r of ranking.slice(0,10)){
        const item=document.createElement('li');
        item.textContent=r.score.toLocaleString()+' points · '+r.lines+' lines · '+timeLabel(r.ms);list.append(item);
      }
    }
    chooser.onchange=filter.onchange=update;update();target.append(chooser,filter,list);
    const heading=document.createElement('h3');heading.textContent='Achievements';target.append(heading);
    const badges=document.createElement('ul');
    for(const [name,earned] of [['First clear · unlock Ember',records.some(r=>r.lines>=1)],['Challenge cleared · unlock Glacier',records.some(r=>r.won)],['Ten finished runs',records.length>=10]]){
      const badge=document.createElement('li');badge.textContent=(earned?'Unlocked · ':'Locked · ')+name;badges.append(badge);
    }
    const summary=document.createElement('p');summary.textContent=records.length+' recent runs · '+records.reduce((n,r)=>n+r.lines,0)+' lines cleared · '+records.reduce((n,r)=>n+(r.activity??0),0)+' recognized moves';target.append(badges,summary);
  }
  if(kind==='settings'){
    const theme=document.createElement('select');theme.setAttribute('aria-label','Arcade theme');
    const unlocked={neon:true,ember:records.some(r=>r.lines>=1),ice:records.some(r=>r.won)};
    for(const [id,name] of Object.entries(themeNames)){
      const item=new Option(unlocked[id]?name:name+' · locked',id);item.disabled=!unlocked[id];theme.add(item);
    }
    theme.value=prefs.theme??'neon';
    theme.onchange=()=>{prefs.theme=theme.value;applyTheme(prefs.theme);write('settings',prefs);status();dirty=true;};
    const themeRow=document.createElement('label');themeRow.className='pref';themeRow.append('Arcade theme',theme);target.append(themeRow);
    for(const [key,label,range] of [
      ['sensitivity','Motion sensitivity',[.65,1.6,.05]],['repeat','Movement repeat (milliseconds)',[65,260,5]],
      ['sound','Effects volume',[0,1,.05]],['music','Music volume',[0,1,.05]],
      ['upper','Upper body only'],['mirrored','Mirror camera'],['reduced','Reduce motion']
    ]){
      const row=document.createElement('label'), field=document.createElement('input');
      row.className='pref';row.append(label,field);target.append(row);
      field.type=range?'range':'checkbox';
      if(range){[field.min,field.max,field.step]=range;field.value=prefs[key];}
      else field.checked=prefs[key];
      field.oninput=()=>{
        prefs[key]=range?Number(field.value):field.checked;write('settings',prefs);
        if(gestures && ['mirrored','upper','sensitivity','repeat'].includes(key)) gestures[key]=key==='upper'?prefs.upper||mode==='chill':prefs[key];
        $('video').style.transform=prefs.mirrored?'scaleX(-1)':'none';
      };
    }
    if(camera){const button=document.createElement('button');button.className='secondary';button.textContent='Recalibrate camera';button.onclick=()=>{$('dialog').close();startCamera(true);};target.append(button);}
  }
  $('dialog').showModal();
}
new ResizeObserver(()=>{dirty=true;}).observe($('board'));
addEventListener('pagehide',stopCamera);
function frame(now) {
  const delta=Math.min(100,now-clock);clock=now;
  if(!onlineState && camera && selected==='motion' && ['playing','count'].includes(phase) && now-lastValid>900) pause(true);
  if(phase==='count'){
    const left=Math.max(0,Math.ceil((countEnd-now)/800));
    if(left!==lastCount){lastCount=left;if(left)effect('count',prefs.sound);}
    if(left){$('overlay-title').textContent=String(left);}
    else{phase='playing';$('overlay').hidden=true;$('play').blur();debt=0;music(true,prefs.music);effect('start',prefs.sound);}
  } else if(phase==='playing'){
    for(const command of held.values()){
      const other=[...held.values()].some(h=>h.action===(command.action==='left'?'right':'left'));
      if(now>=command.at && (command.action==='down'||!other)){act(command.action,command.source);command.at=now+prefs.repeat;}
    }
    if(!onlineState){
      debt+=delta;
      while(debt>=1000/60 && phase==='playing'){debt-=1000/60;changed(game.tick(1000/60),now);}
    }
    $('time').textContent=timeLabel(game.elapsed);
    dirty=true;
  }
  const flash=reduced()?0:Math.max(0,1-(now-flashAt)/260)*.55;
  if(dirty || flash) { view.draw(game,flash,Math.min(1,(now-flashAt)/260));dirty=false; }
  requestAnimationFrame(frame);
}
ready();requestAnimationFrame(frame);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
