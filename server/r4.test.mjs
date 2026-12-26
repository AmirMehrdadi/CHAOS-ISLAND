import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game,escapePlan,leg} from './game.ts';
import {collapse} from '../src/presentation.js';

function setup(ids=[]){
  const game=new Game(()=>0);
  game.phase='playing';
  for(const id of ids)Object.assign(game.add(id,id),{x:0,z:0});
  return game;
}
test('QA-11 empty and single-fall rosters are abandoned',()=>{
  for(const ids of [[],['a']]){
    const g=setup(ids);
    if(ids.length)g.players.get('a').y=-6;
    g.tick();
    assert.equal(g.resultReason,'abandoned');
    assert.equal(g.winner,'');
  }
});
test('QA-11 rotating center, returning island pair and expiring exit rejected',()=>{
  const g=setup(['a','b']),p=g.players.get('a');
  g.elapsed=26;g.nextEvent=40;
  const center=g.tiles.find(t=>t.id==='0,0');
  assert.equal(escapePlan(g,p,[center]),null);
  g.elapsed=0;g.tiles=g.tiles.filter(t=>['1,0','2,0'].includes(t.id));
  p.x=2;
  assert.equal(escapePlan(g,p,g.tiles),null);
  g.tiles[1].deadline=.5;
  assert.equal(leg(g,p,g.tiles[1],true),null);
});
test('QA-11 jump launch follows moving deck carry',()=>{
  const g=setup(['a','b']);
  g.tiles=g.tiles.filter(t=>t.x===4&&t.z===0);
  const route=leg(g,g.players.get('a'),g.tiles[0],true);
  assert.ok(route);
  assert.ok(route.launchX>0);
});
for(let n=2;n<=6;n++)test('QA-08 order invariant crowd separation '+n,()=>{
  const ids=Array.from({length:n},(_,i)=>String(i));
  function run(order){
    const game=setup(order);
    game.tick();
    game.tick();
    return ids.map(id=>game.players.get(id)).map(p=>[p.x,p.z,p.bumpSeq]);
  }
  const positions=run(ids);
  assert.deepEqual(run([...ids].reverse()),positions);
  for(let i=0;i<n;i++)for(let j=0;j<i;j++)
    assert.ok(Math.hypot(positions[i][0]-positions[j][0],positions[i][1]-positions[j][1])>=.89);
});
test('QA-09 missing gone packet advances warning to submerged pose',()=>{
  assert.equal(collapse('warning',4,4.6).visible,false);
  assert.deepEqual(collapse('warning',4,4.2),collapse('gone',4,4.2));
});
test('QA-13 elimination cause persists through drift and result departures',()=>{
  const g=setup(['a','b']),p=g.players.get('a');
  p.x=11.2;g.tick();
  p.x=5;p.y=-5;g.tick();
  assert.equal(p.reason,'Outside ring');
  g.players.delete('a');
  assert.equal(g.snapshot().standings.length,2);
});
test('QA-12 four repeatable opening types with weakly mixed seeds',()=>{
  const kinds=new Set();
  for(let seed=1;seed<=100;seed++){
    let value=seed;
    const g=new Game(()=>{value=value*16807%2147483647;return value/2147483647});
    g.elapsed=12;g.hazards();kinds.add(g.hazard.kind);
  }
  assert.equal(kinds.size,4);
});
