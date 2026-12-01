// Tiny WebAudio synth: no audio files, everything is oscillators + noise.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 0.5;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    shoot() { tone(720, 0.07, 'square', 0.05, 240); },
    enemyDie() { noise(0.22, 0.16, 1800); tone(180, 0.18, 'sawtooth', 0.07, 60); },
    playerHit() { noise(0.4, 0.25, 900); tone(120, 0.35, 'sawtooth', 0.12, 40); },
    powerup() { tone(523, 0.09, 'sine', 0.09); setTimeout(() => tone(659, 0.09, 'sine', 0.09), 70); setTimeout(() => tone(784, 0.14, 'sine', 0.09), 140); },
    wave() { tone(330, 0.12, 'triangle', 0.08, 660); setTimeout(() => tone(660, 0.16, 'triangle', 0.08, 990), 110); },
    gameOver() { tone(392, 0.25, 'sawtooth', 0.09, 196); setTimeout(() => tone(311, 0.25, 'sawtooth', 0.09, 155), 220); setTimeout(() => tone(233, 0.5, 'sawtooth', 0.09, 58), 440); },
    click() { tone(880, 0.05, 'sine', 0.06); },
  };
}
