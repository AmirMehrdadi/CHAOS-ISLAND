import { Game, STEP } from '../server/game.ts';

// Solo uses the same fixed-step rules as an online room. Bots only submit inputs.
export function createSolo(name, onSnapshot, difficulty = 'Normal') {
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
    updateBots(game, bots, difficulty);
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

export function updateBots(game, bots, difficulty = 'Normal') {
  const easy = difficulty === 'Easy';
  const expert = difficulty === 'INSANE';
  const skilled = expert || difficulty === 'Hard';
  if (game.phase !== 'playing') return;
  bots.forEach((id, index) => {
    const bot = game.players.get(id);
    if (!bot?.alive) return;
    const tick = Math.round(game.elapsed / STEP);
    // Easy holds its last direction and occasionally reacts late.
    if (easy && (tick + index) % 6 !== 0) return;
    const choices = game.tiles.filter(tile => tile.status === 'solid' && Math.hypot(tile.x, tile.z) < game.zone - 1);
    if (!choices.length) return;
    const under = game.tiles.find(tile => Math.abs(tile.x - bot.x) <= 1 && Math.abs(tile.z - bot.z) <= 1 && tile.status !== 'gone');
    const threatened = skilled && game.hazard?.kind === 'wind' &&
      game.hazard.start > game.elapsed && Math.hypot(bot.x,bot.z) > game.zone*.55;
    const inDanger = threatened || !under || under.status === 'warning' || Math.hypot(bot.x, bot.z) > game.zone - 1;
    let target;
    if (inDanger) {
      const reachable=game.reachableTilesFrom(bot.x,bot.z);
      const inward=threatened?reachable.filter(t=>Math.hypot(t.x,t.z)<game.zone*.5):[];
      const escape=inward.length?inward:reachable;
      const pool=escape.length?escape:choices;
      target=pool.reduce((best,tile)=>Math.hypot(tile.x-bot.x,tile.z-bot.z)<Math.hypot(best.x-bot.x,best.z-bot.z)?tile:best);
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
      const jumpReachable=game.reachableTilesFrom(bot.x,bot.z);
      const available=clear.length?clear:(jumpReachable.length?jumpReachable:choices);
      if (skilled) {
        // Prefer connected ground with space to retreat. Project the bar at arrival.
        const cost = tile => {
          const radius = Math.hypot(tile.x,tile.z);
          const exits = choices.filter(t => Math.hypot(t.x-tile.x,t.z-tile.z)<=2.1).length;
          const arrival = game.elapsed + Math.hypot(tile.x-bot.x,tile.z-bot.z)/6;
          const angle = arrival*(.65+arrival/450);
          const swept = expert && game.rotating && radius<5 &&
            Math.abs(tile.z*Math.cos(angle)-tile.x*Math.sin(angle))<.55;
          const patrol = Math.floor(game.elapsed/4) + index*2;
          return radius*.22 - exits*.45 + (swept?3:0) +
            Math.hypot(tile.x-2*Math.cos(patrol),tile.z-2*Math.sin(patrol));
        };
        let lowest = Infinity;
        for (const tile of available) {
          const score = cost(tile);
          if (score < lowest) {
            lowest = score;
            target = tile;
          }
        }
      } else target = available[(Math.floor(game.elapsed / 4) + index * 3) % available.length];
    }
    const dx = target.x - bot.x, dz = target.z - bot.z;
    const distance = Math.hypot(dx, dz);
    const moving = distance > (expert ? .15 : .35);
    const lookAhead = game.elapsed + (expert ? .23 : .13);
    const angle = skilled ? lookAhead*(.65+lookAhead/450) : game.sweep;
    const gust = game.hazard?.kind === 'wind' && game.elapsed >= game.hazard.start;
    const crossing = game.elapsed > 24 && !game.hazard &&
      Math.abs(bot.z*Math.cos(angle)-bot.x*Math.sin(angle)) < .65 &&
      Math.hypot(bot.x,bot.z)<5;
    game.input(id, {
      x: (moving ? dx / distance : 0) - (gust ? game.hazard.direction * (expert ? (1.4+game.elapsed/160)/6 : .4) : 0),
      z: moving ? dz / distance : 0,
      jump: bot.grounded && (!easy || (Math.floor(game.elapsed)+index)%5!==0) && (crossing || !under || under.status === 'warning')
    });
  });
}
