import { Game } from './game.ts';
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

const difficulties = ['Easy', 'Normal', 'Hard', 'INSANE'];
const seedStart = Number(process.env.SEED_START || 1);
const seedCount = Number(process.env.SEED_COUNT || 100);
const summaries = [];

for (const difficulty of difficulties) {
  let humanWins = 0;
  let botWins = 0;
  let draws = 0;
  let suddenDeathScoreWins = 0;
  let eliminatedPlayers = 0;
  const eliminationCauses = { beforeSuddenDeath: 0, duringSuddenDeath: 0 };
  const durations = [];
  const resultReasons = {};

  for (let seed = seedStart; seed < seedStart + seedCount; seed++) {
    const game = new Game(seededRandom(seed));
    game.add('human', 'Human');
    const bots = ['bot-0', 'bot-1', 'bot-2'];
    bots.forEach((id, index) => game.add(id, ['MANGO BOT', 'COCONUT BOT', 'LIME BOT'][index]));
    game.begin();

    for (let tick = 0; tick < 5000 && game.phase !== 'result'; tick++) {
      updateBots(game, bots, difficulty);
      game.tick();
    }

    if (game.phase !== 'result') throw new Error(`${difficulty} seed ${seed} did not finish`);
    durations.push(game.elapsed);
    if (game.winner === 'human') humanWins++;
    else if (game.winner) botWins++;
    else draws++;
    if (game.resultReason === 'sudden_death_score') suddenDeathScoreWins++;
    resultReasons[game.resultReason || 'unspecified'] = (resultReasons[game.resultReason || 'unspecified'] || 0) + 1;
    for (const player of game.players.values()) {
      if (!player.alive) {
        eliminatedPlayers++;
        if (player.eliminatedAt >= 180) eliminationCauses.duringSuddenDeath++;
        else if (player.eliminatedAt >= 0) eliminationCauses.beforeSuddenDeath++;
      }
    }
  }

  durations.sort((a, b) => a - b);
  summaries.push({
    difficulty,
    seedStart,
    seedEnd: seedStart + seedCount - 1,
    rounds: seedCount,
    humanWins,
    botWins,
    draws,
    suddenDeathScoreWins,
    meanDurationSeconds: Number((durations.reduce((sum, value) => sum + value, 0) / durations.length).toFixed(2)),
    medianDurationSeconds: Number(durations[Math.floor(durations.length * 0.5)].toFixed(2)),
    p95DurationSeconds: Number(durations[Math.ceil(durations.length * 0.95) - 1].toFixed(2)),
    minDurationSeconds: Number(durations[0].toFixed(2)),
    maxDurationSeconds: Number(durations[durations.length - 1].toFixed(2)),
    eliminatedPlayers,
    eliminationCauses,
    resultReasons
  });
}

process.stdout.write(JSON.stringify({
  simulation: 'idle-human versus three original game bots',
  fixedStepHz: 20,
  maxRoundSeconds: 240,
  seedRange: [seedStart, seedStart + seedCount - 1],
  summaries
}, null, 2) + '\n');
