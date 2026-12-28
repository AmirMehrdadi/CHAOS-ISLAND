import { BAR, ROUND, ROTOR, duelSurge, sweepOffset, sweepAngle } from './round.js';
import { escapePlan, leg, sweepActive } from '../server/game.ts';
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
  game.countdown=2;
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

const plans=new WeakMap();

// Each difficulty changes reaction speed, planning mistakes, crowd spacing and
// shove timing without touching movement speed, shove reach, hazard rules or
// the winner contract. All differences go through ordinary bot input packets.
const LEVELS=Object.freeze({
  Easy: {
    cadence: 6, cadenceShift: 2, patrol: 5.4, sidePeriod: 12, contest: 0,
    slip: .35, missAfter: ROUND.pressure, windWait: true, windInset: 1,
    shoveEvery: 30, shoveChance: .35, shoveRange: 1.8, shoveHuman: false,
    skipGuarded: false, predict: 0, dodge: 0, barLead: 6, barGuard: .4, spacing: 1.5,
    huntHuman: false
  },
  Normal: {
    cadence: 2, cadenceShift: 1, patrol: 4.2, sidePeriod: 9, contest: 4,
    slip: .1, missAfter: ROUND.opening, windWait: false, windInset: .7,
    shoveEvery: 18, shoveChance: .65, shoveRange: 2.0, shoveHuman: true,
    skipGuarded: true, predict: .35, dodge: .35, barLead: 4, barGuard: .6, spacing: .8,
    huntHuman: false
  },
  Hard: {
    cadence: 0, cadenceShift: 0, patrol: 3.5, sidePeriod: 7, contest: 3,
    slip: .04, missAfter: ROUND.sudden, windWait: false, windInset: .58,
    shoveEvery: 12, shoveChance: .85, shoveRange: 2.1, shoveHuman: true,
    skipGuarded: true, predict: .7, dodge: .75, barLead: 3, barGuard: .7, spacing: .55,
    huntHuman: true
  },
  INSANE: {
    cadence: 0, cadenceShift: 0, patrol: 2.8, sidePeriod: 6, contest: 2,
    slip: 0, missAfter: Infinity, windWait: false, windInset: .45,
    shoveEvery: 8, shoveChance: 1, shoveRange: 2.15, shoveHuman: true,
    skipGuarded: true, predict: 1, dodge: 1, barLead: 2, barGuard: 1, spacing: .4,
    huntHuman: true
  }
});

// Deterministic hash keeps fixed-seed solo measurements reproducible.
function chance(a,b=0){
  let h=(Math.imul(a|0,374761393)+Math.imul(b|0,668265263))>>>0;
  h=Math.imul(h^(h>>>13),1274126177)>>>0;
  return ((h^(h>>>16))>>>0)/4294967296;
}

export function updateBots(game, bots, difficulty = 'Normal') {
  if (game.phase !== 'playing') return;
  const easy = difficulty === 'Easy';
  const expert = difficulty === 'INSANE';
  const profile = LEVELS[difficulty] || LEVELS.Normal;
  const tickNow = Math.round(game.elapsed / STEP);
  const finalDuel = game.elapsed >= ROUND.island;
  bots.forEach((id, index) => {
    const bot = game.players.get(id);
    if (!bot?.alive) return;
    const under = game.tiles.find(t => t.status !== 'gone' &&
      Math.abs(t.x - bot.x) <= 1 && Math.abs(t.z - bot.z) <= 1);
    const radius = Math.hypot(bot.x, bot.z);
    const grounded = under && under.status !== 'warning';
    const danger = !under || under.status === 'warning' || radius > game.zone - 1;
    const wind = game.hazard?.kind === 'wind' && game.hazard.start > game.elapsed ? game.hazard : null;
    const gustSoon = wind && wind.start - game.elapsed <=
      (expert ? ROUND.warning : difficulty === 'Hard' ? 2.5 : difficulty === 'Normal' ? 1.25 : 0);

    // Read the public rotor clock and jump the bar in place, just like a
    // player. Easy and Normal occasionally miss a window; higher tiers do not.
    const barWindow = game.elapsed < ROUND.island
      ? Math.floor((game.elapsed - ROUND.pressure) / ROTOR.period) + 1
      : 100 + Math.floor((game.elapsed - ROUND.island) / ROUND.interval);
    const readsBar = profile.barGuard >= 1 ||
      chance(barWindow * 131 + index * 911, 37) < profile.barGuard;
    if (readsBar && bot.grounded && grounded) {
      const impact = game.elapsed + profile.barLead * STEP;
      if (sweepActive(impact)) {
        const angle = sweepAngle(impact);
        const across = Math.abs(bot.z * Math.cos(angle) - bot.x * Math.sin(angle) - sweepOffset(impact));
        const along = Math.abs(bot.x * Math.cos(angle) + bot.z * Math.sin(angle));
        if (across < .3 && along < Math.min(BAR.halfLength, game.zone)) {
          plans.delete(bot);
          game.input(id, { x: 0, z: 0, jump: true });
          return;
        }
      }
    }

    // A wind warning is readable from the HUD and sweep clock. Higher levels
    // turn inward before the gust; Easy waits until it is already blowing.
    if (profile.windWait && wind && !danger) {
      plans.delete(bot);
      game.input(id, { x: 0, z: 0, jump: false });
      return;
    }

    // Read an incoming shove: jump it in the midgame, but in the final
    // showdown a committed strike catches an airborne rider, so sidestep onto
    // reachable solid terrain instead. Higher tiers read the first windup tick.
    if (profile.dodge > 0 && bot.grounded && !danger && game.elapsed > 2) {
      for (const rival of game.players.values()) {
        if (!rival.alive || rival === bot || rival.shove.windup !== 7) continue;
        const dx = bot.x - rival.x, dz = bot.z - rival.z;
        const distance = Math.hypot(dx, dz);
        if (distance > 2.4 || distance < .001) continue;
        if (dx * Math.sin(rival.shove.facing) + dz * Math.cos(rival.shove.facing) <= .6 * distance) continue;
        if (chance(tickNow + index * 17, 91) > profile.dodge) continue;
        plans.delete(bot);
        if (finalDuel) {
          const facing = rival.shove.facing;
          const surge = duelSurge(game.elapsed);
          const outerExists = game.tiles.some(tile => tile.status === 'solid' &&
            Math.hypot(tile.x, tile.z) > 1.5 && Math.hypot(tile.x, tile.z) < game.zone);
          let chosen = null, best = -Infinity;
          for (const option of [
            { x: -Math.cos(facing), z: Math.sin(facing) },
            { x: Math.cos(facing), z: -Math.sin(facing) }
          ]) {
            const nx = bot.x + option.x * .65, nz = bot.z + option.z * .65;
            const tile = game.tiles.find(tile => tile.status === 'solid' &&
              Math.abs(tile.x - nx) <= 1 && Math.abs(tile.z - nz) <= 1);
            if (!tile || Math.hypot(nx, nz) > game.zone - .06) continue;
            const center = Math.abs(nx) <= 1 && Math.abs(nz) <= 1;
            if ((surge.warning || surge.active) && outerExists && center) continue;
            const score = game.zone - Math.hypot(nx, nz) - Math.hypot(nx - rival.x, nz - rival.z) * .05;
            if (score > best) { best = score; chosen = option; }
          }
          if (chosen) {
            game.input(id, { x: chosen.x, z: chosen.z, jump: false });
            return;
          }
          continue;
        }
        game.input(id, { x: 0, z: 0, jump: true });
        return;
      }
    }

    // Time a shove at a vulnerable rival. The bot turns toward the predicted
    // landing of its windup; guards and recovering bar-flight targets waste no hit.
    if (bot.grounded && !danger && game.elapsed > 2 && !bot.shove.cooldown &&
        (tickNow + index * 3) % profile.shoveEvery === 0 &&
        chance(tickNow + index * 31, 23) <= profile.shoveChance) {
      let target = null, targetX = 0, targetZ = 0, best = -Infinity;
      for (const rival of game.players.values()) {
        if (rival === bot || !rival.alive) continue;
        if (!profile.shoveHuman && !bots.includes(rival.id)) continue;
        if (profile.skipGuarded && (rival.shove.guard > 0 ||
            (!rival.grounded && !(finalDuel && !rival.barFlight)))) continue;
        const dx = rival.x - bot.x, dz = rival.z - bot.z;
        const distance = Math.hypot(dx, dz);
        if (distance > profile.shoveRange || distance < .001) continue;
        const lead = 7 * profile.predict;
        const px = rival.x + (rival.input?.x || 0) * 6 * STEP * lead;
        const pz = rival.z + (rival.input?.z || 0) * 6 * STEP * lead;
        const ax = px - bot.x, az = pz - bot.z;
        const aim = Math.hypot(ax, az);
        if (aim < .001) continue;
        const edge = Math.hypot(rival.x, rival.z) / Math.max(1, game.zone);
        const score = edge * 1.4 - distance * .2 + (profile.predict > 0 ? .1 : 0);
        if (score > best) {
          best = score; target = rival;
          targetX = ax / aim; targetZ = az / aim;
        }
      }
      if (target) {
        plans.delete(bot);
        game.input(id, { x: targetX, z: targetZ, jump: false, shove: true });
        return;
      }
    }

    const previous = plans.get(bot);
    const command = previous?.commands[previous.index];
    if (command && previous.at === game.elapsed && previous.tile.status === 'solid' &&
        previous.hazard === game.hazard && previous.collapse === game.collapseClock + STEP &&
        Math.hypot(command.fromX - bot.x, command.fromZ - bot.z, command.fromY - bot.y) < .00001) {
      previous.index++;
      previous.at += STEP;
      previous.collapse = game.collapseClock;
      game.input(id, command);
      return;
    }
    plans.delete(bot);

    // Between committed legs, Easy pauses for a beat and Normal hesitates for
    // one tick. Immediate danger bypasses the pause so warnings stay fair.
    if (profile.cadence > 1 && !danger &&
        (tickNow + index * profile.cadenceShift) % profile.cadence !== 0) {
      game.input(id, { x: 0, z: 0, jump: false });
      return;
    }

    const finalIsland = finalDuel;
    let x = 0, z = 0;
    const offsets = new Map();
    if (finalIsland && !danger) {
      const surge = duelSurge(game.elapsed);
      const outer = game.tiles.filter(tile => tile.status === 'solid' &&
        game.isFinalPlatformTile(tile) && Math.hypot(tile.x, tile.z) > 1);
      const forcedOuter = (surge.warning || surge.active) && outer.length > 0;
      const chosen = (forcedOuter || index < outer.length) ? outer[index % Math.max(1, outer.length)] : null;
      if (chosen) {
        x = chosen.x * .84; z = chosen.z * .84;
        offsets.set(chosen.id, { x, z });
      } else if (game.tiles.some(tile => tile.id === '0,0' && tile.status === 'solid')) {
        const angle = index * 2 * Math.PI / 3 + Math.floor(game.elapsed / ROUND.interval) * .5;
        x = .56 * Math.cos(angle); z = .56 * Math.sin(angle);
        offsets.set('0,0', { x, z });
      }
    } else if (!danger) {
      const patrol = Math.floor((game.elapsed + index * .8) / profile.patrol) + index * 2;
      const base = Math.min(game.zone - 1.1, [.71, .55, .8][index % 3] * game.zone);
      const length = base * (gustSoon ? profile.windInset : 1);
      x = length * Math.cos(patrol); z = length * Math.sin(patrol);
      if (game.elapsed < ROUND.sudden && Math.hypot(x, z) >= length - .01) {
        const side = (index % 2 ? 1 : -1) *
          (Math.floor(game.elapsed / profile.sidePeriod) % 2 ? 1 : -1);
        x = side * length * .8; z = Math.sin(patrol) * length * .72;
      }
      if (profile.contest && game.elapsed > ROUND.opening && game.elapsed < ROUND.island &&
          (patrol + index) % profile.contest === 0) {
        let nearest = 5;
        for (const rival of game.players.values()) {
          if (!rival.alive || rival === bot) continue;
          // Higher tiers deliberately pressure the human; Easy never does.
          if (profile.huntHuman && bots.includes(rival.id) &&
              [...game.players.values()].some(p => p.alive && !bots.includes(p.id))) continue;
          const distance = Math.hypot(rival.x - bot.x, rival.z - bot.z);
          if (distance >= nearest) continue;
          nearest = distance;
          x = rival.x + .75 * Math.sin(index * 2);
          z = rival.z + .75 * Math.cos(index * 2);
        }
      }
    }

    const targets = game.tiles.filter(tile => tile.status === 'solid' &&
      Math.hypot(tile.x - bot.x, tile.z - bot.z) <= 4.8);
    const score = tile => {
      let value = Math.hypot(tile.x - x, tile.z - z);
      if (!finalIsland && profile.spacing > 0) {
        for (const other of game.players.values()) {
          if (other === bot || !other.alive) continue;
          const gap = Math.hypot(other.x - tile.x, other.z - tile.z);
          if (gap < 2.1) value += (2.1 - gap) * profile.spacing;
        }
      }
      return value;
    };
    const originals = new Map();
    const candidates = targets.map(tile => {
      const offset = offsets.get(tile.id);
      if (!offset) return tile;
      originals.set(tile.id, tile);
      return { ...tile, x: offset.x, z: offset.z };
    });
    candidates.sort((a, b) => score(a) - score(b));
    const plan = escapePlan(game, bot, candidates, bot.grounded && danger);

    if (plan) {
      if (originals.has(plan.tile.id)) plan.tile = originals.get(plan.tile.id);
      plans.set(bot, {
        ...plan, at: game.elapsed + STEP, index: 1,
        hazard: game.hazard, collapse: game.collapseClock
      });
      let first = plan.input;
      if (profile.slip > 0 && first.jump && game.elapsed >= profile.missAfter &&
          chance(tickNow + index * 113, 57) < profile.slip) {
        first = { ...first, jump: false };
      }
      game.input(id, first);
    } else {
      game.input(id, { x: 0, z: 0, jump: false });
    }
  });
}
