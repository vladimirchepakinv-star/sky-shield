'use strict';
// ================= Data =================
const PLANES = {
  mig29: { id: 'mig29', name: 'МиГ-29', nameEn: 'MiG-29', hp: 100, vMin: 85, vMax: 320, pitch: 1.75, roll: 3.6, yaw: 0.55, accel: 0.55, missiles: 4, lock: 0.8, price: 0, flares: 24, gunDmg: 9, r: 8, desc: 'planeMig' },
  su27: { id: 'su27', name: 'Су-27', nameEn: 'Su-27', hp: 135, vMin: 85, vMax: 335, pitch: 1.55, roll: 3.1, yaw: 0.5, accel: 0.5, missiles: 6, lock: 0.7, price: 2500, flares: 30, gunDmg: 10, r: 9, desc: 'planeSu27' },
  su30: { id: 'su30', name: 'Су-30СМ', nameEn: 'Su-30SM', hp: 145, vMin: 82, vMax: 340, pitch: 1.68, roll: 3.3, yaw: 0.62, accel: 0.53, missiles: 6, lock: 0.65, price: 5000, flares: 32, gunDmg: 10, r: 9, desc: 'planeSu30' },
  mig31: { id: 'mig31', name: 'МиГ-31', nameEn: 'MiG-31', hp: 150, vMin: 100, vMax: 420, pitch: 1.2, roll: 2.4, yaw: 0.42, accel: 0.72, missiles: 6, lock: 0.35, price: 7500, flares: 30, gunDmg: 9, r: 10, desc: 'planeMig31' },
  su35: { id: 'su35', name: 'Су-35С', nameEn: 'Su-35S', hp: 160, vMin: 78, vMax: 360, pitch: 1.82, roll: 3.6, yaw: 0.68, accel: 0.6, missiles: 8, lock: 0.55, price: 12000, flares: 36, gunDmg: 11, r: 9, desc: 'planeSu35' },
  su57: { id: 'su57', name: 'Су-57', nameEn: 'Su-57', hp: 155, vMin: 80, vMax: 370, pitch: 1.85, roll: 3.8, yaw: 0.6, accel: 0.62, missiles: 8, lock: 0.5, price: 20000, flares: 36, gunDmg: 11, r: 9, stealth: true, desc: 'planeSu57' },
};
const ETYPES = {
  fighter: { hp: 100, vMin: 95, vMax: 290, pitch: 1.42, roll: 2.9, yaw: 0.45, accel: 0.5, r: 12, score: 100, gunDmg: 3, missiles: 1 },
  drone: { hp: 35, vMin: 90, vMax: 245, pitch: 1.0, roll: 2.4, yaw: 0.4, accel: 0.5, r: 8.5, score: 50, gunDmg: 2, missiles: 0 },
  bomber: { hp: 700, vMin: 120, vMax: 185, pitch: 0.35, roll: 0.7, yaw: 0.2, accel: 0.3, r: 24, score: 600, gunDmg: 2, missiles: 0 },
};
const ZONE = 10500;

class Plane {
  constructor(kind, spec, player) {
    this.kind = kind; this.spec = spec; this.player = player;
    this.p = [0, 1500, 0]; this.q = Q.id(); this.vel = [0, 0, 0]; this.speed = 220; this.thr = 0.75;
    this.hp = spec.hp; this.ctl = { p: 0, r: 0, y: 0 }; this.w = [0, 0, 0];
    this.dead = false; this.dying = 0; this.spin = 0; this.gunCD = 0; this.mslCD = rnd(5, 9);
    this.missiles = spec.missiles; this.flares = spec.flares || 0; this.ammo = player ? (spec.ammo || 300) : 0; this.ext = 1; this.gear = false; this.onGround = false; this.flareCD = 0; this.flash = 0;
    this.ai = { state: 'attack', t: rnd(1, 3), jink: [1, 0, 0] }; this.skill = 1; this.smokeT = 0; this.decoyed = new Set();
    const k = player ? spec.hp / 100 * 1.5 : kind === 'bomber' ? 4 : kind === 'drone' ? 0.6 : 1;
    this.mmax = { eng: 45 * k, fuel: 45 * k, wl: 50 * k, wr: 50 * k, tail: 60 * k, ck: 35 * k };
    this.mod = Object.assign({}, this.mmax);
    this.twin = kind !== 'fighter' && kind !== 'drone';
    this.fire = 0; this.leak = false; this.lost = { l: false, r: false }; this.fxT = 0; this.byPlayer = false; this.drop = 0.35;
  }
  repair(f) {
    for (const m in this.mmax) if (!(m === 'wl' && this.lost.l) && !(m === 'wr' && this.lost.r)) this.mod[m] = Math.min(this.mmax[m], this.mod[m] + this.mmax[m] * f);
    this.fire = 0; if (this.mod.fuel > this.mmax.fuel * 0.7) this.leak = false;
  }
  thrMul() { const f = clamp(this.mod.eng / this.mmax.eng, 0, 1); return f <= 0 ? (this.twin ? 0.6 : 0.3) : 0.6 + 0.4 * f; }
  ctrlMul() { return 0.4 + 0.6 * clamp(this.mod.tail / this.mmax.tail, 0, 1); }
  rollBias() { const l = 1 - clamp(this.mod.wl / this.mmax.wl, 0, 1), r = 1 - clamp(this.mod.wr / this.mmax.wr, 0, 1); return (r - l) * 0.45; }
  fwd() { return Q.rot(this.q, [0, 0, -1]); }
  up() { return Q.rot(this.q, [0, 1, 0]); }
  right() { return Q.rot(this.q, [1, 0, 0]); }
  get live() { return !this.dead && this.dying <= 0; }
}

const Input = {
  keys: {}, mx: 0, my: 0, mouseMoved: false, lmb: false, mode: 'mouse', invert: false,
  stick: null, fireTouch: false, lookYaw: 0, lookPitch: 0, lookActive: false, lookKey: false, aimYaw: 0, aimPitch: 0, locked: false, aim: [0, 0, -1], msl: false, flare: false, thrDelta: 0, touchUI: false, stickX: 0, stickY: 0,
};

// ================= Game =================
const G = {
  state: 'loading', view: 'fp', t: 0, parts: [], bullets: [], missiles: [], flareObjs: [], enemies: [],
  player: null, wave: 0, score: 0, kills: 0, msgs: [], shake: 0, dmgFlash: 0, hitMark: 0, combo: 0, comboT: 0,
  waveT: 0, waveClear: false, lock: { cand: null, t: 0, locked: false }, heat: 0, overheat: false, outT: 0,
  deathT: 0, revived: false, quality: 1, menuT: 0, menuPlane: 'mig29', cam: { pos: [0, 0, 0], q: Q.id(), fov: 1.2 },
  lineData: new Float32Array(2 * 900 * 7), debris: [], hitTexts: [], cracks: [], assist: null, autoPull: false, gload: 1, bannerT: 0, banner: '', banner2: '',

  msg(text, col, dur = 2) { this.msgs.push({ text, col: col || '#7dffa0', t: dur }); if (this.msgs.length > 4) this.msgs.shift(); },
  setBanner(a, b, d = 2.6) { this.banner = a; this.banner2 = b || ''; this.bannerT = d; },

  startRun(planeId, mode) {
    this.mode = mode || 'endless'; this.baseHP = 100; this.duelN = 0; this.duelT = 3; this.defT = 8; this.baseHitT = 0;
    const spec = Main.specFor ? Main.specFor(planeId) : PLANES[planeId];
    this.allies = []; this.allyRespawn = 0; this.spawnT = 3; this.bomberT = 110; this.nextResupply = 10; this.groupSayT = 0; this.allyKills = 0;
    this.parts = []; this.bullets = []; this.missiles = []; this.flareObjs = []; this.enemies = []; this.msgs = []; this.debris = []; this.hitTexts = []; this.cracks = [];
    const P = this.player = new Plane(planeId, spec, true);
    P.p = [World.AB[0], 1300, World.AB[1] - 1200]; P.q = Q.id(); P.speed = 230; P.thr = 0.75; this.resetAim();
    this.st = { shots: 0, hits: 0, bombers: 0, lands: 0, mslHits: 0 }; this.coinMul = 1; this.repKit = 0; this.statLast = null;
    this.wave = 1; this.score = 0; this.kills = 0; this.combo = 0; this.comboT = 0; this.waveT = 2.5; this.waveClear = false;
    this.lock = { cand: null, t: 0, locked: false }; this.heat = 0; this.overheat = false; this.outT = 0; this.deathT = 0; this.revived = false;
    this.shake = 0; this.dmgFlash = 0; this.invuln = 3; this.cobra = null; this.auto = null; this.autoLanded = false; this.autoTO = false; this.cobraCD = 0; this.cobraAimT = 0; this.onTail = false; this.gStress = 0; this.gFat = 0; this.gloc = 0; this.breathT = 0; this.t = 0; this.mslRegen = 0;
    this.setBanner(T('title'), T({ defense: 'tutDefense', duel: 'tutDuel', free: 'tutFree' }[this.mode] || 'tutorial'), 4.5);
    Radio.reset(); Radio.say('start'); this.anchor = null;
    this.allySlots = [0, 2.5, 5].map(t => ({ t, a: null }));
    if (this.mode === 'duel' || this.mode === 'free' || Main.save.wingman === false) this.allySlots = [];
    this.chute = null; this.critical = false; this.lowAlt = false;
    if (Main.useInv) Main.useInv(P, this);
  },

  // ---------- spawning ----------
  spawnEnemy(kind, pos, q) {
    const s = ETYPES[kind], e = new Plane(kind, s, false);
    e.p = pos; e.q = q; e.speed = s.vMax * 0.85; e.thr = 0.85;
    e.skill = Math.min(1.5, 0.7 + (this.wave - 1) * 0.09); e.ai.role = 'hold'; e.ai.holdT = rnd(0, 4);
    e.missiles = s.missiles + (this.wave >= 5 && kind === 'fighter' ? 1 : 0);
    e.flares = kind === 'fighter' ? 2 : 0;
    e.mslCD = rnd(6, 12);
    this.enemies.push(e); return e;
  },
  spawnPos(dist, spread) {
    const P = this.player, f = P.fwd(), hd = Math.atan2(f[0], -f[2]) + rnd(-spread, spread);
    let x = P.p[0] + Math.sin(hd) * dist, z = P.p[2] - Math.cos(hd) * dist;
    x = clamp(x, -ZONE + 500, ZONE - 500); z = clamp(z, -ZONE + 500, ZONE - 500);
    const y = Math.max(World.ground(x, z) + 700, clamp(P.p[1] + rnd(-300, 700), 900, 3300));
    return [x, y, z];
  },
  awayFromBase(p) {
    const dx = p[0] - World.AB[0], dz = p[2] - World.AB[1], d = Math.hypot(dx, dz);
    if (d < 3800) { const k = 3800 / Math.max(d, 1); p[0] = World.AB[0] + dx * k; p[2] = World.AB[1] + dz * k; }
    p[0] = clamp(p[0], -ZONE + 500, ZONE - 500); p[2] = clamp(p[2], -ZONE + 500, ZONE - 500);
    return p;
  },
  spawnGroup(room) {
    const P = this.player, drones = this.wave >= 2 && Math.random() < 0.3;
    const n = drones ? Math.min(room, 2 + (Math.random() * 2 | 0)) : Math.min(room, 1 + (this.wave >= 4 && Math.random() < 0.5 ? 1 : 0));
    const c = this.awayFromBase(this.spawnPos(rnd(5200, 6800), 1.3));
    for (let i = 0; i < n; i++) { const p = V.add(c, [rnd(-250, 250), rnd(-80, 120), rnd(-250, 250)]); this.spawnEnemy(drones ? 'drone' : 'fighter', p, Q.look(V.norm(V.sub(P.p, p)), [0, 1, 0])); }
    if (this.groupSayT <= 0) { this.groupSayT = 25; const az = Math.round(((Math.atan2(c[0] - P.p[0], -(c[2] - P.p[2])) * 180 / Math.PI) + 360) % 360); Radio.say('wave', (LANG === 'ru' ? 'азимут ' : 'bearing ') + az + ', ' + (V.dist(c, P.p) / 1000).toFixed(0) + ' ' + T('km')); }
    this.anchor = null;
  },
  spawnBomber(nb = 1) {
    for (let k = 1; k < nb; k++) this.spawnBomber(1);
    const ba = rnd(-1.1, 1.1), bp = [clamp(World.AB[0] + Math.sin(ba) * 15500, -ZONE + 500, ZONE - 500), 2100 + rnd(-200, 600), World.AB[1] - Math.cos(ba) * 15500], dir = V.norm(V.sub([World.AB[0], 2100, World.AB[1]], bp));
    const bq = Q.look(dir, [0, 1, 0]);
    const b = this.spawnEnemy('bomber', bp, bq); b.speed = 170; b.thr = 0.6;
    for (const off of [[-60, 10, 60], [60, 10, 60]]) { const e = this.spawnEnemy('fighter', V.add(bp, Q.rot(bq, off)), bq); e.ai.state = 'escort'; e.ai.lead = b; e.ai.off = off; }
    this.msg(T('bomberIn'), '#ffb347', 3);
  },
  // ---------- wingman ----------
  spawnAlly(i) {
    const P = this.player; if (!P || P.dead) return;
    const D = [{ k: 'su27', n: 'Сокол-2', off: [85, 6, 95] }, { k: 'mig29', n: 'Сокол-3', off: [-85, 6, 95] }, { k: 'su27', n: 'Сокол-4', off: [170, 14, 190] }][i];
    const spec = Object.assign({}, PLANES[D.k], { hp: PLANES[D.k].hp + 40 });
    const a = new Plane(D.k, spec, false); a.ally = true; a.name = LANG === 'ru' ? D.n : D.n.replace('Сокол', 'Falcon'); a.call = (LANG === 'ru' ? 'С-' : 'F-') + (i + 2); a.off = D.off; a.slot = i;
    const back = this.allySlots[i].a === null && this.t < 2 ? 0 : 1; // first ones fly in formation, replacements arrive from behind
    a.p = V.add(P.p, Q.rot(P.q, back ? [D.off[0] * 3, 60, 2600] : D.off)); a.q = P.q; a.speed = P.speed + (back ? 40 : 0); a.thr = 0.8; a.skill = 1.2; a.missiles = 4; a.mslCD = 6 + i * 2; a.flares = 20;
    this.allies.push(a); this.allySlots[i].a = a;
    if (i === 0 || back) { Radio.say('wingIn'); this.msg(a.name + ' ' + T('wingInTxt'), '#7ec8ff', 3); }
  },
  allyAI(a, dt) {
    const P = this.player, f = a.fwd();
    a.gunCD -= dt; a.mslCD -= dt; a.flareCD -= dt; a.retarget = (a.retarget || 0) - dt;
    const gy = World.ground(a.p[0], a.p[2]), ah = V.madd(a.p, f, a.speed * 4), gya = World.ground(ah[0], ah[2]);
    let tgt = a.tgt && a.tgt.live ? a.tgt : null;
    if (!tgt || a.retarget <= 0) {
      a.retarget = 4; let best = null, bs = 1e9;
      for (const e of this.enemies) { if (!e.live || e.harmless) continue; const taken = this.allies.some(o => o !== a && o.tgt === e); const d = V.dist(e.p, a.p) * (e.ai.role === 'attack' ? 0.6 : 1) * (taken ? 1.8 : 1) * (P && !P.dead ? 0.5 + V.dist(e.p, P.p) / 8000 : 1); if (d < bs) { bs = d; best = e; } }
      tgt = a.tgt = best;
    }
    let desired;
    if (a.p[1] - Math.max(gy, gya) < 400 || ah[1] < gya + 250) { desired = [f[0], 1.3, f[2]]; a.thr = 1; }
    else if (tgt && V.dist(tgt.p, a.p) < 9000) {
      const d = V.dist(tgt.p, a.p), lead = V.madd(tgt.p, tgt.vel, d / 1100);
      desired = V.sub(lead, a.p); a.thr = d > 1500 ? 1 : 0.85;
      const aimDir = V.norm(desired), err = Math.acos(clamp(V.dot(f, aimDir), -1, 1));
      if (d < 1000 && err < 0.08 && a.gunCD <= 0) { this.fireGun(a, aimDir, 1000, 3.2, 0.016, 1.4); a.gunCD = 0.1; }
      if (a.missiles > 0 && d > 800 && d < 3000 && err < 0.3 && a.mslCD <= 0) { this.launchMissile(a, tgt); a.missiles--; a.mslCD = rnd(16, 26); }
      if (d < 200) desired = V.add(desired, [0, 150, 0]);
    } else if (P && !P.dead) {
      const slot = V.add(V.add(P.p, Q.rot(P.q, a.off)), V.mul(P.fwd(), 150));
      desired = V.sub(slot, a.p); a.thr = clamp(0.45 + (V.len(desired) - 150) / 600, 0.25, 1);
    } else desired = [f[0], 0, f[2]];
    if (P && !P.dead && V.dist(P.p, a.p) < 150) desired = V.madd(V.norm(desired), V.norm(V.sub(a.p, P.p)), 1.2);
    for (const o of this.allies) { if (o === a || o.dead) continue; const dd = V.dist(o.p, a.p); if (dd < 120) desired = V.madd(V.norm(desired), V.norm(V.sub(a.p, o.p)), (120 - dd) / 120); }
    for (const m of this.missiles) if (m.target === a && V.dist(m.p, a.p) < 1300 && a.flareCD <= 0 && Math.random() < 0.5) this.dropFlares(a);
    this.steerTo(a, desired, 1);
  },
  updateAllies(dt) {
    for (const a of this.allies) {
      a.flash -= dt; this.effects(a, dt);
      if (a.dying > 0) {
        a.dying -= dt; a.q = Q.norm(Q.mul(a.q, Q.axis([0, 0, -1], a.spin * dt))); a.q = Q.norm(Q.mul(a.q, Q.axis([1, 0, 0], -a.drop * dt)));
        const f = a.fwd(); a.vel = [f[0] * a.speed, f[1] * a.speed - 25, f[2] * a.speed]; a.p = V.madd(a.p, a.vel, dt);
        if (a.dying <= 0 || a.p[1] < World.ground(a.p[0], a.p[2]) + 2) { this.explode(a.p, 1); a.dead = true; }
        continue;
      }
      if (a.dead) continue;
      this.allyAI(a, dt); this.fly(a, dt);
      if (a.p[1] < World.ground(a.p[0], a.p[2]) + 2) { this.explode(a.p, 1); a.dead = true; Radio.say('wingDown'); }
      if (a.thr > 0.9 && a.mod.eng > 0) this.part(V.madd(a.p, a.fwd(), -11), [0, 0, 0], 2.4, 1, 0.06, [1, 0.55, 0.2, 0.9], [1, 0.3, 0.1, 0], true);
    }
    this.allies = this.allies.filter(a => !a.dead);
  },
  startWave(n) {
    this.wave = n; this.waveClear = false;
    const P = this.player;
    const nf = Math.min(1 + n, 9), nd = n >= 2 && n % 2 === 0 ? 2 + (n >> 1) : 0;
    for (let i = 0; i < nf; i++) { const p = this.spawnPos(rnd(4500, 6500), 1.0); this.spawnEnemy('fighter', p, Q.look(V.norm(V.sub(P.p, p)), [0, 1, 0])); }
    if (nd) { const c = this.spawnPos(5000, 0.6); for (let i = 0; i < nd; i++) { const p = V.add(c, [rnd(-300, 300), rnd(-100, 100), rnd(-300, 300)]); this.spawnEnemy('drone', p, Q.look(V.norm(V.sub(P.p, p)), [0, 1, 0])); } }
    if (n % 4 === 0) {
      const bx = rnd(-6000, 6000), bp = [bx, 2100, -11000], dir = V.norm(V.sub([World.AB[0], 2100, World.AB[1]], bp));
      const bq = Q.look(dir, [0, 1, 0]);
      const b = this.spawnEnemy('bomber', bp, bq); b.speed = 170; b.thr = 0.6;
      for (const off of [[-60, 10, 60], [60, 10, 60]]) { const e = this.spawnEnemy('fighter', V.add(bp, Q.rot(bq, off)), bq); e.ai.state = 'escort'; e.ai.lead = b; e.ai.off = off; }
      Radio.say('bomber');
    }
    this.setBanner(T('wave') + ' ' + n, T('enemies') + ': ' + this.enemies.length, 2.6);
    { const f = P.fwd(), c = this.enemies[0].p, az = Math.round(((Math.atan2(c[0] - P.p[0], -(c[2] - P.p[2])) * 180 / Math.PI) + 360) % 360); Radio.say('wave', (LANG === 'ru' ? 'азимут ' : 'bearing ') + az + ', ' + (V.dist(c, P.p) / 1000).toFixed(0) + ' ' + T('km')); void f; }
    this.anchor = null;
    Snd.fanfare();
  },

  // ---------- flight ----------
  fly(e, dt) {
    const s = e.spec, k = Math.min(1, dt * 5);
    const cm = e.ctrlMul();
    // wing damage: asymmetric lift -> roll moment that grows past what the ailerons can hold
    const wl = 1 - clamp(e.mod.wl / e.mmax.wl, 0, 1), wr = 1 - clamp(e.mod.wr / e.mmax.wr, 0, 1);
    const wd = Math.max(wl, wr), wsd = wr > wl ? 1 : -1;
    const wsev = clamp((wd - 0.3) / 0.6, 0, 1); // 0 = fine, 1 = wing almost gone
    let rcmd = e.ctl.r * (1 - 0.55 * wsev) + wsd * (wd * 0.35 + wsev * wsev * 1.25);
    if (wsev > 0) { e.buf = (e.buf || 0) + dt; rcmd += Math.sin(e.buf * 13) * 0.25 * wsev; }
    if (e.player && wsev > 0.4) { Radio.say('rollFail'); this.shake = Math.max(this.shake, 0.25 * wsev); }
    e.w[1] += (clamp(rcmd, -1.6, 1.6) * s.roll * (0.6 + 0.4 * cm) - e.w[1]) * Math.min(1, dt * 7);
    // pitch: limited both by control authority and by the structural / pilot G limit (real corner-speed behaviour)
    const auth = clamp((e.speed - 50) / 110, 0.35, 1);
    const gLim = (e.player ? (e.hard ? 10.5 : this.track ? 8.5 : 7.2) : (e.ally ? 9.5 : 9)) * (1 - 0.35 * wsev) * (e.gear ? 0.6 : 1);
    const wMax = Math.min(s.pitch * cm * auth, (gLim - 1) * 9.8 / Math.max(e.speed, 60)) / auth;
    e.w[0] += (clamp(e.ctl.p * s.pitch * cm, -wMax, wMax) - e.w[0]) * k;
    e.w[2] += (e.ctl.y * s.yaw * cm * (e.player && this.track ? 2.4 : 1) - e.w[2]) * k;
    if (e.lost.l || e.lost.r) { // torn wing: violent roll, lift loss, nose drops - unrecoverable
      const sd = e.lost.l ? -1 : 1; e.ctl.r = 0; e.ctl.p *= 0.2; e.ctl.y = 0;
      e.q = Q.norm(Q.mul(e.q, Q.mul(Q.axis([0, 0, -1], sd * 2.6 * dt), Q.axis([1, 0, 0], -0.5 * dt))));
    }
    let q = e.q;
    q = Q.mul(q, Q.axis([1, 0, 0], e.w[0] * auth * dt));
    q = Q.mul(q, Q.axis([0, 0, -1], e.w[1] * dt));
    q = Q.mul(q, Q.axis([0, -1, 0], e.w[2] * auth * dt));
    e.q = Q.norm(q);
    const f = e.fwd();
    e.g = 1 + Math.abs(e.w[0] * auth) * e.speed / 9.8;
    let target = (s.vMin + e.thr * (s.vMax - s.vMin) + (e.thr > 0.92 ? 30 : 0)) * clamp(1 - (e.p[1] - 6500) / 4000, 0.45, 1) * e.thrMul();
    if (e.gear) target *= 0.72; if (e.player && e.thr < 0.04) target = Math.min(target, 70);
    const thrust = (target - e.speed) * s.accel * (target > e.speed ? 0.42 : 0.3);
    const induced = 0.15 * Math.max(0, e.g - 2) ** 2 + Math.abs(e.w[2]) * e.speed * 0.05;
    e.speed += (thrust - 9.8 * f[1] * 0.9 - induced) * dt;
    e.speed = clamp(e.speed, 55, s.vMax * 1.3);
    const sink = Math.max(0, 100 - e.speed) * 0.35 + wsev * 25 + (e.lost.l || e.lost.r ? 140 : 0);
    const nv = [f[0] * e.speed, f[1] * e.speed - sink, f[2] * e.speed];
    if (dt > 0) { let ac = V.mul(V.sub(nv, e.vel), 1 / dt); const al = V.len(ac); if (al > 90) ac = V.mul(ac, 90 / al); e.acc = V.lerp(e.acc || [0, 0, 0], ac, 0.2); }
    e.vel = nv;
    e.p = V.madd(e.p, e.vel, dt);
  },
  steer(e, l, levelBias = 1, gain = 4, bankLim = 0) {
    const x = l[0], y = l[1], z = -l[2];
    const off = Math.atan2(Math.hypot(x, y), z);
    const r = e.right(), u = e.up();
    const bank = Math.atan2(-r[1], u[1]);
    const level = clamp(-bank * 1.6, -1, 1) * levelBias;
    const fine = e.player;
    const w = fine ? clamp((off - 0.09) / 0.25, 0, 1) : clamp((off - 0.04) / 0.22, 0, 1);
    if (z < -0.2) { e.ctl.r = clamp(Math.atan2(x, y) * 1.2, -1, 1); e.ctl.p = 1; e.ctl.y = 0; return; }
    const ba = Math.atan2(x, Math.abs(y) + 0.15);
    e.ctl.r = w * clamp(ba * 1.8, -1, 1) + (1 - w) * level;
    if (bankLim && Math.abs(bank) > bankLim && Math.sign(e.ctl.r) === Math.sign(bank)) e.ctl.r = clamp(-(Math.abs(bank) - bankLim) * Math.sign(bank) * 2, -1, 1);
    let p = clamp(Math.atan2(y, Math.max(z, 0.05)) * gain, -1, 1); if (p < 0) p *= 0.7;
    e.ctl.p = p;
    e.ctl.y = clamp(Math.atan2(x, Math.max(z, 0.05)) * gain * (fine ? 1.4 : 0.75), -1, 1);
    if (fine) { // damping: no wobble around the aim point
      e.ctl.p = clamp(e.ctl.p - e.w[0] / e.spec.pitch * 0.28, -1, 1);
      e.ctl.y = clamp(e.ctl.y - e.w[2] / e.spec.yaw * 0.3, -1, 1);
    }
  },
  leadDir(P, e) {
    const mz = V.add(P.p, Q.rot(P.q, [-0.9, 0.35, -5])), rv = V.sub(e.vel, P.vel), ac = e.acc || [0, 0, 0];
    let t = V.dist(e.p, mz) / 1050, ap = V.madd(V.madd(e.p, rv, t), ac, 0.5 * t * t); t = V.dist(ap, mz) / 1050; ap = V.madd(V.madd(e.p, rv, t), ac, 0.5 * t * t);
    return V.norm(V.sub(ap, mz));
  },
  // target tracking: while firing near an enemy, the jet keeps its nose on the lead point
  trackTarget(P, ref) {
    let best = null, ba = 1e9, bd = null; const f = P.fwd();
    for (const e of this.enemies) {
      if (!e.live) continue; const d = V.dist(e.p, P.p); if (d > 1600 || d < 60) continue;
      const to = V.norm(V.sub(e.p, P.p)), L = this.leadDir(P, e), cone = Math.max(0.13, Math.atan(60 / d));
      const a = Math.min(Math.acos(clamp(V.dot(ref, to), -1, 1)), Math.acos(clamp(V.dot(ref, L), -1, 1)), Math.acos(clamp(V.dot(f, L), -1, 1)));
      if (a < cone && a < ba) { ba = a; best = e; bd = L; }
    }
    return best ? { e: best, dir: bd } : null;
  },
  steerTo(e, dir, levelBias, gain, bankLim) { this.steer(e, Q.rot(Q.conj(e.q), V.norm(dir)), levelBias, gain, bankLim); },
  manual(P, x, y, pmax) {
    const r = P.right(), u = P.up(), bank = Math.atan2(-r[1], u[1]), upright = u[1] > 0.1;
    let p = y * pmax, roll = 0, yaw = 0;
    if (x) {
      roll = clamp((x * 1.2 - bank) * 2.4, -1, 1);
      if (!y && upright) p = Math.abs(x) * 0.62 * clamp(Math.abs(Math.sin(bank)) * 1.3, 0.2, 1);
      yaw = x * 0.35;
    } else if (!y) roll = clamp(-bank * 1.6, -1, 1);
    P.ctl.p = clamp(p - P.w[0] / P.spec.pitch * 0.15, -1, 1); P.ctl.r = roll; P.ctl.y = yaw;
  },
  dirFrom(P, kx, ky) {
    const f = P.fwd(), h = Math.atan2(f[0], -f[2]) + kx * 0.8, el = clamp(Math.asin(clamp(f[1], -1, 1)) * (ky ? 1 : 0.8) + ky * 0.6, -1.35, 1.35);
    return [Math.sin(h) * Math.cos(el), Math.sin(el), -Math.cos(h) * Math.cos(el)];
  },

  // ---------- player ----------
  resetAim() {
    const f = this.player.fwd();
    Input.aimYaw = Math.atan2(f[0], -f[2]); Input.aimPitch = Math.asin(clamp(f[1], -1, 1)); Input.aim = f;
  },
  playerControl(dt) {
    const P = this.player, K = Input.keys, inv = Input.invert ? -1 : 1, f = P.fwd();
    P.hard = false;
    if (this.cobraAimT > 0 && this.cobraAim && this.cobraAim.live) {
      this.cobraAimT -= dt; const to = V.norm(V.sub(V.madd(this.cobraAim.p, this.cobraAim.vel, 0.4), P.p));
      this.steerTo(P, to, 0.8, 3, 1.4); Input.aimYaw = Math.atan2(to[0], -to[2]); Input.aimPitch = Math.asin(clamp(to[1], -1, 1)); Input.aim = to;
      if (this.cobraAimT > 0.5) return;
    }
    const ky = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0);
    const kx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
    if (this.auto) {
      const stickIn = Input.stick && (Math.abs(Input.stickX) > 0.35 || Math.abs(Input.stickY) > 0.35);
      if (ky || kx || stickIn) { this.auto = null; this.msg(T('autoOff'), '#ffb347', 2); }
      else { this.autoland(P, dt); this.resetAim(); return; }
    }
    const kr = (K.KeyE ? 1 : 0) - (K.KeyQ ? 1 : 0);
    // throttle
    if (K.ShiftLeft || K.ShiftRight || K.KeyR) P.thr += dt * 0.6;
    if (K.KeyZ) P.thr -= dt * 0.6;
    if (Input.thrDelta) { P.thr += Input.thrDelta; Input.thrDelta = 0; }
    if (Input.thrSet != null) P.thr = Input.thrSet;
    P.thr = clamp(P.thr, 0, 1);
    const level = () => this.steerTo(P, [f[0], 0, f[2]], 1, 1.6);
    if (Input.stick) {
      // phone stick: up/down = pitch (hold for a loop), left/right = banked turn
      // dead zone + expo curve: fine aiming near the centre, full authority at the edge
      const ex = v => { const a = Math.abs(v); if (a < 0.1) return 0; const n = (a - 0.1) / 0.9; return Math.sign(v) * Math.min(1, (0.38 * n + 0.62 * n * n) * (Main.save.sens || 1)); };
      const sx = ex(Input.stickX), sy = ex(Input.stickY);
      P.hard = Math.abs(sy) > 0.75;
      if (sx || sy) this.manual(P, sx, sy * inv, 0.8); else level();
      this.resetAim();
    } else if (ky || kx) {
      // keyboard: W/S = pitch rate (hold W: 180° after ~2.5 s, full loop ~5 s), A/D = banked turn
      P.hard = ky !== 0; // W/S = deliberate hard pull; A/D alone = normal turn
      this.manual(P, kx, ky * inv, 0.72);
      this.resetAim();
    } else if (Input.mode === 'mouse' && Input.locked) {
      // War Thunder style: mouse moves the aim marker, aircraft follows it
      let a = [Math.sin(Input.aimYaw) * Math.cos(Input.aimPitch), Math.sin(Input.aimPitch), -Math.cos(Input.aimYaw) * Math.cos(Input.aimPitch)];
      const ang = Math.acos(clamp(V.dot(a, f), -1, 1)), lim = 1.0;
      P.hard = ang > 0.45; // big aim correction = hard maneuver
      if (ang > lim) { a = V.norm(V.lerp(f, a, lim / ang)); Input.aimYaw = Math.atan2(a[0], -a[2]); Input.aimPitch = Math.asin(clamp(a[1], -1, 1)); }
      Input.aim = a;
      this.steerTo(P, a, 0.8, 3, 1.4);
    } else if (Input.mode === 'mouse' && Input.mouseMoved && !Input.touchUI) {
      // fallback without pointer lock: cursor offset = direction
      const W = innerWidth, H = innerHeight, Rr = Math.min(W, H) * 0.42;
      let ox = (Input.mx - W / 2) / Rr, oy = -(Input.my - H / 2) / Rr * inv;
      const m = Math.hypot(ox, oy), dz = 0.04;
      if (m < dz) level(); else { const k = (m - dz) / m; this.steer(P, V.norm([clamp(ox * k, -1.3, 1.3) * 0.85, clamp(oy * k, -1.3, 1.3) * 0.85, -1]), 0.7, 2.2); }
    } else level();
    if (kr) P.ctl.r = kr;
    // tracking
    this.track = null;
    this.trackBreak = Math.max(0, (this.trackBreak || 0) - dt);
    Input.mouseAcc = (Input.mouseAcc || 0) * Math.max(0, 1 - dt * 4);
    if (Input.mouseAcc > 0.2) { this.trackBreak = 0.6; Input.mouseAcc = 0; }
    if (Main.save.assist && !Input.lookActive && this.trackBreak <= 0) {
      const firing = Input.lmb || K.Space || Input.fireTouch;
      const ref = Input.mode === 'mouse' && Input.locked && !Input.touchUI ? Input.aim : f;
      if (firing) {
        const tr = this.trackTarget(P, ref);
        if (tr) {
          this.track = tr.e; this.steerTo(P, tr.dir, 0.9, 3.4, 1.4);
          if (Input.mode === 'mouse' && Input.locked) { const to = V.norm(V.sub(tr.e.p, P.p)); Input.aim = to; Input.aimYaw = Math.atan2(to[0], -to[2]); Input.aimPitch = Math.asin(clamp(to[1], -1, 1)); }
        }
      }
    }
    // ground protection
    this.autoPull = false;
    if (Main.save.assist) {
      const ag = P.p[1] - World.ground(P.p[0], P.p[2]), ah = V.madd(P.p, P.vel, 2.5);
      if (!(P.gear && this.nearBase) && !P.onGround && (ah[1] < World.ground(ah[0], ah[2]) + 70 || (ag < 110 && P.vel[1] < 0))) { this.steerTo(P, [f[0], 0.8, f[2]], 1, 3); this.autoPull = true; this.resetAim(); }
    }
    // zone
    const out = Math.max(Math.abs(P.p[0]), Math.abs(P.p[2])) > ZONE;
    this.outT = out ? this.outT + dt : 0;
    if (this.outT > 4) { this.steerTo(P, [-P.p[0], 0, -P.p[2]], 1); this.resetAim(); }
  },
  assistAim(P) {
    if (!Main.save.assist) return null;
    const f = P.fwd(), mz = V.add(P.p, Q.rot(P.q, [-0.9, 0.35, -5]));
    let best = null, ba = 1e9, bdir = null;
    for (const e of this.enemies) {
      if (!e.live) continue;
      const d = V.dist(e.p, P.p); if (d > 1800) continue;
      const dir = this.leadDir(P, e), a = Math.acos(clamp(V.dot(f, dir), -1, 1)); void mz;
      const cone = Math.max(0.11, Math.atan(45 / d));
      if (a < cone && a < ba) { ba = a; best = e; bdir = dir; }
    }
    return best ? { e: best, dir: bdir } : null;
  },
  fireGun(e, dir, spd, dmg, spread, life) {
    if (e.player && this.st) this.st.shots++;
    const d = V.norm([dir[0] + rnd(-spread, spread), dir[1] + rnd(-spread, spread), dir[2] + rnd(-spread, spread)]);
    const off = e.player ? Q.rot(e.q, [-0.9, 0.35, -5]) : V.mul(e.fwd(), 6);
    const p = V.add(e.p, off);
    this.bullets.push({ p, prev: p, v: V.madd(e.vel, d, spd), life: life || 1.6, dmg, pl: e.player, ally: !!e.ally, owner: e, tgt: e.player && this.assist ? this.assist.e : null });
    if (e.player) this.part(V.madd(p, e.fwd(), 2), e.vel, 1.2, 2.2, 0.05, [1, 0.9, 0.5, 1], [1, 0.6, 0.2, 0], true);
  },
  launchMissile(e, target) {
    const f = e.fwd(), p = V.add(e.p, Q.rot(e.q, [e.player ? (this.t * 10 | 0) % 2 ? 4 : -4 : 0, -1.0, 0]));
    this.missiles.push({ p, dir: f, speed: e.speed + 20, target, owner: e, life: 9, pl: e.player || !!e.ally, decoy: null, trail: 0, age: 0, minD: 1e9 });
    if (e.player || (this.player && V.dist(e.p, this.player.p) < 3000)) Snd.launch();
  },
  dropFlares(e) {
    if (e.flares <= 0 || e.flareCD > 0) return false;
    e.flares--; e.flareCD = e.player ? 1.0 : 3;
    const objs = [];
    for (let i = 0; i < 4; i++) {
      const v = V.add(V.mul(e.vel, 0.6), Q.rot(e.q, [rnd(-25, 25), rnd(-20, 5), rnd(10, 30)]));
      const o = { p: V.add(e.p, Q.rot(e.q, [0, -1, 3])), v, life: 3.2 }; this.flareObjs.push(o); objs.push(o);
    }
    for (const m of this.missiles) {
      if (m.target !== e || m.decoy) continue;
      if (V.dist(m.p, e.p) > 4000) continue;
      if (Math.random() < (e.player ? 0.9 : e.ace ? 0.7 : 0.25)) { m.decoy = objs[(Math.random() * 4) | 0]; m.target = null; }
    }
    if (e.player) Snd.flare();
    return true;
  },

  // ---------- particles ----------
  part(p, v, s0, s1, life, c0, c1, add, g = 0, drag = 0) {
    if (this.parts.length > 3300) return;
    this.parts.push({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], s0, s1, life, t: 0, c0, c1, add, g, drag });
  },
  explode(p, sc = 1, vel = [0, 0, 0]) {
    const rd = () => V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);
    for (let i = 0; i < 18 * sc; i++) this.part(p, V.madd(V.mul(vel, 0.3), rd(), rnd(10, 55) * sc), 4 * sc, rnd(16, 30) * sc, rnd(0.5, 1.1), [1, 0.85, 0.45, 1], [1, 0.25, 0.05, 0], true, 0, 1.6);
    for (let i = 0; i < 12 * sc; i++) this.part(p, V.madd(V.mul(vel, 0.2), rd(), rnd(4, 20) * sc), 8 * sc, rnd(35, 60) * sc, rnd(2.5, 4.5), [0.22, 0.2, 0.18, 0.8], [0.45, 0.45, 0.45, 0], false, -3, 0.6);
    for (let i = 0; i < 10 * sc; i++) this.part(p, V.madd(V.mul(vel, 0.3), rd(), rnd(30, 90)), 1.6, 1.2, rnd(1.5, 2.5), [0.12, 0.1, 0.08, 1], [0.1, 0.1, 0.1, 0.5], false, 9.8, 0.2);
    this.part(p, [0, 0, 0], 10 * sc, 75 * sc, 0.2, [1, 1, 0.9, 1], [1, 0.8, 0.5, 0], true);
    const d = V.dist(p, this.cam.pos);
    Snd.explosion(d);
    if (d < 600) this.shake = Math.max(this.shake, (1 - d / 600) * 1.2);
  },

  // ---------- damage ----------
  // ---------- damage model (modules) ----------
  damage(e, dmg, byPlayer) { this.hit(e, e.p, dmg, 'gun', byPlayer); },
  hit(e, pt, dmg, kind, byPlayer) {
    if (!e.live) return;
    if (byPlayer && !e.player && this.st) { if (kind === 'gun') this.st.hits++; else if (kind === 'missile') this.st.mslHits++; }
    if (e.player) {
      if (this.invuln > 0) return;
      dmg *= Math.min(1, 0.55 + this.wave * 0.06);
      this.dmgFlash = Math.min(1, this.dmgFlash + 0.3); this.shake = Math.max(this.shake, 0.5); if (this.t - (this.hapT || -9) > 0.25) { this.hapT = this.t; YSDK.haptic(kind === 'missile' ? 'heavy' : 'medium'); }
      if (!this._hurtCD || this._hurtCD <= 0) { Snd.hurt(); this._hurtCD = 0.15; } Radio.say('hit');
    } else { e.flash = 0.12; if (byPlayer) e.byPlayer = true; }
    const sc = e.kind === 'bomber' ? 3 : e.kind === 'drone' ? 0.6 : 1;
    const o = Q.rot(Q.conj(e.q), V.sub(pt, e.p));
    o[0] += rnd(-2.5, 2.5) * sc; o[2] += rnd(-4, 4) * sc;
    if (kind === 'missile') {
      for (const m of ['eng', 'fuel', 'tail', 'ck', Math.random() < 0.5 ? 'wl' : 'wr']) this.modDmg(e, m, dmg * rnd(0.3, 1.1), byPlayer);
    } else {
      let m;
      if (Math.abs(o[0]) > 2.4 * sc) m = o[0] > 0 ? 'wr' : 'wl';
      else if (o[2] > 4 * sc) m = 'tail';
      else if (o[2] < -4 * sc) m = 'ck';
      else if (o[2] > 0.5 * sc) m = 'eng';
      else m = 'fuel';
      this.modDmg(e, m, dmg * 1.7, byPlayer);
    }
    e.hp -= dmg;
    if (e.live && e.hp <= 0) this.destroy(e, byPlayer || e.byPlayer, 'struct');
  },
  modDmg(e, m, d, byPlayer) {
    if (!e.live || (m === 'wl' && e.lost.l) || (m === 'wr' && e.lost.r)) return;
    const mx = e.mmax[m], before = e.mod[m];
    e.mod[m] = Math.max(0, e.mod[m] - d);
    const say = (key, col) => { if (e.player) this.msg(T(key), col || '#ffb347', 2.2); else if (byPlayer) { this.hitText(T(key), col); if (this.hitCam && this.hitCam.e === e) this.hitCam.txt = T(key); } };
    const ri = id => { if (e.player) Radio.say(id); }, side = b => e.twin ? b + (Math.random() < 0.5 ? 'L' : 'R') : b + '1';
    if ((m === 'eng' || m === 'fuel') && e.fire <= 0 && Math.random() < (m === 'fuel' ? 0.1 : 0.07) * (e.player ? 0.5 : 1) * (d > 30 ? 3 : 1)) {
      e.fire = e.player ? 18 : rnd(5, 10); say('fireTxt', '#ff7a3d'); ri(side('fire'));
    }
    if (m === 'fuel' && !e.leak && e.mod.fuel < mx * 0.7) { e.leak = true; say('leakTxt', '#cfe6ff'); ri('fuel'); }
    if (before > 0 && e.mod[m] <= 0) {
      if (m === 'eng') { say('engTxt'); ri(side('eng')); }
      else if (m === 'tail') { say('tailTxt'); ri('hydro'); if (!e.player) this.destroy(e, byPlayer || e.byPlayer, 'tail'); }
      else if (m === 'wl' || m === 'wr') { say('wingTxt', '#ff5a4a'); this.loseWing(e, m === 'wl' ? 'l' : 'r'); if (!e.player) this.destroy(e, byPlayer || e.byPlayer, 'wing'); else { Radio.say('eject'); this.shake = 1.2; } }
      else if (m === 'ck') { if (!e.player) { say('pilotTxt', '#ff5a4a'); this.destroy(e, byPlayer || e.byPlayer, 'pilot'); } }
    } else if (before >= mx * 0.5 && e.mod[m] < mx * 0.5) {
      if (m === 'eng') say('engDmgTxt'); else if (m === 'wl' || m === 'wr') { say('wingDmgTxt'); ri('wing'); } else if (m === 'tail') { say('tailDmgTxt'); ri('hydro'); }
    }
    if (e.player && m === 'ck') {
      this.crack();
      const w = 1 - e.mod.ck / mx, wb = 1 - before / mx;
      if (wb < 0.4 && w >= 0.4) { this.msg(T('woundTxt'), '#ff5a4a', 3); Radio.say('wounded'); }
      if (wb < 0.75 && w >= 0.75) { this.msg(T('woundHeavyTxt'), '#ff3030', 3); Radio.say('woundHeavy'); }
      if (e.mod.ck <= 0) { this.killPlayer('pilot'); }
    }
  },
  destroy(e, byPlayer, how) {
    if (byPlayer && e.live && !e.player) YSDK.haptic('ok');
    if (!e.live) return;
    if (e.player) { this.killPlayer('shot'); return; }
    e.hp = Math.min(e.hp, 0);
    if (how === 'struct' && Math.random() < 0.35) { this.explode(e.p, e.kind === 'bomber' ? 2 : 1, e.vel); e.dead = true; e.dying = 0; }
    else {
      e.dying = how === 'pilot' ? rnd(4, 6) : rnd(2.5, 4);
      e.spin = how === 'wing' ? rnd(5, 8) * (e.lost.l ? -1 : 1) : how === 'pilot' ? 0 : rnd(1, 3) * (Math.random() < 0.5 ? -1 : 1);
      e.drop = how === 'pilot' ? 0.12 : how === 'tail' ? 0.6 : 0.35;
      if (how !== 'pilot') e.fire = 99;
      this.part(e.p, [0, 0, 0], 4, 22, 0.4, [1, 0.8, 0.4, 1], [1, 0.3, 0.05, 0], true);
    }
    if (e.ally) { this.msg(e.name + ' ' + T('wingDownTxt'), '#ff8a60', 3); Radio.say('wingDown'); return; }
    if (!byPlayer && e.byAlly) { this.allyKills++; Radio.say('wingKill'); }
    if (byPlayer) {
      this.kills++; if (e.kind === 'bomber') this.st.bombers++; this.comboT > 0 ? this.combo++ : (this.combo = 1); this.comboT = 6;
      const pts = e.spec.score * Math.min(this.combo, 5);
      this.score += pts;
      this.msg((e.kind === 'bomber' ? T('bomberKill') : T('kill')) + '  +' + pts + (this.combo > 1 ? '  ×' + Math.min(this.combo, 5) : ''), '#7dffa0', 2.2);
      if (this.lock.cand === e) this.lock = { cand: null, t: 0, locked: false };
      Radio.say(this.combo >= 3 ? 'multi' : 'kill_' + (1 + (Math.random() * 3 | 0)));
    }
  },
  loseWing(e, side) {
    if (e.lost[side]) return;
    e.lost[side] = true; e.mod['w' + side] = 0;
    const Mo = Models[e.kind], c = side === 'l' ? Mo.lc : Mo.rc;
    const wc = V.add(e.p, Q.rot(e.q, c));
    this.debris.push({ mesh: Mo[side], c, q: e.q, wc, v: V.add(V.mul(e.vel, 0.85), Q.rot(e.q, [side === 'l' ? -18 : 18, 12, 0])), av: V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), as: rnd(2, 5), life: 9, sm: 0 });
    this.part(wc, [0, 0, 0], 3, 18, 0.35, [1, 0.85, 0.5, 1], [1, 0.3, 0.05, 0], true);
    if (V.dist(wc, this.cam.pos) < 3000) Snd.noise(0.4, 2500, 300, 0.35);
  },
  crack() {
    if (this.cracks.length >= 6) return;
    const x = rnd(0.2, 0.8), y = rnd(0.12, 0.62), lines = [];
    const n = 5 + (Math.random() * 4 | 0);
    for (let i = 0; i < n; i++) {
      let a = i / n * Math.PI * 2 + rnd(-0.3, 0.3), px = 0, py = 0; const seg = [[0, 0]];
      const len = rnd(40, 120);
      for (let k = 0; k < 4; k++) { a += rnd(-0.5, 0.5); px += Math.cos(a) * len / 4; py += Math.sin(a) * len / 4; seg.push([px, py]); }
      lines.push(seg);
    }
    this.cracks.push({ x, y, lines });
    Snd.noise(0.15, 4000, 1500, 0.3, 'highpass');
  },
  hitText(txt, col) {
    const h = this.hitTexts.find(o => o.txt === txt);
    if (h) { h.t = 1.6; return; }
    this.hitTexts.push({ txt, col: col || '#ffd27a', t: 1.6 });
    if (this.hitTexts.length > 3) this.hitTexts.shift();
  },
  effects(e, dt) {
    if (e.fire > 0) {
      e.fire -= dt;
      if (e.live) {
        e.hp -= e.spec.hp * (e.player ? 0.018 : 0.035) * dt; e.mod.eng = Math.max(0, e.mod.eng - e.mmax.eng * 0.04 * dt);
        if (e.fire <= 0 && e.player) { this.msg(T('extTxt'), '#7dffa0', 2); Radio.say('ext'); }
        if (e.hp <= 0) this.destroy(e, e.byPlayer, 'struct');
      }
    }
    e.fxT -= dt; if (e.fxT > 0) return; e.fxT = 0.035;
    const sc = e.player ? 0.45 : e.kind === 'bomber' ? 2.5 : e.kind === 'drone' ? 0.6 : 1;
    const ep = V.add(e.p, Q.rot(e.q, [0, 0, e.kind === 'bomber' ? 6 : e.kind === 'drone' ? 3 : 8.5]));
    const ef = clamp(e.mod.eng / e.mmax.eng, 0, 1), jit = () => [rnd(-2, 2), rnd(0, 3), rnd(-2, 2)];
    if (ef < 0.6 && e.fire <= 0) this.part(ep, jit(), 2.5 * sc, (12 + (1 - ef) * 22) * sc, 2.4, [0.38, 0.38, 0.38, 0.25 + 0.5 * (1 - ef)], [0.55, 0.55, 0.55, 0], false, -1, 0.4);
    if (e.leak) {
      const side = e.mod.wl < e.mod.wr ? -1 : 1;
      this.part(V.add(e.p, Q.rot(e.q, [side * 2.6 * sc, -0.1, 2 * sc])), jit(), 1.2 * sc, 7 * sc, 1.6, [0.93, 0.95, 0.97, 0.5], [0.93, 0.95, 0.97, 0], false, 0, 0.3);
    }
    if (e.fire > 0) {
      this.part(ep, jit(), 2.5 * sc, 7 * sc, 0.35, [1, 0.8, 0.35, 1], [1, 0.25, 0.05, 0], true);
      this.part(ep, jit(), 4 * sc, 24 * sc, 2.8, [0.08, 0.07, 0.07, 0.8], [0.28, 0.27, 0.27, 0], false, -2, 0.4);
    }
  },
  faultsUpdate(P) {
    const m = P.mod, mx = P.mmax, F = [];
    if (P.fire > 0) F.push(['fire', P.twin ? (P.fireSide || (P.fireSide = Math.random() < 0.5 ? 'fireL' : 'fireR')) : 'fire1', T('fFire'), 2]); else P.fireSide = null;
    if (m.eng <= 0) F.push(['eng', P.twin ? (P.engSide || (P.engSide = Math.random() < 0.5 ? 'engL' : 'engR')) : 'eng1', T('fEng'), 2]);
    else if (m.eng < mx.eng * 0.5) F.push(['engd', null, T('fEngD'), 1]);
    if (m.tail < mx.tail * 0.35) F.push(['hyd', 'hydro', T('fHyd'), 2]);
    if (m.wl < mx.wl * 0.35 || m.wr < mx.wr * 0.35 || P.lost.l || P.lost.r) F.push(['wing', 'wing', T('fWing'), 2]);
    if (P.leak) F.push(['fuel', 'fuel', T('fFuel'), 1]);
    if (1 - m.ck / mx.ck > 0.4) F.push(['pil', null, T('woundShort'), 2]);
    if (P.gearBroken) F.push(['gear', null, T('fGear'), 1]);
    if (this.lowAlt) F.push(['alt', 'alt', T('pullUp'), 2]);
    if (this.critical) F.push(['ej', 'eject', T('ejectHud'), 3]);
    this.faults = F;
    for (const f of F) if (f[1]) Radio.say(f[1]);
  },
  modulePos(kind) {
    return [['ck', [0, 0.7, -5.4], 0.9], ['fuel', [0, 0.1, -1.2], 1.2], ['eng', [0, 0, 4.6], 1.25], ['tail', [0, 2.2, 6.6], 1.0],
      ['wl', [-2.8, 0, 1.6], 0.9], ['wl', [-4.4, 0, 2.6], 0.8], ['wr', [2.8, 0, 1.6], 0.9], ['wr', [4.4, 0, 2.6], 0.8]];
  },
  renderHitCam(r) {
    const hc = this.hitCam, e = hc.e, sc = e.kind === 'bomber' ? 3 : e.kind === 'drone' ? 0.6 : 1;
    const pos = V.mul([16, 8, -12], sc), cam = { pos, q: Q.look(V.mul(pos, -1), [0, 1, 0]), fov: 0.72 };
    GL.beginView(r, cam, [0.025, 0.05, 0.09]);
    const mm = M.model(Q.id(), [0, 0, 0]);
    this.drawPlane(Models[e.kind], mm, e.lost, 0.05, [0.42, 0.5, 0.62]);
    GL.gl.clear(GL.gl.DEPTH_BUFFER_BIT);
    for (const [m, p, rad] of this.modulePos(e.kind)) {
      if ((m === 'wl' && e.lost.l) || (m === 'wr' && e.lost.r)) continue;
      const f = e.mod[m] / e.mmax[m], col = f <= 0 ? [0.25, 0.25, 0.28] : f < 0.35 ? [1.6, 0.25, 0.15] : f < 0.7 ? [1.6, 1.1, 0.2] : [0.3, 1.4, 0.5];
      GL.draw(Models.usphere, M.model(Q.id(), V.mul(p, sc), rad * sc), (m === 'eng' || m === 'fuel') && e.fire > 0 && (this.t * 6 | 0) % 2 ? [2, 0.8, 0.1] : col);
    }
    const n = hc.hits.length;
    hc.hits.forEach((h, i) => GL.draw(Models.usphere, M.model(Q.id(), [h[0], h[1], h[2]], (h[3] ? 0.9 : 0.28) * sc), i >= n - 3 ? [2.4, 2.4, 2.2] : [2.2, 0.25, 0.15]));
    GL.endMeshes();
    this.hitView = { rect: r };
    GL.endView();
  },
  // ILS-style approach geometry: runway along Z, approach from the side the plane is on
  approach(P) {
    const A = World.AB, side = this.auto ? this.auto.side : (P.p[2] >= A[1] ? 1 : -1);
    const td = A[1] + side * 780, s = (P.p[2] - td) * side, lat = P.p[0] - A[0];
    const want = World.ABH + 2 + Math.max(0, s) * 0.055;
    return { side, td, s, lat, want, dAlt: P.p[1] - want };
  },
  autoland(P, dt) {
    const A = World.AB, au = this.auto, ap = this.approach(P), f = P.fwd();
    if (au.ph === 'climb') {
      const h = V.norm([f[0], 0, f[2]]), agl = P.p[1] - World.ground(P.p[0], P.p[2]);
      this.steerTo(P, [h[0], 0.28, h[2]], 1, 2); P.thr = 1;
      if (P.gear && agl > 40) this.toggleGear(P);
      if (agl > 450) { this.auto = null; this.msg(T('autoOff'), '#7dffa0', 2); }
      return;
    }
    const hdgOk = f[2] * -au.side > 0.75;
    if (au.ph === 'entry') {
      const E = [A[0], World.ABH + 380, A[1] + au.side * (au.far ? 8500 : 6200)];
      au.dist = Math.hypot(E[0] - P.p[0], E[2] - P.p[2]);
      const to = V.sub(E, P.p);
      let gmax = 0; for (const k of [600, 1500, 2600]) gmax = Math.max(gmax, World.ground(P.p[0] + f[0] * k, P.p[2] + f[2] * k), World.ground(P.p[0] + to[0] / (Math.hypot(to[0], to[2]) + 1) * k, P.p[2] + to[2] / (Math.hypot(to[0], to[2]) + 1) * k));
      const hz = Math.hypot(to[0], to[2]) + 1;
      if (P.p[1] < gmax + 320) to[1] = Math.max(to[1], (gmax + 420 - P.p[1]) * 3 + hz * 0.05);
      else if (P.p[1] + to[1] * 0.5 < gmax + 250) to[1] = 0;
      this.steerTo(P, to, 1, 2.2);
      const vC = au.dist > 7000 ? 270 : 150 + (au.dist - 1500) / 5500 * 120; P.thr = clamp(0.45 + (clamp(vC, 150, 270) - P.speed) * 0.02, 0.05, 1);
      if (Math.hypot(to[0], to[2]) < 1300 || (ap.s > 2500 && Math.abs(ap.lat) < ap.s * 0.25 + 200 && hdgOk && Math.abs(ap.dAlt) < 250)) { au.ph = 'final'; au.far = 0; Radio.say('approach'); }
    } else {
      if ((!hdgOk && ap.s < 2600) || Math.abs(ap.lat) > Math.max(ap.s, 0) * 0.45 + 900) { au.ph = 'entry'; au.far = 1; return; }
      if (!P.gear) { if (P.speed > 150) P.thr = 0; else this.toggleGear(P); }
      const hAgl = P.p[1] - (World.ABH + 2.4);
      const look = clamp(ap.s * 0.25, 350, 1100);
      const zA = P.p[2] - au.side * look, sA = (zA - ap.td) * au.side;
      let yA = World.ABH + 2 + Math.max(0, sA) * 0.055 + (ap.want - P.p[1]) * 0.6;
      if (hAgl < 14 && ap.s < 400) yA = P.p[1] - look * 0.035; // flare
      const latK = clamp(-ap.lat * 0.9, -look * 0.5, look * 0.5);
      this.steerTo(P, [latK, yA - P.p[1], zA - P.p[2]], 1, 2.4, 0.5);
      const vT = P.gear ? 102 : 140;
      P.thr = hAgl < 14 && ap.s < 400 ? 0 : clamp(0.3 + (vT - P.speed) * 0.035 - (P.vel[1] < -9 ? -0.15 : 0), 0, 1);
    }
  },
  toggleAuto(P) {
    if (P.dead) return;
    if (P.onGround) { this.autoTO = !this.autoTO; this.msg(this.autoTO ? T('autoTO') : T('autoOff'), '#7dffa0', 2); return; }
    if (this.auto) { this.auto = null; this.msg(T('autoOff'), '#ffb347', 2); return; }
    const side = P.p[2] >= World.AB[1] ? 1 : -1;
    this.auto = { ph: 'entry', side }; this.msg(T('autoOn'), '#7dffa0', 3); Radio.say('autoOn');
  },
  toggleGear(P) {
    if (P.onGround) return;
    if (!P.gear && P.speed > 150) { this.msg(T('gearSpeedTxt'), '#ffb347', 2); Radio.say('gearSpeed'); return; }
    P.gear = !P.gear; Radio.say(P.gear ? 'gearDown' : 'gearUp'); Snd.noise(0.7, 400, 900, 0.25, 'bandpass', 1.5);
  },
  onRunway(p) { return Math.abs(p[0] - World.AB[0]) < 40 && Math.abs(p[2] - World.AB[1]) < 1300; },
  contactCheck(P) {
    const rw = this.onRunway(P.p), gh = rw ? World.ABH + 0.6 : World.ground(P.p[0], P.p[2]);
    if (P.p[1] > gh + (P.gear ? 2.4 : 1.2)) return;
    const f = P.fwd(), r = P.right(), u = P.up(), bank = Math.atan2(-r[1], u[1]), pitch = Math.asin(clamp(f[1], -1, 1));
    const aligned = Math.abs(f[0]) < 0.42, vs = -P.vel[1];
    const attitude = rw && aligned && Math.abs(bank) < 0.45 && pitch > -0.2 && pitch < 0.5 && !P.lost.l && !P.lost.r;
    const land = (kind) => { this.st.lands++; P.onGround = true; P.p[1] = gh + (P.belly ? 1.2 : 2.4); this.service = 0; this.serviced = false; this.landKind = kind; Snd.noise(0.4, 700, 150, 0.5); };
    if (attitude && P.gear && vs < 10 && P.speed < 132) { this.autoLanded = !!this.auto; this.auto = null; P.thr = 0; land('soft'); this.msg(T('touchTxt'), '#7dffa0', 3); Radio.say('touchdown'); }
    else if (attitude && P.gear && vs < 18 && P.speed < 158) { this.autoLanded = !!this.auto; this.auto = null; P.thr = 0;
      land('hard'); P.gearBroken = true; this.shake = 1; P.hp -= P.spec.hp * 0.3; P.mod.wl *= 0.75; P.mod.wr *= 0.75; this.cracks.length < 2 && this.crack();
      this.msg(T('hardLandTxt'), '#ffb347', 3); Radio.say('hardLand');
    } else if (attitude && !P.gear && vs < 8 && P.speed < 135) { this.autoLanded = !!this.auto; this.auto = null; P.thr = 0;
      P.belly = true; land('belly'); this.shake = 1.4; P.hp -= P.spec.hp * 0.45; P.mod.fuel *= 0.5; P.mod.eng *= 0.3;
      this.msg(T('bellyTxt'), '#ffb347', 3); Radio.say('belly');
    } else { P.p[1] = gh + 1; this.killPlayer('crash'); }
    if (P.hp <= 0 && !P.dead) this.killPlayer('crash');
  },
  groundUpdate(P, dt) {
    const K = Input.keys, f = P.fwd();
    let hd = Math.atan2(f[0], -f[2]), pitch = Math.asin(clamp(f[1], -1, 1));
    // steering & rotation input
    let sx = 0, sy = 0;
    if (Input.stick) { sx = Input.stickX; sy = Input.stickY; }
    else if (K.KeyA || K.KeyD || K.ArrowLeft || K.ArrowRight || K.KeyW || K.KeyS || K.ArrowUp || K.ArrowDown) { sx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0); sy = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0); }
    else if (Input.mode === 'mouse' && Input.locked) { let dy = Input.aimYaw - hd; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); sx = clamp(dy * 3, -1, 1); sy = clamp((Input.aimPitch - pitch) * 4, -1, 1); }
    if (K.ShiftLeft || K.ShiftRight || K.KeyR) P.thr += dt * 0.6;
    if (K.KeyZ) P.thr -= dt * 0.6;
    if (Input.thrDelta) { P.thr += Input.thrDelta; Input.thrDelta = 0; }
    if (Input.thrSet != null) P.thr = Input.thrSet;
    P.thr = clamp(P.thr, 0, 1);
    if ((this.autoLanded || this.autoTO) && !sx) { // keep the aircraft on the runway centreline
      const dz = Math.sign(f[2]) || -1, ex = P.p[0] - World.AB[0], want = Math.atan2(clamp(-ex * 0.04, -0.3, 0.3), -dz);
      let dh = Math.atan2(Math.sin(want - hd), Math.cos(want - hd)); sx = clamp(dh * 4, -1, 1);
    }
    if (this.autoTO && this.serviced) { P.thr = 1; if (P.speed > 74) sy = 1; }
    hd += sx * 0.35 * dt * clamp(P.speed / 20, 0, 1);
    const target = P.thr * P.spec.vMax * 0.55;
    const broken = P.belly || P.gearBroken;
    P.speed += (broken ? -26 * dt : (target - P.speed) * 0.25 * dt); if (P.thr < 0.05) P.speed = Math.max(0, P.speed - 14 * dt);
    if (broken && P.speed > 5) { const bp = V.add(P.p, Q.rot(P.q, [rnd(-1.5, 1.5), -1.2, rnd(-3, 5)])); this.part(bp, [rnd(-8, 8), rnd(2, 8), rnd(-8, 8)], 0.6, 0.2, 0.4, [1, 0.85, 0.4, 1], [1, 0.4, 0.1, 0], true, 9.8); if (Math.random() < 0.3) this.part(bp, [0, 2, 0], 3, 14, 1.5, [0.5, 0.48, 0.45, 0.5], [0.6, 0.6, 0.6, 0], false); }
    P.speed = Math.max(0, P.speed);
    if (!broken && P.speed > 72 && sy > 0.2) pitch = Math.min(0.28, pitch + 0.35 * dt); else pitch = Math.max(0, pitch - 0.3 * dt);
    const dir = [Math.sin(hd), 0, -Math.cos(hd)];
    P.q = Q.mul(Q.look(dir, [0, 1, 0]), Q.axis([1, 0, 0], pitch));
    P.vel = V.mul(dir, P.speed); P.p = V.madd(P.p, P.vel, dt); P.p[1] = World.ABH + (P.belly ? 1.8 : 3);
    P.w = [0, 0, 0]; P.ctl = { p: 0, r: 0, y: 0 };
    if (!this.onRunway(P.p) && P.speed > 15) { this.killPlayer('crash'); return; }
    if (pitch > 0.12 && P.speed > 78) { P.onGround = false; this.msg(T('takeoffTxt'), '#7dffa0', 2); P.p[1] += 1; this.resetAim(); if (this.autoTO) { this.autoTO = false; this.autoLanded = false; this.auto = { ph: 'climb', side: 1 }; } return; }
    // service on the runway
    if (P.speed < 8 && !this.serviced) {
      if (!this.service) Radio.say('service');
      this.service = (this.service || 0) + dt;
      if (this.service >= 8) {
        this.serviced = true; this.service = 0;
        P.repair(1); P.hp = P.spec.hp; P.gearBroken = false; if (P.belly) { P.belly = false; P.gear = true; } P.missiles = P.spec.missiles; P.flares = P.spec.flares; P.ammo = P.spec.ammo || 300; P.ext = 1; P.fire = 0; P.leak = false;
        if (this.autoLanded) this.autoTO = true;
        this.cracks = []; this.gStress = 0; Radio.say('serviceDone'); this.msg(T('serviceDoneTxt'), '#7dffa0', 3); Snd.fanfare();
      }
    } else if (P.speed >= 8) this.service = 0;
  },
  woundUpdate(P, dt) {
    const w = 1 - P.mod.ck / P.mmax.ck; this.wound = w;
    if (w > 0.35 && !P.onGround) {
      P.ctl.p = clamp(P.ctl.p + Math.sin(this.t * 2.3) * 0.07 * w, -1, 1);
      P.ctl.r = clamp(P.ctl.r + Math.sin(this.t * 1.7 + 1) * 0.1 * w, -1, 1);
      this.heartT = (this.heartT || 0) - dt;
      if (this.heartT <= 0) { this.heartT = 1.2 - w * 0.5; Snd.tone(58, 40, 0.15, 0.25 * w); }
    }
  },
  killPlayer(cause) {
    const P = this.player; if (P.dead) return;
    this.wasCrit = false; YSDK.haptic('error'); P.dead = true; P.hp = 0; this.deathT = cause === 'eject' ? 5 : 3.2; this.deathCause = cause; this.deathPos = [...P.p]; this.critical = false;
    if (cause === 'pilot') { const Mo = Models[P.kind], ms = [Mo.b]; if (!P.lost.l) ms.push(Mo.l); if (!P.lost.r) ms.push(Mo.r); this.debris.push({ meshes: ms, c: [0, 0, 0], q: P.q, wc: [...P.p], v: [...P.vel], av: V.norm([0.2, 0.1, 1]), as: 0.5, life: 30, sm: 0, big: true }); }
    else if (cause !== 'eject' && cause !== 'base') { this.explode(P.p, 1.3, P.vel); this.shake = 1.5; }
    Radio.say(cause === 'eject' ? 'ejected' : cause === 'base' ? 'baseLost' : 'lost');
    Snd.gun(false); Snd.lock(0); Snd.warning(false);
    YSDK.gameplay(false);
  },
  revive() {
    const P = this.player;
    P.dead = false; P.dying = 0; P.hp = P.spec.hp; P.missiles = P.spec.missiles; P.flares = Math.max(P.flares, 12);
    P.mod = Object.assign({}, P.mmax); P.lost = { l: false, r: false }; P.fire = 0; P.leak = false; this.cracks = []; P.onGround = false; P.gear = false; P.ammo = P.spec.ammo || 300; P.ext = 1; P.belly = false; P.gearBroken = false;
    const x = clamp(P.p[0], -ZONE + 2000, ZONE - 2000), z = clamp(P.p[2], -ZONE + 2000, ZONE - 2000);
    P.p = [x, Math.max(World.ground(x, z) + 900, 1600), z];
    const c = this.enemies.find(e => e.live);
    P.q = c ? Q.look(V.norm([c.p[0] - x, 0, c.p[2] - z]), [0, 1, 0]) : Q.id();
    P.speed = 230; P.thr = 0.75; P.w = [0, 0, 0]; this.invuln = 4; this.revived = true; this.gStress = 0; this.gloc = 0; this.resetAim();
    this.missiles = this.missiles.filter(m => m.pl); this.bullets = [];
    for (const e of this.enemies) if (e.live && V.dist(e.p, P.p) < 2500) e.p = V.madd(e.p, V.norm(V.sub(e.p, P.p)), 2500);
    if (this.mode === 'defense' && this.baseHP <= 0) this.baseHP = 50;
    YSDK.gameplay(true); this.chute = null; Radio.say('revive');
  },

  newAnchor(e) {
    const P = this.player;
    let best = null, bs = -1;
    for (let k = 0; k < 6; k++) { // pick a bearing far from other enemies' anchors
      const b = rnd(0, Math.PI * 2), r = rnd(2500, 4500);
      let a = this.awayFromBase([P.p[0] + Math.cos(b) * r, 0, P.p[2] + Math.sin(b) * r]);
      a[0] = clamp(a[0], -ZONE + 1500, ZONE - 1500); a[2] = clamp(a[2], -ZONE + 1500, ZONE - 1500);
      let md = 1e9; for (const o of this.enemies) if (o !== e && o.live && o.ai.anc) md = Math.min(md, Math.hypot(o.ai.anc[0] - a[0], o.ai.anc[2] - a[2]));
      if (md > bs) { bs = md; best = a; }
    }
    best[1] = clamp(Math.max(P.p[1] + rnd(-400, 600), World.ground(best[0], best[2]) + 900), 900, 3600);
    return best;
  },
  assignRoles() {
    const P = this.player; if (!P || P.dead) return;
    const fs = this.enemies.filter(e => e.live && e.kind !== 'bomber' && e.ai.state !== 'escort');
    const max = this.mode === 'duel' ? 1 : this.wave < 3 ? 2 : this.wave < 6 ? 3 : 4;
    for (const e of fs) {
      e.ai.roleT = (e.ai.roleT || 0) - 1; e.ai.holdT = (e.ai.holdT || 0) - 1;
      if (e.ai.role === 'attack' && e.ai.roleT <= 0) { e.ai.role = 'hold'; e.ai.holdT = 8; }
    }
    const atk = fs.filter(e => e.ai.role === 'attack');
    fs.sort((a, b) => V.dist(a.p, P.p) - V.dist(b.p, P.p));
    for (const e of fs) {
      if (e.ai.role === 'attack') continue;
      if (atk.length < max && e.ai.holdT <= 0) { e.ai.role = 'attack'; e.ai.roleT = rnd(12, 20); atk.push(e); }
      else e.ai.role = 'hold';
    }
  },
  ejectNow() {
    const P = this.player; if (P.dead) return;
    const Mo = Models[P.kind], meshes = [Mo.b]; if (!P.lost.l) meshes.push(Mo.l); if (!P.lost.r) meshes.push(Mo.r);
    this.debris.push({ meshes, c: [0, 0, 0], q: P.q, wc: [...P.p], v: [...P.vel], av: V.norm([rnd(-0.3, 0.3), 0.2, 1]), as: rnd(0.4, 1), life: 30, sm: 0, big: true });
    const sp = V.add(P.p, Q.rot(P.q, [0, 2.5, -6.4]));
    this.chute = { p: sp, v: V.add(V.mul(P.vel, 0.3), V.mul(P.up(), 45)), t: 0 };
    for (let i = 0; i < 14; i++) this.part(sp, [rnd(-8, 8), rnd(-25, -5), rnd(-8, 8)], 1.5, 5, 0.6, [1, 0.8, 0.4, 1], [1, 0.3, 0.05, 0], true);
    Snd.noise(0.6, 1800, 400, 0.6); Snd.gun(false);
    this.killPlayer('eject');
  },
  // ---------- AI ----------
  ai(e, dt) {
    let P = this.player; const f = e.fwd(), s = e.spec;
    e.ai.tgT = (e.ai.tgT || 0) - dt;
    if (e.ai.tgT <= 0) {
      e.ai.tgT = rnd(5, 9); e.ai.tg = null;
      let al = null, ad = 1e9; for (const a of this.allies) if (a.live) { const dd = V.dist(a.p, e.p); if (dd < ad) { ad = dd; al = a; } }
      if (al && (!P || P.dead || V.dist(al.p, e.p) < V.dist(P.p, e.p) * 0.6) && Math.random() < 0.7) e.ai.tg = al;
    }
    if (e.ai.tg && e.ai.tg.live) P = e.ai.tg;
    if (e.harmless) P = null;
    e.ai.t -= dt; e.gunCD -= dt; e.mslCD -= dt; e.flareCD -= dt;
    const gy = World.ground(e.p[0], e.p[2]), ah = V.madd(e.p, f, e.speed * 4), gya = World.ground(ah[0], ah[2]);
    const pl = P && !P.dead;
    const toP = pl ? V.sub(P.p, e.p) : [0, 0, -1], d = V.len(toP);
    let desired, fireOK = false;
    if (e.p[1] - Math.max(gy, gya) < 400 || ah[1] < gya + 250) { desired = [f[0], 1.3, f[2]]; e.thr = 1; }
    else if (Math.max(Math.abs(e.p[0]), Math.abs(e.p[2])) > ZONE + 800) desired = [-e.p[0], 0, -e.p[2]];
    else if (e.kind === 'bomber') {
      const tg = [World.AB[0], 2100, World.AB[1]]; desired = V.sub(tg, e.p); e.thr = 0.6;
      if (Math.hypot(e.p[0] - tg[0], e.p[2] - tg[2]) < 1200) { e.escaped = true; }
      // tail gunner
      if (pl && d < 850 && V.dot(f, V.norm(toP)) < 0.2 && e.gunCD <= 0 && e.mod.ck > 0) {
        const t = d / 900; const aim = V.norm(V.sub(V.madd(P.p, P.vel, t), e.p));
        this.fireGun(e, aim, 900, s.gunDmg, 0.03, 1.2); e.gunCD = 0.15;
      }
    } else if (e.ai.state === 'escort' && e.ai.lead && e.ai.lead.live && !(pl && d < 3000)) {
      const L = e.ai.lead, tgt = V.add(V.add(L.p, Q.rot(L.q, e.ai.off)), V.mul(L.fwd(), 150));
      desired = V.sub(tgt, e.p); e.thr = clamp(0.4 + (V.len(desired) - 150) / 600, 0.2, 1);
    } else if (!pl) {
      desired = [f[0], 0, f[2]]; e.thr = 0.7;
    } else {
      if (e.ai.state === 'escort') e.ai.state = 'attack';
      if (e.ai.state === 'overshoot') {
        const pf = P.fwd(); desired = V.sub(V.add(V.madd(P.p, pf, 450), [0, 55, 0]), e.p); e.thr = 1; e.speed = Math.max(e.speed, 300);
        if (V.dot(pf, V.norm(V.sub(e.p, P.p))) > 0.5 && d > 350) desired = [f[0], 0, f[2]];
        if (e.ai.t <= 0) { e.ai.state = 'attack'; e.ai.role = 'hold'; e.ai.holdT = 8; }
      } else if (e.ai.role === 'hold' && e.ai.state !== 'evade' && e.kind !== 'bomber') {
        e.ai.ancT = (e.ai.ancT || 0) - dt;
        if (!e.ai.anc || e.ai.ancT <= 0 || V.dist(e.ai.anc, P.p) > 6500) { e.ai.anc = this.newAnchor(e); e.ai.ancT = rnd(20, 30); e.ai.oa = undefined; }
        const A = e.ai.anc;
        if (!e.ai.or) { e.ai.or = rnd(700, 1300); e.ai.oy = rnd(-150, 300); e.ai.dir = Math.random() < 0.5 ? 1 : -1; }
        if (e.ai.oa === undefined) e.ai.oa = Math.atan2(e.p[2] - A[2], e.p[0] - A[0]);
        e.ai.oa += dt * e.speed / e.ai.or * e.ai.dir;
        const a2 = e.ai.oa + 0.6 * e.ai.dir;
        desired = V.sub([A[0] + Math.cos(a2) * e.ai.or, A[1] + e.ai.oy, A[2] + Math.sin(a2) * e.ai.or], e.p);
        e.thr = V.len(desired) > 1500 ? 1 : 0.45;
        // player on its tail: fly straight and level (easy gun target)
        if (d < 1400 && V.dot(P.fwd(), V.norm(V.sub(e.p, P.p))) > 0.9) { desired = [f[0], -f[1] * 0.5, f[2]]; e.thr = 0.55; }
        if (e.missiles > 0 && this.wave >= 4 && d > 1700 && d < 4200 && e.mslCD <= 0 && V.dot(f, V.norm(toP)) > 0.85 && !this.missiles.some(m => !m.pl && !m.dead && m.target === P)) { this.launchMissile(e, P); e.missiles--; e.mslCD = rnd(12, 18); }
      } else if (e.ai.state === 'attack') {
        const t = d / (900 + e.speed), lead = V.madd(P.p, P.vel, t * 0.9);
        desired = V.sub(lead, e.p);
        const pf = P.fwd(), toE = V.norm(V.sub(e.p, P.p));
        if (this.wave >= 2 && V.dot(pf, toE) > 0.94 && d < 1600 && e.ai.t <= 0 && Math.random() < dt * 0.3 * e.skill) {
          e.ai.state = 'evade'; e.ai.t = rnd(1.0, 1.8); e.ai.jink = V.norm([rnd(-0.6, 0.6), rnd(-0.2, 0.5), rnd(-0.6, 0.6)]);
        }
        if (d < 230 && V.dot(f, V.norm(toP)) > 0.2) { e.ai.state = 'extend'; e.ai.t = rnd(2, 3.5); }
        e.thr = d > 2500 ? 1 : 0.85;
        fireOK = true;
      } else if (e.ai.state === 'evade') {
        desired = V.add(V.mul(f, 0.4), e.ai.jink); e.thr = 1;
        if (e.ai.t <= 0) { e.ai.state = 'attack'; e.ai.t = rnd(2, 4); }
      } else {
        desired = [f[0], 0.05, f[2]]; e.thr = 1;
        if (e.ai.t <= 0) { e.ai.state = 'attack'; e.ai.t = rnd(2, 4); }
      }
    }
    for (const o of this.enemies) {
      if (o === e || !o.live) continue;
      const dd = V.dist(o.p, e.p);
      if (dd < 450) desired = V.madd(V.norm(desired), V.norm(V.sub(e.p, o.p)), (450 - dd) / 450 * (e.ai.state === 'escort' ? 0.2 : 1));
    }
    desired = V.norm(desired);
    if (e.p[1] > 4200 && !(e.p[1] - Math.max(gy, gya) < 400)) desired[1] = Math.min(desired[1], -0.3);
    this.steerTo(e, desired, 1);
    e.ctl.p = clamp(e.ctl.p * (0.6 + 0.4 * e.skill), -1, 1); e.ctl.r = clamp(e.ctl.r * (0.7 + 0.3 * e.skill), -1, 1);
    // guns & missiles
    if (fireOK && pl && !e.harmless) {
      const aimDir = V.norm(V.sub(V.madd(P.p, P.vel, d / 1100), e.p));
      const err = Math.acos(clamp(V.dot(f, aimDir), -1, 1));
      const sk = clamp((e.skill - 0.7) / 0.8, 0, 1);
      if (d < 1100 && err < 0.12 && e.gunCD <= 0) { this.fireGun(e, aimDir, 900, s.gunDmg * (0.6 + 0.4 * sk), 0.02 - 0.012 * sk + d / 150000, 1.4); e.gunCD = 0.09; }
      if (e.missiles > 0 && this.wave >= 3 && d > 1700 && d < 4200 && err < 0.35 && e.mslCD <= 0 && !this.missiles.some(m => !m.pl && !m.dead && m.target === P)) {
        this.launchMissile(e, P); e.missiles--; e.mslCD = rnd(11, 17) * (P.spec.stealth ? 1.5 : 1);
      }
    }
    // react to incoming missiles
    for (const m of this.missiles) {
      if (m.target === e && !e.decoyed.has(m) && V.dist(m.p, e.p) < 1300) {
        e.decoyed.add(m);
        if (e.flares > 0 && Math.random() < 0.6) this.dropFlares(e);
        e.ai.state = 'evade'; e.ai.t = 2.5; e.ai.jink = V.norm([rnd(-1, 1), rnd(-0.5, 0.5), rnd(-1, 1)]);
      }
    }
  },

  // ---------- main update ----------
  update(dt) {
    this.t += dt;
    const P = this.player;
    this.invuln -= dt; this._hurtCD = (this._hurtCD || 0) - dt;
    this.shake = Math.max(0, this.shake - dt * 1.8); this.dmgFlash = Math.max(0, this.dmgFlash - dt * 0.8); this.hitMark -= dt;
    this.comboT -= dt; this.bannerT -= dt;
    for (const m of this.msgs) m.t -= dt; this.msgs = this.msgs.filter(m => m.t > 0);
    for (const m of this.hitTexts) m.t -= dt; this.hitTexts = this.hitTexts.filter(m => m.t > 0);
    if (this.hitCam) { this.hitCam.t -= dt; if (this.hitCam.t <= 0) this.hitCam = null; }

    if (!P.dead) {
      if (this.gloc > 0) {
        this.gloc -= dt; P.ctl = { p: 0, r: 0, y: 0 }; Input.lmb = false; this.resetAim();
        const ag0 = P.p[1] - World.ground(P.p[0], P.p[2]), ah0 = V.madd(P.p, P.vel, 2.5);
        if (Main.save.assist && (ah0[1] < World.ground(ah0[0], ah0[2]) + 70 || ag0 < 110)) { const f0 = P.fwd(); this.steerTo(P, [f0[0], 0.8, f0[2]], 1, 3); }
        this.breathT -= dt; if (this.breathT <= 0) { this.breathT = 0.85; Snd.tone(60, 40, 0.18, 0.5); setTimeout(() => Snd.tone(55, 38, 0.15, 0.4), 180); }
        if (this.gloc <= 0) { this.msg(T('wakeTxt'), '#7dffa0', 2); this.gStress = 0.45; }
      } else if (this.cobra) this.updateCobra(dt);
      else this.playerControl(dt);
      if (Input.cobra) { Input.cobra = false; this.startCobra(); }
      if (this.slowT > 0) { this.slowT -= dt; P.thr = 0.12; }
      const cw = this.cobraWatch;
      if (cw && !this.cobra) {
        cw.t -= dt;
        if (!cw.tgt.live || cw.t <= 0) this.cobraWatch = null;
        else if (V.dot(P.fwd(), V.norm(V.sub(cw.tgt.p, P.p))) > 0.3 && V.dist(cw.tgt.p, P.p) > 120) { this.cobraAim = cw.tgt; this.cobraAimT = 3; this.slowT = 0; P.thr = 0.85; Radio.say('cobraOk'); this.cobraWatch = null; }
      }
      this.cobraCD = (this.cobraCD || 0) - dt;
      if (P.onGround) this.groundUpdate(P, dt);
      else if (!this.cobra) this.fly(P, dt);
      this.woundUpdate(P, dt);
      this.effects(P, dt);
      // gun with aim assist
      P.gunCD -= dt; P.flareCD -= dt;
      this.assist = this.assistAim(P);
      const auto = false;
      const firing = (Input.lmb || Input.keys.Space || Input.fireTouch || auto) && !this.overheat && this.gloc <= 0 && P.ammo > 0 && !P.onGround;
      if ((Input.lmb || Input.keys.Space || Input.fireTouch) && P.ammo <= 0) Radio.say('noAmmo');
      if (firing && P.gunCD <= 0) {
        const dir = this.assist ? this.assist.dir : P.fwd();
        this.fireGun(P, dir, 1050, P.spec.gunDmg, this.assist ? 0.0015 : 0.0025, 1.6); P.gunCD = 0.04; this.heat += 1.4; P.ammo--;
        if (this.heat >= 100) { this.overheat = true; Snd.beep(); Radio.say('overheat'); }
      }
      if (!firing) this.heat = Math.max(0, this.heat - dt * 40);
      if (this.overheat && this.heat < 35) this.overheat = false;
      Snd.gun(firing);
      this.updateLock(dt);
      if (Input.msl) {
        Input.msl = false;
        if (P.missiles > 0) { this.launchMissile(P, this.lock.locked ? this.lock.cand : null); P.missiles--; this.mslRegen = 0; }
        else { Snd.beep(); Radio.say('noMsl'); }
      }
      if (Input.flare) { Input.flare = false; if (P.flares <= 0) Radio.say('noFlr'); this.dropFlares(P); }
      if (Input.eject) { Input.eject = false; if (this.critical) { this.ejectNow(); return; } }
      if (!P.onGround) this.contactCheck(P);
      if (Input.gear) { Input.gear = false; this.toggleGear(P); }
      if (Input.autoland) { Input.autoland = false; this.toggleAuto(P); }
      if (Input.extin) { Input.extin = false; if (P.fire > 0 && P.ext > 0) { P.fire = 0; P.ext--; this.msg(T('extTxt'), '#7dffa0', 2); Radio.say('ext'); Snd.noise(0.8, 3000, 800, 0.4, 'highpass'); } }
      this.nearBase = Math.hypot(P.p[0] - World.AB[0], P.p[2] - World.AB[1]) < 7000 && P.p[1] < World.ABH + 1200;
      if (this.nearBase && !P.onGround && !P.gear && P.p[1] < World.ABH + 300 && Math.hypot(P.p[0] - World.AB[0], P.p[2] - World.AB[1]) < 3000 && P.speed < 150) Radio.say('gearWarn');
      if (P.gear && !P.onGround && P.p[1] > World.ABH + 400 && P.speed > 150) Radio.say('gearUpWarn');
      { const fN = P.fwd(); const om = this.cobra ? 0.4 : this.prevF ? Math.acos(clamp(V.dot(fN, this.prevF), -1, 1)) / Math.max(dt, 1e-3) : 0; this.prevF = fN;
        this.omega = lerp(this.omega || 0, om, Math.min(1, dt * 6)); }
      this.gload += (clamp(P.g || 1, -3, 12) - this.gload) * Math.min(1, dt * 6); // smoothed physical normal load
      // flight warnings (РИ)
      const ag = P.p[1] - World.ground(P.p[0], P.p[2]);
      this.lowAlt = !P.dead && !P.onGround && !(P.gear && this.nearBase) && (this.autoPull || ag < 130 || (ag < 320 && P.vel[1] < -25));
      if (this.lowAlt) Radio.say('alt');
      else if (P.speed < 100 && !P.gear && !P.onGround) Radio.say(Math.abs(P.w[0]) > 0.8 ? 'aoa' : 'speed');
      const gl = this.gload;
      if (this.gloc <= 0) {
        // pilot fatigue: grows with time spent at high G, recovers slowly -> repeated hard maneuvers hurt, single turns don't
        if (gl > 7) this.gFat = Math.min(1, (this.gFat || 0) + dt * 0.05 * (gl - 6) / 3); else if (gl < 5) this.gFat = Math.max(0, (this.gFat || 0) - dt * 0.022);
        const wound = 1 + 1.5 * (1 - P.mod.ck / P.mmax.ck);
        if (gl > 7.5) this.gStress += (gl - 7.5) * dt * 0.016 * (1 + 2.4 * (this.gFat || 0)) * wound;
        else this.gStress = Math.max(0, this.gStress - dt * (gl < 5 ? 0.35 : 0.12));
        if (this.gStress > 0.55) Radio.say('overg');
        if (this.gStress > 0.45) { this.breathT -= dt; if (this.breathT <= 0) { this.breathT = 1.1 - this.gStress * 0.5; Snd.noise(0.35, 900, 400, 0.12 + this.gStress * 0.15, 'bandpass', 1.2); } }
        if (this.gStress >= 1) { this.gloc = 3; this.gStress = 1; this.msg(T('glocTxt'), '#ff6a6a', 3); Radio.say('gloc'); Snd.gun(false); }
      }
      if (this.outT > 0) Radio.say('bounds');
      this.critical = !P.dead && !P.onGround && (P.lost.l || P.lost.r || P.hp < P.spec.hp * 0.25 || (P.fire > 0 && P.mod.eng <= 0 && P.ext <= 0) || P.mod.tail <= 0 ||
        (P.mod.eng <= 0 && !this.nearBase && (P.speed < 150 || P.vel[1] < -20)));
      this.faultsUpdate(P);
      if (this.critical && this.repKit > 0 && !P.lost.l && !P.lost.r) { // repair kit from the shop
        this.repKit = 0; P.hp = Math.min(P.spec.hp, P.hp + P.spec.hp * 0.5); for (const k in P.mmax) P.mod[k] = Math.max(P.mod[k], P.mmax[k] * 0.6); P.fire = 0; P.leak = false;
        this.msg(T('repUsed'), '#7dffa0', 3); Snd.fanfare(); this.critical = false;
      }
      if (this.critical && !this.wasCrit) { Snd.critHit(); this.alarmT = 0.5; this.shake = Math.max(this.shake, 1); YSDK.haptic('heavy'); }
      this.wasCrit = this.critical;
      if (this.critical) { this.alarmT -= dt; if (this.alarmT <= 0) { this.alarmT = 1.35; Snd.alarm(); } }
      if (this.critical) Radio.say('eject');
      this.roleT = (this.roleT || 0) - dt; if (this.roleT <= 0) { this.roleT = 1; this.assignRoles(); }
      this.onTail = false;
      for (const e of this.enemies) if (e.live && V.dist(e.p, P.p) < 1000 && V.dot(P.fwd(), V.norm(V.sub(e.p, P.p))) < -0.5) { this.onTail = true; if (V.dist(e.p, P.p) < 900) Radio.say('behind'); break; }
      Snd.engine(P.thr * (0.5 + 0.5 * P.thrMul()), P.speed, this.view === 'fp', true);
    } else {
      this.deathT -= dt;
      Snd.engine(0, 0, false, false);
      if (this.deathT <= 0 && this.state === 'play') Main.gameOver();
    }

    // enemies
    for (const e of this.enemies) {
      e.flash -= dt;
      this.effects(e, dt);
      if (e.dying > 0) {
        e.dying -= dt;
        e.q = Q.norm(Q.mul(e.q, Q.axis([0, 0, -1], e.spin * dt))); e.q = Q.norm(Q.mul(e.q, Q.axis([1, 0, 0], -e.drop * dt)));
        const f = e.fwd(); e.vel = [f[0] * e.speed, f[1] * e.speed - 25, f[2] * e.speed]; e.p = V.madd(e.p, e.vel, dt);
        if (e.dying <= 0 || e.p[1] < World.ground(e.p[0], e.p[2]) + 2) { this.explode(e.p, e.kind === 'bomber' ? 2.2 : 1, [0, 0, 0]); e.dead = true; }
        continue;
      }
      if (e.dead) continue;
      this.ai(e, dt);
      this.fly(e, dt);
      if (e.p[1] < World.ground(e.p[0], e.p[2]) + 2) { this.explode(e.p, 1); e.dead = true; continue; }
      if (e.escaped) {
        e.dead = true;
        if (this.mode === 'defense') { this.baseHP = Math.max(0, this.baseHP - 25); this.msg(T('baseHitTxt') + '  −25%', '#ff6060', 3); if (this.baseHP <= 0 && P && !P.dead) { this.deathCause = 'base'; setTimeout(() => this.killPlayer('base'), 1800); } }
        else this.score = Math.max(0, this.score - 500);
        if (this.mode !== 'defense') this.msg(T('bomberEsc') + '  −500', '#ff6060', 3); Radio.say('bomberEsc');
        for (let i = 0; i < 6; i++) setTimeout(() => this.explode([World.AB[0] + rnd(-300, 300), World.ABH + 10, World.AB[1] + rnd(-900, 900)], 1.5), i * 250);
        continue;
      }
      if (P && !P.dead && V.dist(e.p, P.p) < e.spec.r + 6) { this.destroy(e, true, 'struct'); this.hit(P, e.p, 60, 'missile'); }
      if (e.thr > 0.9 && e.kind !== 'bomber' && e.mod.eng > 0) this.part(V.madd(e.p, e.fwd(), -9), [0, 0, 0], 2.4, 1, 0.06, [1, 0.55, 0.2, 0.9], [1, 0.3, 0.1, 0], true);
    }
    this.enemies = this.enemies.filter(e => !e.dead);

    // debris (torn wings)
    for (const d of this.debris) {
      d.life -= dt; d.v[1] -= 9.8 * dt; d.v = V.mul(d.v, 1 - 0.35 * dt); d.wc = V.madd(d.wc, d.v, dt);
      d.q = Q.norm(Q.mul(Q.axis(d.av, d.as * dt), d.q));
      d.sm -= dt; if (d.sm <= 0) { d.sm = 0.05; this.part(d.wc, [0, 2, 0], 2, 12, 1.8, [0.2, 0.19, 0.18, 0.6], [0.4, 0.4, 0.4, 0], false, -1, 0.4); }
      if (d.big && d.sm === 0.05) { this.part(d.wc, [0, 2, 0], 3, 8, 0.35, [1, 0.7, 0.3, 1], [1, 0.25, 0.05, 0], true); }
      if (d.wc[1] < World.ground(d.wc[0], d.wc[2])) { d.life = 0; if (d.big) this.explode(d.wc, 1.5); this.part(d.wc, [0, 5, 0], 6, 30, 2, [0.5, 0.45, 0.4, 0.6], [0.5, 0.5, 0.5, 0], false); }
    }
    this.debris = this.debris.filter(d => d.life > 0);

    this.updateBullets(dt);
    this.updateMissiles(dt);
    for (const o of this.flareObjs) {
      o.life -= dt; o.v[1] -= 9.8 * dt; o.v = V.mul(o.v, 1 - 0.8 * dt); o.p = V.madd(o.p, o.v, dt);
      this.part(o.p, [0, 0, 0], 3.5, 1, 0.08, [1, 0.95, 0.8, 1], [1, 0.6, 0.2, 0], true);
      if (Math.random() < 0.5) this.part(o.p, [0, 1, 0], 2, 9, 1.4, [0.9, 0.9, 0.9, 0.5], [0.9, 0.9, 0.9, 0], false, 0, 0.3);
    }
    this.flareObjs = this.flareObjs.filter(o => o.life > 0);
    this.flakT = (this.flakT || 0) - dt;
    if (this.flakT <= 0) {
      this.flakT = 0.35;
      for (const e of this.enemies) {
        if (!e.live || Math.hypot(e.p[0] - World.AB[0], e.p[2] - World.AB[1]) > 2200 || e.p[1] > 2000) continue;
        const bp = V.add(V.madd(e.p, e.vel, rnd(0, 0.4)), [rnd(-60, 60), rnd(-40, 40), rnd(-60, 60)]);
        this.part(bp, [0, 0, 0], 4, 22, 1.6, [0.25, 0.24, 0.22, 0.8], [0.4, 0.4, 0.4, 0], false, -1, 0.5);
        this.part(bp, [0, 0, 0], 6, 2, 0.12, [1, 0.8, 0.4, 1], [1, 0.4, 0.1, 0], true);
        if (V.dist(bp, e.p) < 45) this.hit(e, bp, 7, 'gun', false);
        if (!this.aaSaid) { this.aaSaid = true; Radio.say('aa'); }
      }
    }
    this.updateParts(dt);

    // enemy director (per mode)
    if (!P.dead) {
      const M = this.mode;
      if (M === 'endless' || M === 'defense') {
        const lvl = 1 + Math.floor(this.t / 70) + Math.floor(this.kills / 8);
        if (lvl > this.wave) { this.wave = lvl; this.msg(T('threatUp') + ' ' + lvl, '#ffb347', 3); }
        const alive = this.enemies.filter(e => e.live && e.kind !== 'bomber').length;
        const target = M === 'defense' ? Math.min(2 + (this.wave >> 1), 8) : Math.min(3 + this.wave, 14);
        this.spawnT -= dt; this.groupSayT -= dt;
        if (this.spawnT <= 0 && alive < target) { this.spawnT = rnd(3, 6) / Math.min(2, 1 + this.wave * 0.08); this.spawnGroup(target - alive); }
        this.bomberT -= dt;
        if (M === 'endless' && this.bomberT <= 0 && this.wave >= 3 && !this.enemies.some(e => e.kind === 'bomber' && e.live)) { this.bomberT = rnd(100, 150); this.spawnBomber(); }
        if (M === 'defense') {
          this.defT -= dt;
          const nb = this.enemies.filter(e => e.kind === 'bomber' && e.live).length;
          if (this.defT <= 0 && nb < 2 + (this.wave >> 2)) { this.defT = rnd(28, 42) / Math.min(1.8, 1 + this.wave * 0.06); this.spawnBomber(this.wave >= 3 ? 2 : 1); }
        }
      } else if (M === 'duel') {
        if (!this.enemies.some(e => e.live)) {
          this.duelT -= dt;
          if (this.duelT <= 0) {
            this.duelN++; this.wave = this.duelN; this.duelT = 5;
            const p = this.awayFromBase(this.spawnPos(rnd(4200, 5200), 1));
            const e = this.spawnEnemy('fighter', p, Q.look(V.norm(V.sub(P.p, p)), [0, 1, 0]));
            e.skill = Math.min(2.2, 1.5 + this.duelN * 0.1); const hk = 2.1 + this.duelN * 0.2; e.spec = Object.assign({}, e.spec, { score: 300 + this.duelN * 100, hp: e.spec.hp * hk, pitch: e.spec.pitch * 1.15, vMax: e.spec.vMax * 1.08 }); e.hp = e.spec.hp; for (const k in e.mmax) { e.mmax[k] *= hk; e.mod[k] = e.mmax[k]; } e.missiles = 2; e.flares = 30; e.ace = true; e.ai.role = 'attack'; e.ai.roleT = 1e9;
            this.setBanner(T('duelN') + ' ' + this.duelN, T('duelSub'), 3); Radio.say('wave', T('duelAce'));
          }
        }
      } else if (M === 'free') {
        const n = this.enemies.filter(e => e.live).length;
        this.spawnT -= dt;
        if (n < 3 && this.spawnT <= 0) {
          this.spawnT = 4;
          const p = this.awayFromBase(this.spawnPos(rnd(2500, 3500), 0.8));
          const e = this.spawnEnemy('drone', p, Q.look(V.norm(V.sub(P.p, p)), [0, 1, 0])); e.harmless = true; e.missiles = 0; e.skill = 0.6;
        }
      }
      if (M !== 'free' && this.kills >= this.nextResupply) {
        this.nextResupply += 10;
        P.missiles = Math.min(P.spec.missiles, P.missiles + 2); P.ammo = Math.min(P.spec.ammo || 300, P.ammo + 100); P.flares = Math.min(P.spec.flares, P.flares + 6);
        this.msg(T('resupplyTxt'), '#7dffa0', 3); Radio.say('resupply'); Snd.fanfare();
      }
      if (M === 'free') { P.missiles = P.spec.missiles; P.ammo = P.spec.ammo || 300; P.flares = P.spec.flares; }
      for (let i = 0; i < this.allySlots.length; i++) {
        const sl = this.allySlots[i];
        if (sl.a && !sl.a.dead) continue;
        if (sl.a) { sl.a = false; sl.t = 40; }
        sl.t -= dt; if (sl.t <= 0) this.spawnAlly(i);
      }
    }
    this.updateAllies(dt);
    const incoming = P && !P.dead && this.missiles.some(m => m.target === P && V.dist(m.p, P.p) < 5000);
    this.incoming = incoming;
    if (incoming) {
      let nm = null, nd = 1e9; for (const m of this.missiles) if (m.target === P) { const d = V.dist(m.p, P.p); if (d < nd) { nd = d; nm = m; } }
      if (nm && nd < 3500) { const l = Q.rot(Q.conj(P.q), V.sub(nm.p, P.p)); Radio.say(Math.abs(l[2]) > Math.abs(l[0]) ? (l[2] > 0 ? 'missileB' : 'missileF') : (l[0] < 0 ? 'missileL' : 'missileR')); }
    }
    Radio.update(dt);
    // parachute
    const ch = this.chute;
    if (ch) {
      ch.t += dt; const g = World.ground(ch.p[0], ch.p[2]);
      if (ch.p[1] > g + 1) {
        if (ch.t < 1.3) { ch.v[1] -= 9.8 * dt; ch.v = V.mul(ch.v, 1 - 0.6 * dt); }
        else ch.v = V.lerp(ch.v, [3, -6, 1.5], Math.min(1, dt * 1.5));
        ch.p = V.madd(ch.p, ch.v, dt);
      } else ch.p[1] = g + 1;
      if (P.dead) this.deathPos = ch.p;
    }
    const mnear = incoming ? Math.min(...this.missiles.filter(m => m.target === P).map(m => V.dist(m.p, P.p))) : 1e9;
    Snd.warning(mnear < 2500 && (this.t * (mnear < 1200 ? 5 : 2.5) | 0) % 2 === 0);
  },
  updateLock(dt) {
    const P = this.player, f = P.fwd(), L = this.lock;
    let best = null, bestA = 0.5;
    if (L.locked && L.cand && L.cand.live) {
      const a = Math.acos(clamp(V.dot(f, V.norm(V.sub(L.cand.p, P.p))), -1, 1));
      if (a < 0.8 && V.dist(L.cand.p, P.p) < 4500) { Snd.lock(2); return; }
    }
    for (const e of this.enemies) {
      if (!e.live) continue;
      const d = V.dist(e.p, P.p); if (d > 4000 || d < 120) continue;
      const a = Math.acos(clamp(V.dot(f, V.norm(V.sub(e.p, P.p))), -1, 1));
      if (a < bestA) { best = e; bestA = a; }
    }
    if (best !== L.cand) { L.cand = best; L.t = 0; L.locked = false; }
    if (best) { L.t += dt; if (L.t >= P.spec.lock && !L.locked) { L.locked = true; Radio.say('lock'); } }
    Snd.lock(best ? (L.locked ? 2 : 1) : 0);
  },
  updateBullets(dt) {
    const P = this.player;
    for (const b of this.bullets) {
      if (b.tgt && b.tgt.live) {
        const sp = V.len(b.v), cur = V.mul(b.v, 1 / sp), want = V.norm(V.sub(b.tgt.p, b.p)), ang = Math.acos(clamp(V.dot(cur, want), -1, 1)), mx = (V.dist(b.tgt.p, b.p) < 500 ? 0.9 : 0.08) * dt;
        if (ang > 1e-4 && ang < 0.5) b.v = V.mul(V.norm(V.lerp(cur, want, Math.min(1, mx / ang))), sp);
      }
      b.prev = b.p; b.p = V.madd(b.p, b.v, dt); b.life -= dt;
      if (b.p[1] < World.ground(b.p[0], b.p[2])) {
        b.life = 0;
        if (V.dist(b.p, this.cam.pos) < 3000) this.part(b.p, [0, 6, 0], 2, 10, 0.8, [0.55, 0.48, 0.38, 0.7], [0.6, 0.55, 0.5, 0], false);
        continue;
      }
      if (b.pl || b.ally) {
        for (const e of this.enemies) {
          if (!e.live) continue;
          if (Math.abs(e.p[0] - b.p[0]) > 120 || Math.abs(e.p[2] - b.p[2]) > 120) continue;
          if (segHit(b.prev, b.p, e.p, e.spec.r)) {
            b.life = 0; if (b.pl) { this.hitMark = 0.15; Snd.hit(); }
            for (let i = 0; i < 3; i++) this.part(b.p, V.madd(e.vel, [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], 25), 1.2, 0.4, 0.25, [1, 0.9, 0.5, 1], [1, 0.4, 0.1, 0], true);
            if (b.ally) e.byAlly = true;
            this.hit(e, b.p, b.dmg, 'gun', b.pl); break;
          }
        }
      } else {
        if (P && !P.dead && segHit(b.prev, b.p, P.p, 9)) { b.life = 0; this.hit(P, b.p, b.dmg, 'gun'); continue; }
        for (const a of this.allies) if (a.live && segHit(b.prev, b.p, a.p, 9)) { b.life = 0; this.hit(a, b.p, b.dmg, 'gun', false); break; }
      }
    }
    this.bullets = this.bullets.filter(b => b.life > 0);
  },
  updateMissiles(dt) {
    for (const m of this.missiles) {
      m.life -= dt; m.age += dt;
      m.speed = m.age < (m.pl ? 4 : 3) ? Math.min(m.speed + 280 * dt, m.pl ? 780 : 640) : m.speed * (1 - (m.pl ? 0.07 : 0.11) * dt);
      if (m.speed < 230 && m.age > 4) { m.target = null; m.life = Math.min(m.life, 1.5); }
      let aim = null;
      if (m.decoy) aim = m.decoy.p;
      else if (m.target && m.target.live) {
        const tg = m.target, d = V.dist(tg.p, m.p);
        m.tv = m.tv ? V.lerp(m.tv, tg.vel, Math.min(1, dt * (m.pl ? 6 : 1.4))) : tg.vel.slice(); // seeker/autopilot lag: hard turns fool it
        aim = V.madd(tg.p, m.tv, d / Math.max(m.speed, 300) * 0.85);
        const ang = Math.acos(clamp(V.dot(m.dir, V.norm(V.sub(tg.p, m.p))), -1, 1));
        if (ang > (m.pl ? 1.3 : 0.95) && m.age > 0.5) { m.target = null; aim = null; }
      }
      if (aim && m.age > 0.15) {
        const want = V.norm(V.sub(aim, m.p)), ang = Math.acos(clamp(V.dot(m.dir, want), -1, 1));
        const mx = Math.min(m.pl ? 1.9 : 0.75, (m.pl ? 45 : 16) * 9.8 / Math.max(m.speed, 150)) * dt;
        m.dir = ang <= mx ? want : V.norm(V.lerp(m.dir, want, mx / ang));
        m.speed *= 1 - Math.min(ang, mx) / Math.max(dt, 1e-3) * 0.09 * dt;
      }
      const prev = m.p; m.p = V.madd(m.p, m.dir, m.speed * dt);
      m.trail -= dt;
      if (m.trail <= 0) {
        m.trail = 0.015;
        this.part(m.p, [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], 2.5, rnd(9, 15), rnd(2.2, 3.2), [0.95, 0.95, 0.95, 0.55], [0.85, 0.87, 0.9, 0], false, -0.5, 0.4);
      }
      this.part(V.madd(m.p, m.dir, -2), [0, 0, 0], 2.2, 0.8, 0.05, [1, 0.8, 0.4, 1], [1, 0.4, 0.1, 0], true);
      let boom = false;
      if (!m.pl && m.target && m.target.player) m.wasP = true;
      if (m.wasP && !m.missed && this.player && !this.player.dead) {
        const d = V.dist(m.p, this.player.p); m.minD = Math.min(m.minD, d);
        if (m.minD < 1500 && (d > m.minD + 90 || m.target !== this.player)) { m.missed = true; m.target = null; m.life = Math.min(m.life, 2); this.msg(T('mslEvaded'), '#7dffa0', 2.5); Radio.say('mslMiss'); this.score += 50; }
      }
      const targets = m.pl ? this.enemies : [].concat(this.player && !this.player.dead ? [this.player] : [], this.allies.filter(a => a.live));
      for (const e of targets) {
        if (!e.live || e === m.owner) continue;
        const r = e.spec.r + (m.pl ? 14 : (e.player ? 0 : 4));
        if (segHit(prev, m.p, e.p, r)) {
          boom = true;
          if (!m.pl) this.hit(e, m.p, e.player ? 38 : 60, 'missile', false);
          else { if (m.owner && m.owner.ally) e.byAlly = true; this.hit(e, m.p, (e.kind === 'bomber' ? 240 : 140) * (m.owner && m.owner.ally ? 0.6 : 1), 'missile', !!(m.owner && m.owner.player)); }
          break;
        }
      }
      if (m.decoy && V.dist(m.p, m.decoy.p) < 20) boom = true;
      if (m.p[1] < World.ground(m.p[0], m.p[2])) boom = true;
      if (boom || m.life <= 0) { m.dead = true; this.explode(m.p, boom ? 0.6 : 0.35); }
    }
    this.missiles = this.missiles.filter(m => !m.dead);
  },
  updateParts(dt) {
    for (const q of this.parts) {
      q.t += dt; q.v[1] -= q.g * dt; if (q.drag) { const k = 1 - Math.min(1, q.drag * dt); q.v = V.mul(q.v, k); }
      q.p = V.madd(q.p, q.v, dt);
    }
    this.parts = this.parts.filter(q => q.t < q.life);
  },

  // ---------- camera ----------
  updateCamera(dt, mode) {
    const c = this.cam, P = this.player;
    if (mode === 'menu') {
      this.menuT += dt;
      const a = this.menuT * 0.18, base = [World.AB[0] - 900, 1350, World.AB[1] - 2600];
      const pq = Q.norm(Q.mul(Q.axis([0, 1, 0], 0.35), Q.axis([0, 0, -1], Math.sin(this.menuT * 0.6) * 0.12)));
      this.menuPose = { p: [base[0], base[1] + Math.sin(this.menuT * 0.8) * 1.5, base[2]], q: pq };
      const dist = 27;
      c.pos = V.add(this.menuPose.p, [Math.sin(a) * dist, 4 + Math.sin(a * 0.7) * 3, Math.cos(a) * dist]);
      const lo = Main.screen === 'hangar' ? -7.5 : 1; c.q = Q.look(V.sub(V.add(this.menuPose.p, [0, lo, 0]), c.pos), [0, 1, 0]); c.fov = 0.9;
      return;
    }
    if (!P) return;
    if (P.dead) {
      const a = this.t * 0.3, d = this.chute ? 45 : 140;
      const tgt = this.deathPos;
      c.pos = V.add(tgt, [Math.sin(a) * d, 50, Math.cos(a) * d]);
      c.pos[1] = Math.max(c.pos[1], World.ground(c.pos[0], c.pos[2]) + 20);
      c.q = Q.look(V.sub(tgt, c.pos), [0, 1, 0]); c.fov = 1.1; return;
    }
    let q;
    if (!Input.lookActive) { const k = Math.max(0, 1 - dt * 7); Input.lookYaw *= k; Input.lookPitch *= k; if (Math.abs(Input.lookYaw) < 0.002) Input.lookYaw = 0; if (Math.abs(Input.lookPitch) < 0.002) Input.lookPitch = 0; }
    Input.lookYaw = clamp(Input.lookYaw, -2.7, 2.7); Input.lookPitch = clamp(Input.lookPitch, -0.6, 1.4);
    this.lookAmt = clamp((Math.abs(Input.lookYaw) + Math.abs(Input.lookPitch) - 0.04) / 0.16, 0, 1);
    if (this.view === 'fp') {
      c.pos = V.add(P.p, Q.rot(P.q, [Math.sin(Input.lookYaw) * 0.12, 1.12, -6.4 + Math.max(0, -Math.cos(Input.lookYaw)) * 0.15]));
      q = Q.mul(P.q, Q.mul(Q.axis([0, 1, 0], -Input.lookYaw), Q.axis([1, 0, 0], Input.lookPitch)));
      c.fov = 1.25 + clamp((P.speed - 200) / 200, 0, 1) * 0.06;
    } else {
      const f = P.fwd(), u = P.up();
      const hq = Q.mul(P.q, Q.mul(Q.axis([0, 1, 0], -Input.lookYaw), Q.axis([1, 0, 0], Input.lookPitch)));
      const want = this.lookAmt > 0.02 ? V.add(P.p, Q.rot(hq, [0, 7, 32])) : V.add(V.madd(P.p, f, -32), V.mul(u, 7));
      this.chasePos = this.chasePos ? V.lerp(this.chasePos, want, Math.min(1, dt * 8)) : want;
      c.pos = this.chasePos;
      this.chaseUp = this.chaseUp ? V.norm(V.lerp(this.chaseUp, u, Math.min(1, dt * 4))) : u;
      q = Q.look(V.sub(this.lookAmt > 0.02 ? V.add(P.p, [0, 3, 0]) : V.madd(P.p, f, 60), c.pos), this.chaseUp);
      c.fov = 1.15;
    }
    if (this.shake > 0) {
      const s = this.shake * 0.012;
      q = Q.mul(q, Q.axis(V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-0.3, 0.3)]), s * rnd(0.5, 1)));
    }
    c.q = Q.norm(q);
  },

  // ---------- render ----------
  drawFlames(e) {
    const nz = Models[e.kind].noz; if (!nz) return;
    const k = 0.85 + Math.random() * 0.3;
    for (const n of nz) GL.draw(Models.flame, M.model(e.q, V.add(e.p, Q.rot(e.q, n)), n[3] * k), [1, 1, 1], 0, 0);
  },
  drawPlane(Mo, mm, lost, flash, tint) {
    GL.draw(Mo.b, mm, tint, 0, flash);
    if (!lost || !lost.l) GL.draw(Mo.l, mm, tint, 0, flash);
    if (!lost || !lost.r) GL.draw(Mo.r, mm, tint, 0, flash);
  },
  drawInstruments(P) {
    const C = Models.ck, qp = Q.mul(P.q, C.q), at = (u, v, o) => V.add(P.p, Q.rot(P.q, C.P0(u, v, o)));
    const kmh = P.speed * 3.6, alt = P.p[1], f = P.fwd(), r = P.right(), u = P.up();
    const pitch = Math.asin(clamp(f[1], -1, 1)), bank = Math.atan2(-r[1], u[1]);
    const nd = (d, ang, len, tint) => GL.draw(Models.needle, M.model(Q.mul(qp, Q.axis([0, 0, 1], -ang)), at(d.u, d.v, 0.01), d.r * (len || 1)), tint || [1, 1, 1]);
    const arc = (x, lo, hi) => -0.75 * Math.PI + clamp((x - lo) / (hi - lo), 0, 1) * 1.5 * Math.PI;
    const rpm = 0.5 + 0.5 * P.thr * P.thrMul();
    for (const d of C.dials) {
      if (d.t === 'asi') nd(d, arc(kmh, 0, 1600));
      else if (d.t === 'alt') { nd(d, (alt % 1000) / 1000 * Math.PI * 2); nd(d, alt / 10000 * Math.PI * 2, 0.6, [1, 0.8, 0.3]); }
      else if (d.t === 'vsi') nd(d, -Math.PI / 2 + clamp(P.vel[1] / 150, -1, 1) * 0.8 * Math.PI);
      else if (d.t === 'g') nd(d, arc(this.gload || 1, -2, 10), 1, (this.gload || 1) > 6 ? [1, 0.3, 0.2] : [1, 1, 1]);
      else if (d.t === 'rpm1' || d.t === 'rpm2') nd(d, arc(P.fire > 0 && d.t === 'rpm1' ? rpm * 0.6 : rpm, 0, 1.1), 1, P.thr > 0.92 ? [1, 0.6, 0.2] : [1, 1, 1]);
      else if (d.t === 'clock') { const t = new Date(); nd(d, t.getMinutes() / 60 * Math.PI * 2); nd(d, (t.getHours() % 12 + t.getMinutes() / 60) / 12 * Math.PI * 2, 0.6); }
      else if (d.t === 'adi') {
        GL.draw(Models.adi, M.model(Q.mul(qp, Q.axis([0, 0, 1], bank)), at(d.u, d.v, 0.006), d.r * 0.95));
        const off = Q.rot(qp, [0, -clamp(pitch * 0.9, -0.75, 0.75) * d.r, 0]);
        GL.draw(Models.bar, M.model(Q.mul(qp, Q.axis([0, 0, 1], bank)), V.add(at(d.u, d.v, 0.008), off), d.r * 0.95));
      }
    }
    const blink = (this.t * 4 | 0) % 2 === 0;
    for (const L of C.lights) {
      let on = false, col = [1, 0.2, 0.15];
      if (L.t === 'fire') on = P.fire > 0 && blink;
      else if (L.t === 'msl') on = this.incoming && blink;
      else if (L.t === 'alt') { on = this.lowAlt; col = [1, 0.7, 0.1]; }
      else if (L.t === 'lock') { on = this.lock.locked; col = [0.3, 1, 0.4]; }
      else if (L.t === 'gear') { on = P.gear; col = P.gearBroken ? [1, 0.2, 0.1] : [0.2, 1, 0.3]; }
      else if (L.t === 'brake') { on = P.thr < 0.04; col = [1, 0.75, 0.1]; }
      GL.draw(Models.light, M.model(qp, at(L.u, L.v, 0.012)), on ? V.mul(col, 1.6) : V.mul(col, 0.18));
    }
    const sq = Q.mul(P.q, Q.mul(Q.axis([1, 0, 0], -P.ctl.p * 0.22), Q.axis([0, 0, 1], -P.ctl.r * 0.25)));
    GL.draw(Models.stick, M.model(sq, V.add(P.p, Q.rot(P.q, [0, 0.34, -6.72]))));
    GL.draw(Models.throttle, M.model(Q.mul(P.q, Q.axis([1, 0, 0], 0.4 - P.thr * 0.8)), V.add(P.p, Q.rot(P.q, [-0.36, 0.64, -6.6]))));
  },
  // ---------- 3D tactical map (cockpit MFD) ----------
  renderMap(r) {
    const P = this.player, big = !!r.big, range = big ? 9000 : 6000, k = 1 / 30, kv = k * 1.8;
    const toM = p => [(p[0] - P.p[0]) * k, p[1] * kv, (p[2] - P.p[2]) * k];
    const f = P.fwd(), psi = Math.atan2(f[0], -f[2]), h = [Math.sin(psi), 0, -Math.cos(psi)];
    const tgt = [0, P.p[1] * kv * 0.75, 0], pitch = big ? 0.72 : 0.6, dist = big ? 520 : 330;
    const pos = V.add(V.madd(tgt, h, -dist * Math.cos(pitch)), [0, dist * Math.sin(pitch), 0]);
    const cam = { pos, q: Q.look(V.sub(V.madd(tgt, h, big ? 30 : 60), pos), [0, 1, 0]), fov: 0.75 };
    const vp = GL.beginView(r, cam, [0.015, 0.05, 0.04]);
    const ms = big ? 1.5 : 1.25;
    for (const e of this.enemies) {
      const tint = e.kind === 'bomber' ? [1.6, 1.3, 0.35] : e.live ? (e.ai.role === 'attack' ? [1.9, 0.4, 0.3] : [1.7, 0.75, 0.4]) : [0.5, 0.5, 0.5];
      this.drawPlane(Models[e.kind], M.model(e.q, toM(e.p), e.kind === 'bomber' ? ms * 0.6 : ms), e.lost, 0.15, tint);
    }
    this.drawPlane(Models[P.kind], M.model(P.q, toM(P.p), ms), P.lost, 0.15, [0.5, 1.7, 0.7]);
    for (const a of this.allies) if (a.live) this.drawPlane(Models[a.kind], M.model(a.q, toM(a.p), ms), a.lost, 0.15, [0.4, 1.1, 1.9]);
    for (const m of this.missiles) GL.draw(Models.missileP, M.model(Q.look(m.dir, [0, 1, 0]), toM(m.p), 6), m.pl ? [1.5, 1.5, 1.5] : [2, 1.8, 0.3], 0, 0.4);
    GL.endMeshes();
    // lines: terrain wireframe, altitude ring, stems
    const L = this.mapLines || (this.mapLines = new Float32Array(2 * 6000 * 7)); let n = 0;
    const seg = (a, b, c) => { if (n >= 11990) return; L.set([a[0], a[1], a[2], c[0], c[1], c[2], c[3], b[0], b[1], b[2], c[0], c[1], c[2], c[3]], n * 7); n += 2; };
    const N = 16, st = range / N, pts = [];
    for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) {
      const wx = P.p[0] + i * st, wz = P.p[2] + j * st, gh = World.heightAt(wx, wz);
      pts.push({ p: [i * st * k, Math.max(gh, 0) * kv, j * st * k], w: gh <= 0, in: Math.hypot(i, j) <= N });
    }
    const W2 = 2 * N + 1, colL = [0.25, 0.85, 0.45, 0.32], colW = [0.25, 0.55, 1.0, 0.22];
    for (let j = 0; j < W2; j++) for (let i = 0; i < W2; i++) {
      const a = pts[j * W2 + i]; if (!a.in) continue;
      if (i + 1 < W2) { const b = pts[j * W2 + i + 1]; if (b.in) seg(a.p, b.p, a.w && b.w ? colW : colL); }
      if (j + 1 < W2) { const b = pts[(j + 1) * W2 + i]; if (b.in) seg(a.p, b.p, a.w && b.w ? colW : colL); }
    }
    const R0 = range * k, ay = P.p[1] * kv;
    for (let i = 0; i < 48; i++) { const a0 = i / 48 * Math.PI * 2, a1 = (i + 1) / 48 * Math.PI * 2; seg([Math.cos(a0) * R0, ay, Math.sin(a0) * R0], [Math.cos(a1) * R0, ay, Math.sin(a1) * R0], [0.45, 1, 0.6, 0.35]); }
    seg([0, ay, 0], V.madd([0, ay, 0], h, 70), [0.45, 1, 0.6, 0.6]);
    const stem = (wp, col) => {
      const m = toM(wp), g = Math.max(World.heightAt(wp[0], wp[2]), 0) * kv, b = [m[0], g, m[2]];
      if (Math.hypot(m[0], m[2]) > R0 * 1.05) return;
      seg(m, b, col); seg([b[0] - 5, g, b[2]], [b[0] + 5, g, b[2]], col); seg([b[0], g, b[2] - 5], [b[0], g, b[2] + 5], col);
    };
    for (const e of this.enemies) if (e.live) stem(e.p, e.kind === 'bomber' ? [1, 0.85, 0.2, 0.8] : [1, 0.35, 0.3, 0.8]);
    stem(P.p, [0.45, 1, 0.6, 0.95]);
    for (const a of this.allies) if (a.live) stem(a.p, [0.4, 0.75, 1, 0.9]);
    { const a = World.AB, y = (World.ABH + 1) * kv, c = [1, 1, 1, 0.9];
      const q = (x, z) => [(x - P.p[0]) * k, y, (z - P.p[2]) * k];
      if (Math.hypot(a[0] - P.p[0], a[1] - P.p[2]) < range * 1.1) { const p1 = q(a[0] - 60, a[1] - 1300), p2 = q(a[0] + 60, a[1] - 1300), p3 = q(a[0] + 60, a[1] + 1300), p4 = q(a[0] - 60, a[1] + 1300); seg(p1, p2, c); seg(p2, p3, c); seg(p3, p4, c); seg(p4, p1, c); seg(q(a[0], a[1] - 1300), q(a[0], a[1] + 1300), [1, 1, 1, 0.5]); } }
    GL.lines(L, n);
    this.mapView = { vp, rect: r, toM, R0 };
    GL.endView();
  },
  // ---------- Pugachev's Cobra ----------
  startCobra() {
    const P = this.player; if (P.dead || this.cobra || this.cobraCD > 0 || P.speed < 150 || this.gloc > 0) return;
    let tgt = null, bd = 1000;
    for (const e of this.enemies) { if (!e.live) continue; const d = V.dist(e.p, P.p); if (d < bd && V.dot(P.fwd(), V.norm(V.sub(e.p, P.p))) < -0.4) { bd = d; tgt = e; } }
    const f = P.fwd(), hf = V.norm([f[0], clamp(f[1], -0.25, 0.25), f[2]]);
    this.cobra = { t: 0, dur: 2.4, q0: Q.look(hf, [0, 1, 0]), dir: hf, v0: P.speed, tgt };
    this.cobraCD = 8; this.shake = 0.7;
    if (tgt) { tgt.ai.state = 'overshoot'; tgt.ai.t = clamp(bd / 140, 3, 9); }
    Snd.noise(1.4, 250, 1400, 0.45, 'bandpass', 0.7); Radio.say('cobra');
  },
  updateCobra(dt) {
    const c = this.cobra, P = this.player; c.t += dt; const kk = clamp(c.t / c.dur, 0, 1);
    const th = 1.85 * Math.pow(Math.sin(Math.PI * kk), 0.6);
    P.q = Q.norm(Q.mul(c.q0, Q.axis([1, 0, 0], th)));
    P.speed = Math.max(105, P.speed - (c.v0 - 105) * dt / (c.dur * 0.55));
    P.vel = V.mul(c.dir, P.speed); P.vel[1] -= 4 * kk; P.p = V.madd(P.p, P.vel, dt);
    P.w = [0, 0, 0]; P.ctl = { p: 0, r: 0, y: 0 };
    if (kk >= 1) {
      this.cobra = null; P.q = c.q0; P.thr = 1; this.resetAim();
      this.slowT = c.tgt ? 1.6 : 0; this.cobraWatch = c.tgt ? { tgt: c.tgt, t: 6 } : null;
    }
  },
  render(mode) {
    GL.begin(this.cam);
    World.draw();
    const P = this.player;
    if (mode === 'menu') {
      this.drawPlane(Models[this.menuPlane], M.model(this.menuPose.q, this.menuPose.p), null, 0);
    } else {
      for (const a of this.allies) { this.drawPlane(Models[a.kind], M.model(a.q, a.p), a.lost, a.flash > 0 ? 0.5 : 0); if (a.thr > 0.9 && a.mod.eng > 0) this.drawFlames(a); }
      for (const e of this.enemies) { const mm = M.model(e.q, e.p); this.drawPlane(Models[e.kind], mm, e.lost, e.flash > 0 ? 0.5 : 0); if (e.thr > 0.9 && e.mod.eng > 0 && e.kind !== 'bomber') this.drawFlames(e); }
      for (const d of this.debris) { const mm = M.model(d.q, V.sub(d.wc, Q.rot(d.q, d.c))); if (d.meshes) d.meshes.forEach(x => GL.draw(x, mm)); else GL.draw(d.mesh, mm); }
      if (this.chute) { const ch = this.chute, k = clamp((ch.t - 1.0) / 0.6, 0, 1); GL.draw(Models.chutePilot, M.model(Q.id(), ch.p)); if (k > 0) GL.draw(Models.chuteCanopy, M.model(Q.id(), ch.p, k)); }
      if (P && !P.dead && this.view !== 'fp') { this.drawPlane(Models[P.kind], M.model(P.q, P.p), P.lost, this.invuln > 0 && (this.t * 8 | 0) % 2 ? 0.25 : 0); if (P.gear && !P.belly) GL.draw(Models.gear, M.model(P.q, P.p)); if (P.thr > 0.9 && P.mod.eng > 0) this.drawFlames(P); }
      for (const m of this.missiles) GL.draw(m.pl ? Models.missileP : Models.missileE, M.model(Q.look(m.dir, [0, 1, 0]), m.p));
    }
    World.drawClouds();
    GL.endMeshes();
    if (mode !== 'menu') {
      // tracers
      const L = this.lineData; let n = 0;
      for (const b of this.bullets) {
        if (n >= 1800) break;
        const sp = V.len(b.v) || 1, tail = V.madd(b.p, b.v, -14 / sp);
        const c = b.pl ? [1, 0.85, 0.4] : [1, 0.35, 0.3];
        L.set([b.p[0], b.p[1], b.p[2], c[0], c[1], c[2], 1, tail[0], tail[1], tail[2], c[0], c[1] * 0.6, c[2] * 0.5, 0], n * 7); n += 2;
      }
      if (this.chute && this.chute.t > 1.0) {
        const ch = this.chute, k = clamp((ch.t - 1.0) / 0.6, 0, 1);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, rr = 3.6 * k; L.set([ch.p[0], ch.p[1] + 1.6, ch.p[2], 0.9, 0.9, 0.9, 0.9, ch.p[0] + Math.cos(a) * rr, ch.p[1] + 9.2 * k, ch.p[2] + Math.sin(a) * rr, 0.9, 0.9, 0.9, 0.9], n * 7); n += 2; }
      }
      GL.lines(L, n);
    }
    // particles
    const sm = [], ad = [];
    for (const q of this.parts) {
      const k = q.t / q.life, c0 = q.c0, c1 = q.c1;
      const o = { x: q.p[0], y: q.p[1], z: q.p[2], s: lerp(q.s0, q.s1, k), r: lerp(c0[0], c1[0], k), g: lerp(c0[1], c1[1], k), b: lerp(c0[2], c1[2], k), a: lerp(c0[3], c1[3], k) };
      (q.add ? ad : sm).push(o);
    }
    if (mode !== 'menu') for (const b of this.bullets) ad.push({ x: b.p[0], y: b.p[1], z: b.p[2], s: 1.4, r: b.pl ? 1 : 1, g: b.pl ? 0.85 : 0.4, b: b.pl ? 0.5 : 0.35, a: 0.9 });
    GL.particles(sm, false);
    GL.particles(ad, true);
    this.mfdRect = null;
    if (mode !== 'menu' && this.view === 'fp' && P && !P.dead) {
      const mm = M.model(P.q, P.p);
      GL.nearPass(() => { const Mo = Models[P.kind]; GL.draw(Mo.fp, mm); if (!P.lost.l) GL.draw(Mo.l, mm); if (!P.lost.r) GL.draw(Mo.r, mm); GL.draw(Models.cockpit, mm); this.drawInstruments(P); });
      if (this.lookAmt < 0.3) {
        const C = Models.ck, m = C.mfd, W = innerWidth, H = innerHeight;
        const pts = [[m[0], m[1]], [m[2], m[1]], [m[2], m[3]], [m[0], m[3]]].map(a => GL.project(V.add(P.p, Q.rot(P.q, C.P0(a[0], a[1], 0.015)))));
        if (pts.every(p => p)) {
          const xs = pts.map(p => (p[0] * 0.5 + 0.5) * W), ys = pts.map(p => (0.5 - p[1] * 0.5) * H);
          let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          x0 += (x1 - x0) * 0.06; x1 -= (x1 - x0) * 0.06; y0 += (y1 - y0) * 0.04;
          x0 = Math.max(0, x0); x1 = Math.min(W, x1); y0 = Math.max(0, y0); y1 = Math.min(H, y1);
          if (x1 - x0 > 50 && y1 - y0 > 35) this.mfdRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, mfd: true };
        }
      }
    }
    if (mode !== 'menu') { const r = HUD.mapRect(); if (r) this.renderMap(r); else this.mapView = null; }
    this.hitView = null;
  },
};

function segHit(a, b, c, r) {
  const ab = V.sub(b, a), ac = V.sub(c, a), dd = V.dot(ab, ab) || 1;
  const t = clamp(V.dot(ac, ab) / dd, 0, 1);
  return V.dist(V.madd(a, ab, t), c) < r;
}
