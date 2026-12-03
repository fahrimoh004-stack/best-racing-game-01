// Synthesised sound: engine hum, skid hiss, countdown beeps and a finish
// fanfare. WebAudio only, no audio files. Everything is created lazily on
// the first user gesture, so the page never needs autoplay permission.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.muted = false;
  }

  /** Create the context and nodes; safe to call on every gesture. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows speed.
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 105;
    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.4;
    this.engineOsc.connect(filter);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Skid: looped noise through a bandpass, silent until there is slide.
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.8;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(this.master);
    noise.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }

  /** Engine note for the frame: speed01 0..1, throttle01 0..1. */
  engine(speed01, throttle01) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 62 + speed01 * 165;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5, t, 0.06);
    const gain = 0.028 + speed01 * 0.05 + throttle01 * 0.02;
    this.engineGain.gain.setTargetAtTime(gain, t, 0.08);
  }

  /** Skid hiss amount 0..1. */
  skid(amount01) {
    if (!this.ctx || !this.skidGain) return;
    this.skidGain.gain.setTargetAtTime(amount01 * 0.11, this.ctx.currentTime, 0.05);
  }

  /** A short beep at a frequency, optionally delayed. */
  beep(freq, dur = 0.14, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** A little rising arpeggio for the finish. */
  fanfare() {
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.beep(f, 0.22, i * 0.13));
  }
}
