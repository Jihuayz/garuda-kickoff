// SoundBoard — semua bunyi disintesis lewat WebAudio, tanpa file suara.
// Tiap method diam bila ensure() mengembalikan false (belum ada gestur
// pengguna, atau suara sedang dibisukan).

export class SoundBoard {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  // Buat (atau bangunkan) AudioContext. Dipanggil pada gestur pertama.
  ensure() {
    if (this.muted) return false;
    try {
      if (!this.context) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return false;
        this.context = new Ctor();
      }
      if (this.context.state === 'suspended') void this.context.resume();
      return this.context.state === 'running';
    } catch {
      return false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.context) {
      if (this.muted) void this.context.suspend();
      else void this.context.resume();
    }
    return this.muted;
  }

  // Satu nada osilator dengan frekuensi dan gain yang meluncur.
  tone({ type = 'sine', from = 440, to = null, at = 0, dur = 0.1, vol = 0.2, volEnd = 0.001 }) {
    if (!this.ensure()) return;
    const ctx = this.context;
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(volEnd, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  kick(power = 0.6) {
    if (!this.ensure()) return;
    const ctx = this.context;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 90, t0);
    osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.12);
    gain.gain.setValueAtTime(0.35 + power * 0.45, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.16);
  }

  pass() {
    this.tone({ type: 'triangle', from: 320, to: 140, dur: 0.07, vol: 0.22, volEnd: 0.001 });
  }

  whistle(blasts = 1) {
    if (!this.ensure()) return;
    const ctx = this.context;
    let at = 0;
    for (let i = 0; i < blasts; i++) {
      const last = i === blasts - 1;
      const dur = last ? 0.55 : 0.28;
      const t0 = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, t0);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(32, t0);
      lfoGain.gain.setValueAtTime(90, t0);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.03);
      gain.gain.setValueAtTime(0.12, t0 + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
      lfo.start(t0);
      lfo.stop(t0 + dur + 0.02);
      at += dur + 0.12;
    }
  }

  cheer(seconds = 1.8) {
    if (!this.ensure()) return;
    const ctx = this.context;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t0);
    filter.Q.setValueAtTime(0.6, t0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.18);
    gain.gain.setValueAtTime(0.5, t0 + seconds * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + seconds);
  }

  horn() {
    const notes = [523.25, 659.25, 783.99]; // C-E-G
    notes.forEach((freq, i) => {
      this.tone({ type: 'sawtooth', from: freq, at: i * 0.13, dur: 0.42, vol: 0.1, volEnd: 0.0001 });
    });
  }

  click() {
    this.tone({ type: 'sine', from: 660, dur: 0.06, vol: 0.15, volEnd: 0.001 });
  }
}
