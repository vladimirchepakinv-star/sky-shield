'use strict';
// ================= Synthesized sound =================
const Snd = {
  ctx: null, on: true, muted: false, ready: false,
  init() {
    // iOS mutes Web Audio with the ring/silent switch unless the page has a 'playback' audio session
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
    if (!this.keep) try { // looping silent <audio> element: switches iOS/Telegram WebView into media playback mode
      const a = this.keep = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='); a.loop = true; a.volume = 0.01; a.setAttribute('playsinline', ''); const pr = a.play(); if (pr && pr.catch) pr.catch(() => { });
    } catch (e) { }
    if (this.ctx) { this.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
      const len = c.sampleRate * 2;
      this.white = c.createBuffer(1, len, c.sampleRate); const w = this.white.getChannelData(0);
      for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
      this.brown = c.createBuffer(1, len, c.sampleRate); const b = this.brown.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
      // engine
      const en = c.createBufferSource(); en.buffer = this.brown; en.loop = true;
      this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 400;
      this.engG = c.createGain(); this.engG.gain.value = 0;
      en.connect(this.engF); this.engF.connect(this.engG); this.engG.connect(this.master); en.start();
      const whine = c.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 180; this.whine = whine;
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900; wf.Q.value = 2;
      this.whineG = c.createGain(); this.whineG.gain.value = 0; whine.connect(wf); wf.connect(this.whineG); this.whineG.connect(this.master); whine.start();
      // wind
      const wi = c.createBufferSource(); wi.buffer = this.white; wi.loop = true;
      this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 700; this.windF.Q.value = 0.6;
      this.windG = c.createGain(); this.windG.gain.value = 0; wi.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master); wi.start();
      // gun (noise AM at fire rate)
      const gn = c.createBufferSource(); gn.buffer = this.white; gn.loop = true;
      const gf = c.createBiquadFilter(); gf.type = 'lowpass'; gf.frequency.value = 1400;
      const gam = c.createGain(); gam.gain.value = 0.5;
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 26; const lg = c.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(gam.gain); lfo.start();
      this.gunG = c.createGain(); this.gunG.gain.value = 0;
      gn.connect(gf); gf.connect(gam); gam.connect(this.gunG); this.gunG.connect(this.master); gn.start();
      // tones: lock (seeker growl) and warning
      const mkTone = (f, lf) => {
        const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f;
        const g = c.createGain(); g.gain.value = 0;
        const am = c.createGain(); am.gain.value = 0.5;
        const l = c.createOscillator(); l.type = 'square'; l.frequency.value = lf; const lgn = c.createGain(); lgn.gain.value = 0.5;
        l.connect(lgn); lgn.connect(am.gain); o.connect(am); am.connect(g); g.connect(this.master); o.start(); l.start();
        return { o, g, l };
      };
      this.seek = mkTone(620, 9); this.lockT = mkTone(1150, 0.001); this.warn = mkTone(980, 7);
      this.ready = true;
    } catch (e) { console.warn('audio', e); }
  },
  resume() { if (this.keep && this.keep.paused) { const pr = this.keep.play(); if (pr && pr.catch) pr.catch(() => { }); } if (this.ctx && this.ctx.state !== 'running' && !this.muted && this.on) this.ctx.resume().catch(() => { }); },
  setPaused(p) { if (!this.ctx) return; if (p || !this.on) this.ctx.suspend().catch(() => { }); else this.ctx.resume().catch(() => { }); this.muted = p; },
  setOn(v) { this.on = v; if (!this.ctx) return; if (!v) this.ctx.suspend().catch(() => { }); else if (!this.muted) this.ctx.resume().catch(() => { }); },
  set(g, v, t = 0.08) { if (!this.ready) return; g.gain.setTargetAtTime(v, this.ctx.currentTime, t); },
  engine(throttle, speed, fp, active) {
    if (!this.ready) return;
    const k = active ? 1 : 0, cab = fp ? 0.6 : 1;
    this.set(this.engG, (0.18 + throttle * 0.35) * k * cab, 0.2);
    this.engF.frequency.setTargetAtTime(220 + throttle * 700 * cab, this.ctx.currentTime, 0.2);
    this.whine.frequency.setTargetAtTime(150 + throttle * 160, this.ctx.currentTime, 0.3);
    this.set(this.whineG, (0.02 + throttle * 0.03) * k, 0.2);
    this.set(this.windG, clamp(speed / 380, 0, 1) * 0.14 * k * (fp ? 0.7 : 1), 0.2);
    this.windF.frequency.setTargetAtTime(400 + speed * 2, this.ctx.currentTime, 0.2);
  },
  gun(on) { this.set(this.gunG, on ? 0.55 : 0, 0.02); },
  lock(state) { // no continuous tones: one soft chirp when the lock is acquired
    this.set(this.seek.g, 0, 0.02); this.set(this.lockT.g, 0, 0.02);
    if (state === 2 && this.lockSt !== 2) { this.tone(1350, 1350, 0.07, 0.07, 'sine'); setTimeout(() => this.tone(1700, 1700, 0.09, 0.07, 'sine'), 90); }
    this.lockSt = state;
  },
  // master warning for critical damage: three hard alternating pulses (repeat from game loop)
  alarm() { if (!this.ready || !this.on) return; [0, 1, 2].forEach(i => setTimeout(() => { this.tone(i % 2 ? 700 : 940, i % 2 ? 700 : 940, 0.17, 0.075, 'square'); }, i * 190)); },
  // the moment the aircraft becomes critically damaged: heavy impact + tearing metal
  critHit() { this.noise(0.9, 900, 70, 0.6); this.tone(150, 42, 0.8, 0.32, 'sawtooth'); this.noise(1.3, 2600, 500, 0.16, 'bandpass', 7); },
  warning(on) { this.set(this.warn.g, on ? 0.035 : 0, 0.03); },
  silence() { if (typeof Radio !== 'undefined') Radio.stopAudio(); if (!this.ready) return; [this.engG, this.whineG, this.windG, this.gunG, this.seek.g, this.lockT.g, this.warn.g].forEach(g => this.set(g, 0, 0.05)); },
  noise(dur, f0, f1, vol, type = 'lowpass', q = 0.7) {
    if (!this.ready || !this.on) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = Math.random() < 0.5 ? this.white : this.brown;
    s.playbackRate.value = 1; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  tone(f0, f1, dur, vol, type = 'sine') {
    if (!this.ready || !this.on) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  explosion(d = 0) { const v = clamp(1 - d / 6000, 0.05, 1); this.noise(1.8, 1400, 60, 0.9 * v); this.tone(90, 30, 1.0, 0.5 * v); },
  launch() { this.noise(1.3, 500, 3000, 0.45, 'bandpass', 0.8); },
  hit() { this.noise(0.08, 3000, 800, 0.25, 'highpass'); },
  hurt() { this.noise(0.25, 1800, 200, 0.5); this.tone(220, 90, 0.2, 0.2, 'square'); },
  flare() { this.noise(0.35, 2500, 600, 0.3, 'bandpass', 1.5); },
  click() { this.tone(900, 600, 0.06, 0.15, 'triangle'); },
  beep() { this.tone(1200, 1200, 0.12, 0.12, 'square'); },
  fanfare() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.25, 0.12, 'triangle'), i * 120)); },
};
