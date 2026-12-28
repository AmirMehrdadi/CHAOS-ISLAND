import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game,escapePlan} from './game.ts';
import {updateBots} from '../src/solo.js';

function opening(seed){
  let x=seed;
  const g=new Game(()=>{x=x*48271%2147483647;return x/2147483647});
  g.phase='playing';
  g.elapsed=11.95;
  const p=g.add('runner','Runner'), b=g.add('watch','Watcher');
  b.x=-2;b.z=0;
  g.tick();
  return {g,p};
}

test('QA-12 replay every opening target under authoritative physics across 100 seeds',()=>{
  const counts={};
  let routes=0;
  for(let seed=1;seed<=100;seed++){
    const {g}=opening(seed);
    assert.deepEqual(g.hazard,opening(seed).g.hazard);
    counts[g.hazard.kind]=(counts[g.hazard.kind]||0)+1;
    for(const id of g.hazard.targets){
      const {g:game,p}=opening(seed);
      const tile=game.tiles.find(t=>t.id===id);
      Object.assign(p,{x:tile.x,z:tile.z});
      const plan=escapePlan(game,p,game.tiles,true);
      assert.ok(plan,'no escape for '+seed+' '+id);
      for(const command of plan.commands){
        game.input(p.id,command);
        game.tick();
      }
      assert.ok(p.grounded&&p.alive&&game.elapsed<tile.deadline);
      assert.ok(Math.hypot(p.x-plan.tile.x,p.z-plan.tile.z)<1);
      routes++;
    }
  }
  console.log({counts,routes});
  assert.equal(Object.keys(counts).length,4);
});

for(const difficulty of ['Easy','Normal','Hard','INSANE']){
  test('QA-12 '+difficulty+' opening responses across all four kinds',()=>{
    const seen=new Set();
    for(let seed=1;seed<=100;seed++){
      const {g,p}=opening(seed);
      const kind=g.hazard.kind;
      if(seen.has(kind))continue;
      seen.add(kind);
      const tile=g.tiles.find(t=>t.status==='warning');
      if(tile)Object.assign(p,{x:tile.x,z:tile.z});
      for(let i=0;i<140;i++){
        updateBots(g,[p.id],difficulty);
        g.tick();
      }
      assert.ok(p.alive&&g.phase==='playing',kind);
    }
    assert.equal(seen.size,4);
  });
}
