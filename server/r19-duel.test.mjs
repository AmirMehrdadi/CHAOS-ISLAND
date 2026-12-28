import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, STEP } from './game.ts';
import {
  BAR, DUEL, ROUND, ROTOR, duelSurge, rotorActive, sweepAngle, sweepOffset
} from '../src/round.js';
import { ArenaClock, sectionPose } from '../src/presentation.js';
import { playerFeedback } from '../src/feedback.js';
import { hazardView } from '../src/hazards.js';
import * as THREE from 'three';

const clone = value => JSON.parse(JSON.stringify(value));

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

// A final-stage fixture with exactly the five-tile refuge that survives the
// midgame: center plus four cardinal tiles. It starts on the tick the island
// enters the final phase, so only the showdown rules are under test.
function finalGame({ random = () => 0.5, styles = ['active', 'active'], seed = 1 } = {}) {
  const game = new Game(random);
  const ids = styles.map((_, index) => `p${index}`);
  ids.forEach((id, index) => game.add(id, `${styles[index]}-${index}`));
  for (const tile of game.tiles) if (!game.isFinalPlatformTile(tile)) tile.status = 'gone';
  game.phase = 'playing';
  game.zone = 2.2;
  game.nextEvent = 999;
  game.collapseClock = 999;
  game.countdown = 0;
  game.elapsed = ROUND.island - STEP;
  game.tick();
  const spots = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]];
  [...game.players.values()].forEach((player, index) => {
    const [x, z] = spots[index];
    player.x = x; player.z = z; player.y = 0; player.vy = 0;
    player.grounded = true; player.alive = true;
    player.barFlight = false; player.protectedUntil = 0; player.barSeq = 0;
    player.pivotSeq = 0; player.nearMissSeq = 0; player.clutchSeq = 0;
    player.shove.cooldown = 0;
  });
  return { game, ids, seed };
}

test('R19 pivot surge telegraphs, leaves a readable dodge and never forces a death', () => {
  const active = ROUND.island + ROTOR.finalDelay + ROTOR.finalDuration + DUEL.warning + 0.05;
  assert.equal(duelSurge(active).active, true);
  assert.equal(duelSurge(active).warning, false);
  const warning = active - DUEL.warning - 0.05;
  assert.equal(duelSurge(warning).warning, true);
  assert.equal(duelSurge(warning).active, false);

  // Two solid outer tiles remain at the first surge. A grounded center rider
  // is launched toward a deterministic solid tile and lands alive; no outer
  // tile is warning or gone.
  const launch = finalGame();
  const { game: launched, ids: [aId, bId] } = launch;
  const a = launched.players.get(aId);
  const b = launched.players.get(bId);
  launched.finalIslandCollapseStarted = true;
  launched.finalIslandIndex = 5;
  launched.finalIslandNextWarning = 999;
  const tile = id => launched.tiles.find(candidate => candidate.id === id);
  const suppressed = ['-1,0', '0,-1'];
  for (const id of suppressed) tile(id).status = 'gone';
  for (const id of ['0,1', '1,0', '0,0']) {
    tile(id).status = 'solid';
    tile(id).deadline = 0;
  }
  launched.elapsed = active - STEP;
  a.x = 0; a.z = 0; a.y = 0; a.vy = 0; a.grounded = true;
  b.x = 2; b.z = 0; b.y = 0; b.vy = 0; b.grounded = true;
  launched.input(aId, { x: 0, z: 0, jump: false });
  launched.input(bId, { x: 0, z: 0, jump: false });
  launched.tick();
  assert.equal(a.pivotSeq, 1);
  assert.equal(a.barSource, 'pivot');
  assert.equal(a.barFlight, true);
  assert.ok(a.protectedUntil > launched.elapsed);
  assert.equal(a.fallCause, 'Pivot surge');
  assert.equal(b.pivotSeq ?? 0, 0, 'an outer rider is not part of the center blast');
  for (let tick = 0; tick < 22 && !a.grounded && a.alive; tick++) {
    launched.input(aId, { x: 0, z: 0, jump: false });
    launched.tick();
  }
  assert.equal(a.alive, true, 'a blast with no input lands alive');
  assert.equal(a.grounded, true);
  assert.ok(Math.hypot(a.x, a.z) > 1, 'the rider lands on an outer tile');
  assert.equal(tile('0,1').status, 'solid');
  assert.ok(Math.abs(a.x) <= 1 && Math.abs(a.z - 2) <= 1, 'landing support is the chosen solid outer tile');
  assert.ok(a.clutchSeq >= 1, 'the forced landing is acknowledged as a clutch recovery');

  // Leaving the center square during the telegraph avoids the surge.
  const dodge = finalGame();
  const dGame = dodge.game;
  dGame.finalIslandCollapseStarted = true;
  dGame.finalIslandIndex = 5;
  dGame.finalIslandNextWarning = 999;
  for (const id of ['-1,0', '1,0', '0,-1']) dGame.tiles.find(candidate => candidate.id === id).status = 'gone';
  const dodger = dGame.players.get('p0');
  dGame.elapsed = active - STEP;
  dodger.x = 0; dodger.z = 1.5; dodger.y = 0; dodger.vy = 0; dodger.grounded = true;
  dGame.tick();
  assert.equal(dodger.pivotSeq ?? 0, 0);
  assert.equal(dodger.barFlight, false);
  assert.equal(dodger.alive, true);

  // With no solid outer refuge left, the third surge is silent and inert:
  // the center tile remains the only safe ground and is not treated as a
  // reason to force an unavoidable move.
  const late = finalGame();
  const lateGame = late.game;
  lateGame.finalIslandCollapseStarted = true;
  lateGame.finalIslandIndex = 5;
  lateGame.finalIslandNextWarning = 999;
  const lateTime = ROUND.island + ROTOR.finalDelay + ROTOR.finalDuration + ROUND.interval * 2 + DUEL.warning + 0.05;
  assert.equal(duelSurge(lateTime).active, true);
  for (const outer of lateGame.tiles.filter(candidate => Math.hypot(candidate.x, candidate.z) > 1)) {
    outer.status = 'warning';
    outer.deadline = lateTime + 4;
  }
  const latePlayer = lateGame.players.get('p0');
  lateGame.elapsed = lateTime - STEP;
  latePlayer.x = 0; latePlayer.z = 0; latePlayer.y = 0; latePlayer.vy = 0; latePlayer.grounded = true;
  lateGame.tick();
  assert.equal(latePlayer.pivotSeq ?? 0, 0);
  assert.equal(latePlayer.barFlight, false);
  assert.equal(latePlayer.alive, true);

  // The renderer telegraphs only while a solid outer destination exists.
  const draw = hazardView(new THREE.Scene());
  const solidState = {
    phase: 'playing', elapsed: active, zone: 2.2, hazard: null, rotating: false,
    sweep: sweepAngle(active), bridge: 0, finalIslandCollapseStarted: true,
    tiles: [
      { id: '0,0', x: 0, z: 0, status: 'solid' },
      { id: '0,1', x: 0, z: 2, status: 'solid' },
      { id: '0,-1', x: 0, z: -2, status: 'gone' }
    ]
  };
  assert.match(draw(solidState, new Map()), /PIVOT SURGE · LEAVE CENTER/);
  const warningState = { ...solidState, elapsed: warning + 0.6 };
  assert.match(draw(warningState, new Map()), /PIVOT SURGE · LEAVE CENTER IN 1/);
  const noRefuge = {
    ...solidState,
    tiles: solidState.tiles.map(tile => tile.id === '0,1' ? { ...tile, status: 'warning' } : tile)
  };
  assert.doesNotMatch(draw(noRefuge, new Map()), /PIVOT SURGE/);
});

test('R19 near-miss and clutch counters stay cosmetic and drive local feedback', () => {
  const { game, ids: [id] } = finalGame({ styles: ['active', 'active'] });
  const gamePlayer = game.players.get(id);
  game.finalIslandCollapseStarted = true;
  game.finalIslandIndex = 5;
  game.finalIslandNextWarning = 999;
  for (const tile of game.tiles) if (tile.id !== '0,0') tile.status = 'gone';
  game.elapsed = ROUND.continuous + 0.1;
  gamePlayer.x = 0; gamePlayer.z = 0; gamePlayer.y = 0; gamePlayer.vy = 0; gamePlayer.grounded = true;
  const before = clone(game.snapshot());
  game.input(id, { x: 0, z: 0, jump: true });
  game.tick();
  assert.equal(rotorActive(game.elapsed), true);
  assert.equal(gamePlayer.barSeq ?? 0, 0, 'the jump clears grounded bar contact');
  assert.equal(gamePlayer.nearMissSeq, 1);
  const nearMissSnapshot = clone(game.snapshot());
  const beforePlayer = before.players.find(player => player.id === id);
  const afterPlayer = nearMissSnapshot.players.find(player => player.id === id);
  assert.ok(playerFeedback(beforePlayer, afterPlayer).includes('nearMiss'));
  // The guard prevents the same airborne jump from incrementing every tick.
  for (let tick = 0; tick < 4; tick++) game.tick();
  assert.equal(gamePlayer.nearMissSeq, 1);
  // No score or movement effect is derived from the counters.
  assert.equal(gamePlayer.alive, true);
  assert.equal(game.winner, '');
});

test('R19 connected fracture sink lasts about a second while support ends at the deadline', () => {
  const fracture = { id: 'fx', x: 0, z: 0, tiles: ['0,0', '0,1', '1,0'], deadline: 10, start: 6, radius: 2 };
  const atDeadline = sectionPose(fracture, 10);
  assert.equal(atDeadline.warning, false);
  assert.equal(atDeadline.sink, 0);
  assert.equal(atDeadline.gap, 0);
  const midSink = sectionPose(fracture, 10.5);
  assert.ok(midSink.sink > 0.4 && midSink.sink < 0.6);
  assert.ok(midSink.gap > 0);
  const almostGone = sectionPose(fracture, 10.95);
  assert.ok(almostGone.sink < 1);
  const gone = sectionPose(fracture, 11.05);
  assert.equal(gone.sink, 1);
  // The queued section splash waits for the visible one-second descent.
  const clock = new ArenaClock();
  assert.equal(clock.splash('section:fx@10', 10, 10.99, 1), false);
  assert.equal(clock.splash('section:fx@10', 10, 11.01, 1), true);
  assert.equal(clock.splash('section:fx@10', 10, 11.56, 1), false);
  // Default collision splash timing remains unchanged for single tiles.
  const legacy = new ArenaClock();
  assert.equal(legacy.splash('legacy', 4, 4.44), false);
  assert.equal(legacy.splash('legacy', 4, 4.45), true);
});

// Ordinary-input measurement controllers for the final showdown. They only
// send x/z/jump/shove through Game.input at the 20 Hz step; none reads private
// state or changes movement, knockback, cooldowns or elimination rules.
function makeController(style) {
  return function step(game, player, all) {
    if (style === 'idle') {
      game.input(player.id, { x: 0, z: 0, jump: false });
      return;
    }
    const x0 = player.x, z0 = player.z;
    const tileUnder = (x, z) => game.tiles.find(tile =>
      tile.status !== 'gone' && Math.abs(tile.x - x) <= 1 && Math.abs(tile.z - z) <= 1);
    const supported = (x, z) => Math.hypot(x, z) <= game.zone && !!tileUnder(x, z);
    const isCenter = (x, z) => Math.abs(x) <= 1 && Math.abs(z) <= 1;
    const under = tileUnder(player.x, player.z);
    const center = isCenter(player.x, player.z);
    const radius = Math.hypot(player.x, player.z);
    const margin = game.zone - radius;
    const surge = duelSurge(game.elapsed);
    const solidTiles = game.tiles.filter(tile => tile.status === 'solid' && Math.hypot(tile.x, tile.z) < game.zone - 0.02);
    const outerTiles = solidTiles.filter(tile => Math.hypot(tile.x, tile.z) > 1.5);
    const centerTile = solidTiles.find(tile => Math.hypot(tile.x, tile.z) < 1.5);
    const onWarning = under?.status === 'warning';
    const warnTime = onWarning ? under.deadline - game.elapsed : Infinity;
    const surgePhase = (surge.warning || surge.active) && game.finalIslandCollapseStarted && outerTiles.length > 0;
    const rivals = all.filter(other => other !== player && other.alive);
    let x = 0, z = 0, jump = false, shove = false;

    const barThreat = (px, pz, horizon = 5) => {
      for (let lead = 1; lead <= horizon; lead++) {
        const time = game.elapsed + lead * STEP;
        if (!rotorActive(time)) continue;
        const angle = sweepAngle(time);
        const across = pz * Math.cos(angle) - px * Math.sin(angle) - sweepOffset(time);
        const along = px * Math.cos(angle) + pz * Math.sin(angle);
        if (Math.abs(across) < BAR.halfWidth + 0.14 && Math.abs(along) < Math.min(BAR.halfLength, game.zone)) return true;
      }
      return false;
    };
    const moveTo = (tx, tz, stop = 0.04) => {
      const dx = tx - player.x, dz = tz - player.z, distance = Math.hypot(dx, dz);
      if (distance > stop) {
        const speed = Math.min(1, distance / (6 * STEP));
        x = dx / distance * speed; z = dz / distance * speed;
      }
    };
    const chooseSafe = pool => {
      let best = null, score = Infinity;
      for (const tile of pool) {
        let value = Math.hypot(tile.x - player.x, tile.z - player.z);
        if (style === 'cautious') value += Math.hypot(tile.x, tile.z) * 0.35;
        for (const rival of rivals) {
          if (Math.hypot(rival.x - tile.x, rival.z - tile.z) < 1.1) value += style === 'active' ? 0.25 : 1.5;
        }
        if (value < score) { score = value; best = tile; }
      }
      return best;
    };
    const ticksToLand = rival => {
      if (rival.grounded) return 0;
      let y = rival.y, vy = rival.vy, ticks = 0;
      while (y > 0 && ticks < 120) { vy -= 18 * STEP; y += vy * STEP; ticks++; }
      return ticks;
    };

    if (player.barFlight) {
      const safe = solidTiles.slice().sort((left, right) =>
        Math.hypot(left.x - player.x, left.z - player.z) - Math.hypot(right.x - player.x, right.z - player.z))[0];
      if (safe) moveTo(safe.x * 0.8, safe.z * 0.8, 0.08);
      game.input(player.id, { x, z, jump: false });
      return;
    }

    let dodge = null;
    for (const other of all) {
      if (other === player || !other.alive || !other.shove.windup) continue;
      const dx = player.x - other.x, dz = player.z - other.z, distance = Math.hypot(dx, dz);
      if (distance < 2.3 && distance > 0.01 &&
          dx * Math.sin(other.shove.facing) + dz * Math.cos(other.shove.facing) >= distance * 0.6) {
        dodge = { x: -Math.cos(other.shove.facing), z: Math.sin(other.shove.facing), strike: other.shove.windup <= 2 };
        break;
      }
    }

    if (surgePhase) {
      if (center) {
        const best = chooseSafe(outerTiles);
        if (best) moveTo(best.x * 0.88, best.z * 0.88);
      } else if (onWarning) {
        const best = chooseSafe(outerTiles) || centerTile;
        if (best) moveTo(best.x * 0.86, best.z * 0.86);
        if (warnTime < 0.55 && player.grounded) jump = true;
      } else if (!under) {
        const best = chooseSafe(solidTiles);
        if (best) moveTo(best.x * 0.86, best.z * 0.86);
      } else if (margin < 0.08) {
        moveTo(under.x * 0.7, under.z * 0.7);
        if (player.grounded && margin < 0.03) jump = true;
      } else if (style === 'active' && rivals.length) {
        const rival = rivals.reduce((left, right) =>
          Math.hypot(left.x - player.x, left.z - player.z) <= Math.hypot(right.x - player.x, right.z - player.z) ? left : right);
        const dx = rival.x - player.x, dz = rival.z - player.z, distance = Math.hypot(dx, dz);
        if (player.grounded && player.shove.cooldown === 0 && player.shove.windup === 0 &&
            distance < 2.15 && distance > 0.15 && rival.grounded && rival.protectedUntil < game.elapsed) {
          x = dx / distance; z = dz / distance; shove = true;
        }
      }
      if (player.shove.windup > 0) { x = 0; z = 0; }
    } else if (onWarning) {
      const best = chooseSafe(solidTiles.filter(tile => tile !== under));
      if (best) moveTo(best.x * 0.86, best.z * 0.86);
      if (warnTime < 0.55 && player.grounded) jump = true;
    } else if (!under) {
      const best = chooseSafe(solidTiles);
      if (best) moveTo(best.x * 0.86, best.z * 0.86);
    } else if (margin < 0.08) {
      moveTo(under.x * 0.7, under.z * 0.7);
      if (player.grounded && margin < 0.03) jump = true;
    } else if (style === 'cautious') {
      if (center) {
        if (game.elapsed < ROUND.island) moveTo(0, 0);
        else moveTo(Math.cos(game.elapsed * 0.35) * 0.28, Math.sin(game.elapsed * 0.35) * 0.28, 0.08);
      } else if (centerTile) moveTo(centerTile.x * 0.45, centerTile.z * 0.45);
    } else if (style === 'active' && rivals.length) {
      const rival = rivals.reduce((left, right) =>
        Math.hypot(left.x - player.x, left.z - player.z) <= Math.hypot(right.x - player.x, right.z - player.z) ? left : right);
      const dx = rival.x - player.x, dz = rival.z - player.z, distance = Math.hypot(dx, dz);
      const canShove = player.grounded && player.shove.cooldown === 0 && player.shove.windup === 0 && rival.alive;
      const landTicks = ticksToLand(rival);
      let attack = false, aimX = dx, aimZ = dz;
      if (canShove && distance < 2.15 && distance > 0.15 && rival.grounded && rival.protectedUntil < game.elapsed) {
        attack = true;
      } else if (canShove && distance < 2.2 && distance > 0.15 && !rival.grounded && landTicks === 8 &&
                 rival.protectedUntil < game.elapsed + landTicks * STEP + 0.05) {
        attack = true;
        let rx = rival.x, rz = rival.z, lx = rival.launchX ?? 0, lz = rival.launchZ ?? 0;
        for (let tick = 0; tick < landTicks; tick++) { rx += lx * STEP; rz += lz * STEP; lx *= 0.83; lz *= 0.83; }
        aimX = rx - player.x; aimZ = rz - player.z;
      }
      const stepX = x0 + (dx / (distance || 1)) * 6 * STEP * 2;
      const stepZ = z0 + (dz / (distance || 1)) * 6 * STEP * 2;
      const nextUnder = tileUnder(stepX, stepZ);
      const safeTarget = nextUnder?.status === 'solid' && !isCenter(stepX, stepZ);
      if (attack && !barThreat(player.x, player.z, 7)) {
        const length = Math.hypot(aimX, aimZ) || 1;
        x = aimX / length; z = aimZ / length; shove = true;
      } else if (player.shove.windup > 0) {
        x = 0; z = 0;
      } else if (distance > 1.5 && safeTarget && !barThreat(player.x, player.z, 5)) {
        x = dx / distance; z = dz / distance;
      } else if (distance < 1.0) {
        x = -dx / distance; z = -dz / distance;
      } else {
        const angle = Math.atan2(player.z, player.x) + 0.5;
        moveTo(Math.cos(angle) * Math.min(0.6, radius), Math.sin(angle) * Math.min(0.6, radius));
      }
      if (player.shove.windup > 0) { x = 0; z = 0; }
    }

    if (dodge) {
      if (dodge.strike && player.grounded) jump = true;
      else if (!shove && !player.shove.windup) {
        const nx = x0 + dodge.x * 6 * STEP * 2, nz = z0 + dodge.z * 6 * STEP * 2;
        if (supported(nx, nz) && !barThreat(nx, nz, 3) && !(surgePhase && isCenter(nx, nz) && outerTiles.length)) {
          x = dodge.x; z = dodge.z;
        }
      }
    }
    if (player.grounded && (barThreat(x0, z0, 5) || barThreat(x0 + x * 6 * STEP, z0 + z * 6 * STEP, 4))) jump = true;
    if ((x || z) && player.y >= 0) {
      const nx = x0 + x * 6 * STEP * 3, nz = z0 + z * 6 * STEP * 3;
      if (!supported(nx, nz) && !onWarning) { x = 0; z = 0; }
      if (surgePhase && outerTiles.length && !center && isCenter(nx, nz)) { x = 0; z = 0; }
      const future = tileUnder(nx, nz);
      if (future?.status === 'warning' && !onWarning) { x = 0; z = 0; }
    }
    const magnitude = Math.hypot(x, z);
    if (magnitude > 1) { x /= magnitude; z /= magnitude; }
    game.input(player.id, { x, z, jump, shove });
  };
}

function measureFinal(seed, styles) {
  const { game, ids } = finalGame({ random: seededRandom(seed), styles, seed });
  const controllers = styles.map(makeController);
  for (let tick = 0; tick < 2000 && game.phase === 'playing'; tick++) {
    const all = [...game.players.values()];
    ids.forEach((id, index) => {
      const player = game.players.get(id);
      if (player?.alive) controllers[index](game, player, all);
    });
    game.tick();
  }
  return {
    game,
    ids,
    winner: game.winner,
    reason: game.resultReason,
    causes: ids.map(id => {
      const player = game.players.get(id);
      return player.alive ? 'Survived' : player.reason;
    }),
    shoves: ids.map(id => ({ ...game.players.get(id).shove }))
  };
}

test('R19 ordinary final-phase controllers show active viability and no passive idle dominance', () => {
  const seeds = Array.from({ length: 24 }, (_, index) => index + 1);

  // Idle never survives the final phase, whichever starting tile it receives.
  for (const styles of [['active', 'idle'], ['idle', 'active']]) {
    for (const seed of seeds) {
      const result = measureFinal(seed, styles);
      assert.equal(result.reason, 'last_survivor');
      assert.equal(result.winner, styles[0] === 'active' ? 'p0' : 'p1');
      assert.equal(result.causes[styles.indexOf('idle')] !== 'Survived', true);
    }
  }
  for (const styles of [['cautious', 'idle'], ['idle', 'cautious']]) {
    for (const seed of seeds) {
      const result = measureFinal(seed, styles);
      assert.equal(result.reason, 'last_survivor');
      assert.equal(result.winner, styles[0] === 'cautious' ? 'p0' : 'p1');
    }
  }

  // Active versus cautious is a real duel: active riders are not eliminated by
  // rotor, gap, pivot or shove mechanics across all sampled seeds, they land
  // shoves, and outcomes stay survival-exhaustion/last-survivor only.
  let activeHits = 0;
  let activeAttempts = 0;
  for (const styles of [['active', 'cautious'], ['cautious', 'active']]) {
    const activeIndex = styles.indexOf('active');
    for (const seed of seeds) {
      const result = measureFinal(seed, styles);
      assert.ok(['last_survivor', 'arena_exhaustion_draw'].includes(result.reason));
      assert.ok(['Survived', 'Arena exhausted', 'Bumped off'].includes(result.causes[activeIndex]),
        `unexpected active elimination: ${result.causes[activeIndex]}`);
      activeAttempts += result.shoves[activeIndex].attempts;
      activeHits += result.shoves[activeIndex].hits;
    }
  }
  assert.ok(activeAttempts > 0, 'active controller issues ordinary shove inputs');
  assert.ok(activeHits > 0, 'readable shove openings land in the final showdown');
});
