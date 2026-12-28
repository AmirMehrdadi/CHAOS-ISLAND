// Procedural sound effects, generated locally. Audio starts only after a gesture.
export function createAudio() {
  let context, master, ocean;
  let muted = false;
  const lastPlayed = new Map();
  function unlock() {
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = muted ? 0 : 1;
        master.connect(context.destination);
        const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / data.length * Math.PI * 2));
        ocean = context.createBufferSource(); ocean.buffer = buffer; ocean.loop = true;
        const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 450;
        const volume = context.createGain(); volume.gain.value = 0.018;
        ocean.connect(filter).connect(volume).connect(master); ocean.start();
      }
      if (!muted) context.resume().catch(() => {});
    } catch { /* Audio is optional when unavailable. */ }
  }
  function setMuted(value) {
    muted = value;
    if (!muted) unlock();
    if (master) master.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, .02);
  }
  function play(kind) {
    if (muted || !context || context.state !== 'running') return;
    const now = context.currentTime;
    if (now - (lastPlayed.get(kind) ?? -Infinity) < .12) return;
    lastPlayed.set(kind, now);
    const sounds = {
      jump: [440, 660, .14, 'sine'], edgeJump: [520, 820, .16, 'sine'],
      smash:[260,32,.35,'triangle'],whoosh:[88,380,.3,'sine'],
      charge:[165,375,.29,'triangle'],strike:[185,47,.19,'triangle'],
      dodge:[340,720,.15,'sine'],miss:[375,139,.19,'sine'],splash:[580,82,.25,'triangle'],
      nearMiss:[660,980,.14,'sine'],clutch:[420,760,.18,'triangle'],surge:[75,28,.5,'sawtooth'],
      land: [190, 90, .12, 'triangle'], bump: [210, 115, .13, 'triangle'],
      warning: [560, 390, .16, 'triangle'], quake: [105, 42, .42, 'sawtooth'],
      rumble: [82, 34, .62, 'triangle'],
      collapse: [150, 45, .32, 'sawtooth'],
      eliminated: [260, 70, .4, 'triangle'], victory: [440, 880, .45, 'sine'], defeat: [240, 100, .45, 'triangle']
    };
    const sound = sounds[kind]; if (!sound) return;
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = sound[3]; oscillator.frequency.setValueAtTime(sound[0], now);
    oscillator.frequency.exponentialRampToValueAtTime(sound[1], now + sound[2]);
    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.045, now + .01);
    gain.gain.exponentialRampToValueAtTime(.0001, now + sound[2]);
    oscillator.connect(gain).connect(master); oscillator.start(now); oscillator.stop(now + sound[2]);
  }
  return { unlock, setMuted, play };
}
