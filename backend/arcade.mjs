import {Game,dayKey,hash,modes} from '../src/engine.mjs';

const maxAge=45*60_000, grace=45_000, limit=20*60_000, step=1000/60;
const roomCode=/^[A-Z0-9]{10}$/;
const keyFormat=/^[a-f0-9]{64}$/;
const actions=new Set(['left','right','down','cw','ccw','hold','drop']);
const inputs=new Set(['motion','keyboard','touch']);
const periods={daily:86400_000,weekly:7*86400_000,all:0};
const random=bytes=>Array.from(crypto.getRandomValues(new Uint8Array(bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const nameOf=value=>typeof value==='string'?value.trim().slice(0,24).replace(/[\p{Cc}\p{Cf}]/gu,'')||'Guest':'Guest';
const stateOf=player=>player.game?Object.assign(Object.create(Game.prototype),player.game):null;
const schema=[
  'CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, body TEXT NOT NULL, expiry INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, secret TEXT UNIQUE NOT NULL)',
  'CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, player TEXT NOT NULL, name TEXT NOT NULL, mode TEXT NOT NULL, input TEXT NOT NULL, score INTEGER NOT NULL, lines INTEGER NOT NULL, elapsed INTEGER NOT NULL, outcome TEXT NOT NULL, ended INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS results_ranking ON results(mode,input,ended,score)',
  'CREATE INDEX IF NOT EXISTS results_player ON results(player,ended)'
];
const cutoff=(period,now)=>{
  const date=new Date(now);
  date.setUTCHours(0,0,0,0);
  if(period==='weekly')date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
  return periods[period]?+date:0;
};
function signalOf(value){
  if(!value || typeof value!=='object') return null;
  if(value.type==='off') return {type:'off'};
  if(value.type==='consent') return {type:'consent'};
  if(['offer','answer'].includes(value.type) && typeof value.sdp==='string' && value.sdp.length<=13_000)
    return {type:value.type,sdp:value.sdp};
  if(value.type==='ice' && value.candidate && typeof value.candidate.candidate==='string' && value.candidate.candidate.length<900)
    return {type:'ice',candidate:{candidate:value.candidate.candidate,
      sdpMid:typeof value.candidate.sdpMid==='string'?value.candidate.sdpMid.slice(0,30):null,
      sdpMLineIndex:Number.isInteger(value.candidate.sdpMLineIndex)?value.candidate.sdpMLineIndex:null}};
  return null;
}

export class Arcade {
  constructor(db) {
    this.db=db;
    this.limits=new Map();
    for(const sql of schema)db.run(sql);
  }
  charge(key,now,maximum,window=60_000) {
    const existing=this.limits.get(key);
    if(!existing || existing.until<=now){
      if(this.limits.size>5000) {
        for(const [id,entry] of this.limits)if(entry.until<=now)this.limits.delete(id);
        if(this.limits.size>6500)throw fail('Server busy. Try again shortly.',429);
      }
      this.limits.set(key,{until:now+window,count:1});
    }else if(++existing.count>maximum)throw fail('Too many requests. Try again shortly.',429);
  }
  profile(secret){
    return keyFormat.test(secret??'')?this.db.get('SELECT id,name FROM profiles WHERE secret=?',secret):null;
  }
  result(room,now) {
    if(room.saved || !room.end)return;
    room.saved=true;
    for(const player of room.players){
      if(!player.game || !player.game.elapsed)continue;
      const outcome=room.kind==='trial'?(player.game.state==='won'?'clear':'end'):
        room.end.winner===player.id?'win':room.end.winner===null?'draw':'loss';
      if(room.kind==='trial' && (room.end.reason==='disconnect' || room.end.reason==='quit' || room.mode==='sprint'&&outcome!=='clear'))continue;
      this.db.run('INSERT OR IGNORE INTO results VALUES (?,?,?,?,?,?,?,?,?,?)',
        room.code+':'+room.round+':'+player.id,player.profile??player.id,player.name,
        room.kind==='trial'?room.mode:'battle',player.input,player.game.score,player.game.lines,
        Math.floor(player.game.elapsed),outcome,now);
    }
  }
  update(room,now){
    if(room.end||!room.start)return;
    const stale=room.players.filter(p=>now-p.seen>=grace);
    if(stale.length){
      room.end={reason:'disconnect',winner:room.kind==='battle'&&stale.length===1?room.players.find(p=>p!==stale[0]).id:null};
      this.result(room,now);
      return;
    }
    const until=Math.min(now,room.start+limit);
    if(until<=room.start)return;
    for(const player of room.players){
      const game=stateOf(player);
      if(!game)continue;
      const target=Math.floor((until-room.start)/step);
      while(player.ticks<target && game.state==='playing'){
        const before=game.lines;
        game.tick(step);
        this.attack(room,player,game.lines-before,game.combo);
        player.ticks++;
      }
      player.game=game;
    }
    const stopped=room.players.filter(p=>p.game.state!=='playing');
    if(stopped.length || now>=room.start+limit){
      const [first,second]=room.players;
      const winner=room.kind==='trial'?null:stopped.length===1?
        room.players.find(p=>p!==stopped[0]).id:first.game.score===second.game.score?null:
        first.game.score>second.game.score?first.id:second.id;
      room.end={reason:stopped.length?'complete':'time',winner};
      this.result(room,now);
    }
  }
  attack(room,player,count,combo){
    if(room.kind!=='battle'||count<2)return;
    const rival=room.players.find(p=>p!==player);
    const opponent=stateOf(rival);
    if(!opponent||opponent.state!=='playing')return;
    opponent.garbage(Math.min(4,count-1+Math.max(0,combo)));
    if(!opponent.fits(opponent.piece))opponent.state='lost';
    rival.game=opponent;
  }
  start(room,now) {
    room.seed=room.mode==='daily'?hash(dayKey()):crypto.getRandomValues(new Uint32Array(1))[0];
    room.start=now+3000;
    room.round++;
    room.saved=false;
    room.end=null;
    for(const player of room.players){
      player.game=new Game({mode:room.mode,seed:room.seed});
      player.ticks=0;
      player.ready=false;
      player.sequence=0;
      player.budget=12;
      player.budgetAt=now;
    }
  }
  save(room,now) {
    this.db.run('INSERT INTO rooms VALUES (?,?,?) ON CONFLICT(code) DO UPDATE SET body=excluded.body,expiry=excluded.expiry',
      room.code,JSON.stringify(room),now+maxAge);
  }
  report(room,self,now) {
    const publicPlayer=p=>({id:p.id,name:p.name,ready:p.ready,online:now-p.seen<4000,input:p.input,
      score:p.game?.score??0,combo:p.game?.combo??0,board:p.game?.board,piece:p.game?.piece,
      camera:p.share===true});
    return {code:room.code,kind:room.kind,social:room.social,mode:room.mode,self:self.id,slot:room.players.indexOf(self),
      token:self.token,round:room.round,start:room.start,now,end:room.end,seq:self.sequence,
      players:room.players.map(publicPlayer),game:self.game,signals:room.signals.filter(s=>s.from!==self.id)};
  }
  dispatch(path,body,secret,now,ip){
    if(path==='health')return {online:true};
    if(path==='rankings'){
      this.charge('read:'+ip,now,180);
      const {mode,input,period}=body;
      if(!(Object.hasOwn(modes,mode)||mode==='battle')||!inputs.has(input)||!Object.hasOwn(periods,period))throw fail('Invalid ranking filter.');
      const order=mode==='sprint'?'elapsed ASC, score DESC':'score DESC, elapsed ASC';
      return this.db.all('SELECT name,score,lines,elapsed,ended,outcome FROM (SELECT *,ROW_NUMBER() OVER (PARTITION BY player ORDER BY '+order+') AS best FROM results WHERE mode=? AND input=? AND ended>=?) WHERE best=1 ORDER BY '+order+' LIMIT 40',mode,input,cutoff(period,now));
    }
    if(path==='profile'){
      this.charge('profile:'+ip,now,20);
      const profile=this.profile(secret);
      if(profile) {
        const history=this.db.all('SELECT mode,input,score,lines,outcome,elapsed,ended FROM results WHERE player=? ORDER BY ended DESC LIMIT 30',profile.id);
        const stats=this.db.get("SELECT COUNT(*) AS games,COALESCE(SUM(outcome='win'),0) AS wins,COALESCE(SUM(outcome='loss'),0) AS losses,COALESCE(MAX(score),0) AS best FROM results WHERE player=?",profile.id);
        return {...profile,history,stats};
      }
      if(body.create===true){
        const id=random(12), token=random(32), name=nameOf(body.name);
        this.db.run('INSERT INTO profiles VALUES (?,?,?)',id,name,token);
        return {id,name,token,history:[],stats:{games:0,wins:0,losses:0,best:0}};
      }
      throw fail('Profile key not recognized.',401);
    }
    if(path==='create'){
      this.charge('create:'+ip,now,14);
      const kind=body.kind==='trial'?'trial':'battle';
      const mode=kind==='battle'?'classic':body.mode;
      if(!Object.hasOwn(modes,mode)||mode==='practice'||!inputs.has(body.input))throw fail('Select a playable mode and input.');
      const profile=this.profile(secret);
      const code=random(5).toUpperCase();
      const player={id:random(10),token:random(32),name:profile?.name??nameOf(body.name),profile:profile?.id,input:body.input,seen:now};
      const room={code,kind,mode,social:kind==='battle'&&body.social===true,players:[player],signals:[],start:0,round:0,end:null};
      if(kind==='trial')this.start(room,now);
      this.db.run('DELETE FROM rooms WHERE expiry<=?',now);
      this.save(room,now);
      return this.report(room,player,now);
    }
    if(!roomCode.test(body.code??''))throw fail('Invalid room code.');
    const row=this.db.get('SELECT body FROM rooms WHERE code=? AND expiry>?',body.code,now);
    if(!row)throw fail('Room has expired or does not exist.',404);
    const room=JSON.parse(row.body);
    this.update(room,now);
    if(path==='join'){
      this.charge('join:'+ip,now,35);
      if(room.kind!=='battle'||room.players.length>=2)throw fail('This room is full.',409);
      if(!inputs.has(body.input))throw fail('Select an input.');
      const profile=this.profile(secret);
      const player={id:random(10),token:random(32),name:profile?.name??nameOf(body.name),profile:profile?.id,input:body.input,seen:now};
      room.players.push(player);this.save(room,now);
      return this.report(room,player,now);
    }
    const self=room.players.find(p=>p.token===secret);
    if(!self)throw fail('Room access denied.',401);
    this.charge('room:'+self.id,now,900);
    self.seen=now;
    if(path==='leave'){
      self.share=false;
      room.signals=room.signals.filter(s=>s.from!==self.id);
      room.signals.push({id:random(8),from:self.id,data:{type:'off'}});
      if(room.start && !room.end){
        room.end={winner:room.players.find(p=>p!==self)?.id??null,reason:'quit'};
        this.result(room,now);
      }else if(!room.start)room.players=room.players.filter(p=>p!==self);
    }else if(path==='room'){
      if(body.ready && room.kind==='battle' && (!room.start||room.end)){
        self.ready=true;
        if(room.players.length===2 && room.players.every(p=>p.ready)) this.start(room,now);
      }
      if(body.signal){
        const signal=signalOf(body.signal);
        if(!room.social||!signal)throw fail('Invalid video signal.');
        if(signal.type==='consent')self.share=true;
        if(signal.type==='off'){
          self.share=false;
          room.signals=[];
        }
        if(!['consent','off'].includes(signal.type)&&!room.players.every(p=>p.share))throw fail('Both players must enable video.');
        room.signals.push({id:random(8),from:self.id,data:signal});
        room.signals=room.signals.slice(-45);
      }
      if(!room.end&&room.start&&now>=room.start && Array.isArray(body.actions)){
        const game=stateOf(self);
        self.budget=Math.min(12,self.budget+(now-self.budgetAt)*.012);
        self.budgetAt=now;
        for(const entry of body.actions.slice(0,12)){
          if(!entry||!Number.isSafeInteger(entry.seq)||entry.seq!==self.sequence+1||!actions.has(entry.action))break;
          self.sequence=entry.seq;
          if(self.budget<1||game.state!=='playing')continue;
          self.budget--;
          const before=game.lines;
          game.action(entry.action,self.input==='motion');
          this.attack(room,self,game.lines-before,game.combo);
        }
        self.game=game;
        this.update(room,now);
      }
    }else throw fail('Unknown operation.',404);
    this.save(room,now);
    return this.report(room,self,now);
  }
}
export async function respond(arcade,request,ip='local') {
  try{
    const url=new URL(request.url);
    if(request.method!=='POST')throw fail('Use POST.',405);
    if(request.headers.get('origin') && request.headers.get('origin')!==url.origin)throw fail('Cross-origin request denied.',403);
    const reader=request.body?.getReader();
    const chunks=[];
    let length=0;
    if(reader) {
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        length+=value.length;
        if(length>17_000){await reader.cancel();throw fail('Request is too large.',413);}
        chunks.push(value);
      }
    }
    let body;
    try{body=JSON.parse(await new Blob(chunks).text());}catch{throw fail('Invalid JSON.');}
    if(!body||typeof body!=='object'||Array.isArray(body))throw fail('Invalid request.');
    const secret=request.headers.get('authorization')?.replace(/^Bearer /,'');
    const result=arcade.dispatch(url.pathname.split('/').at(-1),body,secret,Date.now(),ip);
    return Response.json(result,{headers:{'Cache-Control':'no-store'}});
  }catch(error){
    return Response.json({error:error.status?error.message:'Online service unavailable.'},{status:error.status||500,headers:{'Cache-Control':'no-store'}});
  }
}
