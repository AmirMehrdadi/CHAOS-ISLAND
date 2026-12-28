import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game.ts';

test('events announce impacts, resolve once and clear on restart',()=>{
  const game=new Game(()=>0);
  game.add('a','A');
  game.add('b','B');
  game.begin();
  game.tick(5);
  for(const kind of ['wave','rocks','wind','quake']){
    game.elapsed=game.nextEvent;
    game.tick();
    const event=game.snapshot().hazard;
    assert.equal(event.kind,kind);
    assert.ok(event.start-game.elapsed>=3.99);
    const marked=game.tiles.filter(t=>event.targets.includes(t.id));
    if(kind!=='wind') assert.ok(marked.length);
    assert.ok(marked.every(t=>t.status==='warning'));
    const player=game.players.get('a');
    const x=player.x;
    for(let i=0;i<81;i++) game.tick();
    assert.ok(marked.every(t=>t.status==='gone'));
    if(kind==='wind') assert.ok(player.x<x);
    game.elapsed=event.start+3;
    game.tick();
    assert.equal(game.hazard,null);
  }
  game.begin();
  assert.equal(game.nextEvent,12);
  assert.ok(game.tiles.every(t=>t.status==='solid'));
});
