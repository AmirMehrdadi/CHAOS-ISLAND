import { ROUND, sweepOffset } from '../src/round.js';
import { Game, STEP } from './game.ts';
import { updateBots } from '../src/solo.js';

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function hashString(value) {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

// A deliberately imperfect 10 Hz controller: it sees the current arena,
// reacts with short delays, chooses reachable tiles, and sometimes hesitates.
function makeHumanLikeController(seed, style) {
  const random = seededRandom((seed ^ hashString(style) ^ 0x9e3779b9) >>> 0);
  const stats = { activeInputTicks: 0, jumpCommands: 0, distanceTravelled: 0 };
  let targetId = null;
  let nextDecision = 0;
  let targetExpires = 0;
  let lastX = 0;
  let lastZ = 0;

  function tileUnder(player, game) {
    return game.tiles.find(tile =>
      tile.status !== 'gone' &&
      Math.abs(tile.x - player.x) <= 1 &&
      Math.abs(tile.z - player.z) <= 1
    );
  }

  function pathIsWalkable(player, tile, game) {
    const distance = Math.hypot(tile.x - player.x, tile.z - player.z);
    const steps = Math.max(1, Math.ceil(distance / 0.35));
    for (let i = 1; i < steps; i++) {
      const x = player.x + (tile.x - player.x) * i / steps;
      const z = player.z + (tile.z - player.z) * i / steps;
      if (!game.tiles.some(t => t.status === 'solid' && Math.abs(t.x - x) <= 1 && Math.abs(t.z - z) <= 1)) return false;
    }
    return true;
  }

  return {
    stats,
    update(game, playerId) {
      const player = game.players.get(playerId);
      if (!player?.alive || game.phase !== 'playing') return;
      if (game.elapsed + 1e-6 < nextDecision) return;
      nextDecision = game.elapsed + (style === 'aggressive' ? 0.12 : 0.16);

      const under = tileUnder(player, game);
      const radius = Math.hypot(player.x, player.z);
      const across = player.z * Math.cos(game.sweep) - player.x * Math.sin(game.sweep)-sweepOffset(game.elapsed);
      const sweepThreat = game.rotating && radius < 5 && Math.abs(across) < 0.82;
      const windThreat = game.hazard?.kind === 'wind' &&
        game.hazard.start > game.elapsed &&
        game.hazard.start - game.elapsed < 1.1 &&
        radius > game.zone * 0.45;
      const edgeThreat = radius > game.zone - 0.9;
      const tileThreat = !under || under.status === 'warning';
      const threatened = sweepThreat || windThreat || edgeThreat || tileThreat;

      const candidates = game.tiles.filter(tile =>
        tile.status === 'solid' && Math.hypot(tile.x, tile.z) < game.zone - 0.12
      );
      const target = game.tiles.find(tile => tile.id === targetId);
      const targetValid = target?.status === 'solid' &&
        Math.hypot(target.x, target.z) < game.zone - 0.2 &&
        game.elapsed < targetExpires;

      if (threatened || !targetValid || random() < 0.018) {
        let pool = candidates;
        if (threatened) {
          const inward = candidates.filter(tile => Math.hypot(tile.x, tile.z) < Math.max(0.8, game.zone - 1.05));
          if (inward.length) pool = inward;
        }
        const walkable = pool.filter(tile => pathIsWalkable(player, tile, game));
        if (walkable.length) pool = walkable;
        if (pool.length) {
          let best = pool[0];
          let bestScore = Infinity;
          for (const tile of pool) {
            const distance = Math.hypot(tile.x - player.x, tile.z - player.z);
            const tileRadius = Math.hypot(tile.x, tile.z);
            const neighbors = candidates.filter(other =>
              Math.hypot(other.x - tile.x, other.z - tile.z) <= 2.1
            ).length;
            let score;
            if (style === 'cautious') {
              score = distance + tileRadius * 0.32 - neighbors * 0.22 + random() * 0.45;
            } else if (style === 'roamer') {
              score = Math.abs(distance - 2.8) * 0.65 + Math.max(0, tileRadius - game.zone + 1.3) * 3 + random() * 1.8;
            } else {
              const desiredRadius = Math.max(1.8, game.zone - 1.35);
              score = distance * 0.38 + Math.abs(tileRadius - desiredRadius) * 0.9 - neighbors * 0.08 + random() * 0.65;
            }
            if (tile.id === targetId && !threatened) score += 1.2;
            if (score < bestScore) { best = tile; bestScore = score; }
          }
          targetId = best.id;
          targetExpires = game.elapsed + (style === 'aggressive' ? 0.85 : 1.25) + random() * 0.45;
        }
      }

      const destination = game.tiles.find(tile => tile.id === targetId && tile.status === 'solid');
      let x = 0, z = 0;
      if (destination) {
        const dx = destination.x - player.x;
        const dz = destination.z - player.z;
        const distance = Math.hypot(dx, dz);
        if (distance > 0.2) { x = dx / distance; z = dz / distance; }
      }
      // A wind warning makes the controller turn inward before the gust begins.
      if (windThreat) {
        x = Math.max(-1, Math.min(1, x - game.hazard.direction * 0.55));
        z *= 0.8;
      }
      if (edgeThreat) {
        x = x - player.x / Math.max(1, radius) * 0.65;
        z = z - player.z / Math.max(1, radius) * 0.65;
      }
      const magnitude = Math.hypot(x, z);
      if (magnitude > 1) { x /= magnitude; z /= magnitude; }

      // Jump for an approaching sweep or a threatened/missing tile. The
      // controller does not receive extra points for staying grounded.
      const jump = player.grounded && (sweepThreat || tileThreat || (windThreat && radius > game.zone * 0.65));
      stats.distanceTravelled += Math.hypot(player.x - lastX, player.z - lastZ);
      lastX = player.x; lastZ = player.z;
      let shove=false,evade=false;
      if(style==='duelist'&&player.grounded&&!threatened){
        for(const other of game.players.values()){
          if(other===player||!other.alive)continue;
          const dx=other.x-player.x,dz=other.z-player.z,d=Math.hypot(dx,dz);
          if(d>2.2||d<.01)continue;
          if(other.shove.windup)evade=true;
          if(!player.shove.cooldown&&random()<.65){
            x=dx/d; z=dz/d; shove=true;
            break;
          }
        }
      }
      if (x || z) stats.activeInputTicks++;
      if (jump||evade) stats.jumpCommands++;
      game.input(playerId, { x, z, jump:jump||evade, shove });
    }
  };
}

const difficulties = ['Easy', 'Normal', 'Hard', 'INSANE'];
const strategies = ['idle', 'cautious', 'roamer', 'aggressive', 'duelist'];
const seedStart = Number(process.env.SEED_START || 1);
const seedCount = Number(process.env.SEED_COUNT || (process.env.INPUT_SMOKE?1:100));
const summaries = [];

for (const difficulty of process.env.INPUT_SMOKE ? [difficulties[1]] : difficulties) {
  for (const strategy of process.env.INPUT_SMOKE ? [strategies[1],strategies[4]] : strategies) {
    let lastSurvivorWins = 0;
    let scoreBasedWins = 0;
    let arenaExhaustionDraws = 0;
    let trueSimultaneousDraws = 0;
    let timeouts = 0;
    let humanLastSurvivorWins = 0;
    let botLastSurvivorWins = 0;
    let abandoned=0;
    let otherResults = 0;
    const durations = [];
    const eliminations={},combat={attempts:0,hits:0,dodges:0,humanAttempts:0,humanHits:0,guardTicks:0,cooldownTicks:0};
    let beforeIsland=0,enteredFinal=0;
    const checkpoints=[30,60,90].map(second=>({second,alive:0,allAlive:0}));
    const samples={ticks:0,inside:0,barHits:0,shoveFalls:0,barFalls:0};
    const firstDeath=[],spectatorWait=[];
    const overtime = {};
    const strategyTotals = { activeInputTicks: 0, jumpCommands: 0, distanceTravelled: 0 };

    for (let seed = seedStart; seed < seedStart + seedCount; seed++) {
      const game = new Game(seededRandom(seed));
      game.add('human', 'Human');
      const bots = ['bot-0', 'bot-1', 'bot-2'];
      bots.forEach((id, index) => game.add(id, ['MANGO BOT', 'COCONUT BOT', 'LIME BOT'][index]));
      game.begin();
      const controller = strategy === 'idle' ? null : makeHumanLikeController(seed, strategy);

      for (let tick = 0; tick < 5000 && game.phase !== 'result'; tick++) {
        updateBots(game, bots, difficulty);
        controller?.update(game, 'human');
        game.tick();
        for(const checkpoint of checkpoints){
          if(game.elapsed-STEP+1e-8<checkpoint.second&&game.elapsed+1e-8>=checkpoint.second){
            const alive=bots.filter(id=>game.players.get(id).alive).length;
            checkpoint.alive+=alive;
            if(alive===bots.length)checkpoint.allAlive++;
          }
        }
        if(game.phase==='playing')for(const p of game.players.values()){
          if(!p.alive)continue;
          if(p.id!=='human'&&game.elapsed<=90){
            samples.ticks++;
            if(Math.hypot(p.x,p.z)<=4)samples.inside++;
          }
          if(p.shove.guard>0)combat.guardTicks++;
          if(p.shove.cooldown>0)combat.cooldownTicks++;
        }
      }

      if (game.phase !== 'result') throw new Error(`${difficulty}/${strategy} seed ${seed} did not finish`);
      durations.push(game.elapsed);
      const human=game.players.get('human');
      if(!human.alive)spectatorWait.push(game.elapsed-human.eliminatedAt);
      const victims=[...game.players.values()].filter(p=>!p.alive);
      if(victims.length)firstDeath.push(Math.min(...victims.map(p=>p.eliminatedAt)));
      if(game.elapsed<ROUND.island)beforeIsland++;
      if(game.finalIslandCollapseStarted)enteredFinal++;
      for(const p of game.players.values()){
        samples.barHits+=p.barSeq??0;
        if(p.reason==='Shoved off')samples.shoveFalls++;
        if(p.reason==='Swept off')samples.barFalls++;
        for(const key of ['attempts','hits','dodges'])combat[key]+=p.shove[key];
        if(p.id==='human'){
          combat.humanAttempts+=p.shove.attempts;
          combat.humanHits+=p.shove.hits;
        }
        if(p.alive)continue;
        const phase=p.eliminatedAt<ROUND.pressure?'opening':p.eliminatedAt<ROUND.sudden?'middle':p.eliminatedAt<ROUND.island?'sudden':'island';
        const cause=phase+'/'+p.reason;
        eliminations[cause]=(eliminations[cause]??0)+1;
      }
      if(game.suddenDeath) overtime[game.resultReason]=(overtime[game.resultReason]??0)+1;
      if (game.resultReason === 'last_survivor') {
        lastSurvivorWins++;
        if (game.winner === 'human') humanLastSurvivorWins++;
        else botLastSurvivorWins++;
      } else if(game.resultReason==='arena_exhaustion_draw'){arenaExhaustionDraws++;} else if (game.resultReason === 'simultaneous_draw') {
        trueSimultaneousDraws++;
      } else if(game.resultReason==='abandoned'){abandoned++;} else if (game.resultReason === 'timeout_draw') {
        timeouts++;
      } else if (game.resultReason === 'stability_score' || game.resultReason === 'sudden_death_score') {
        scoreBasedWins++;
      } else {
        otherResults++;
      }
      if (controller) {
        strategyTotals.activeInputTicks += controller.stats.activeInputTicks;
        strategyTotals.jumpCommands += controller.stats.jumpCommands;
        strategyTotals.distanceTravelled += controller.stats.distanceTravelled;
      }
    }

    const classifiedRounds = lastSurvivorWins + scoreBasedWins + arenaExhaustionDraws + trueSimultaneousDraws + timeouts + abandoned + otherResults;
    if (classifiedRounds !== seedCount) throw new Error(`${difficulty}/${strategy}: classified ${classifiedRounds} of ${seedCount} rounds`);
    if (scoreBasedWins !== 0) throw new Error(`${difficulty}/${strategy}: score-based wins must remain disabled`);
    if (strategy !== 'idle' && strategyTotals.activeInputTicks === 0) throw new Error(`${difficulty}/${strategy}: active controller produced no movement`);

    const unsorted=durations.slice();
    durations.sort((a, b) => a - b);
    summaries.push({
      difficulty,
      humanStrategy: strategy,
      seedStart,
      seedEnd: seedStart + seedCount - 1,
      checkpoints, samples, firstDeath,spectatorWait,
      before120:durations.filter(t=>t<120).length/seedCount,
      before100:durations.filter(t=>t<100).length/seedCount,
      innerShare:samples.inside/Math.max(1,samples.ticks),
      beforeIsland, enteredFinal, beforeIslandShare:beforeIsland/seedCount,
      finalShare:enteredFinal/seedCount, eliminations, combat,
      minimumSeconds:durations[0],maximumSeconds:durations.at(-1),
      rounds: seedCount, overtime, durationsBySeed: [...unsorted],
      lastSurvivorWins,
      humanLastSurvivorWins,
      botLastSurvivorWins,
      scoreBasedWins,
      arenaExhaustionDraws, trueSimultaneousDraws,
      timeouts,
      abandoned, otherResults,
      meanDurationSeconds: Number((durations.reduce((sum, value) => sum + value, 0) / durations.length).toFixed(2)),
      medianDurationSeconds: Number(durations[Math.floor(durations.length * 0.5)].toFixed(2)),
      p95DurationSeconds: Number(durations[Math.ceil(durations.length * 0.95) - 1].toFixed(2)),
      controllerActivity: {
        activeInputTicks: strategyTotals.activeInputTicks,
        jumpCommands: strategyTotals.jumpCommands,
        distanceTravelled: Number(strategyTotals.distanceTravelled.toFixed(1))
      }
    });
  }
}

process.stdout.write(JSON.stringify({
  simulation: 'idle and imperfect active human-like strategies versus three original game bots',
  fixedStepHz: Math.round(1 / STEP),
  maxRoundSeconds: ROUND.timeout,
  seedsPerDifficultyAndStrategy: seedCount,
  seedRange: [seedStart, seedStart + seedCount - 1],
  strategyDefinitions: {
    duelist: 'Aggressive routing plus ordinary directional shove and jump counters.',
    idle: 'No movement or jump input.',
    cautious: 'Reactive inward routing, safe connected tiles, warning avoidance and sweep jumps.',
    roamer: 'Frequent short-range exploration with reactive hazard avoidance and sweep jumps.',
    aggressive: 'Outer-safe-ring movement, faster retargeting and reactive jumps.'
  },
  summaries
}, null, 2) + '\n');
