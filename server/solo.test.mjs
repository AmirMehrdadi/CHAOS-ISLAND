import { ROUND } from '../src/round.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, getSafeZoneRadius, SUDDEN_DEATH_START, FINAL_ZONE_RADIUS, FINAL_PLATFORM_RADIUS } from './game.ts';
import { updateBots, createSolo } from '../src/solo.js';

test('all three bots move, jump from warnings and seek safe ground', () => {
  const game = new Game();
  game.add('human', 'Human');
  const ids = ['one', 'two', 'three'];
  ids.forEach(id => game.add(id, id));
  game.begin(); game.tick(5);
  ids.forEach((id, i) => { const bot = game.players.get(id); bot.x = 6; bot.z = i * 2 - 2; });
  game.zone = 5;
  for (const tile of game.tiles) if (tile.x === 6 && Math.abs(tile.z) <= 2) tile.status = 'warning';
  updateBots(game, ids);
  for (const id of ids) {
    const bot = game.players.get(id);
    assert.ok(bot.input.x < 0, `${id} heads toward the safe zone`);
    assert.equal(bot.input.jump, true, `${id} jumps away from warning terrain`);
  }
  game.tick();
  for (const id of ids) { const bot = game.players.get(id); assert.ok(bot.x < 6 && bot.y > 0); }
});

test('bots and human can be eliminated and winner follows the game rules', () => {
  for (const winner of ['human', 'bot']) {
    const game = new Game(); game.add('human', 'Human'); game.add('bot', 'Bot'); game.begin(); game.tick(5);
    const loser = game.players.get(winner === 'human' ? 'bot' : 'human'); loser.x = 20;
    for (let i = 0; i < 50 && game.phase === 'playing'; i++) game.tick();
    assert.equal(loser.alive, false); assert.equal(game.winner, winner);
  }
});

test('solo sessions are isolated and can be stopped', async () => {
  let first, second;
  const a = createSolo('A', snapshot => { first = snapshot; });
  const b = createSolo('B', snapshot => { second = snapshot; });
  try {
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.equal(first.players.length, 4); assert.equal(second.players.length, 4);
    assert.equal(first.players[0].name, 'A'); assert.equal(second.players[0].name, 'B');
    assert.notEqual(first.players[0], second.players[0]);
  } finally { a.close(); b.close(); }
});

test('complete solo round reaches a defined timeout or last survivor', () => {
  const game = new Game(() => 0.5);
  game.add('human', 'Human');
  const ids = ['one', 'two', 'three'];
  ids.forEach(id => game.add(id, id));
  game.begin();
  const movement = new Map(ids.map(id => [id, 0]));
  for (let i = 0; i < 5000 && game.phase !== 'result'; i++) {
    updateBots(game, ids);
    for (const id of ids) {
      const bot = game.players.get(id);
      if (bot.alive && Math.hypot(bot.input.x, bot.input.z) > 0.1) movement.set(id, movement.get(id) + 1);
    }
    game.tick();
  }
  assert.equal(game.phase, 'result');
  assert.ok(game.winner || game.elapsed >= ROUND.timeout || [...game.players.values()].every(player => !player.alive));
  for (const id of ids) assert.ok(movement.get(id) > 20, `${id} moves during the match`);
});

test('jump, landing and final elimination feedback are detected and mute suppresses tones', async () => {
  const { playerFeedback, playTone } = await import('../src/feedback.js');
  const grounded = { grounded: true, y: 0, alive: true };
  const airborne = { grounded: false, y: 1, alive: true };
  assert.deepEqual(playerFeedback(grounded, airborne), ['jump']);
  assert.deepEqual(playerFeedback(airborne, grounded), ['land']);
  assert.deepEqual(playerFeedback(airborne, { ...airborne, alive: false }), ['eliminated']);
  let tones = 0;
  playTone(true, () => tones++); assert.equal(tones, 0);
  playTone(false, () => tones++); assert.equal(tones, 1);
});


test('sudden death is telegraphed and final-island tiles collapse one at a time', () => {
  assert.equal(SUDDEN_DEATH_START, 55);
  assert.ok(getSafeZoneRadius(55) > FINAL_ZONE_RADIUS);
  assert.equal(getSafeZoneRadius(72), FINAL_ZONE_RADIUS);
  assert.equal(getSafeZoneRadius(240), FINAL_ZONE_RADIUS);

  const game = new Game(() => 0.5);
  game.add('a', 'A');
  game.add('b', 'B');
  game.elapsed = ROUND.island;
  game.zone = FINAL_ZONE_RADIUS;
  game.nextEvent = 300;
  game.players.get('a').x = 0; game.players.get('a').z = 0;
  game.players.get('b').x = 0; game.players.get('b').z = 0;
  game.phase = 'playing';
  game.tick();
  const platform = game.tiles.filter(tile => Math.hypot(tile.x, tile.z) <= FINAL_PLATFORM_RADIUS);
  assert.equal(platform.length, 5, 'the center and four cardinal tiles form the final island');
  assert.equal(game.finalIslandOrder[4], '0,0', 'the center is the final tile in the warning sequence');
  assert.equal(platform.filter(tile => tile.status === 'warning').length, 1, 'one outer tile warns at a time');
  assert.equal(platform.find(tile => tile.id === '0,0').status, 'solid', 'the center remains available while outer tiles fall');
  for (let i = 0; i < 82; i++) game.tick();
  assert.equal(platform.filter(tile => tile.status === 'gone').length, 1, 'the first warned tile collapses after its readable grace period');
  assert.equal(platform.find(tile => tile.id === '0,0').status, 'solid', 'the last refuge is still reachable after the first collapse');
  assert.equal(game.suddenDeath, true);
  assert.equal(game.finalIslandCollapseStarted, true);
});

test('same-tick elimination remains a true draw regardless of previous jumping or grounded time', () => {
  const game = new Game(() => 0.5);
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  game.phase = 'playing';
  game.elapsed = 175;
  a.x = b.x = 100;
  a.y = b.y = -5;
  a.grounded = b.grounded = false;
  a.input.jump = true;
  b.input.jump = false;
  game.tick();
  assert.equal(game.phase, 'result');
  assert.equal(game.winner, '');
  assert.equal(game.resultReason, 'simultaneous_draw');
});

test('timeout with multiple survivors is a draw, never a survival-score win', () => {
  const game = new Game(() => 0.5);
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  game.phase = 'playing';
  game.elapsed = ROUND.timeout-.05;
  game.nextEvent = 1000;
  game.hazard = { kind: 'wind', start: 1000, direction: 1, targets: [] };
  a.x = b.x = 0;
  a.z = b.z = 0;
  game.tick();
  assert.equal(game.phase, 'result');
  assert.equal(game.winner, '');
  assert.equal(game.resultReason, 'timeout_draw');
});

