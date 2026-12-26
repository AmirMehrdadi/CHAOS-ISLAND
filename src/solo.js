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
  if (game.phase !== 'playing') return;
  bots.forEach((id, index) => {
    const bot = game.players.get(id);
    if (!bot?.alive) return;
    const choices = game.tiles.filter(tile => tile.status === 'solid' && Math.hypot(tile.x, tile.z) < game.zone - 1);
    if (!choices.length) return;
    const under = game.tiles.find(tile => Math.abs(tile.x - bot.x) <= 1 && Math.abs(tile.z - bot.z) <= 1 && tile.status !== 'gone');
    const inDanger = !under || under.status === 'warning' || Math.hypot(bot.x, bot.z) > game.zone - 1;
    let target;
    if (inDanger) {
      target = choices.reduce((best, tile) => Math.hypot(tile.x - bot.x, tile.z - bot.z) < Math.hypot(best.x - bot.x, best.z - bot.z) ? tile : best);
    } else {
      // Periodically pick a nearby safe tile, with a different sequence per bot.
      const nearby = choices.filter(tile => Math.hypot(tile.x - bot.x, tile.z - bot.z) <= 4.1);
      // A solid destination may still be across a hole. Prefer a walkable route.
      const clear = nearby.filter(tile => {
        const steps = Math.ceil(Math.hypot(tile.x-bot.x, tile.z-bot.z) / .4);
        for (let i=1; i<steps; i++) {
          const x = bot.x + (tile.x-bot.x)*i/steps;
          const z = bot.z + (tile.z-bot.z)*i/steps;
          if (!game.tiles.some(t => t.status==='solid' && Math.abs(t.x-x)<=1 && Math.abs(t.z-z)<=1)) return false;
        }
        return true;
      });
      const available = clear.length ? clear : choices;
      target = available[(Math.floor(game.elapsed / 4) + index * 3) % available.length];
    }
    const dx = target.x - bot.x, dz = target.z - bot.z;
    const distance = Math.hypot(dx, dz);
    const moving = distance > 0.35;
    const gust = game.hazard?.kind === 'wind' && game.elapsed >= game.hazard.start;
    const crossing = game.elapsed > 24 && !game.hazard &&
      Math.abs(bot.z*Math.cos(game.sweep)-bot.x*Math.sin(game.sweep)) < .65 &&
      Math.hypot(bot.x,bot.z)<5;
    game.input(id, {
      x: (moving ? dx / distance : 0) - (gust ? game.hazard.direction * .4 : 0),
      z: moving ? dz / distance : 0,
      jump: bot.grounded && (crossing || !under || under.status === 'warning')
    });
  });
}
