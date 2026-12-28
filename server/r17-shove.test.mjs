import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, SHOVE, STEP } from './game.ts';
import { Motion } from '../src/motion.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const push = { x: 0, z: 0, jump: false, shove: true };
const wait = { x: 0, z: 0, jump: false };
const clone = value => JSON.parse(JSON.stringify(value));

function duel(elapsed = 2) {
  const game = new Game(() => 0.5);
  game.phase = 'playing';
  game.elapsed = elapsed;
  game.nextEvent = 999;
  game.collapseClock = 999;
  const a = game.add('a', 'A');
  const b = game.add('b', 'B');
  a.x = 0; a.z = -0.8; a.angle = 0;
  b.x = 0; b.z = 0.8; b.angle = Math.PI;
  return { game, a, b };
}

test('R17 shove impact is a front-loaded, directional, bounded burst shared in the snapshot', () => {
  const { game, a, b } = duel();
  const steps = [];
  let guardAtStrike = 0, cooldownAfterStart = 0;
  for (let tick = 1; tick <= 14; tick++) {
    if (tick === 1) game.input(a.id, push);
    const before = b.z;
    game.tick();
    steps.push(Number((b.z - before).toFixed(6)));
    if (tick === 1) cooldownAfterStart = a.shove.cooldown;
    if (tick === 8) guardAtStrike = b.shove.guard;
  }
  assert.deepEqual(steps.slice(0, 7), [0, 0, 0, 0, 0, 0, 0], 'no impulse before the committed wind-up resolves');
  assert.deepEqual(steps.slice(7, 11), [...SHOVE.knock], 'four decaying impulse steps follow the strike');
  assert.ok(SHOVE.knock[0] > SHOVE.knock[SHOVE.knock.length - 1] * 2, 'first impact step carries the punch');
  assert.ok(steps.slice(11).every(step => step === 0), 'knockback stops after the burst');
  assert.ok(close(b.z - 0.8, SHOVE.knock.reduce((sum, step) => sum + step, 0)));
  assert.ok(b.z - 0.8 <= 1.13, 'bounded impulse preserves the existing regression bound');
  assert.equal(b.shove.hit, 1);
  assert.equal(a.shove.hits, 1);
  assert.equal(a.shove.attempts, 1);
  assert.equal(b.shove.hitX, 0);
  assert.equal(b.shove.hitZ, 1);
  assert.ok(close(guardAtStrike, SHOVE.guard));
  assert.ok(close(cooldownAfterStart, SHOVE.cooldown));
  const snap = clone(game.snapshot());
  const target = snap.players.find(player => player.id === b.id);
  assert.equal(target.shove.hit, 1);
  assert.equal(target.shove.hitX, 0);
  assert.equal(target.shove.hitZ, 1);
  assert.equal(target.shove.knock, SHOVE.knock.length);
});

test('R17 a sidestep or a strike-tick jump avoids the hit and a whiff still costs cooldown', () => {
  const side = duel();
  for (let tick = 1; tick <= 14; tick++) {
    if (tick === 1) side.game.input(side.a.id, push);
    if (tick >= 2 && tick <= 8) side.game.input(side.b.id, { x: 1, z: 0, jump: false });
    else side.game.input(side.b.id, wait);
    side.game.tick();
  }
  assert.equal(side.a.shove.attempts, 1);
  assert.equal(side.a.shove.hits, 0, 'the committed cone can be sidestepped during the wind-up');
  assert.equal(side.b.shove.hit, 0);
  assert.equal(side.b.z, 0.8);
  assert.ok(side.a.shove.cooldown > 0);
  side.game.input(side.a.id, push);
  side.game.tick();
  assert.equal(side.a.shove.windup, 0, 'spamming during cooldown cannot start a second wind-up');
  assert.equal(side.a.shove.attempts, 1);

  const jump = duel();
  for (let tick = 1; tick <= 14; tick++) {
    if (tick === 1) jump.game.input(jump.a.id, push);
    if (tick === 8) jump.game.input(jump.b.id, { x: 0, z: 0, jump: true });
    else jump.game.input(jump.b.id, wait);
    jump.game.tick();
  }
  assert.equal(jump.a.shove.hits, 0);
  assert.equal(jump.b.shove.hit, 0);
  assert.equal(jump.b.shove.dodges, 1);
  assert.equal(jump.b.z, 0.8, 'jumping on the strike tick clears the whole impulse');
});

test('R17 attacker facing stays committed while repositioning during the wind-up', () => {
  const { game, a } = duel();
  game.input(a.id, push);
  game.tick();
  assert.equal(a.shove.windup, SHOVE.windup);
  assert.equal(a.shove.facing, 0);
  for (let tick = 0; tick < 6; tick++) {
    game.input(a.id, { x: 1, z: 0, jump: false });
    game.tick();
  }
  assert.ok(a.angle > 1, 'movement changes the walking direction while the shove is committed');
  assert.equal(a.shove.facing, 0, 'the telegraphed cone does not silently re-aim mid-wind-up');
  game.input(a.id, wait);
  game.tick();
  assert.equal(a.shove.windup, 0);
});

test('R17 steering bends knockback and a late jump cancels the remaining slide', () => {
  const full = (() => {
    const { game, a, b } = duel();
    for (let tick = 1; tick <= 14; tick++) {
      game.input(a.id, tick === 1 ? push : wait);
      game.input(b.id, wait);
      game.tick();
    }
    return b.z - 0.8;
  })();
  const run = (reaction) => {
    const { game, a, b } = duel();
    for (let tick = 1; tick <= 14; tick++) {
      game.input(a.id, tick === 1 ? push : wait);
      reaction(game, b, tick);
      game.tick();
    }
    return { total: b.z - 0.8, b };
  };
  const react = run((game, b, tick) => {
    game.input(b.id, tick >= 9 && tick <= 11 ? { x: 0, z: -1, jump: false } : wait);
  });
  assert.ok(react.total > 0 && react.total < full * 0.6, 'moving against the slide reduces but cannot erase a committed hit');
  const brace = run((game, b, tick) => {
    game.input(b.id, tick >= 8 && tick <= 11 ? { x: 0, z: -1, jump: false } : wait);
  });
  assert.ok(brace.total > 0 && brace.total < react.total, 'early counter-steer removes most of the push');
  const lateJump = run((game, b, tick) => {
    game.input(b.id, tick === 9 ? { x: 0, z: 0, jump: true } : wait);
  });
  assert.ok(lateJump.total > 0 && lateJump.total < full, 'jumping after the first step cancels all remaining drift');
  assert.ok(close(lateJump.total, SHOVE.knock[0]));
  assert.ok(lateJump.b.y > 0);
});

test('R17 cooldown blocks spam and cannot buffer repeated shove attempts', () => {
  const { game, a } = duel();
  const attempts = [];
  let last = 0;
  for (let tick = 1; tick <= 120; tick++) {
    game.input(a.id, push);
    game.tick();
    if (a.shove.windup > 0 && a.shove.cooldown <= 0) {
      assert.fail('a wind-up started without paying the cooldown');
    }
    if (a.shove.attempts !== last) {
      last = a.shove.attempts;
      attempts.push(tick);
    }
  }
  assert.equal(attempts.length, 3, 'only one attempt per cooldown in six seconds');
  const minimumGap = Math.floor(SHOVE.cooldown / STEP);
  assert.ok(attempts[1] - attempts[0] >= minimumGap);
  assert.ok(attempts[2] - attempts[1] >= minimumGap);
});

test('R17 chain-hit guard blocks the second strike, expires, and simultaneous hits never stack', () => {
  const chain = duel();
  const c = chain.game.add('c', 'C');
  c.x = 1.6; c.z = 0.8; c.angle = -Math.PI / 2;
  let secondGuard = 0;
  for (let tick = 1; tick <= 75; tick++) {
    if (tick === 1) chain.game.input(chain.a.id, push);
    if (tick === 7 || tick === 61) chain.game.input(c.id, push);
    chain.game.tick();
    if (tick === 14) {
      assert.equal(c.shove.windup, 0, 'first rival strike resolved during the guard');
      assert.equal(c.shove.hits, 0, 'guard blocks the chain hit');
      assert.equal(chain.b.shove.hit, 1);
      assert.ok(close(chain.b.shove.guard, 1.05));
    }
    if (tick === 68) secondGuard = chain.b.shove.guard;
  }
  assert.equal(c.shove.attempts, 2);
  assert.equal(c.shove.hits, 1, 'the same attacker can hit again only after the guard expires');
  assert.equal(chain.b.shove.hit, 2);
  assert.ok(close(secondGuard, SHOVE.guard), 'the second hit starts a fresh guard');

  const gank = duel();
  const d = gank.game.add('d', 'D');
  // Two attackers both face +z from behind the target on the same strike tick.
  gank.a.x = -0.5; gank.a.z = -0.35; gank.a.angle = 0;
  d.x = 0.5; d.z = -0.35; d.angle = 0;
  gank.game.input(gank.a.id, push);
  gank.game.input(d.id, push);
  for (let tick = 1; tick <= 14; tick++) gank.game.tick();
  assert.equal(gank.a.shove.hits, 1);
  assert.equal(d.shove.hits, 1);
  assert.equal(gank.b.shove.hit, 1, 'two simultaneous strikers count as one hit');
  assert.ok(close(gank.b.z - 0.8, SHOVE.knock.reduce((sum, step) => sum + step, 0)));
  assert.equal(gank.b.shove.hitX, 0);
  assert.equal(gank.b.shove.hitZ, 1);
});

test('R17 a shove can feed an active rotor or unsafe gap, and jumping still escapes it', () => {
  const rotor = duel(24);
  const angle = 24 * (0.65 + 24 / 450);
  const nx = -Math.sin(angle), nz = Math.cos(angle);
  rotor.b.x = nx * -0.5; rotor.b.z = nz * -0.5;
  rotor.a.x = nx * -1.5; rotor.a.z = nz * -1.5;
  rotor.a.angle = Math.atan2(nx, nz);
  for (let tick = 1; tick <= 9; tick++) {
    rotor.game.input(rotor.a.id, tick === 1 ? push : wait);
    rotor.game.tick();
  }
  assert.equal(rotor.b.shove.hit, 1);
  assert.equal(rotor.b.barSeq, 1, 'the slide crosses the live bar on the next physics step');
  assert.equal(rotor.b.barSource, 'rotor');
  assert.equal(rotor.b.barFlight, true);
  assert.ok(rotor.b.alive);

  const escape = duel(24);
  escape.b.x = nx * -0.5; escape.b.z = nz * -0.5;
  escape.a.x = nx * -1.5; escape.a.z = nz * -1.5;
  escape.a.angle = Math.atan2(nx, nz);
  for (let tick = 1; tick <= 9; tick++) {
    escape.game.input(escape.a.id, tick === 1 ? push : wait);
    escape.game.input(escape.b.id, tick === 8 ? { x: 0, z: 0, jump: true } : wait);
    escape.game.tick();
  }
  assert.equal(escape.b.shove.hit, 0, 'jumping on the strike tick also avoids the rotor feed');
  assert.equal(escape.b.barSeq ?? 0, 0);
  assert.ok(escape.b.alive && escape.b.y > 0);

  const edge = duel();
  edge.game.tiles = [{ id: '0,0', x: 0, z: 0, status: 'solid', deadline: 0 }];
  edge.b.x = 0.8; edge.b.z = 0; edge.b.angle = 0;
  edge.a.x = -0.2; edge.a.z = 0; edge.a.angle = Math.PI / 2;
  for (let tick = 1; tick <= 30 && edge.b.alive; tick++) {
    edge.game.input(edge.a.id, tick === 1 ? push : wait);
    edge.game.tick();
  }
  assert.equal(edge.b.alive, false);
  assert.equal(edge.b.reason, 'Shoved off');

  const edgeEscape = duel();
  edgeEscape.game.tiles = [{ id: '0,0', x: 0, z: 0, status: 'solid', deadline: 0 }];
  edgeEscape.b.x = 0.8; edgeEscape.b.z = 0; edgeEscape.b.angle = 0;
  edgeEscape.a.x = -0.2; edgeEscape.a.z = 0; edgeEscape.a.angle = Math.PI / 2;
  for (let tick = 1; tick <= 30 && edgeEscape.b.alive; tick++) {
    edgeEscape.game.input(edgeEscape.a.id, tick === 1 ? push : wait);
    edgeEscape.game.input(edgeEscape.b.id, tick === 8 ? { x: 0, z: 0, jump: true } : wait);
    edgeEscape.game.tick();
  }
  assert.equal(edgeEscape.b.alive, true, 'a strike-tick jump avoids being shoved into the gap');
  assert.equal(edgeEscape.b.shove.hit, 0);
});

test('R17 hit sequence, direction, impulse and guard stay synchronized through snapshots and reconciliation', () => {
  const { game, a, b } = duel();
  const motionA = new Motion();
  const motionB = new Motion();
  const initial = clone(game.snapshot());
  motionA.receive(initial, a.id, 0);
  motionB.receive(clone(initial), b.id, 0);

  game.input(a.id, push);
  game.tick();
  const windup = clone(game.snapshot());
  motionA.receive(windup, a.id, 100);
  motionB.receive(clone(windup), b.id, 100);
  assert.equal(motionA.local.shove.windup, SHOVE.windup, 'the wind-up is visible to the attacker client');
  assert.equal(motionB.local.shove.hit, 0, 'client prediction does not invent a hit before authority');
  motionB.submit({ x: 0, z: 0, jump: false });
  assert.equal(motionB.local.shove.hit, 0, 'local prediction keeps authoritative hit counters untouched');

  for (let tick = 2; tick <= 8; tick++) game.tick();
  assert.equal(b.shove.hit, 1);
  const hit = clone(game.snapshot());
  motionA.receive(hit, a.id, 400);
  motionB.receive(clone(hit), b.id, 400);
  const viewA = motionA.state.players.find(player => player.id === b.id);
  const viewB = motionB.local;
  for (const mirror of [viewA, viewB]) {
    assert.equal(mirror.shove.hit, 1);
    assert.equal(mirror.shove.hitX, 0);
    assert.equal(mirror.shove.hitZ, 1);
    assert.equal(mirror.shove.guard, SHOVE.guard);
    assert.ok(close(mirror.shove.dx, 0));
    assert.ok(close(mirror.shove.dz, SHOVE.knock[1]));
    assert.ok(close(mirror.x, b.x));
    assert.ok(close(mirror.z, b.z));
  }

  const packet = motionB.submit({ x: 0, z: -1, jump: false });
  game.input(b.id, packet);
  game.tick();
  const next = clone(game.snapshot());
  motionA.receive(next, a.id, 450);
  motionB.receive(clone(next), b.id, 450);
  const reconciled = motionB.local;
  assert.equal(motionB.pending.length, 0, 'snapshot acknowledgment retires the predicted packet');
  assert.ok(close(reconciled.x, b.x));
  assert.ok(close(reconciled.z, b.z), 'authoritative knockback plus steering reconciles the predicted position');
  assert.equal(reconciled.shove.hit, 1);
  assert.ok(reconciled.shove.guard < SHOVE.guard);
  const remote = motionA.state.players.find(player => player.id === b.id);
  assert.ok(close(remote.x, b.x) && close(remote.z, b.z));
});
