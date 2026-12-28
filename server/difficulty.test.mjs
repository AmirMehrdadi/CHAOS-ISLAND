import { ROUND } from '../src/round.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game} from './game.ts';
import {updateBots} from '../src/solo.js';

function setup(){
  const game=new Game(()=>.51);
  game.add('human','Player');
  for(const id of ['a','b','c']) game.add(id,id);
  game.begin();
  return game;
}

for(const level of ['Easy','Normal','Hard','INSANE']){
  test(level+' completes a fixed-step solo round with ordinary movement limits',()=>{
    const game=setup();
    const moved=new Set();
    for(let i=0;i<5000 && game.phase!=='result';i++){
      updateBots(game,['a','b','c'],level);
      for(const id of ['a','b','c']){
        const {x,z}=game.players.get(id).input;
        assert.ok(Math.hypot(x,z)<=1.00001);
        if(x||z) moved.add(id);
      }
      game.tick();
    }
    assert.equal(moved.size,3);
    assert.equal(game.phase,'result');
  });
}

test('reaction intervals and wind anticipation differ',()=>{
  const game=setup();
  game.tick(5);
  game.elapsed=1;
  game.hazard={kind:'wind',start:4,direction:1,targets:[]};
  const bot=game.players.get('a');
  bot.x=8;bot.z=0;
  updateBots(game,['a'],'Easy');
  assert.equal(bot.input.x,0);
  updateBots(game,['a'],'Hard');
  assert.ok(bot.input.x<0);
  game.elapsed=4;
  bot.x=bot.z=0;
  game.tiles=game.tiles.filter(t=>!t.x&&!t.z);
  updateBots(game,['a'],'INSANE');
  game.tick();
  assert.ok(Math.abs(bot.x)<.001);
});

test('moving deck carries a stationary rider across a hole and allows walking off',()=>{
  const game=setup();
  game.tick(5);
  const p=game.players.get('a');
  p.x=p.z=0;
  game.tiles=game.tiles.filter(t=>Math.abs(t.x)>4 || t.z!==0);
  for(let i=0;i<40;i++) game.tick();
  assert.ok(p.grounded && p.x>2 && p.x===game.bridge);
  game.input('a',{x:-1,z:0,jump:false});
  for(let i=0;i<8;i++) game.tick();
  assert.ok(!p.grounded && p.y<0);
});

test('bar contact knocks along its normal while a voluntary jump clears it',()=>{
  const game=setup();
  game.tick(5);
  game.elapsed=25;
  game.nextEvent=40;
  const hit=game.players.get('a'), jumper=game.players.get('b');
  hit.x=hit.z=jumper.x=jumper.z=0;
  game.input('b',{x:0,z:0,jump:true});
  game.tick();
  assert.ok(Math.hypot(hit.x,hit.z)<.001);
  assert.ok(hit.vy>=4.8&&hit.vy<5);
  assert.equal(Math.hypot(jumper.x,jumper.z),0);
  assert.ok(jumper.vy>6);
  for(let i=0;i<12;i++) game.tick();
  assert.ok(Math.hypot(hit.x,hit.z)>2&&Math.hypot(hit.x,hit.z)<3);
  assert.ok(hit.grounded && hit.y===0 && hit.alive);
});
