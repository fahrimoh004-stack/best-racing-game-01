// Synthesised sound: no audio files, everything is built with WebAudio
// oscillators and filtered noise, so the game loads nothing over the network.
// Engine hum follows speed, tyres hiss on a slide, and the countdown,
// overtake and finish each get their own little phrase.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let skidSrc = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineGain.connect(ctx.destination);
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineOsc.connect(engineGain);
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 30;
      const g2 = ctx.createGain();
      g2.gain.value = 0.4;
      engineOsc2.connect(g2);
      g2.connect(engineGain);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped white noise through a band-pass, gain driven by sliding.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, at, dur, type = 'sine', vol = 0.22) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + at);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(ctx.currentTime + at);
    o.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    // Call from any user gesture: browsers only let audio start then.
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    // Continuous engine + skid levels, called every frame while racing.
    update(speedRatio, sliding, racing) {
      if (!ctx || muted || !started) return;
      if (ctx.state === 'suspended') return;
      const target = racing ? 0.05 + speedRatio * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      const f = 55 + speedRatio * 165;
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(f * 0.5 + 2, ctx.currentTime, 0.06);
      skidGain.gain.setTargetAtTime(racing && sliding ? 0.11 : 0, ctx.currentTime, 0.05);
    },
    countBeep(final) {
      if (!ctx || muted) return;
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, 'square', 0.2);
    },
    overtake() {
      beep(660, 0, 0.09, 'sine', 0.12);
      beep(990, 0.09, 0.14, 'sine', 0.12);
    },
    scrape() {
      beep(140, 0, 0.12, 'sawtooth', 0.1);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.34, 'triangle', 0.2));
    },
  };
}
