// Synthesised sound effects, no audio files: a tiny WebAudio blip kit. The context is created
// on the first user gesture (browsers block audio before one) and every call is guarded, so a
// headless screenshot run that never gestures stays silent instead of throwing.
export function createAudio() {
  let context = null;
  let enabled = true;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, duration, type, gainValue, slideTo) {
    if (!enabled) return;
    const ctx = ensure();
    if (ctx === null || ctx.state === 'suspended') return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + duration);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Audio is decoration: never let it break the game.
    }
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    shoot() { tone(880, 0.07, 'square', 0.04, 440); },
    hit() { tone(160, 0.18, 'sawtooth', 0.09, 60); },
    kill() { tone(520, 0.12, 'triangle', 0.08, 130); },
    orb() { tone(1320, 0.06, 'sine', 0.05, 1760); },
    powerup() { tone(660, 0.16, 'sine', 0.07, 1320); },
    wave() { tone(440, 0.22, 'triangle', 0.07, 880); },
    over() {
      tone(392, 0.3, 'triangle', 0.08, 370);
      setTimeout(() => tone(311, 0.3, 'triangle', 0.08, 294), 180);
      setTimeout(() => tone(233, 0.5, 'triangle', 0.08, 220), 360);
    },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
  };
}
