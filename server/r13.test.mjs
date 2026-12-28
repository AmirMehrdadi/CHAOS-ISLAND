import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game.ts';

function duel(){
  const game=new Game(()=>.5);
  const a=game.add('a','A'), b=game.add('b','B');
  game.phase='playing';
  a.x=b.x=0;
  a.z=-.8;
  b.z=.8;
  a.angle=0;
  b.angle=Math.PI;
  return {game,a,b};
}

const push={x:0,z:0,jump:false,shove:true};

test('shove has a visible commitment, a bounded impulse and a cooldown',()=>{
  const {game,a,b}=duel();
  game.input(a.id,push);
  game.tick();
  assert.equal(a.shove.windup,7);
  for(let i=0;i<6;i++)game.tick();
  assert.equal(b.z,.8);
  game.tick();
  assert.equal(b.shove.hit,1);
  game.input(a.id,push);
  for(let i=0;i<10;i++)game.tick();
  assert.equal(a.shove.windup,0);
  assert.ok(b.z>1.8&&b.z<=1.93);
  assert.equal(b.shove.hit,1);
});

test('a jump on the strike step avoids the shove',()=>{
  const {game,a,b}=duel();
  game.input(a.id,push);
  for(let i=0;i<7;i++)game.tick();
  game.input(b.id,{x:0,z:0,jump:true});
  game.tick();
  assert.ok(b.y>0);
  assert.equal(b.shove.hit,0);
  assert.equal(b.z,.8);
});

test('opposing strikes both resolve and rematch clears action state',()=>{
  const {game,a,b}=duel();
  game.input(a.id,push);
  game.input(b.id,push);
  for(let i=0;i<8;i++)game.tick();
  assert.equal(a.shove.hit,1);
  assert.equal(b.shove.hit,1);
  assert.ok(a.z<-.8&&Math.abs(a.z+b.z)<1e-8);
  game.begin();
  for(const player of [a,b]){
    assert.equal(player.shove.cooldown,0);
    assert.equal(player.shove.guard,0);
    assert.equal(player.shove.hit,0);
  }
});
