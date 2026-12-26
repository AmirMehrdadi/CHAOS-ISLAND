import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

test('audio starts after unlock and mute suppresses all effects', () => {
  const original = globalThis.AudioContext;
  let oscillators = 0, resumes = 0, master;
  const parameter = () => ({ value: 0, setTargetAtTime(value) { this.value = value; }, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ connect() { return this; }, start() {}, stop() {} });
  globalThis.AudioContext = class {
    currentTime = 1; sampleRate = 8; state = 'running'; destination = {};
    createGain() { const n = { ...node(), gain: parameter() }; master ||= n; return n; }
    createBuffer() { return { getChannelData: () => new Float32Array(24) }; }
    createBufferSource() { return node(); }
    createBiquadFilter() { return { ...node(), frequency: parameter() }; }
    createOscillator() { oscillators++; return { ...node(), frequency: parameter() }; }
    resume() { resumes++; return Promise.resolve(); }
  };
  try {
    const audio = createAudio(); audio.play('jump'); assert.equal(oscillators, 0);
    audio.unlock(); assert.equal(resumes, 1); audio.play('jump'); assert.equal(oscillators, 1);
    audio.setMuted(true); assert.equal(master.gain.value, 0); audio.play('land'); assert.equal(oscillators, 1);
    audio.setMuted(false); assert.equal(master.gain.value, 1); audio.play('land'); assert.equal(oscillators, 2);
  } finally { globalThis.AudioContext = original; }
});
