import { Game, STEP } from '../server/game.ts';

// Solo uses the same fixed-step rules as an online room. Bots only submit inputs.
export function createSolo(name, onSnapshot) {
  const game = new Game();
  const human = 'solo-player';
  game.add(human, name || 'PLAYER');
  const bots = ['MANGO BOT', 'COCONUT BOT', 'LIME BOT'].map((name, i) => {
    const id = `bot-${i}`;
    game.add(id, name);
    return id;
  });
  game.begin();
  const timer = setInterval(() => {
    updateBots(game, bots);
    game.tick();
    onSnapshot(structuredClone({ ...game.snapshot(), code: 'SOLO', host: human, solo: true }));
  }, STEP * 1000);
  return {
    sessionId: human,
    send(type, data) {
      if (type === 'input') game.input(human, data);
      if (type === 'rematch' && game.phase === 'result') game.begin();
    },
    close() { clearInterval(timer); }
  };
}

export function updateBots(game, bots) {
    if (game.phase === 'playing') {
      for (const id of bots) {
        const bot = game.players.get(id);
        if (!bot.alive) continue;
        // Choose nearby intact terrain inside the current safe zone.
        const choices = game.tiles.filter(tile => tile.status === 'solid' && Math.hypot(tile.x, tile.z) < game.zone - 1);
        choices.sort((a, b) => {
          const score = tile => Math.hypot(tile.x - bot.x, tile.z - bot.z) + Math.hypot(tile.x, tile.z) * 0.3;
          return score(a) - score(b);
        });
        const target = choices[0];
        if (!target) continue;
        const dx = target.x - bot.x, dz = target.z - bot.z;
        const distance = Math.hypot(dx, dz);
        const under = game.tiles.find(tile => Math.abs(tile.x - bot.x) <= 1 && Math.abs(tile.z - bot.z) <= 1 && tile.status !== 'gone');
        const moving = distance > 0.35;
        game.input(id, { x: moving ? dx / distance : 0, z: moving ? dz / distance : 0, jump: moving && bot.grounded && (!under || under.status === 'warning') });
      }
    }
}
