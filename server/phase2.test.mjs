import { ROUND } from '../src/round.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, JUMP_HORIZONTAL_REACH } from './game.ts';
import { playerFeedback } from '../src/feedback.js';
import { updateBots } from '../src/solo.js';
import * as THREE from 'three';
import { hazardView } from '../src/hazards.js';

function playingGame(random=()=>0) {
  const game=new Game(random);
  game.add('a','A');
  game.add('b','B');
  game.phase='playing';
  return game;
}

test('QA-06: exhausting the final center tile forces same-step elimination, never a score winner',()=>{
  const game=playingGame();
  game.elapsed=ROUND.centerGone;
  game.zone=2.2;
  game.finalIslandCollapseStarted=true;
  game.finalIslandIndex=5;
  const center=game.tiles.find(tile=>tile.id==='0,0');
  center.status='warning';
  center.deadline=ROUND.centerGone;
  for(const player of game.players.values()){
    player.x=0;player.z=0;player.y=0;player.vy=0;player.grounded=true;
  }
  game.tick();
  assert.equal(center.status,'gone');
  assert.equal(game.finalIslandExhausted,true);
  assert.equal(game.phase,'result');
  assert.equal(game.winner,'');
  assert.equal(game.resultReason,'arena_exhaustion_draw');
  assert.equal(game.players.get('a').eliminatedAt,game.players.get('b').eliminatedAt);
});

test('QA-07: every outer final-island tile has a jump-reachable route to the center refuge',()=>{
  const game=playingGame();
  game.zone=2.2;
  const center=game.tiles.find(tile=>tile.id==='0,0');
  const outer=game.tiles.filter(tile=>game.isFinalPlatformTile(tile)&&tile.id!=='0,0');
  assert.equal(outer.length,4);
  for(const tile of outer){
    assert.ok(Math.hypot(tile.x-center.x,tile.z-center.z)<=JUMP_HORIZONTAL_REACH);
    assert.ok(game.reachableTilesFrom(tile.x,tile.z).some(target=>target.id===center.id),
      `center reachable from ${tile.id}`);
    const route=new Game(()=>.5);
    const player=route.add('runner','Runner');
    const watcher=route.add('watcher','Watcher');
    route.phase='playing';route.elapsed=0;route.zone=11;
    route.finalIslandCollapseStarted=false;route.finalIslandIndex=0;route.nextEvent=300;
    const oppositeId=tile.x?`${-tile.x/2},0`:`0,${-tile.z/2}`;
    for(const candidate of route.tiles)candidate.status=(candidate.id===tile.id||candidate.id==='0,0'||candidate.id===oppositeId)?'solid':'gone';
    player.x=tile.x;player.z=tile.z;player.y=0;player.vy=0;player.grounded=true;
    watcher.x=-tile.x;watcher.z=-tile.z;watcher.y=0;watcher.vy=0;watcher.grounded=true;
    const dx=-Math.sign(tile.x),dz=-Math.sign(tile.z);
    for(let step=0;step<7;step++){route.input('runner',{x:dx,z:dz,jump:step===0});route.tick();}
    for(let step=0;step<12;step++){route.input('runner',{x:0,z:0,jump:false});route.tick();}
    assert.equal(player.alive,true,`jump route from ${tile.id} survives`);
    assert.equal(player.grounded,true,`jump route from ${tile.id} lands`);
    assert.ok(Math.hypot(player.x,player.z)<.5,`jump route from ${tile.id} reaches center`);
  }
  // Even after the first refuge edge is lost, the other three routes remain.
  outer[0].status='gone';
  for(const tile of outer.slice(1)){
    assert.ok(game.reachableTilesFrom(tile.x,tile.z).some(target=>target.id===center.id));
  }
});

test('QA-07: bots choose a jump-reachable refuge when their current tile warns',()=>{
  const game=playingGame();
  game.zone=2.2;
  const bot=game.players.get('a');
  bot.x=2;bot.z=0;bot.grounded=true;
  for(const tile of game.tiles)tile.status=['1,0','0,0','-1,0'].includes(tile.id)?'solid':'gone';
  game.tiles.find(tile=>tile.id==='1,0').status='warning';
  updateBots(game,['a'],'Hard');
  assert.ok(bot.input.x<0,'bot steers toward the center refuge');
  assert.equal(bot.input.jump,true,'bot jumps from the warned edge');
});

test('QA-08: coyote-time permits a deliberate recovery jump immediately after leaving an edge',()=>{
  const game=playingGame();
  const player=game.players.get('a');
  for(const tile of game.tiles) if(tile.id!=='1,0') tile.status='gone';
  const ledge=game.tiles.find(tile=>tile.id==='1,0');
  player.x=3;player.z=0;player.grounded=true;player.y=0;
  game.input('a',{x:1,z:0,jump:false});
  game.tick();
  assert.equal(player.grounded,false);
  assert.ok(player.coyoteTime>0);
  game.input('a',{x:-1,z:0,jump:true});
  game.tick();
  assert.equal(player.jumpSeq,1);
  assert.equal(player.coyoteJump,true);
  assert.ok(player.vy>0);
  assert.ok(player.x<3.3,'air control turns the player back toward the island');
  assert.equal(ledge.status,'solid');
});

test('QA-09: movement and buffered jump respond on the next authoritative simulation step',()=>{
  const game=playingGame();
  const player=game.players.get('a');
  const before=player.x;
  game.input('a',{x:1,z:0,jump:true});
  game.tick();
  assert.ok(player.x>before);
  assert.equal(player.jumpSeq,1);
  assert.ok(player.y>0);
  assert.equal(player.input.jump,false,'jump is consumed once');
});

test('QA-10: close player contact creates a bounded shove with cooldown',()=>{
  const game=playingGame();
  const a=game.players.get('a'),b=game.players.get('b');
  a.x=0;a.z=0;b.x=.5;b.z=0;
  const before=Math.hypot(a.x-b.x,a.z-b.z);
  game.tick();
  const after=Math.hypot(a.x-b.x,a.z-b.z);
  assert.ok(after>before,'contact separates overlapping players');
  assert.equal(a.bumpSeq,1);
  assert.equal(b.bumpSeq,1);
  assert.equal(a.bumpCooldown,.55);
  a.x=0;a.z=0;b.x=.5;b.z=0;
  game.tick();
  assert.equal(a.bumpSeq,1,'cooldown prevents sticky repeated bumps even if contact persists');
});

test('QA-11: seeded hazard rotation includes wave, rocks, wind and quake with telegraphed targets',()=>{
  const game=playingGame(()=>0);
  game.nextEvent=0;
  const kinds=[];
  for(let i=0;i<4;i++){
    game.elapsed=game.nextEvent-.05;
    game.tick();
    kinds.push(game.hazard.kind);
    if(game.hazard.kind!=='wind'){
      assert.ok(game.hazard.targets.length>0,`${game.hazard.kind} has marked tiles`);
      assert.ok(game.hazard.targets.every(id=>game.tiles.find(tile=>tile.id===id)?.status==='warning'));
    }
    if(game.hazard.kind==='quake') assert.ok(game.hazard.targets.length>=2,'quake warns a connected cluster');
  }
  assert.deepEqual(kinds,['wave','rocks','wind','quake']);
});

test('QA-12: local feedback distinguishes edge jumps and player contact',()=>{
  const previous={grounded:true,y:0,alive:true,jumpSeq:0,coyoteJump:false,bumpSeq:0};
  const edgeJump={grounded:false,y:.3,alive:true,jumpSeq:1,coyoteJump:true,bumpSeq:0};
  assert.deepEqual(playerFeedback(previous,edgeJump),['jump','edgeJump']);
  assert.deepEqual(playerFeedback(edgeJump,{...edgeJump,bumpSeq:1}),['bump']);
});

test('QA-13: quake has a distinct visible ring and a readable HUD cue',()=>{
  const scene=new THREE.Scene();
  const draw=hazardView(scene);
  const state={phase:'playing',elapsed:1,zone:11,hazard:{kind:'quake',start:5,direction:1,targets:['0,0','1,0']},tiles:[{id:'0,0',x:0,z:0},{id:'1,0',x:2,z:0}],rotating:false,sweep:0,bridge:0};
  const cue=draw(state,new Map());
  assert.match(cue,/GROUND QUAKE/);
  assert.match(cue,/LEAVE GOLD TILES/);
  const visibleRings=scene.children.filter(object=>object.geometry?.type==='RingGeometry'&&object.visible);
  assert.equal(visibleRings.length,3,'three expanding rings communicate the impact zone');
});

test('QA-13: hazard warnings remain visible for the full four-second response window',()=>{
  const game=playingGame(()=>0);
  game.nextEvent=0;
  game.tick();
  const hazard=game.hazard;
  assert.equal(hazard.start-game.elapsed,4);
  const marked=game.tiles.filter(tile=>hazard.targets.includes(tile.id));
  assert.ok(marked.length>0);
  assert.ok(marked.every(tile=>tile.deadline-game.elapsed===4));
  for(let i=0;i<79;i++)game.tick();
  assert.ok(marked.every(tile=>tile.status==='warning'),'warning persists before the impact deadline');
  game.tick();
  assert.ok(marked.every(tile=>tile.status==='gone'),'marked tiles collapse at the deadline');
});
