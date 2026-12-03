// Tiny synthesized sound: an engine hum that follows speed, a chime for a
// lantern, a thud for a bump. No audio files; everything is WebAudio.
// Created on the first user gesture, so it never autoplays.
export function createAudio() {
  let ctx = null;
  let osc = null;
  let gain = null;
  let muted = false;
  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 60;
      gain = ctx.createGain();
      gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      return true;
    } catch {
      return false;
    }
  }
  function blip(freq, dur, vol, type) {
    if (!ctx || muted) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur);
    } catch { /* sound is optional */ }
  }
  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    engine(speed, boosting) {
      if (!ctx || muted || !gain) return;
      const target = speed > 5 ? 0.035 + Math.min(0.05, Math.abs(speed) / 9000) : 0;
      gain.gain.setTargetAtTime(boosting ? target * 1.6 : target, ctx.currentTime, 0.1);
      osc.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.32, ctx.currentTime, 0.08);
    },
    pickup() { blip(880, 0.18, 0.12); setTimeout(() => blip(1318, 0.22, 0.1), 70); },
    boost() { blip(220, 0.3, 0.1, 'triangle'); },
    bump() { blip(90, 0.15, 0.16, 'square'); },
    finish() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.3, 0.12), i * 130)); },
    toggleMute() { muted = !muted; if (gain) gain.gain.value = 0; return muted; },
    isMuted() { return muted; },
  };
}
