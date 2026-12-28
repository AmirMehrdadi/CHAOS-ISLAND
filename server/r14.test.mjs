import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, STEP, getSafeZoneRadius, leg } from './game.ts';
import { ROUND, arenaAspect, cameraFit, sweepOffset } from '../src/round.js';

function setup(){
  const game=new Game(()=>.35);
  const a=game.add('a','Azure'),b=game.add('b','Berry');
  game.phase='playing';
  return {game,a,b};
}

test('QA-16 projection contains the full support circle in every orientation',()=>{
  for(const [w,h] of [[1280,694],[800,475],[390,736],[844,282]]){
    const aspect=arenaAspect(w,h);
    for(const radius of [11,5,2.2]){
      const {y,z}=cameraFit(radius,aspect,48);
      const distance=Math.hypot(y,z);
      for(let i=0;i<360;i++){
        const a=i*Math.PI/180;
        const x=radius*Math.sin(a),forward=radius*Math.cos(a);
        const half=(distance-forward*z/distance)*Math.tan(48*Math.PI/360);
        assert.ok(Math.abs(x)<half*aspect&&Math.abs(forward*y/distance)<half);
      }
    }
  }
});

test('QA-09/12 cape has a shared deadline and a four-second route window',()=>{
  const {game}=setup();
  game.elapsed=ROUND.cape-STEP;
  game.tick();
  const batch=game.tiles.filter(t=>t.status==='warning'&&t.x===6);
  assert.equal(batch.length,3);
  assert.ok(batch.every(t=>t.deadline===ROUND.cape+ROUND.warning));
  assert.equal(game.tiles.find(t=>t.id==='0,0').status,'solid');
  game.tick(ROUND.warning);
  assert.ok(batch.every(t=>t.status==='gone'));
});

test('QA-11 planner and contact use the same drifting bar and return to the final axis',()=>{
  const {game,a}=setup();
  game.elapsed=40;
  game.nextEvent=50;
  game.zone=getSafeZoneRadius(game.elapsed);
  const time=game.elapsed+STEP;
  const angle=time*(.65+time/450);
  a.x=-Math.sin(angle)*sweepOffset(time);
  a.z=Math.cos(angle)*sweepOffset(time);
  const start={x:a.x,z:a.z};
  assert.ok(Math.hypot(a.x,a.z)>1);
  game.tick();
  assert.ok(a.barFlight&&a.vy>4);
  const displaced=Math.hypot(a.x-start.x+a.launchX*STEP,a.z-start.z+a.launchZ*STEP);
  assert.ok(displaced>.5);
  assert.equal(sweepOffset(ROUND.island),0);
  assert.equal(sweepOffset(ROUND.pressure),0);
  const center=game.tiles.find(t=>t.id==='0,0');
  center.deadline=time+STEP;
  assert.equal(leg(game,a,center,false),null);
});

test('QA-08/13 authoritative shove distinguishes guard, a jump dodge and a real hit',()=>{
  for(const mode of ['guard','jump','hit']){
    const {game,a,b}=setup();
    a.x=b.x=0;a.z=-.75;b.z=.75;a.angle=0;
    if(mode==='guard')b.shove.guard=.8;
    game.input(a.id,{x:0,z:0,jump:false,shove:true,hits:400});
    for(let i=0;i<7;i++)game.tick();
    if(mode==='jump')game.input(b.id,{x:0,z:0,jump:true});
    game.tick();
    assert.equal(a.shove.attempts,1);
    assert.equal(a.shove.hits,Number(mode==='hit'));
    assert.equal(b.shove.dodges,Number(mode==='jump'));
    assert.equal(b.shove.hit,Number(mode==='hit'));
    assert.equal(game.winner,'');
  }
});

test('QA-02/12 timing boundaries stay ordered and the safe radius never expands',()=>{
  assert.equal(ROUND.centerGone,ROUND.island+4*ROUND.interval+ROUND.warning);
  assert.ok(ROUND.centerGone<ROUND.timeout);
  let radius=11;
  for(let i=0;i<=ROUND.timeout/STEP;i++){
    const next=getSafeZoneRadius(i*STEP);
    assert.ok(next<=radius+1e-8);
    radius=next;
  }
});

test('QA-10 the coves remove real support and leave every spawn connected',()=>{
  const {game}=setup();
  assert.ok(!game.hasSupport(-8,-4));
  assert.ok(!game.hasSupport(2,8));
  assert.ok(game.hasSupport(6,-4));
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    for(let distance=0;distance<=3;distance+=.2){
      assert.ok(game.hasSupport(distance*Math.cos(a),distance*Math.sin(a)));
    }
  }
});

test('QA-01/10 scene buffers cover preview, late snapshots and a fresh lobby',async()=>{
  const {createWorld}=await import('../src/world.js');
  const {Scene}=await import('three');
  const scene=new Scene();
  const island=createWorld(scene);
  const {game}=setup();
  for(const zone of [11,9,6,2.2,11]){
    game.resetTiles();
    if(zone<10)for(const t of game.tiles)if(t.z>0)t.status='gone';
    island.coastline(game.tiles,zone);
    island.update(0,new Map(),zone);
    for(const node of scene.children)if(node.isInstancedMesh){
      assert.ok(node.count<=node.instanceMatrix.count);
      assert.ok(node.instanceMatrix.array.every(Number.isFinite));
    }
  }
});
