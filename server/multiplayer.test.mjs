import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { Client } from '@colyseus/sdk';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(fn, description, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const result = fn(); if (result) return result; await delay(25); }
  throw new Error(`Timed out waiting for ${description}`);
}
function watch(room) {
  const tracker = { current: null };
  room.onMessage('snapshot', snapshot => { tracker.current = snapshot; });
  return tracker;
}

test('real clients: capacity, start, reconnection, elimination and rematch', { timeout: 65000 }, async t => {
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { output += data; });
  const rooms = [];
  t.after(async () => {
    await Promise.race([Promise.allSettled(rooms.filter(room => room.connection.isOpen).map(room => room.leave())), delay(1000)]);
    child.kill('SIGKILL');
  });
  await waitFor(() => output.includes('"event":"listening"') || (child.exitCode !== null && (()=>{throw new Error(output)})()), 'server startup');
  const invalid = await fetch(`http://127.0.0.1:${port}/room/%`);
  assert.equal(invalid.status, 400);
  const client = new Client(`ws://127.0.0.1:${port}`);
  const host = await client.create('island', { name: 'Host' }); rooms.push(host);
  const hostState = watch(host);
  const initial = await waitFor(() => hostState.current, 'room snapshot');
  const lookup = await (await fetch(`http://127.0.0.1:${port}/room/${initial.code}`)).json();
  assert.equal(lookup.roomId, host.roomId, 'room code resolves to the created room');
  const guest = await client.joinById(lookup.roomId, { name: 'Guest' }); rooms.push(guest);
  const guestState = watch(guest);
  for (let i=0; i<4; i++) { const room = await client.joinById(host.roomId, { name:`Extra ${i}` }); rooms.push(room); watch(room); }
  await waitFor(() => hostState.current?.players.length === 6, 'six players');
  await assert.rejects(client.joinById(host.roomId, { name:'Seventh' }));
  const third = rooms[2];
  for (const room of rooms.splice(3)) await room.leave();
  await waitFor(() => hostState.current?.players.length === 3, 'three players');
  host.send('start');
  await delay(150);
  assert.equal(hostState.current.phase,'lobby');
  guest.send('ready');
  third.send('ready');
  await waitFor(()=>hostState.current.players.find(p=>p.id===guest.sessionId)?.ready&&hostState.current.players.find(p=>p.id===third.sessionId)?.ready,'guest and third ready');
  host.send('start');
  await waitFor(() => hostState.current?.phase === 'playing' && guestState.current?.phase === 'playing', 'both players start', 8000);
  await waitFor(() => hostState.current.hazard && guestState.current.hazard, 'shared hazard warning', 16000);
  assert.deepEqual(hostState.current.hazard, guestState.current.hazard);
  guest.send('winner', { winner: guest.sessionId });
  await delay(150);
  assert.equal(hostState.current.phase, 'playing', 'clients cannot declare a winner');
  const token = guest.reconnectionToken, guestId = guest.sessionId;
  guest.connection.close(4001);
  rooms.splice(rooms.indexOf(guest), 1);
  await waitFor(() => hostState.current?.players.find(p=>p.id===guestId)?.connected === false, 'disconnect');
  const reconnected = await client.reconnect(token); rooms.push(reconnected);
  const reconnectState = watch(reconnected);
  await waitFor(() => hostState.current?.players.find(p=>p.id===guestId)?.connected === true && reconnectState.current, 'reconnection');
  assert.equal(reconnected.sessionId, guestId);
  // The host remains stationary while the guest walks off the island.
  reconnected.send('input', { x:-1, z:0, jump:false });
  third.send('input', { x:-1, z:0, jump:false });
  const result = await waitFor(() => hostState.current?.phase === 'result' && hostState.current, 'elimination and result', 6000);
  assert.equal(result.winner, host.sessionId);
  assert.equal(result.players.find(p=>p.id===guestId).alive, false);
  assert.equal(result.players.find(p=>p.id===host.sessionId).alive, true);
  host.send('rematch');
  await waitFor(() => hostState.current?.players.find(p=>p.id===host.sessionId)?.ready, 'host vote');
  assert.equal(hostState.current.phase, 'result');
  host.send('rematch');
  await waitFor(() => hostState.current?.players.find(p=>p.id===host.sessionId)?.ready === false, 'host cancels rematch vote');
  host.send('rematch');
  await waitFor(() => hostState.current?.players.find(p=>p.id===host.sessionId)?.ready, 'host votes again');
  reconnected.send('rematch');
  await waitFor(() => hostState.current?.players.find(p=>p.id===host.sessionId)?.ready && hostState.current?.players.find(p=>p.id===guestId)?.ready, 'two rematch votes');
  assert.equal(hostState.current.phase,'result');
  await third.leave();
  const restart = await waitFor(() => hostState.current?.phase === 'countdown' && hostState.current?.players.length===2 ? hostState.current : null, 'rematch starts after unready player leaves');
  assert.ok(restart.players.every(p=>p.alive && !p.ready));

  await host.leave();
  const afterHostLeave = await waitFor(
    () => reconnectState.current?.phase === 'lobby' &&
      reconnectState.current.players.length === 1 &&
      reconnectState.current.host === reconnected.sessionId ? reconnectState.current : null,
    'remaining guest becomes host and returns to lobby'
  );
  assert.equal(afterHostLeave.players[0].id, reconnected.sessionId);
  await reconnected.leave();

  const expiryHost = await client.create('island', { name: 'Expiry Host' }); rooms.push(expiryHost);
  const expiryHostState = watch(expiryHost);
  await waitFor(() => expiryHostState.current, 'expiry room snapshot');
  const expiryGuest = await client.joinById(expiryHost.roomId, { name: 'Expiry Guest' }); rooms.push(expiryGuest);
  await waitFor(() => expiryHostState.current?.players.some(p => p.id === expiryGuest.sessionId && p.connected), 'expiry guest joined');
  const expiredToken = expiryGuest.reconnectionToken;
  expiryGuest.connection.close(4002);
  await waitFor(() => expiryHostState.current?.players.some(p => p.id === expiryGuest.sessionId && !p.connected), 'expiry guest disconnected');
  await waitFor(() => expiryHostState.current?.players.length === 1, 'expired reconnect removed from room', 26000);
  await assert.rejects(client.reconnect(expiredToken), 'expired reconnection token must not restore a stale session');
});
