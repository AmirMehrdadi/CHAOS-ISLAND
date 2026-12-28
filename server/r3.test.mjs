import { ROUND } from '../src/round.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from './game.ts';
import {Motion} from '../src/motion.js';
import {collapse,standings} from '../src/presentation.js';
import {escapePlan,leg} from './game.ts';
import {updateBots} from '../src/solo.js';

function setup(n=2){
  const game=new Game(()=>0);
  for(let i=0;i<n;i++)game.add(String(i),String(i));
  game.phase='playing';
  return game;
}
const right={x:1,z:0,jump:false};
const snap=game=>structuredClone(game.snapshot());

test('QA-06 local motion precedes server tick under 150ms one-way delay',()=>{
  const game=setup(), motion=new Motion();
  motion.receive(snap(game),'0',0);
  const packet=motion.submit(right);
  assert.equal(motion.local.x,3.3);
  assert.equal(game.players.get('0').x,3);
  for(let i=0;i<3;i++)game.tick();
  game.input('0',packet);
  assert.equal(game.players.get('0').x,3);
  game.tick();
  motion.receive(snap(game),'0',350);
  assert.equal(motion.pending.length,0);
  assert.equal(motion.local.x,3.3);
});

test('QA-06 jitter and stale snapshots preserve remote interpolation and replay',()=>{
  const game=setup(), motion=new Motion(), first=snap(game);
  motion.receive(first,'0',10);
  const one=motion.submit(right);
  motion.submit(right);
  game.input('0',one);
  game.input('1',right);
  game.tick();
  game.players.get('0').x=2;
  motion.receive(snap(game),'0',90);
  motion.receive(first,'0',96);
  assert.equal(motion.local.x,2.3);
  assert.ok(Math.abs(motion.remote('1',150).x-1.65)<1e-6);
});

test('QA-06 dropped packet retires on later acknowledgment',()=>{
  const game=setup(), motion=new Motion();
  motion.receive(snap(game),'0',0);
  motion.submit(right);
  game.input('0',motion.submit({x:0,z:0,jump:false}));
  game.tick();
  motion.receive(snap(game),'0',100);
  assert.equal(motion.local.x,3);
  assert.equal(motion.pending.length,0);
});

test('QA-06 reconnect rebuilds sequence from authority and discards stale motion',()=>{
  const game=setup();
  game.input('0',{...right,seq:42});
  game.tick();
  const fresh=new Motion();
  fresh.receive(snap(game),'0',1200);
  assert.equal(fresh.submit(right).seq,43);
  assert.equal(fresh.remote('1',1200).x,game.players.get('1').x);
});

for(const edge of ['tile','hole','ring','bridge']){
  for(const delay of [1,2,3])test(`QA-07 ${edge} recovery after ${delay*50}ms`,()=>{
    const game=setup(), p=game.players.get('0'), b=game.players.get('1');
    b.x=-4;b.z=0;
    p.x=3;p.z=0;
    if(edge==='tile')game.tiles=game.tiles.filter(t=>t.x<=2);
    if(edge==='hole')game.tiles.find(t=>t.id==='2,0').status='gone';
    if(edge==='ring'){p.x=11;game.tiles.push({x:11,z:0,status:'solid',id:'rim',deadline:0})}
    if(edge==='bridge'){game.tiles=game.tiles.filter(t=>t.x<=-4);p.x=0;p.z=.65}
    const axis=edge==='bridge'?'z':'x';
    game.input('0',{...right,x:0,[axis]:1});
    game.tick();
    assert.equal(p.grounded,false);
    for(let i=1;i<=21;i++){
      const steer={x:0,z:0,[axis]:i<=4?-1:0,jump:i===delay};
      if(edge==='bridge')steer.x=Math.max(-1,Math.min(1,(game.bridge-p.x)/.3));
      game.input('0',steer);
      game.tick();
    }
    assert.equal(p.jumpSeq,delay===3?0:1);
    assert.equal(p.grounded,delay!==3);
    assert.equal(p.alive,delay!==3);
  });
}

for(let n=2;n<=6;n++)test(`QA-08 ${n} players grounded and airborne`,()=>{
  const game=setup(n);
  const players=[...game.players.values()];
  for(const p of players){p.x=0;p.z=0}
  const last=players.at(-1);
  game.input(last.id,{...right,x:0,jump:true});
  game.tick();
  assert.equal(last.bumpSeq,0);
  assert.equal(last.x,0);
  assert.equal(players.filter(p=>p.bumpSeq).length,2*Math.floor((n-1)/2));
  for(const p of players)assert.ok(Math.hypot(p.x,p.z)<=.5);
});

test('QA-08 edge shove immediately clears ground support',()=>{
  const game=setup(), [a,b]=game.players.values();
  a.x=10.5;b.x=10.99;a.z=b.z=0;
  game.tick();
  assert.ok(b.x>game.zone&&!b.grounded);
});

test('QA-09 shared deadline orders shake, tilt, sink and disappearance',()=>{
  const pose=t=>collapse(t<4?'warning':'gone',4,t);
  assert.equal(pose(1).shake,0);
  assert.ok(pose(2.5).shake);
  assert.ok(pose(3.9).tilt>0);
  assert.equal(pose(3.9).depth,0);
  assert.ok(pose(4.2).depth>0&&pose(4.2).visible);
  assert.equal(pose(4.5).visible,false);
});

test('QA-10 exact bridge, tile and ring edges',()=>{
  const game=setup();
  game.tiles=[];
  assert.ok(game.hasSupport(1.45,.65));
  assert.ok(!game.hasSupport(1.45001,.65));
  game.resetTiles();game.zone=2.2;
  assert.ok(game.hasSupport(2.2,0));
  assert.ok(!game.hasSupport(2.20001,0));
  game.tiles=game.tiles.filter(t=>t.id==='0,0');
  game.finalIslandCollapseStarted=true;
  assert.ok(game.hasSupport(1,1));
  assert.ok(!game.hasSupport(1.0001,1));
});

test('QA-11 rejects expired, descending and stranded routes and stops bots',()=>{
  const game=setup(), p=game.players.get('0');
  const tile=game.tiles.find(t=>t.id==='0,0');
  tile.deadline=.5;
  assert.equal(leg(game,p,tile,true),null);
  tile.deadline=0;
  p.y=-1;p.grounded=false;p.coyoteTime=0;
  assert.equal(escapePlan(game,p,[tile]),null);
  game.input('0',right);
  updateBots(game,['0'],'Hard');
  assert.equal(p.input.x,0);
  p.y=0;p.grounded=true;
  game.tiles=game.tiles.filter(t=>t.id==='1,0');
  assert.equal(escapePlan(game,p,game.tiles),null);
});

test('QA-12 100 seeds vary schedules with four seconds before first impact',()=>{
  const orders=new Set();
  for(let seed=1;seed<=100;seed++){
    let value=seed;
    const game=new Game(()=>{value=value*16807%2147483647;return value/2147483647});
    const events=[];
    for(let i=0;i<8;i++){
      game.elapsed=game.nextEvent;
      game.hazards();
      assert.ok(game.hazard.start>=16);
      assert.ok(Math.abs((game.hazard.start-game.elapsed)-4)<1e-9);
      assert.notEqual(game.hazard.kind,events.at(-1));
      events.push(game.hazard.kind);
      game.hazard=null;
    }
    orders.add(events.join());
  }
  assert.ok(orders.size>1);
});

test('QA-13 ties share placement and individual survival times',()=>{
  const game=setup(3);
  for(const id of ['0','1'])game.players.get(id).x=20;
  while(game.phase==='playing')game.tick();
  const rows=standings([...game.players.values()],game.elapsed);
  assert.deepEqual(rows.map(row=>row.rank),[1,2,2]);
  assert.equal(rows[1].reason,'Outside ring');
  assert.equal(rows[1].time,rows[2].time);
});

test('QA-11 same-step physics takes precedence over exhaustion only for actual falls',()=>{
  for(const remaining of [0,1,2]){
    const game=setup();
    game.elapsed=ROUND.centerGone;
    game.finalIslandCollapseStarted=true;
    game.finalIslandIndex=5;
    game.warn(game.tiles.find(t=>t.id==='0,0'),0,true);
    for(const [index,p] of [...game.players.values()].entries()){
      p.x=p.z=0;
      if(index>=remaining){p.y=-4;p.grounded=false}
    }
    game.tick();
    assert.equal(game.resultReason,['simultaneous_draw','last_survivor','arena_exhaustion_draw'][remaining]);
    assert.equal(game.winner,remaining===1?'0':'');
  }
});

test('QA-11 future ring, center schedule, sweep and gust affect routes',()=>{
  const game=setup(), p=game.players.get('0');
  const center=game.tiles.find(t=>t.id==='0,0');
  const outer=game.tiles.find(t=>t.id==='2,0');
  game.elapsed=ROUND.sudden+.3;
  assert.ok(game.zone>4);
  assert.equal(leg(game,p,outer,true),null);
  game.elapsed=ROUND.centerGone-.7;
  assert.equal(leg(game,p,center,true),null);
  game.elapsed=26;game.nextEvent=40;
  p.x=p.z=0;
  assert.equal(leg(game,p,center,false),null);
  assert.ok(leg(game,p,center,true));
  game.hazard={kind:'wind',start:26,direction:1,targets:[]};
  const route=leg(game,p,center,true);
  assert.ok(route.input.x<0);
  assert.ok(route.time<26.8);
});

test('QA-12 four-second opening warnings allow actual escape from each targeted tile inside the ring',()=>{
  for(let seed=1;seed<=100;seed++){
    let value=seed;
    const game=new Game(()=>{value=value*48271%2147483647;return value/2147483647});
    game.elapsed=12;
    game.hazards();
    for(const tile of game.tiles.filter(t=>t.status==='warning')){
      const start={x:tile.x,z:tile.z,y:0,vy:0,grounded:true};
      const route=escapePlan(game,start,game.tiles,true);
      assert.ok(route,`seed ${seed}, tile ${tile.id}`);
      assert.ok(leg(game,start,route.tile,true).time<tile.deadline);
    }
  }
});

test('QA-06 first 16ms render moves without sending input or advancing authority',()=>{
  const game=setup(), motion=new Motion();
  motion.receive(snap(game),'0',0);
  assert.ok(Math.abs(motion.preview(right,16/50).x-3.096)<1e-6);
  assert.equal(motion.pending.length,0);
  assert.equal(motion.local.x,3);
  assert.equal(game.elapsed,0);
});

for(let n=2;n<=6;n++)test(`QA-08 all ${n} grounded players in persistent contact`,()=>{
  const game=setup(n);
  const players=[...game.players.values()];
  for(const p of players)p.x=p.z=0;
  game.tick();
  assert.equal(players.filter(p=>p.bumpSeq).length,2*Math.floor(n/2));
  assert.ok(Math.abs(players.reduce((total,p)=>total+p.x,0))<1e-6);
  for(const p of players)p.x=p.z=0;
  game.tick();
  assert.ok(players.every(p=>p.bumpSeq<=1));
});

test('QA-11 execute planned jump against authoritative wind over a gap',()=>{
  const game=setup(), p=game.players.get('0');
  game.elapsed=60;game.nextEvent=80;
  const other=game.players.get('1');
  other.x=-2;
  game.hazard={kind:'wind',direction:1,start:60,targets:[]};
  const center=game.tiles.find(tile=>tile.id==='0,0');
  for(const tile of game.tiles)if(tile.id!=='0,0'&&tile.x>0)tile.status='gone';
  for(let i=0;i<16;i++){
    const plan=escapePlan(game,p,[center],i===0);
    assert.ok(plan);
    game.input('0',plan.input);
    game.tick();
    assert.ok(other.alive);
    assert.equal(game.phase,'playing');
  }
  assert.ok(p.grounded&&p.alive&&Math.hypot(p.x,p.z)<.32);
});
