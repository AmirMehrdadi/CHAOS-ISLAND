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

test('QA-04 host exits during vote, countdown reconnect pauses, lone survivor can regroup', { timeout: 65000 }, async t => {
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
  const third=await client.joinById(host.roomId,{name:'Third'});
  rooms.push(third);
  const state=watch(third);
  await waitFor(()=>state.current?.players.length===3,'three members');
  guest.send('ready');
  third.send('ready');
  await waitFor(()=>hostState.current.players.filter(p=>p.ready).length===2,'ready');
  host.send('start');
  await waitFor(()=>state.current.phase==='playing','start');
  for(const room of [guest,third])room.send('input',{x:1,z:0,jump:false});
  await waitFor(()=>state.current.phase==='result','falls');
  guest.send('rematch');
  third.send('rematch');
  await waitFor(()=>state.current.players.filter(p=>p.ready).length===2,'votes');
  await host.leave();
  await waitFor(()=>state.current.phase==='countdown','unready host left');
  assert.equal(state.current.host,guest.sessionId);
  const token=guest.reconnectionToken;
  guest.connection.close(4001);
  await waitFor(()=>state.current.players.some(p=>!p.connected),'reserved');
  const before=state.current.countdown;
  await delay(500);
  assert.equal(state.current.countdown,before);
  const resumed=await client.reconnect(token);
  rooms.push(resumed);
  watch(resumed);
  await waitFor(()=>state.current.countdown<before,'resume');
  await resumed.leave();
  await waitFor(()=>state.current.phase==='lobby'&&state.current.players.length===1,'lobby');
  assert.equal(state.current.host,third.sessionId);
  assert.equal(state.current.players[0].ready,false);
  await third.leave();
  await waitFor(()=>output.includes('room_disposed'),'cleanup');
});
