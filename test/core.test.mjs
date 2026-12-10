import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game,hash,shapes} from '../src/engine.mjs';
import {Gestures,measure} from '../src/gestures.mjs';
import {read,write} from '../src/storage.mjs';
import {Camera} from '../src/camera.mjs';

test('same seed generates the same pieces; a bag contains all seven kinds',()=>{
  const run=()=>{const g=new Game({seed:hash('day')});return [g.piece.id,...g.queue.slice(0,6)];};
  assert.deepEqual(run(),run());
  assert.equal(new Set(run()).size,7);
});
test('movement stops at a wall and rotations stay in bounds',()=>{
  const game=new Game({seed:4});
  game.piece={cells:shapes[2],id:2,x:4,y:4};
  for(let i=0;i<15;i++)game.action('left');
  assert.equal(game.piece.x,0);
  assert.equal(game.action('cw'),'rotate');
  assert.ok(game.fits(game.piece));
  assert.equal(game.action('ccw'),'rotate');
  assert.equal(game.piece.x,0);
});
test('hold is allowed once per piece and hard drop locks',()=>{
  const game=new Game({seed:5});
  const id=game.piece.id;
  assert.equal(game.action('hold'),'hold');
  assert.equal(game.held,id);
  assert.equal(game.action('hold'),'');
  assert.equal(game.action('drop'),'lock');
  assert.equal(game.placed,1);
  assert.equal(game.board.flat().filter(Boolean).length,4);
  assert.equal(game.action('hold'),'hold');
});
test('line clearing, combo, score, goal and loss',()=>{
  const game=new Game({width:6,height:10,mode:'sprint',seed:5});
  game.lines=18;
  for(let i=0;i<2;i++){
    game.board[9]=[0,0,0,0,8,8];
    game.piece={cells:shapes[0],id:0,x:0,y:8};
    assert.equal(game.lock(),'clear');
    assert.equal(game.combo,i);
  }
  assert.equal(game.lines,20);assert.equal(game.state,'won');
  assert.ok(game.score>=255);
  const next=new Game({seed:8});
  next.board[0].fill(8);
  next.spawn();
  assert.equal(next.state,'lost');
});
test('gravity advances classic while practice waits',()=>{
  const a=new Game({mode:'classic',seed:8}),b=new Game({mode:'practice',seed:8});
  for(let i=0;i<60;i++){a.tick(1000/60);b.tick(1000/60);}
  assert.equal(a.piece.y,0);assert.equal(b.piece.y,-1);
});
const neutral={x:.5,y:.4,width:.24,hip:null,full:false,left:-.8,right:-.8};
function calibrated(){
  const g=new Gestures();
  for(let i=0;i<11;i++)assert.equal(g.calibrate(neutral),false);
  assert.equal(g.calibrate(neutral),true);
  return g;
}
test('low-confidence shoulders rejected, upper body supported',()=>{
  const p=[];
  p[11]={x:.6,y:.4,visibility:.9}; p[12]={x:.4,y:.4,visibility:.2};
  assert.equal(measure(p),null);
  p[12].visibility=.9;
  assert.equal(measure(p).full,false);
});
test('two raised hands resolve to hard drop once, without rotation',()=>{
  const g=calibrated(), up={...neutral,left:1,right:1};
  const output=Array.from({length:40},(_,i)=>g.update(up,i*50)).filter(Boolean);
  assert.deepEqual(output,['drop']);
});
test('held lean repeats; tracking loss requires neutral before rearming',()=>{
  const g=calibrated(), lean={...neutral,x:.65};
  const output=Array.from({length:12},(_,i)=>g.update(lean,i*60)).filter(Boolean);
  assert.ok(output.length>1);assert.ok(output.every(x=>x==='left'));
  g.update(null,1500);
  for(let i=0;i<8;i++)assert.equal(g.update(lean,1600+i*50),'');
  for(let i=0;i<10;i++)g.update(neutral,2100+i*50);
  assert.equal(g.neutral,true);
});
test('camera denied reports the error and cleans up',async()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const error=Object.assign(new Error('Denied'),{name:'NotAllowedError'});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{throw error;}}}});
  globalThis.cancelAnimationFrame=()=>{};
  const video={srcObject:null};
  let failure;
  try{
    const camera=new Camera(video,()=>assert.fail('unexpected frame'),e=>{failure=e;});
    await camera.start();assert.equal(failure,error);assert.equal(camera.closed,true);
  }finally{
    Object.defineProperty(globalThis,'navigator',original);delete globalThis.cancelAnimationFrame;
  }
});
test('settings round trip and handle inaccessible storage',()=>{
  const storage={setItem(k,v){this[k]=v;},getItem(k){return this[k];}};
  write('settings',{sensitivity:1.3},storage);
  assert.deepEqual(read('settings',{},storage),{sensitivity:1.3});
  assert.equal(read('settings','fallback',{getItem(){throw Error();}}),'fallback');
});

test('posture baseline tolerates intermittent confidence and a wider image scale',()=>{
  const g=new Gestures();
  for(let i=0;i<11;i++){
    assert.equal(g.calibrate({...neutral,x:.5+(i%3-1)*.005},1.7),false);
    assert.equal(g.calibrate(null,1.7),false);
  }
  assert.equal(g.calibrate(neutral,1.7),true);
  assert.ok(g.base.noise>0);
  for(let i=0;i<15;i++){
    const j=(i%3-1)*.02;
    assert.equal(g.update({...neutral,x:.5+j,width:.35},i*55,1.7),'');
  }
});
test('after a video stall a held arm cannot trigger until neutral returns',()=>{
  const g=calibrated();
  g.update(neutral,0);
  const raised={...neutral,right:1.1};
  for(let i=0;i<10;i++)assert.equal(g.update(raised,1000+i*60),'');
  for(let i=0;i<10;i++)g.update(neutral,1600+i*60);
  const actions=Array.from({length:15},(_,i)=>g.update(raised,2200+i*60)).filter(Boolean);
  assert.deepEqual(actions,['cw']);
});

test('chill, workout, survival, and daily expose distinct progression rules',()=>{
  const chill=new Game({mode:'chill',seed:9});
  for(let i=0;i<60;i++)chill.tick(1000/60);
  assert.equal(chill.piece.y,-1);
  const workout=new Game({mode:'workout',width:6,height:10,seed:9});
  for(let i=0;i<8;i++)workout.action(i%2?'left':'right',true);
  workout.board[9]=[0,0,0,0,8,8];
  workout.piece={cells:shapes[0],id:0,x:0,y:8};
  workout.lock();
  assert.equal(workout.activity,0);assert.equal(workout.totalMotion,8);assert.equal(workout.score,350);
  const survival=new Game({mode:'survival',seed:9});
  survival.placed=4;
  survival.action('drop');
  assert.equal(survival.board.at(-1).filter(cell=>cell===8).length,9);
  const daily=new Game({mode:'daily',width:6,height:10,seed:hash('2026-12-11')});
  daily.lines=11;
  daily.board[9]=[0,0,0,0,8,8];
  daily.piece={cells:shapes[0],id:0,x:0,y:8};
  daily.lock();
  assert.equal(daily.state,'won');
});

test('standing squat and jump use detected shoulders and hips with full-body tracking enabled',()=>{
  function actions(upper,y,hip){
    const tracker=new Gestures({upper});
    const standing={...neutral,full:true,hip:.58};
    for(let i=0;i<12;i++)tracker.calibrate(standing);
    return Array.from({length:15},(_,i)=>tracker.update({...standing,y,hip},50*i)).filter(Boolean);
  }
  assert.ok(actions(false,.56,.73).every(x=>x==='down'));
  assert.ok(actions(false,.56,.73).length>0);
  assert.deepEqual(actions(false,.26,.46),['drop']);
  assert.deepEqual(actions(true,.56,.73),[]);
  assert.deepEqual(actions(true,.26,.46),[]);
});
