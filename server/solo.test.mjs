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
