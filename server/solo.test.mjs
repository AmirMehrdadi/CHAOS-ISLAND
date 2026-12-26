import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game.ts';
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
  assert.ok(game.winner || game.elapsed >= 240 || [...game.players.values()].every(player => !player.alive));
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


test('sudden-death overtime awards a same-tick elimination by stable-ground time', () => {
  const game = new Game(() => 0.5);
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  game.phase = 'playing';
  game.elapsed = 180;
  a.x = b.x = 100;
  a.y = b.y = -5;
  a.grounded = b.grounded = false;
  a.groundedTime = 100;
  b.groundedTime = 99;
  game.tick();
  assert.ok(game.zone < 2.2, 'the safe zone continues shrinking after 180 seconds');
  assert.equal(game.phase, 'result');
  assert.equal(game.winner, 'a');
  assert.equal(game.resultReason, 'sudden_death_score');
});

test('genuinely tied same-tick eliminations remain a draw', () => {
  const game = new Game(() => 0.5);
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  game.phase = 'playing';
  game.elapsed = 180;
  a.x = b.x = 100;
  a.y = b.y = -5;
  a.grounded = b.grounded = false;
  a.groundedTime = b.groundedTime = 100;
  game.tick();
  assert.equal(game.phase, 'result');
  assert.equal(game.winner, '');
  assert.equal(game.resultReason, 'timeout_draw');
});
