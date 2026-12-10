import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Arcade,respond} from '../backend/arcade.mjs';
import {openDatabase} from '../backend/node-db.mjs';
const make=()=>new Arcade(openDatabase());
const creation={kind:'battle',input:'keyboard'};
function match(service,at=10000){
  const host=service.dispatch('create',creation,null,at,'a');
  const friend=service.dispatch('join',{code:host.code,input:'touch'},null,at+1,'b');
  service.dispatch('room',{code:host.code,ready:true},host.token,at+2,'a');
  const started=service.dispatch('room',{code:host.code,ready:true},friend.token,at+3,'b');
  return {host,friend,started,code:host.code};
}
test('private battle starts with synced seeds, relays moves, rejects replays, and supports rematches',()=>{
  const service=make();
  const {host,friend,started,code}=match(service);
  assert.equal(started.start,13003);
  assert.throws(()=>service.dispatch('room',{code},'wrong',13004,'c'),/denied/);
  assert.throws(()=>service.dispatch('join',{code,input:'keyboard'},null,13004,'c'),/full/);
  const state=service.dispatch('room',{code},host.token,13004,'a');
  assert.deepEqual(started.game.queue,state.game.queue);
  const actions=[{seq:1,action:'drop'},{seq:2,action:'left'}];
  const moved=service.dispatch('room',{code,actions},host.token,13005,'a');
  assert.ok(moved.game.score>0);
  const duplicate=service.dispatch('room',{code,actions},host.token,13006,'a');
  assert.equal(duplicate.game.score,moved.game.score);
  const peer=service.dispatch('room',{code},friend.token,13007,'b');
  assert.equal(peer.players[0].score,moved.game.score);
  assert.equal(peer.players[0].board.flat().filter(Boolean).length,4);
  const quitter=service.dispatch('leave',{code},friend.token,13008,'b');
  assert.equal(quitter.end.winner,host.self);
  service.dispatch('room',{code,ready:true},host.token,13009,'a');
  const rematch=service.dispatch('room',{code,ready:true},friend.token,13010,'b');
  assert.equal(rematch.round,2);assert.equal(rematch.game.score,0);assert.equal(rematch.seq,0);
});
test('a disappearing player can return within grace, then forfeits',()=>{
  const service=make();
  const {host,friend,code}=match(service);
  const offline=service.dispatch('room',{code},host.token,17000,'a');
  assert.equal(offline.players[1].online,false);
  const resumed=service.dispatch('room',{code},friend.token,18000,'b');
  assert.equal(resumed.end,null);
  for(const now of [24000,30000,36000,42000,48000,54000,60000]) service.dispatch('room',{code},host.token,now,'a');
  const ended=service.dispatch('room',{code},host.token,64000,'a');
  assert.equal(ended.end.reason,'disconnect');assert.equal(ended.end.winner,host.self);
});
test('profile ranks an authoritative result and consent gates signaling',()=>{
  const service=make();
  const at=Date.now();
  const profile=service.dispatch('profile',{name:'Ada',create:true},null,at,'a');
  const host=service.dispatch('create',{...creation,social:true},profile.token,at,'a');
  const friend=service.dispatch('join',{code:host.code,input:'touch'},null,at,'b');
  const status=(token,extra={},now=at+5)=>service.dispatch('room',{code:host.code,...extra},token,now,'a');
  assert.throws(()=>status(host.token,{signal:{type:'offer',sdp:'private'}}),/Both players/);
  status(host.token,{signal:{type:'consent'}});status(friend.token,{signal:{type:'consent'}});
  status(host.token,{signal:{type:'offer',sdp:'private'}});
  assert.equal(status(friend.token).signals.at(-1).data.sdp,'private');
  status(host.token,{signal:{type:'off'}});
  assert.ok(status(friend.token).signals.every(signal=>!signal.data.sdp));
  status(host.token,{ready:true});status(friend.token,{ready:true});
  status(host.token,{actions:[{seq:1,action:'drop',score:999999}]},at+3100);
  service.dispatch('leave',{code:host.code},friend.token,at+3200,'b');
  const records=service.dispatch('rankings',{mode:'battle',input:'keyboard',period:'daily'},null,at+3300,'a');
  assert.equal(records[0].name,'Ada');assert.ok(records[0].score>0&&records[0].score<100);
  const saved=service.dispatch('profile',{},profile.token,at+3400,'a');
  assert.equal(saved.stats.wins,1);assert.equal(saved.history.length,1);
});
test('online API rejects hostile origins and invalid inputs',async()=>{
  const service=make();
  const send=(body,origin='https://game.example')=>respond(service,new Request('https://game.example/api/create',{
    method:'POST',headers:{origin},body:JSON.stringify(body)
  }));
  assert.equal((await send(creation,'https://other.example')).status,403);
  assert.equal((await send({...creation,input:'invalid'})).status,400);
  assert.equal((await send({...creation,name:'a'.repeat(20000)})).status,413);
  assert.equal((await send(creation)).status,200);
});
