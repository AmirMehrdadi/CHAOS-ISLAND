import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,escapePlan} from './game.ts';

test('QA-02 final island has a predictable sweep recovery window and a reachable refuge',()=>{
  const game=new Game(()=>0);
  const a=game.add('a','A'),b=game.add('b','B');
  game.phase='playing';
  game.elapsed=180;
  game.nextEvent=182;
  a.x=2;a.z=0;b.x=-2;b.z=0;
  game.tick();
  assert.equal(game.rotating,false);
  assert.ok(escapePlan(game,a,game.tiles.filter(t=>t.id==='0,0'),true));
  game.elapsed=182;
  game.tick();
  assert.equal(game.hazard,null);
  assert.equal(game.rotating,true);
});
