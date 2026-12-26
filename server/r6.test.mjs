import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from './game.ts';
import {Motion} from '../src/motion.js';

test('QA-06 prediction crosses activation of the rotating bar',()=>{
  const game=new Game();
  game.phase='playing';game.elapsed=24;game.nextEvent=40;
  const p=game.add('a','A');p.x=p.z=0;
  game.add('b','B');
  const motion=new Motion();
  motion.receive(structuredClone(game.snapshot()),'a',0);
  motion.submit({x:0,z:0,jump:false});
  game.tick();
  assert.equal(motion.local.vy,p.vy);
  assert.equal(motion.local.x,p.x);
});
