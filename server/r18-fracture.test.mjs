import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, STEP } from './game.ts';
import { ROUND } from '../src/round.js';
import { collapse, sectionPose } from '../src/presentation.js';
import { hazardView } from '../src/hazards.js';
import * as THREE from 'three';

const clone = value => structuredClone(value);

function capeGame() {
  const game = new Game(() => 0.35);
  const a = game.add('a', 'Azure');
  const b = game.add('b', 'Berry');
  game.phase = 'playing';
  game.nextEvent = ROUND.opening;
  game.collapseClock = 999;
  a.x = 3; a.z = 0; a.grounded = true;
  b.x = -3; b.z = 0; b.grounded = true;
  game.elapsed = ROUND.cape - STEP;
  return { game, a, b };
}

test('R18 connected cape fracture shares one authoritative deadline and support release', () => {
  const { game } = capeGame();
  game.tick();
  const fracture = game.fractures.find(section => section.tiles.length > 1);
  assert.ok(fracture, 'the cape and crosscut form a multi-tile fracture section');
  assert.ok(fracture.tiles.length >= 8, 'the section is the large connected landmass');
  assert.equal(fracture.start, ROUND.cape);
  assert.equal(fracture.deadline, ROUND.cape + ROUND.warning);
  const members = game.tiles.filter(tile => fracture.tiles.includes(tile.id));
  assert.equal(members.length, fracture.tiles.length);
  for (const tile of members) {
    assert.equal(tile.status, 'warning');
    assert.equal(tile.section, fracture.id);
    assert.equal(tile.deadline, fracture.deadline);
  }
  // Every member is reachable from the first through four-neighbour edges.
  const seen = new Set([members[0].id]);
  const queue = [members[0]];
  while (queue.length) {
    const tile = queue.pop();
    for (const other of members) {
      if (seen.has(other.id)) continue;
      if (Math.abs(tile.x - other.x) + Math.abs(tile.z - other.z) === 2) {
        seen.add(other.id);
        queue.push(other);
      }
    }
  }
  assert.equal(seen.size, members.length, 'the section is one connected component');
  for (const tile of members) {
    assert.ok(Math.hypot(tile.x - fracture.x, tile.z - fracture.z) <= fracture.radius + 1e-9);
  }
  // The warning window keeps support until the shared deadline, then removes it all at once.
  assert.ok(members.every(tile => game.hasSupport(tile.x, tile.z)));
  for (let i = 0; i < 79; i++) game.tick();
  assert.ok(members.every(tile => tile.status === 'warning'));
  assert.ok(members.every(tile => game.hasSupport(tile.x, tile.z)));
  game.tick();
  assert.ok(members.every(tile => tile.status === 'gone'));
  assert.equal(game.tiles.find(tile => tile.id === '1,1').status, 'gone');
  assert.equal(game.hasSupport(2, 2), false, 'authoritative support disappears with the section');
  const observed = clone(game.snapshot());
  assert.ok(observed.fractures.some(section => section.id === fracture.id && section.deadline === fracture.deadline));
});

test('R18 disconnected warnings sharing a deadline are separate sections', () => {
  const game = new Game(() => 0.5);
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  game.phase = 'playing';
  game.nextEvent = 1000;
  game.collapseClock = 999;
  a.x = 0; a.z = 0;
  b.x = 0; b.z = 0;
  game.elapsed = 32 - STEP;
  game.tick();
  const warned = game.tiles.filter(tile => tile.status === 'warning');
  assert.deepEqual(warned.map(tile => tile.id).sort(), ['0,-2', '0,2']);
  const sections = warned.map(tile => game.fractures.find(section => section.id === tile.section));
  assert.equal(new Set(sections.map(section => section.id)).size, 2);
  assert.ok(sections.every(section => section.tiles.length === 1));
  assert.ok(warned.every(tile => tile.deadline === 36));
  assert.ok(sections.every(section => section.start === 32 && section.deadline === 36));
});

test('R18 connected schedule groups all touching four-neighbour tiles', () => {
  const game = new Game(() => 0.5);
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  game.phase = 'playing';
  game.nextEvent = 1000;
  game.collapseClock = 999;
  a.x = 0; a.z = 0;
  b.x = 0; b.z = 0;
  game.elapsed = 19 - STEP;
  game.tick();
  const section = game.fractures.find(fracture => fracture.tiles.length > 1);
  assert.ok(section);
  assert.deepEqual([...section.tiles].sort(), ['-1,-1', '-1,0', '-1,1', '-1,2']);
  assert.equal(section.deadline, 23);
  assert.ok(section.tiles.every(id => game.tiles.find(tile => tile.id === id)?.section === section.id));
});

test('R18 a last-second move leaves the warning tile and survives authoritative support removal', () => {
  function scene(delay) {
    const game = new Game(() => 0.5);
    const a = game.add('a', 'A');
    const b = game.add('b', 'B');
    game.phase = 'playing';
    game.nextEvent = 1000;
    game.collapseClock = 999;
    game.elapsed = 9;
    a.x = 1.05; a.z = 0; a.grounded = true;
    b.x = 0; b.z = 4; b.grounded = true;
    const tile = game.tiles.find(candidate => candidate.id === '1,0');
    tile.status = 'warning';
    tile.deadline = game.elapsed + 0.1;
    return { game, a, b, tile };
  }
  const escape = scene();
  assert.ok(escape.game.hasSupport(2, 0));
  for (let i = 0; i < Math.round(0.1 / STEP); i++) {
    escape.game.input('a', { x: i === 0 ? -1 : 0, z: 0, jump: false });
    escape.game.tick();
  }
  assert.equal(escape.tile.status, 'gone');
  assert.equal(escape.game.hasSupport(2, 0), false);
  assert.ok(escape.a.x < 1, 'the runner crossed onto the solid neighbour');
  assert.equal(escape.a.grounded, true);
  assert.equal(escape.a.alive, true);

  const late = scene();
  for (let i = 0; i < 30 && late.a.alive; i++) late.game.tick();
  assert.equal(late.tile.status, 'gone');
  assert.equal(late.a.alive, false, 'staying on the removed tile still falls');
  assert.equal(late.b.alive, true);
});

test('R18 snapshots share fracture identity and timing for every client', () => {
  const { game } = capeGame();
  game.tick();
  const host = clone(game.snapshot());
  const guest = JSON.parse(JSON.stringify(game.snapshot()));
  assert.deepEqual(host.fractures, guest.fractures);
  assert.deepEqual(
    host.tiles.map(tile => [tile.id, tile.status, tile.deadline, tile.section]),
    guest.tiles.map(tile => [tile.id, tile.status, tile.deadline, tile.section])
  );
  const fracture = host.fractures.find(section => section.tiles.length > 1);
  assert.ok(fracture);
  const beforeA = sectionPose(fracture, fracture.start + 1);
  const beforeB = sectionPose(fracture, fracture.start + 1);
  assert.deepEqual(beforeA, beforeB);
  assert.equal(beforeA.warning, true);
  assert.equal(beforeA.gap, 0);
  assert.ok(beforeA.progress > 0 && beforeA.progress < 1);
  assert.ok(beforeA.pitch !== 0 || beforeA.roll !== 0);
  assert.ok(beforeA.rumbleX !== 0 || beforeA.rumbleY !== 0 || beforeA.rumbleZ !== 0);
  const afterA = sectionPose(fracture, fracture.deadline + 0.2);
  const afterB = sectionPose(fracture, fracture.deadline + 0.2);
  assert.deepEqual(afterA, afterB);
  assert.equal(afterA.warning, false);
  assert.ok(afterA.sink > 0 && afterA.sink < 1);
  assert.ok(afterA.gap > 0, 'connected tiles separate after authority removes support');
  assert.ok(afterA.pitch !== beforeA.pitch || afterA.roll !== beforeA.roll);
  // Single-tile legacy collapse remains unchanged for the final island and QA contracts.
  const legacy = collapse('warning', 4, 3.9);
  assert.equal(legacy.visible, true);
  assert.equal(legacy.supported, true);
  assert.ok(legacy.shake !== 0);
  assert.ok(legacy.tilt > 0);
  assert.equal(legacy.depth, 0);
  // Connected section HUD cue uses the shared tile count and deadline.
  const draw = hazardView(new THREE.Scene());
  const state = {
    phase: 'playing', elapsed: 30, zone: 11, hazard: null, rotating: false, sweep: 0, bridge: 0,
    finalIslandCollapseStarted: false, fractures: [{ id: 'fx', x: 0, z: 5, tiles: ['0,0', '0,1'], deadline: 34, start: 30, radius: 2 }],
    tiles: [{ id: '0,0', x: 0, z: 4, status: 'warning', deadline: 34 }, { id: '0,1', x: 0, z: 6, status: 'warning', deadline: 34 }]
  };
  assert.match(draw(state, new Map()), /LANDMASS FRACTURE · 2 TILES · SINK IN 4/);
});

test('R18 rematch clears fracture sections, fresh ids and restores solid support', () => {
  const { game } = capeGame();
  game.tick();
  const first = game.fractures.find(section => section.tiles.length > 1);
  assert.equal(first.id, 'f1');
  const extra = game.tiles.find(tile => tile.id === '0,2');
  game.warn(extra, ROUND.warning);
  assert.ok(game.fractures.length >= 2);
  const oldSnapshot = clone(game.snapshot());
  const oldTiles = new Map(game.tiles.map(tile => [tile.id, tile]));
  game.begin();
  assert.equal(game.phase, 'countdown');
  assert.equal(game.fractures.length, 0);
  assert.ok(game.tiles.every(tile => tile.status === 'solid' && tile.section === undefined));
  assert.ok(game.tiles.every(tile => oldTiles.get(tile.id) !== tile));
  assert.ok(oldSnapshot.fractures.some(section => section.id === first.id));
  game.countdown = 0;
  game.tick();
  assert.equal(game.phase, 'playing');
  for (const player of game.players.values()) {
    player.x = 3; player.z = 0; player.grounded = true;
  }
  game.elapsed = ROUND.cape - STEP;
  game.tick();
  const rematch = game.fractures.find(section => section.tiles.length > 1);
  assert.ok(rematch);
  assert.equal(rematch.id, 'f1', 'fracture identities restart cleanly after rematch');
  assert.equal(game.fractures.filter(section => section.id === first.id).length, 1);
  assert.ok(rematch.tiles.every(id => game.tiles.find(tile => tile.id === id)?.section === rematch.id));
});
