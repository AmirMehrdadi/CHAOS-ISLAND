import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, leg, movePlayer, STEP } from './game.ts';
import { ROUND, sweepOffset } from '../src/round.js';
import { standings } from '../src/presentation.js';

function setup(){
  const g=new Game(()=>.35);
  const a=g.add('host','AMIR'), b=g.add('guest','AMIR');
  g.phase='playing';
  a.x=a.z=0;
  b.x=0;b.z=4;
  return {g,a,b};
}

test('R15 stable identities distinguish duplicates for both clients',()=>{
  const {a,b}=setup();
  assert.notEqual(a.name,b.name);
  const rows=standings([a,b],5);
  for(const p of [a,b])assert.deepEqual(rows.filter(row=>row.id===p.id).map(r=>r.name),[p.name]);
});

test('R15 signed normal launch, recovery, contact immunity, jump and ground loss',()=>{
  for(const at of [24,60,ROUND.continuous]){
    for(const dir of [-1,1]){
      const {g,a,b}=setup();
      g.elapsed=at;g.nextEvent=200;
      g.sweep=0;
      a.x=dir;
      b.input.jump=true;b.z=0;
      const world={...g,at,rotating:true};
      a.z=b.z=sweepOffset(at);
      const old=a.z;
      movePlayer(a,world,0,0);movePlayer(b,world,0,0);
      assert.equal(a.barSeq,1);
      assert.ok(a.y>0&&!a.grounded);
      assert.equal(b.barSeq??0,0);
      assert.equal(b.jumpSeq,1);
      for(let i=0;i<15;i++){
        world.at+=STEP;
        movePlayer(a,world,0,0);
      }
      const d=(a.z-old)*dir;
      assert.ok(d>=2&&d<4,at+' displacement '+d);
      assert.equal(a.barSeq,1);
      assert.ok(a.grounded);
      a.z=old;world.at=at+.85;movePlayer(a,world,0,0);
      assert.equal(a.barSeq,1);
    }
  }
});

test('R15 a launch through the ring is attributed, not scored',()=>{
  const {g,a,b}=setup();
  g.elapsed=ROUND.continuous+1;
  g.nextEvent=200;
  a.x=a.z=0;b.x=.7;b.z=.7;
  b.input.jump=true;
  // The other survivor can see the same bar and keep jumping.
  for(let i=0;i<36&&a.alive;i++){
    if(b.grounded)g.input(b.id,{x:0,z:0,jump:true});
    g.tick();
  }
  assert.equal(a.reason,'Swept off');
  assert.equal(g.winner,b.id);
  assert.equal(g.resultReason,'last_survivor');
});

test('R15 rift spans both spawn lanes with reachable banks and one deadline',()=>{
  const {g,a,b}=setup();
  a.x=3;b.x=-3;b.z=0;
  g.elapsed=ROUND.cape-STEP;
  g.tick();
  const rift=g.tiles.filter(t=>t.status==='warning');
  assert.ok(rift.length>=8);
  assert.ok(rift.every(t=>Math.abs(t.deadline-g.elapsed-4)<1e-8));
  for(const x of [-4,0,4])assert.equal(g.tiles.find(t=>t.x===x&&t.z===0).status,'solid');
  for(const p of [a,b]){
    const target=g.tiles.find(t=>t.x===Math.sign(p.x)*4&&t.z===0);
    assert.ok(leg(g,p,target,false));
  }
});

test('R15 active strike cannot stack another launch on a swept target',()=>{
  const {g,a,b}=setup();
  g.elapsed=25;g.nextEvent=200;
  g.sweep=0;
  b.x=0;b.z=-1.4;
  b.shove.windup=1;b.shove.facing=0;
  movePlayer(a,g,0,0);
  assert.ok(a.barFlight);
  const end=a.launchZ;
  g.tick();
  assert.equal(a.shove.hit,0);
  assert.ok(Math.abs(a.launchZ-end*.83)<1e-8);
  assert.equal(a.barSeq,1);
});

test('R15 retry resets pending impacts and leaves a new countdown',()=>{
  const {g,a}=setup();
  a.barSeq=1;a.launchX=8;a.barFlight=true;
  g.phase='result';g.begin();
  assert.equal(g.countdown,2);
  assert.equal(a.barSeq,0);
  assert.equal(a.launchX,0);
  assert.equal(a.barFlight,false);
});
