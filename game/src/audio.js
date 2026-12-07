// All sound is synthesized with WebAudio — no audio files, nothing to load.
// A kick thump, a two-tone whistle, a crowd swell made of filtered noise and
// a low goal horn. Created lazily on the first user gesture; silent in a
// headless browser that has no audio device.
export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context) return context;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
      const length = context.sampleRate * 1.2;
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    kick(power = 0.5) {
      tone(150 + power * 60, 0.09, 'sine', 0.25 + power * 0.3);
      tone(70, 0.12, 'triangle', 0.3);
    },
    bounce() { tone(190, 0.05, 'sine', 0.12); },
    whistle(times = 1) {
      for (let i = 0; i < times; i++) tone(2350, 0.28, 'square', 0.06, i * 0.36);
    },
    cheer(big = 1) {
      const ctx = ensure();
      if (!ctx || muted) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      const t0 = ctx.currentTime;
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.22 * big, t0 + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.6 * big);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + 1.8 * big);
    },
    horn() {
      tone(196, 0.7, 'sawtooth', 0.10);
      tone(147, 0.7, 'sawtooth', 0.10);
      tone(98, 0.8, 'sawtooth', 0.12);
    },
  };
}
