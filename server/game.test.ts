import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game.js';
test('movement is normalized and invalid input ignored',()=>{const g=new Game();const p=g.add('a','A');g.add('b','B');g.begin();g.tick(5);g.input('a',{x:100,z:100,jump:false});const x=p.x,z=p.z;g.tick(.1);assert.ok(Math.hypot(p.x-x,p.z-z)<=.601);g.input('a',{x:NaN,z:0,jump:false});assert.ok(Number.isFinite(p.input.x));});
test('falling and simultaneous eliminations are authoritative',()=>{const g=new Game();const a=g.add('a','A'),b=g.add('b','B');g.begin();g.tick(5);a.x=b.x=20;for(let i=0;i<50&&g.phase==='playing';i++)g.tick();assert.equal(g.phase,'result');assert.equal(g.winner,'');});
test('warnings precede destruction and reset on rematch',()=>{const g=new Game(()=>0);g.add('a','A');g.add('b','B');g.begin();g.tick(5);g.tick(16);const t=g.tiles.find(t=>t.status==='warning');assert.ok(t);g.tick(5);assert.equal(t.status,'gone');g.begin();assert.ok(g.tiles.every(t=>t.status==='solid'));});
