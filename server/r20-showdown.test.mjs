import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, SHOVE } from './game.ts';
import { DUEL, ROUND, ROTOR, duelSurge } from '../src/round.js';
import { finalGuidance } from '../src/guidance.js';

const wait = { x: 0, z: 0, jump: false };
const push = { x: 0, z: 0, jump: false, shove: true };

function finalDuel(elapsed = ROUND.island + 0.2) {
  const game = new Game(() => 0.5);
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  game.phase = 'playing';
  game.zone = 2.2;
  game.elapsed = elapsed;
  game.nextEvent = 999;
  game.collapseClock = 999;
  // Keep the platform intact for an isolated shove interaction test.
  game.finalIslandCollapseStarted = true;
  game.finalIslandOrder = [];
  game.finalIslandIndex = 0;
  game.finalIslandNextWarning = 999;
  for (const tile of game.tiles) {
    if (game.isFinalPlatformTile(tile)) {
      tile.status = 'solid';
      tile.deadline = 0;
    } else tile.status = 'gone';
  }
  a.x = 0; a.z = -0.8; a.y = 0; a.vy = 0; a.grounded = true; a.angle = 0;
  b.x = 0; b.z = 0.8; b.y = 0; b.vy = 0; b.grounded = true; b.angle = Math.PI;
  return { game, a, b };
}

function strike({ game, a, b }, reaction) {
  for (let tick = 1; tick <= 14; tick++) {
    game.input(a.id, tick === 1 ? push : wait);
    reaction(tick, game, b);
    game.tick();
  }
}

test('R20 final shove catches airborne jumps, spares sidesteps and bar-flight recovery', () => {
  // Midgame keeps the R17 strike-tick jump dodge.
  const midgame = finalDuel(2);
  strike(midgame, tick => {
    midgame.game.input(midgame.b.id, tick === 8 ? { x: 0, z: 0, jump: true } : wait);
  });
  assert.equal(midgame.a.shove.hits, 0);
  assert.equal(midgame.b.shove.dodges, 1);

  // In the final showdown the same jump no longer cancels the committed burst.
  const airborne = finalDuel();
  strike(airborne, tick => {
    airborne.game.input(airborne.b.id, tick === 8 ? { x: 0, z: 0, jump: true } : wait);
  });
  assert.equal(airborne.a.shove.hits, 1);
  assert.equal(airborne.b.shove.hit, 1);
  assert.ok(airborne.b.shove.guard > 0);
  assert.ok(airborne.b.shove.knock > 0);

  // A sidestep during the readable wind-up still avoids the cone.
  const sidestep = finalDuel();
  strike(sidestep, (tick, game) => {
    game.input(sidestep.b.id, tick >= 2 && tick <= 7 ? { x: -1, z: 0, jump: false } : wait);
  });
  assert.equal(sidestep.a.shove.hits, 0);
  assert.equal(sidestep.b.shove.hit, 0);

  // A rider launched by the rotor or pivot surge keeps bar-flight recovery
  // protection, so the final shove cannot chain an unavoidable death.
  const recovering = finalDuel();
  recovering.b.y = 2;
  recovering.b.grounded = false;
  recovering.b.barFlight = true;
  recovering.b.launchX = 0;
  recovering.b.launchZ = 0;
  strike(recovering, () => {});
  assert.equal(recovering.a.shove.hits, 0);
  assert.equal(recovering.b.shove.hit, 0);
  assert.equal(recovering.b.shove.knock, 0);
  assert.ok(SHOVE.knock.reduce((sum, step) => sum + step, 0) <= 1.13);
});

function guidanceState(elapsed = ROUND.island + ROTOR.finalDelay + ROTOR.finalDuration + DUEL.warning + 0.05) {
  const tiles = [
    { id: '0,0', x: 0, z: 0, status: 'solid', deadline: 0 },
    { id: '1,0', x: 2, z: 0, status: 'solid', deadline: 0 },
    { id: '-1,0', x: -2, z: 0, status: 'solid', deadline: 0 },
    { id: '0,1', x: 0, z: 2, status: 'solid', deadline: 0 },
    { id: '0,-1', x: 0, z: -2, status: 'solid', deadline: 0 }
  ];
  return {
    state: { phase: 'playing', finalIslandCollapseStarted: true, elapsed, zone: 2.2, tiles },
    tiles
  };
}

function rider(x, z, grounded = true) {
  return { alive: true, grounded, x, z };
}

test('R20 final guidance emits one context-aware priority warning from reachable terrain', () => {
  const active = guidanceState();
  assert.equal(duelSurge(active.state.elapsed).active, true);
  const center = finalGuidance(active.state, rider(0, 0));
  assert.equal(center, 'PIVOT SURGE · MOVE OFF CENTER');

  // Global surge text must not conflict with a rider already on an outer edge.
  const edge = finalGuidance(active.state, rider(1.8, 0));
  assert.equal(edge, 'RING EDGE · MOVE INWARD');
  assert.doesNotMatch(edge, /PIVOT SURGE/);

  // A warning tile underfoot outranks a distant surge/edge cue.
  const warning = guidanceState();
  warning.tiles[0].status = 'warning';
  warning.tiles[0].deadline = warning.state.elapsed + 3;
  const crack = finalGuidance(warning.state, rider(0, 0));
  assert.match(crack, /CRACK UNDER YOU · MOVE IN 3s/);
  assert.doesNotMatch(crack, /PIVOT|MOVE INWARD/);

  // With no solid outer refuge the surge is silent rather than asking for an
  // impossible move; no warning tile or edge is under the center rider.
  const noRefuge = guidanceState();
  for (const tile of noRefuge.tiles.slice(1)) tile.status = 'warning';
  assert.equal(finalGuidance(noRefuge.state, rider(0, 0)), '');

  // On the last sinking tile, do not tell the rider to move inward toward
  // terrain that no longer exists.
  const lastTile = guidanceState();
  lastTile.state.elapsed = ROUND.island + 20.5;
  for (const tile of lastTile.tiles.slice(1)) tile.status = 'gone';
  lastTile.tiles[0].status = 'warning';
  lastTile.tiles[0].deadline = lastTile.state.elapsed + 3.5;
  const sinking = finalGuidance(lastTile.state, rider(0, 0));
  assert.equal(sinking, 'LAST TILE SINKING · 4s');
  assert.doesNotMatch(sinking, /MOVE INWARD|PIVOT/);

  assert.equal(finalGuidance(active.state, { ...rider(0, 0), alive: false }), '');
});
