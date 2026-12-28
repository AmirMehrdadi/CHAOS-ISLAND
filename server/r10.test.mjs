import { ROUND } from '../src/round.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,escapePlan,STEP} from './game.ts';

test('QA-02 final island has a predictable sweep recovery window and a reachable refuge',()=>{
  const game=new Game(()=>0);
  const a=game.add('a','A'),b=game.add('b','B');
  game.phase='playing';
  game.elapsed=ROUND.island;
  game.nextEvent=ROUND.island+2;
  a.x=2;a.z=0;b.x=-2;b.z=0;
  game.tick();
  assert.equal(game.rotating,false);
  assert.ok(escapePlan(game,a,game.tiles.filter(t=>t.id==='0,0'),true));
  game.elapsed=ROUND.island+2;
  game.tick();
  assert.equal(game.hazard,null);
  assert.equal(game.rotating,true);
});

test('QA-09 minimum round trip clock survives delayed packets and repeated deadlines',async()=>{
  const {ArenaClock}=await import('../src/presentation.js');
  const clock=new ArenaClock();
  clock.sample(0,100,1050);
  clock.sample(200,510,1300);
  assert.equal(clock.age(1950,2750),200);
  assert.equal(clock.splash('a',4,4.46),true);
  assert.equal(clock.splash('a',4,4.5),false);
  assert.equal(clock.splash('b',4,8),false);
  assert.equal(clock.splash('b',4,4.5),false);
  clock.reset();
  assert.equal(clock.splash('a',4,4.5),true);
});

test('QA-11 protect the only stepping stone and reject an unannounced deadline crossing',()=>{
  const game=new Game(()=>0);
  const a=game.add('a','A');
  a.x=8;a.z=0;
  game.tiles=game.tiles.filter(t=>['4,0','2,0','0,0'].includes(t.id));
  const stone=game.tiles.find(t=>t.id==='2,0');
  game.warn(stone,3);
  assert.equal(stone.status,'solid');
  assert.equal(escapePlan(game,a,[stone],true)?.tile.id,stone.id);
  game.nextEvent=.25;
  assert.equal(escapePlan(game,a,[stone],true),null);
});

test('QA-11 future collapsing bridge cannot support a planned walking leg',async()=>{
  const {leg}=await import('./game.ts');
  const g=new Game();
  g.elapsed=ROUND.island-.1;
  g.zone=2.21;
  g.bridge=3*Math.sin(g.elapsed*.65);
  g.tiles=g.tiles.filter(t=>t.id==='1,0');
  const a=g.add('runner','Runner');
  // The deck moves left here. Start on its trailing portion over the gap.
  // Two 0.30-unit walking steps still fall short of the shore at x=1.
  a.x=.35;a.z=0;
  assert.ok(Math.abs(a.x-g.bridge)<=1.45&&g.hasSupport(a.x,a.z));
  assert.ok(a.x+2*6*STEP<g.tiles[0].x-1);
  assert.equal(leg(g,a,g.tiles[0],false),null);
});


test('QA-02 final sweep displaces a camper while a timed jump clears it',()=>{
  const game=new Game(()=>0);
  const a=game.add('a','A'),b=game.add('b','B');
  game.elapsed=ROUND.continuous+2.5;
  game.phase='playing';
  game.nextEvent=250;
  a.x=a.z=b.x=b.z=0;
  game.input(b.id,{x:0,z:0,jump:true});
  game.tick();
  assert.ok(Math.hypot(a.x,a.z)<.01&&a.vy>5);
  for(let i=0;i<4;i++)game.tick();
  assert.ok(Math.hypot(a.x,a.z)>1.42);
  assert.equal(Math.hypot(b.x,b.z),0);
  assert.equal(b.jumpSeq,1);
});
