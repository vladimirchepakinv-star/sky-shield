'use strict';
const Snd = {
  ctx: null, master: null, motor: null, motor2: null, wind: null, mg: null, wg: null,
  enabled: true, forced: false, unlocked: false,
  ensure() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    f.Q.value = 2.2;
    this.mf = f;
    this.mg = ctx.createGain(); this.mg.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(this.mg); this.mg.connect(this.master);
    o.start(); o2.start();
    this.motor = o; this.motor2 = o2;
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = n; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 500;
    this.wg = ctx.createGain(); this.wg.gain.value = 0;
    src.connect(bp); bp.connect(this.wg); this.wg.connect(this.master);
    src.start();
    this.wind = src;
    this.noiseBuf = n;
    this.comp = ctx.createDynamicsCompressor();
  },
  unlock() {
    this.ensure();
    if (!this.ctx) return;
    this.unlocked = true;
    if (!this.forced && this.enabled) this.ctx.resume();
    this.apply();
  },
  setEnabled(on) { this.enabled = on; this.apply(); },
  setForced(on) {
    this.forced = on;
    if (!this.ctx) return;
    if (on) this.ctx.suspend();
    else if (this.unlocked && this.enabled) this.ctx.resume();
    this.apply();
  },
  apply() {
    if (!this.master) return;
    this.master.gain.value = (this.enabled && !this.forced) ? 0.55 : 0;
  },
  update(throttle, speed) {
    if (!this.motor || this.forced || !this.enabled) return;
    if (!isFinite(speed)) speed = 0;
    const t = clamp(isFinite(throttle) ? throttle : 0, 0, 1);
    const now = this.ctx.currentTime;
    const wob = Math.sin(now * 7.3) * 3;
    this.motor.frequency.setTargetAtTime(150 + t * 260 + speed * 2 + wob, now, 0.06);
    this.motor2.frequency.setTargetAtTime(153 + t * 255 + speed * 2, now, 0.06);
    this.mf.frequency.setTargetAtTime(700 + t * 1400, now, 0.08);
    this.mg.gain.setTargetAtTime(0.012 + t * 0.03, now, 0.08);
    this.wg.gain.setTargetAtTime(clamp(speed / 36, 0, 1.2) * 0.05, now, 0.1);
  },
  burst(freq, dur, type, gain, slide) {
    if (!this.ctx || this.forced || !this.enabled) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },
  noise(dur, freq, gain, q, slide) {
    if (!this.ctx || this.forced || !this.enabled) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.6 + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = q || 0.7;
    f.frequency.setValueAtTime(freq, t0);
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  },
  boom(vol) {
    const v = vol == null ? 1 : vol;
    this.noise(1.3, 1800, 0.5 * v, 0.8, 90);
    this.burst(85, 0.5, 'sine', 0.28 * v, 32);
    this.noise(0.12, 5000, 0.18 * v, 0.5, 1500);
  },
  beep(high) { this.burst(high ? 880 : 440, 0.12, 'square', 0.05); },
  click() { this.burst(1400, 0.03, 'square', 0.03); },
  lockOn() { this.burst(1320, 0.05, 'square', 0.035); setTimeout(() => this.burst(1760, 0.06, 'square', 0.035), 70); },
  dive() { this.noise(0.55, 900, 0.09, 3, 3200); },
  wrong() { this.burst(220, 0.22, 'sawtooth', 0.06, 110); },
  pickup() { [660, 880, 1320].forEach((f, i) => setTimeout(() => this.burst(f, 0.1, 'triangle', 0.08), i * 70)); },
  combo(n) { this.burst(520 + Math.min(n, 8) * 110, 0.14, 'triangle', 0.09); },
  enemy(level, pitch) {
    if (!this.motor || this.forced || !this.enabled) return;
    const now = this.ctx.currentTime, l = clamp(level, 0, 1);
    this.motor.frequency.setTargetAtTime(pitch + Math.sin(now * 13) * 18, now, 0.05);
    this.motor2.frequency.setTargetAtTime(pitch * 1.01 + 6, now, 0.05);
    this.mf.frequency.setTargetAtTime(1200 + l * 2600, now, 0.08);
    this.mg.gain.setTargetAtTime(l * 0.05, now, 0.08);
    this.wg.gain.setTargetAtTime(0.006, now, 0.2);
  },
  shot(id) {
    const t = performance.now(); if (t - (this._s || 0) < 40) return; this._s = t;
    const big = id === 'shotgun' || id === 'dmr';
    this.noise(big ? 0.32 : 0.16, big ? 3200 : 4200, big ? 0.36 : 0.26, 0.7, 300);
    this.burst(big ? 90 : 140, 0.08, 'square', 0.08, 50);
  },
  far(v) { const t = performance.now(); if (t - (this._f || 0) < 30) return; this._f = t; this.noise(0.09, 2400 + v * 1600, 0.05 + v * 0.16, 0.8, 500); },
  hit() { this.burst(1900, 0.05, 'square', 0.04); },
  reload() { this.burst(500, 0.05, 'square', 0.04); setTimeout(() => this.burst(320, 0.06, 'square', 0.05), 280); setTimeout(() => this.burst(700, 0.05, 'square', 0.04), 900); },
  alarm() { [0, 260, 520].forEach(d => setTimeout(() => this.burst(880, 0.18, 'square', 0.035, 660), d)); },
  ring() { this.burst(3800, 1.6, 'sine', 0.025); },
  ui() { this.burst(900, 0.04, 'triangle', 0.04); },
  coin() { const t = performance.now(); if (t - (this._c || 0) < 45) return; this._c = t; this.burst(1180 + Math.random() * 60, 0.07, 'triangle', 0.06); setTimeout(() => this.burst(1760, 0.08, 'triangle', 0.045), 45); },
  ring(n) { this.burst(620 + Math.min(n || 0, 14) * 45, 0.16, 'triangle', 0.09); setTimeout(() => this.burst(930 + Math.min(n || 0, 14) * 45, 0.14, 'sine', 0.07), 60); },
  bump(v) { const t = performance.now(); if (t - (this._b || 0) < 120) return; this._b = t; this.noise(0.18 + v * 0.2, 700 + v * 900, 0.08 + v * 0.22, 1.2, 120); this.burst(140, 0.12, 'square', 0.03 * (v + 0.3)); },
  crash() { this.noise(0.9, 2600, 0.38, 0.9, 140); this.burst(95, 0.45, 'sawtooth', 0.12, 30); setTimeout(() => this.noise(0.4, 4000, 0.12, 2, 900), 120); },
  splash() { this.noise(1.1, 2400, 0.32, 0.6, 300); this.noise(0.5, 900, 0.18, 1, 200); },
  warn() { this.burst(1500, 0.06, 'square', 0.03); },
};
