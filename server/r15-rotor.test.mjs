import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Game, STEP, sweepActive } from './game.ts';
import { BAR, ROUND, ROTOR, nextRotorStart, rotorActive, rotorWarning, sweepAngle, sweepOffset } from '../src/round.js';
import { hazardView } from '../src/hazards.js';

test('R15.1 midgame rotor warning and activation share one clock with no phantom warning', () => {
  assert.deepEqual(ROTOR, { period: 12, duration: 5, finalDelay: 1.5, finalDuration: 2 });
  const windows = [[20, 24], [32, 36], [44, 48], [56, 60]];
  for (const [warningStart, activeStart] of windows) {
    assert.equal(rotorWarning(warningStart - 0.01), false);
    assert.equal(rotorWarning(warningStart), true);
    assert.equal(rotorActive(warningStart), false);
    assert.equal(nextRotorStart(warningStart), activeStart);
    assert.equal(rotorWarning(activeStart - 0.01), true);
    assert.equal(rotorActive(activeStart - 0.01), false);
    assert.equal(rotorWarning(activeStart), false);
    assert.equal(rotorActive(activeStart), true);
    assert.equal(rotorActive(activeStart + ROTOR.duration - 0.01), true);
    assert.equal(rotorActive(activeStart + ROTOR.duration), false);
  }
  assert.equal(rotorActive(23.999), false);
  assert.equal(rotorActive(24), true);
  assert.equal(rotorActive(28.999), true);
  assert.equal(rotorActive(29), false);
  for (const t of [29, 30, 31, 31.99]) {
    assert.equal(rotorActive(t), false);
    assert.equal(rotorWarning(t), false);
    assert.equal(nextRotorStart(t), 36);
  }
  for (const t of [65, 66, 70, 71.99]) {
    assert.equal(rotorActive(t), false);
    assert.equal(rotorWarning(t), false);
    assert.equal(nextRotorStart(t), Number.POSITIVE_INFINITY);
  }
  assert.equal(sweepActive(25, { kind: 'wave', start: 24, direction: 1, targets: [] }, 27), true);
  assert.equal(sweepActive(30, { kind: 'wave', start: 24, direction: 1, targets: [] }, 27), false);
  assert.equal(rotorActive(ROUND.island - 0.01), false);
  assert.equal(rotorWarning(ROUND.island), false);
  assert.equal(rotorActive(ROUND.island), false);
  assert.equal(rotorActive(73.49), false);
  assert.equal(rotorActive(73.5), true);
  assert.equal(rotorActive(75.49), true);
  assert.equal(rotorActive(75.5), false);
  assert.equal(rotorActive(ROUND.continuous - 0.01), false);
  assert.equal(rotorActive(ROUND.continuous), true);
});

test('R15.1 terrain hazard and event timing cannot suppress an active rotor window', () => {
  const game = new Game(() => 0.5);
  game.phase = 'playing';
  game.elapsed = 25;
  game.nextEvent = 26.5;
  game.hazard = { kind: 'wave', start: 23, direction: 1, targets: [] };
  assert.equal(game.rotating, true);
  assert.equal(game.snapshot().rotating, true);
  assert.equal(game.rotating, rotorActive(game.elapsed));
  assert.equal(sweepActive(25, game.hazard, game.nextEvent), rotorActive(25));
  game.elapsed = 30;
  assert.equal(game.rotating, false);
  assert.equal(game.snapshot().rotating, false);
});

test('R15.1 early hit at the first active window launches, evades by jumping and keeps guard', () => {
  const angle = sweepAngle(ROUND.pressure);
  const onBar = { x: Math.cos(angle), z: Math.sin(angle) };
  // A grounded rider on the bar line at activation proves the jump position
  // is actually in the sweep path.
  const control = new Game(() => 0.35);
  control.phase = 'playing';
  control.elapsed = ROUND.pressure - STEP;
  control.nextEvent = 200;
  control.collapseClock = 100;
  const c = control.add('c', 'C');
  control.add('d', 'D');
  c.x = onBar.x; c.z = onBar.z;
  control.tick();
  assert.equal(c.barSeq, 1);
  assert.equal(c.barSource, 'rotor');

  const g = new Game(() => 0.35);
  g.phase = 'playing';
  g.elapsed = ROUND.pressure - STEP;
  g.nextEvent = 200;
  g.collapseClock = 100;
  const a = g.add('a', 'A');
  const b = g.add('b', 'B');
  a.x = a.z = 0;
  // b is on the bar line and jumps on the activation tick; a stands at the
  // pivot. The jump clears the grounded sweep contact.
  b.x = onBar.x; b.z = onBar.z;
  g.input('b', { x: 0, z: 0, jump: true });
  g.tick();
  assert.equal(g.elapsed, ROUND.pressure);
  assert.equal(g.rotating, true);
  assert.equal(a.barSeq, 1);
  assert.equal(a.barSource, 'rotor');
  assert.equal(a.barFlight, true);
  assert.equal(a.barTime, ROUND.pressure);
  assert.equal(a.protectedUntil, ROUND.pressure + BAR.guard);
  assert.ok(a.vy > 4 && a.y > 0);
  assert.equal(b.barSeq ?? 0, 0);
  assert.equal(b.jumpSeq, 1);
  assert.equal(b.alive, true);
  for (let i = 0; i < 10; i++) g.tick();
  assert.equal(a.barSeq, 1, 'the guard prevents a stacked launch');
});

test('R15.1 launched arc is steerable and retains an elimination cause', () => {
  function launch(){
    const g=new Game(()=>0.35);
    g.phase='playing';g.elapsed=ROUND.pressure-STEP;g.nextEvent=200;g.collapseClock=100;
    const a=g.add('a','A');
    const b=g.add('b','B');
    a.x=a.z=0;
    b.x=0;b.z=2;
    g.tick();
    assert.equal(a.barSeq,1);
    return {g,a,b};
  }
  const right=launch(), left=launch();
  right.g.input('a',{x:1,z:0,jump:false});
  left.g.input('a',{x:-1,z:0,jump:false});
  for(let i=0;i<10;i++){right.g.tick();left.g.tick();}
  const separation=Math.hypot(right.a.x-left.a.x,right.a.z-left.a.z);
  assert.ok(separation>2.5,`opposite steering separates landing points by ${separation}`);
  // A swept fall over a gap is attributed to the bar, not to a generic gap.
  const fall=launch();
  fall.g.tiles=fall.g.tiles.filter(t=>t.id==='0,0'||t.id==='0,1');
  fall.g.input('a',{x:0,z:0,jump:false});
  for(let i=0;i<200&&fall.a.alive;i++)fall.g.tick();
  assert.equal(fall.a.alive,false);
  assert.equal(fall.a.reason,'Swept off');
  assert.equal(fall.g.winner,'b');
  assert.equal(fall.g.resultReason,'last_survivor');
});

test('R15.1 hazard renderer warns only for the scheduled window and marks active windows', () => {
  const draw=hazardView(new THREE.Scene());
  const state=elapsed=>({phase:'playing',elapsed,zone:11,hazard:null,tiles:[],rotating:rotorActive(elapsed),sweep:sweepAngle(elapsed),bridge:0});
  assert.equal(draw(state(19.99),new Map()),'SURVIVE THE COLLAPSE');
  assert.equal(draw(state(20),new Map()),'BAR STARTS IN 4');
  assert.equal(draw(state(23.2),new Map()),'BAR STARTS IN 1');
  assert.equal(draw(state(24),new Map()),'JUMP THE RED BAR');
  assert.equal(draw(state(30),new Map()),'SURVIVE THE COLLAPSE');
  assert.equal(draw(state(32),new Map()),'BAR STARTS IN 4');
  assert.doesNotMatch(draw(state(66),new Map()),/BAR STARTS IN/);
  assert.doesNotMatch(draw(state(71),new Map()),/BAR STARTS IN/);
  assert.ok(Math.abs(sweepOffset(24))<1e-9);
});
