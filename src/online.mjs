import {read,write} from './storage.mjs';
import {modes,Game} from './engine.mjs';
import {renderer} from './render.mjs';

export async function api(op,body={},token) {
  const response=await fetch('./api/'+op,{method:'POST',headers:{'Content-Type':'application/json',
    ...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(4500)});
  const result=await response.json().catch(()=>null);
  if(!response.ok || !result) throw new Error(result?.error??'Online service is unavailable.');
  return result;
}
const label=(name,text)=>Object.assign(document.createElement(name),{textContent:text});
const makeButton=(text,action)=>{
  const button=label('button',text);button.className='secondary';button.onclick=action;return button;
};
const option=(select,id,text)=>select.add(new Option(text,id));
const token=()=>read('profile-key','');
const duration=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');

export function setupOnline({onState,onLeave,motionReady,tryMotion}) {
  const roomBox=document.getElementById('room-box');
  const opponentCanvas=document.getElementById('opponent');
  const opponent=renderer(opponentCanvas);
  const roomStatus=document.getElementById('room-status');
  const info=document.getElementById('room-info');
  const ready=document.getElementById('room-ready');
  const leave=document.getElementById('room-leave');
  const share=document.getElementById('room-share');
  const videoConsent=document.getElementById('video-consent');
  const videos=document.getElementById('friend-video');
  const outgoing=document.getElementById('outgoing');
  const incoming=document.getElementById('incoming');
  const videoMute=document.getElementById('mute-video');
  const audioMute=document.getElementById('mute-audio');
  let session=null,timer=0,inFlight=false,assigned=0,pending=[],generation=0,readyRequest=false;
  let stream,peer,consent=false,startedPeer=false,seen=new Set(),signalQueue=[],iceQueue=[];
  const invite=new URLSearchParams(location.search).get('room');
  if(invite)document.getElementById('open-online').classList.add('invite');

  function receive(result) {
    const newRound=result.round!==session?.round;
    if(newRound){assigned=result.seq??0;pending=[];}
    session=result;
    pending=pending.filter(item=>item.seq>(result.seq??0));
    write('room-session',{code:result.code,token:result.token});
    roomBox.hidden=false;
    const rival=result.players.find(player=>player.id!==result.self);
    info.textContent=result.kind==='trial'?'Ranked '+modes[result.mode].name:'Room '+result.code+(rival?' · '+rival.name:'');
    if(rival?.board){
      opponentCanvas.hidden=false;
      const other=Object.assign(Object.create(Game.prototype),{width:10,height:20,board:rival.board,
        piece:rival.piece,state:rival.piece&&rival.board.flat().some(Boolean)?'playing':'lost'});
      opponent.draw(other);
    }else opponentCanvas.hidden=true;
    if(result.end)roomStatus.textContent=result.kind==='trial'?'Run saved when eligible':
      result.end.winner===result.self?'You won':result.end.winner?'Opponent won':'Draw';
    else if(result.start)roomStatus.textContent=rival?rival.score.toLocaleString()+' pts · combo '+Math.max(0,rival.combo):'Ranked run';
    else roomStatus.textContent=!rival?'Waiting for a friend':rival.online?'Both players can ready up':'Opponent reconnecting';
    if(rival && !rival.online && !result.end)roomStatus.textContent='Opponent reconnecting';
    ready.hidden=result.kind==='trial'||Boolean(result.start&&!result.end);
    ready.disabled=readyRequest||Boolean(result.players.find(p=>p.id===result.self)?.ready);
    ready.textContent=result.end?'Rematch':'Ready';
    share.hidden=result.kind!=='battle';
    videoConsent.hidden=!result.social;
    onState(result);
    socialize(rival,result).catch(()=>{roomStatus.textContent='Video connection unavailable. Match unaffected.';});
  }
  async function sync() {
    if(!session||inFlight)return;
    const cycle=generation;
    inFlight=true;
    clearTimeout(timer);
    const signal=signalQueue[0],sentReady=readyRequest;
    try{
      const result=await api('room',{code:session.code,actions:pending.slice(0,12),ready:sentReady,...(signal?{signal}:{})},session.token);
      if(cycle!==generation)return;
      if(signal && signalQueue[0]===signal)signalQueue.shift();
      if(sentReady)readyRequest=false;
      receive(result);
    }catch(error){
      if(cycle===generation)roomStatus.textContent='Reconnecting · '+error.message;
    }finally{
      if(cycle===generation){inFlight=false;if(session)timer=setTimeout(sync,pending.length||signalQueue.length||readyRequest?50:session.start&&!session.end?240:500);}
    }
  }
  async function disconnect() {
    const old=session;
    generation++;session=null;inFlight=false;pending=[];readyRequest=false;clearTimeout(timer);stopVideo(false);
    roomBox.hidden=true;write('room-session',null);onLeave();
    if(old)await api('leave',{code:old.code},old.token).catch(()=>{});
  }
  ready.onclick=()=>{
    if(!session||ready.hidden||readyRequest)return;
    readyRequest=true;ready.disabled=true;sync();
  };
  leave.onclick=disconnect;
  share.onclick=async()=>{
    const url=new URL(location.href);url.search='';url.searchParams.set('room',session.code);
    try{await navigator.clipboard.writeText(url.href);roomStatus.textContent='Invite link copied';}
    catch{roomStatus.textContent='Room code '+session.code;}
  };
  function ensurePeer(){
    if(peer)return peer;
    peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
    for(const track of stream.getTracks())peer.addTrack(track,stream);
    peer.ontrack=event=>{incoming.srcObject=event.streams[0];};
    peer.onicecandidate=({candidate})=>{
      if(candidate)signalQueue.push({type:'ice',candidate:candidate.toJSON()});
    };
    return peer;
  }
  async function socialize(rival,result) {
    if(!result.social || !consent)return;
    if(!rival?.camera){
      if(peer){peer.close();peer=null;startedPeer=false;incoming.srcObject=null;iceQueue=[];}
      return;
    }
    const connection=ensurePeer();
    if(result.slot===0&&!startedPeer){
      startedPeer=true;
      await connection.setLocalDescription(await connection.createOffer());
      signalQueue.push(connection.localDescription.toJSON());
    }
    for(const {id,data} of result.signals){
      if(seen.has(id))continue;
      seen.add(id);
      if(data.type==='offer' && result.slot===1){
        await connection.setRemoteDescription(data);
        await connection.setLocalDescription(await connection.createAnswer());
        signalQueue.push(connection.localDescription.toJSON());
      }else if(data.type==='answer' && result.slot===0)await connection.setRemoteDescription(data);
      else if(data.type==='ice')iceQueue.push(data.candidate);
    }
    if(connection.remoteDescription){
      while(iceQueue.length)await connection.addIceCandidate(iceQueue.shift()).catch(()=>{});
    }
  }
  function stopVideo(notify=true){
    consent=false;startedPeer=false;seen.clear();iceQueue=[];
    stream?.getTracks().forEach(track=>track.stop());stream=null;
    peer?.close();peer=null;
    outgoing.srcObject=incoming.srcObject=null;videos.hidden=true;
    videoConsent.textContent='Share camera';
    signalQueue=notify?[{type:'off'}]:[];
  }
  videoConsent.onclick=async()=>{
    if(consent){stopVideo();return;}
    if(!session?.social)return;
    const current=generation;
    videoConsent.disabled=true;
    try{
      stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:320},height:{ideal:240}},audio:true});
      if(current!==generation){stopVideo(false);return;}
      stream.getAudioTracks().forEach(track=>{track.enabled=false;});
      consent=true;outgoing.srcObject=stream;videos.hidden=false;
      videoConsent.textContent='Stop sharing';videoMute.textContent='Mute camera';audioMute.textContent='Unmute microphone';
      signalQueue.push({type:'consent'});
    }catch(error){roomStatus.textContent='Video access unavailable · '+error.message;}
    finally{videoConsent.disabled=false;}
  };
  videoMute.onclick=()=>{
    const tracks=stream?.getVideoTracks()??[];
    for(const track of tracks)track.enabled=!track.enabled;
    videoMute.textContent=tracks[0]?.enabled?'Mute camera':'Unmute camera';
  };
  audioMute.onclick=()=>{
    const tracks=stream?.getAudioTracks()??[];
    for(const track of tracks)track.enabled=!track.enabled;
    audioMute.textContent=tracks[0]?.enabled?'Mute microphone':'Unmute microphone';
  };
  async function form(body,type,dialog) {
    if(session)await disconnect();
    const result=await api(type,body,token());
    receive(result);
    dialog.close();
    sync();
  }
  function lobby(target,dialog){
    const name=document.createElement('input');name.placeholder='Guest';name.maxLength=24;name.setAttribute('aria-label','Guest name');
    const code=document.createElement('input');code.value=invite??'';code.placeholder='10-character room code';code.maxLength=10;code.setAttribute('aria-label','Room code');
    const input=document.createElement('select');input.setAttribute('aria-label','Competition input');
    option(input,'keyboard','Keyboard');option(input,'touch','Touch');option(input,'motion','Motion');
    const mode=document.createElement('select');mode.setAttribute('aria-label','Ranked mode');
    for(const [id,m] of Object.entries(modes))if(id!=='practice')option(mode,id,m.name);
    const message=label('p','Ranked runs and private friend matches require an internet connection. Video starts only after both friends choose to share. Microphones start muted.');
    message.setAttribute('role','status');
    const run=(type,extra)=>async(event)=>{
      if(input.value==='motion'&&!motionReady()){message.textContent='Calibrate the motion camera before joining.';return;}
      const button=event.currentTarget;
      button.disabled=true;
      try{await form({name:name.value,input:input.value,...extra()},type,dialog);}
      catch(error){message.textContent=error.message;}
      finally{button.disabled=false;}
    };
    target.append(message,name,input,
      makeButton('Test motion camera',()=>{dialog.close();tryMotion();}),
      makeButton('Create room',run('create',()=>({kind:'battle'}))),
      makeButton('Create video room',run('create',()=>({kind:'battle',social:true}))),
      code,makeButton('Join room',run('join',()=>({code:code.value.trim().toUpperCase()}))),
      mode,makeButton('Start ranked run',run('create',()=>({kind:'trial',mode:mode.value}))));
    const saved=read('room-session',null);
    if(saved?.code&&saved?.token)target.append(makeButton('Reconnect to room',async()=>{
      try{
        const result=await api('room',{code:saved.code},saved.token);
        if(result.players.find(p=>p.id===result.self)?.input==='motion'&&!motionReady()){
          message.textContent='Calibrate the motion camera before reconnecting.';return;
        }
        receive(result);dialog.close();sync();
      }catch(error){message.textContent=error.message;}
    }));
  }
  function rankings(target){
    const mode=document.createElement('select'),input=document.createElement('select'),period=document.createElement('select');
    mode.setAttribute('aria-label','Ranking mode');input.setAttribute('aria-label','Ranking input');period.setAttribute('aria-label','Ranking period');
    option(mode,'battle','Battle');for(const [id,m] of Object.entries(modes))if(id!=='practice')option(mode,id,m.name);
    for(const id of ['keyboard','touch','motion'])option(input,id,id);
    for(const [id,name] of [['daily','Today UTC'],['weekly','This week UTC'],['all','All time']])option(period,id,name);
    const list=document.createElement('ol');
    let requestId=0;
    async function load(){
      const id=++requestId;
      list.replaceChildren(label('li','Loading…'));
      try{
        const rows=await api('rankings',{mode:mode.value,input:input.value,period:period.value});
        if(id!==requestId)return;
        list.replaceChildren(...(rows.length?rows.map(row=>label('li',row.name+' · '+row.score+' pts · '+duration(row.elapsed))):[label('li','No scores for this filter.')]));
      }catch(error){if(id===requestId)list.replaceChildren(label('li',error.message));}
    }
    mode.onchange=input.onchange=period.onchange=load;target.append(mode,input,period,list);load();
  }
  function profile(target){
    const name=document.createElement('input');name.setAttribute('aria-label','Profile name');name.placeholder='Profile name';name.maxLength=24;
    const key=document.createElement('input');key.setAttribute('aria-label','Profile recovery key');key.type='password';key.placeholder='Recovery key';key.maxLength=64;
    const detail=label('div','Create an optional profile to collect match history and use one identity on multiple devices. Save the recovery key privately.');
    async function load(secret,create=false){
      try{
        const result=await api('profile',{create,name:name.value},secret);
        if(result.token||secret)write('profile-key',result.token??secret);
        detail.replaceChildren(label('p',result.name+' · '+result.stats.games+' games · '+result.stats.wins+' wins · '+result.stats.losses+' losses · Best '+result.stats.best),
          ...result.history.map(row=>label('p',row.mode+' · '+row.outcome+' · '+row.score+' pts')));
      }catch(error){detail.textContent=error.message;}
    }
    target.append(name,makeButton('Create profile',()=>load('',true)),key,makeButton('Restore profile',()=>load(key.value.trim())),
      makeButton('Copy recovery key',async()=>{if(token())try{await navigator.clipboard.writeText(token());detail.prepend(label('p','Recovery key copied. Keep it private.'));}catch{detail.prepend(label('p','Clipboard unavailable.'));}}),
      makeButton('Sign out',()=>{write('profile-key','');detail.textContent='Signed out on this device.';}),detail);
    if(token())load(token());
  }
  addEventListener('pagehide',()=>stopVideo(false));
  return {lobby,rankings,profile,disconnect,
    action(value,source){
      if(!session?.start||session.end)return;
      const player=session.players.find(p=>p.id===session.self);
      if(player?.input!==source||pending.length>=20)return;
      pending.push({action:value,seq:++assigned});
      if(!inFlight)sync();
    }};
}
