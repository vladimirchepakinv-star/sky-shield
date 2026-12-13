'use strict';
/* Симулятор на одной большой карте. «Оператор» — полное ручное управление FPV, бомбером или крылом;
   FPV взрывается только от касания. «Стрелок» — пехотинец с автоматом против чужих дронов,
   которые летают всё время и бьют по домам. Карта восстанавливается каждые 15 минут. */
const DRONES = [
  { id: 'osa', name: 'Оса', type: 'fpv', blurb: '7-дюймовый FPV с осколочной БЧ. Быстрый и дешёвый, хорош по пехоте и грузовикам.', price: 0, vmax: 32, turn: 2.3, accel: 4.2, climb: 9, endure: 150, rad: 0.36, warhead: 'frag', power: 95, R: 6, pay: 4, k: 0.9, col: [0.2, 0.22, 0.19] },
  { id: 'shershen', name: 'Шершень', type: 'fpv', blurb: '10-дюймовый FPV с фугасной БЧ. Тяжелее, мощнее, дольше летит.', price: 450, vmax: 29, turn: 2, accel: 3.6, climb: 8, endure: 200, rad: 0.45, warhead: 'he', power: 140, R: 7, pay: 4, k: 1.15, col: [0.32, 0.34, 0.26] },
  { id: 'kobra', name: 'Кобра', type: 'fpv', blurb: 'Кумулятивная БЧ: прошивает броню танков и бронемашин. Радиус маленький — бейте точно.', price: 900, vmax: 31, turn: 2.2, accel: 3.9, climb: 8.5, endure: 170, rad: 0.4, warhead: 'heat', power: 175, R: 4, pay: 4, k: 1, col: [0.24, 0.26, 0.2] },
  { id: 'bomber', name: 'Бомбер', type: 'bomber', blurb: 'Гексакоптер-бомбардировщик: 6 сбросов, прицел сброса. Возвращается к оператору на перезарядку.', price: 1400, vmax: 18, turn: 1.6, accel: 2.6, climb: 6, endure: 420, rad: 0.7, warhead: 'frag', power: 85, R: 5.5, bombs: 6, pay: 2, k: 1.6, col: [0.28, 0.3, 0.26] },
  { id: 'igla', name: 'Игла', type: 'fpv', fiber: true, blurb: 'FPV на оптоволокне: РЭБ на него не действует. Катушка на 650 м.', price: 1700, vmax: 27, turn: 2.1, accel: 3.6, climb: 8, endure: 200, rad: 0.42, warhead: 'he', power: 125, R: 6.5, pay: 3, tether: 650, k: 1.05, col: [0.3, 0.3, 0.3] },
  { id: 'plamya', name: 'Пламя', type: 'fpv', blurb: 'Термобарическая БЧ: рушит дома, выжигает окопы и блиндажи.', price: 2300, vmax: 26, turn: 1.9, accel: 3.3, climb: 7.5, endure: 180, rad: 0.5, warhead: 'thermo', power: 230, R: 10, pay: 3, k: 1.2, col: [0.36, 0.3, 0.22] },
  { id: 'nochnik', name: 'Ночник', type: 'fpv', thermal: true, blurb: 'Мощный тепловизор: в чёрно-белом режиме видит цели вдвое дальше остальных дронов — до 650 м.', price: 2900, vmax: 30, turn: 2.2, accel: 4, climb: 8.5, endure: 190, rad: 0.4, warhead: 'he', power: 135, R: 7, pay: 4, k: 1, col: [0.14, 0.15, 0.15] },
  { id: 'tyazh', name: 'Тяжёлый бомбер', type: 'bomber', blurb: 'Октокоптер-бомбардировщик: 4 тяжёлые бомбы, которые валят дома и пробивают технику сверху.', price: 4200, vmax: 15, turn: 1.3, accel: 2.2, climb: 5, endure: 520, rad: 0.95, warhead: 'he', power: 210, R: 9, bombs: 4, pay: 2, k: 2.2, col: [0.26, 0.28, 0.22] },
  { id: 'krylo', name: 'Крыло', type: 'wing', blurb: 'Барражирующий боеприпас-крыло: очень быстрый, огромная БЧ, не умеет зависать.', price: 5500, vmax: 46, turn: 1.15, accel: 2.4, climb: 10, endure: 420, rad: 0.6, warhead: 'he', power: 270, R: 11, pay: 2, minSpeed: 17, k: 1.6, col: [0.5, 0.52, 0.48] },
];
const GUNS = [
  { id: 'ak', name: 'Автомат', blurb: 'Надёжный автомат: 30 патронов, 10 выстрелов в секунду.', price: 0, mag: 30, rate: 10, dmg: 1, spread: 0.007, reload: 2.2, range: 320, kick: 0.012, pellets: 1, auto: true },
  { id: 'shotgun', name: 'Дробовик', blurb: 'Дробь широким конусом — лучшее против FPV вблизи. 8 патронов.', price: 600, mag: 8, rate: 1.5, dmg: 1, spread: 0.05, reload: 3, range: 70, kick: 0.05, pellets: 10, auto: false },
  { id: 'dmr', name: 'Винтовка', blurb: 'Точная винтовка с оптикой: сбивает бомберов издалека за 1–2 выстрела.', price: 1100, mag: 10, rate: 3, dmg: 3, spread: 0.0015, reload: 2.6, range: 480, kick: 0.035, pellets: 1, auto: false, scope: true },
  { id: 'mg', name: 'Пулемёт', blurb: 'Лента на 100 патронов. Тяжёлый: медленнее ходите.', price: 1600, mag: 100, rate: 11, dmg: 1.3, spread: 0.012, reload: 5, range: 360, kick: 0.009, pellets: 1, auto: true, slow: 0.72 },
];
const GEAR = [
  { id: 'vest', name: 'Бронежилет', blurb: 'Осколки и взрывная волна наносят на 35% меньше урона.', price: 500 },
  { id: 'jammer', name: 'Ружьё РЭБ', blurb: 'Клавиша E: глушит дроны в конусе на 75 м. Не действует на оптоволокно.', price: 1300 },
  { id: 'scope', name: 'Коллиматор', blurb: 'Сильнее приближение при прицеливании, меньше разброс.', price: 400 },
];
const UPGRADES = [
  { id: 'battery', name: 'Аккумулятор', text: '+15% времени полёта', max: 4 },
  { id: 'warhead', name: 'Боевая часть', text: '+12% к силе взрыва', max: 4 },
  { id: 'antenna', name: 'Антенна', text: 'Устойчивее к РЭБ и дальше связь', max: 3 },
  { id: 'cassette', name: 'Запас бортов', text: '+1 дрон на вылет', max: 3 },
];
function upCost(l) { return [150, 320, 560, 900][l] || 0; }
const TOD = {
  day: { name: 'День', fog: [0.7, 0.74, 0.76], hor: [0.72, 0.76, 0.78], zen: [0.3, 0.42, 0.6], fogD: 560, amb: 0.56, sunDir: [0.6, 0.5, -0.62], sunCol: [1, 0.94, 0.84], skySun: [1, 0.88, 0.68], day: 1, emis: 0.06, night: false, mul: 1 },
  dusk: { name: 'Сумерки', fog: [0.62, 0.48, 0.42], hor: [0.85, 0.5, 0.36], zen: [0.16, 0.18, 0.32], fogD: 470, amb: 0.4, sunDir: [-0.8, 0.12, 0.3], sunCol: [1, 0.6, 0.38], skySun: [1, 0.52, 0.26], day: 0.75, emis: 0.6, night: false, mul: 1.15 },
  night: { name: 'Ночь', fog: [0.04, 0.05, 0.07], hor: [0.05, 0.06, 0.09], zen: [0.01, 0.012, 0.03], fogD: 260, amb: 0.24, sunDir: [-0.35, 0.62, -0.7], sunCol: [0.36, 0.42, 0.6], skySun: [0.7, 0.78, 1], day: 0.3, emis: 1, night: true, mul: 1.3 },
};
const THERMAL = { fog: [0.1, 0.1, 0.1], hor: [0.16, 0.16, 0.16], zen: [0.07, 0.07, 0.07], fogD: 460, amb: 0.9, sunDir: [0.3, 0.9, 0.2], sunCol: [0.25, 0.25, 0.25], skySun: [0.3, 0.3, 0.3], day: 0.2, emis: 0, night: false, nightK: 0, mode: 2 };
const CAM_NAMES = ['ДЕНЬ', 'ПНВ', 'Ч/Б'];
const FOE_LOOK = { fpv: { type: 'fpv', warhead: 'he', k: 1, col: [0.26, 0.24, 0.2] }, fiber: { type: 'fpv', warhead: 'he', fiber: true, k: 1.05, col: [0.3, 0.28, 0.22] }, bomber: { type: 'bomber', k: 1.5, col: [0.3, 0.3, 0.28] }, heavy: { type: 'bomber', heavy: true, k: 2.2, col: [0.22, 0.24, 0.22] }, scout: { type: 'fpv', k: 1.1, col: [0.55, 0.56, 0.58] } };
const CYCLE = 1200;
const VEH_COINS = { truck: 10, apc: 16, tank: 24, howitzer: 18, mlrs: 20, fuel: 12, ammo: 16, radar: 20, ew: 22, heli: 26, decoy: -5 };
const FOE_COINS = { fpv: 30, fiber: 35, scout: 40, bomber: 45, heavy: 70 };
function mixArr(a, b, k) { return a.map((v, i) => v + (b[i] - v) * k); }
function ruEnd(name) {
  const w = name.split(' ')[0];
  if (/^(АЗС|РЛС|РСЗО|Станция|Казарма|Школа|Ферма|Будка|Мачта|Подстанция|Нефтебаза|Котельная|Вышка|Цистерна|Труба|Гаубица|Бронемашина)/.test(w) || /[ая]$/.test(w)) return 'а';
  if (/[ое]$/.test(w)) return 'о';
  return '';
}
const HOT_WHITE = [5, 5, 5];

const Game = {
  time: 0, clock: 30, camMode: 0, boostT: 0, feed: [], feedId: 0, nightCoins: 0, phase: 'menu', mode: 'drone', tod: 'day', parts: [], floaters: [], tracers: [], shake: 0, hurtFlash: 0, banner: '', bannerT: 0, view: 0,
  drone: null, player: null, score: 0, kills: 0, combo: 0, comboT: 0, maxCombo: 0, thermal: false, threat: 0,
  RESTORE: 1500,
  build(season, low) {
    World.build(season, low);
    World.onObjDown = o => War.onObjDown(o);
    War.reset(); War.setMode('menu');
    this.phase = 'menu'; this.worldAge = 0;
    this.drone = this.makeDrone(); this.player = this.makePlayer();
  },
  /* Карта восстанавливается: дома, техника и пехота возвращаются, игрок остаётся где был */
  restore() {
    const keepD = this.drone && this.drone.pos.slice(), keepP = this.player && this.player.pos.slice();
    const li = World.launches.indexOf(World.launch), di = World.defends.indexOf(World.defend);
    World.build(World.seasonId, World.low);
    World.onObjDown = o => War.onObjDown(o);
    World.launch = World.launches[Math.max(0, li)]; World.defend = World.defends[Math.max(0, di)];
    War.reset(); War.setMode(this.phase === 'menu' ? 'menu' : this.mode);
    this.worldAge = 0; this.parts = []; this.missionDone = false;
    if (this.mode === 'drone' && keepD) { const top = World.topAt(keepD[0], keepD[2]); if (keepD[1] < top + 3) keepD[1] = top + 3; this.drone.pos = keepD; }
    if (this.mode === 'soldier' && keepP) { this.player.pos = keepP; this.player.pos[1] = World.ground(keepP[0], keepP[2]); this.unstick(); }
    this.banner = 'Карта восстановлена'; this.bannerT = 3;
  },
  unstick() {
    const P = this.player, x0 = P.pos[0], z0 = P.pos[2];
    const clear = (x, z) => !War.ents.some(e => Math.hypot(e.pos[0] - x, e.pos[2] - z) < 9) && World.hits([x, World.ground(x, z) + 1, z], 2.5).length === 0;
    if (clear(x0, z0)) return;
    for (let r = 4; r < 80; r += 3) for (let a = 0; a < 6.28; a += 0.5) { const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r; if (clear(x, z)) { P.pos = [x, World.ground(x, z), z]; return; } }
  },
  makeDrone() { return { pos: [0, 30, 0], vel: [0, 0, 0], yaw: 0, nose: 0, bank: 0, q: Q.id(), bq: Q.id(), bat: 100, spin: 0, hp: 100 }; },
  makePlayer() { return { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, hp: 100, crouch: false, ground: true, bob: 0, kick: 0, mag: 30, reloadT: 0, fireT: 0, jam: 100, jamOn: false, hurtT: 9, aim: 0 }; },
  near(p, r) { const c = Render.cam; return Math.abs(p[0] - c[0]) < r && Math.abs(p[2] - c[2]) < r; },
  /* сутки: 10 минут день, 10 минут ночь, плавные рассвет и закат */
  nightK(t) {
    if (t == null) t = this.clock;
    t = ((t % CYCLE) + CYCLE) % CYCLE;
    if (t >= 540 && t <= 660) return sstep(540, 660, t);
    if (t > 660 && t < 1140) return 1;
    if (t >= 1140 || t < 60) { const u = (t - 1140 + CYCLE) % CYCLE; return 1 - sstep(0, 120, u); }
    return 0;
  },
  clockText() { const t = ((this.clock % CYCLE) + CYCLE) % CYCLE, h = (6 + t / 50) % 24; return String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0'); },
  env() {
    if (this.camMode === 2 && this.phase === 'fly' && this.mode === 'drone') return Object.assign({}, THERMAL, { lamp: 0 });
    const clk = this.phase === 'menu' ? 260 : this.clock;
    const t = ((clk % CYCLE) + CYCLE) % CYCLE, n = this.nightK(clk);
    const D = TOD.day, N = TOD.night, K = TOD.dusk, w = Math.max(0, 1 - Math.abs(n * 2 - 1)) * 0.85;
    const m = (k) => mixArr(mixArr(D[k], N[k], n), K[k], w);
    const num = (k) => lerp(lerp(D[k], N[k], n), K[k], w);
    const p = clamp((t - 20 + (t > 1100 ? -CYCLE : 0)) / 600, 0, 1), ang = p * Math.PI;
    const sun = V.norm([Math.cos(ang) * 0.85, 0.06 + Math.sin(ang) * 0.75, -0.45]);
    const winter = World.seasonId === 'winter';
    const e = { fog: m('fog'), hor: m('hor'), zen: m('zen'), sunCol: m('sunCol'), skySun: m('skySun'), fogD: num('fogD'), amb: num('amb'), day: num('day'), emis: num('emis'),
      sunDir: V.norm(mixArr(sun, N.sunDir, sstep(0.35, 0.65, n))), night: n > 0.5, nightK: n, mode: 0 };
    if (winter) { e.fogD *= 0.8; e.fog = mixArr([0.78, 0.8, 0.84], e.fog, n); }
    if (World.low) e.fogD *= 0.8;
    e.lamp = n > 0.5 && this.phase === 'fly' && this.mode === 'soldier' ? 0.9 * n : 0;
    return e;
  },
  begin(o) {
    this.mode = o.mode; this.clock = 30; this.camMode = 0; this.nightCoins = 0; this.feed = []; this.feedId = 0;
    War.setMode(o.mode);
    /* старт всегда случайный: оператор — на одной из позиций вдали от окопов, стрелок — на одной из позиций обороны */
    this.randomStart = o.mode === 'drone' && !!(World.spots && World.spots.length);
    World.launch = this.randomStart ? World.spots[Math.floor(Math.random() * World.spots.length)] : World.launches[0];
    World.defend = World.defends[Math.floor(Math.random() * World.defends.length)];
    this.intercepts = 0; this.kk = {};
    this.score = 0; this.kills = 0; this.combo = 0; this.comboT = 0; this.maxCombo = 0; this.troopKills = 0; this.objKills = 0; this.lost = 0; this.sortieT = 0;
    this.parts = []; this.floaters = []; this.tracers = []; this.shake = 0; this.hurtFlash = 0; this.over = false; this.reason = ''; this.view = 0; this.thermal = false; this.camMode = 0; this.missionDone = false;
    this.camPos = null; this.hitMark = 0; this.waves = 0; this.flash = 0; this.foeKinds = {}; this.myBombs = []; this.threatDir = []; this.dirTo = null;
    if (o.mode === 'drone') {
      const c = o.craft, up = o.up || {};
      this.specs = Object.assign({}, c, {
        endure: c.endure * (1 + 0.15 * (up.battery || 0)), power: c.power * (1 + 0.12 * (up.warhead || 0)), R: c.R * (1 + 0.04 * (up.warhead || 0)),
        resist: up.antenna || 0, pay: c.pay + (up.cassette || 0),
      });
      this.pay = this.specs.pay;
      this.launchDrone(true);
      this.banner = c.type === 'bomber' ? 'ЛКМ — сброс · за новыми бомбами к оператору' : c.type === 'wing' ? 'Крыло не зависает · взрыв только от удара' : 'Полное управление · БЧ контактная — бейте в цель';
      if (this.randomStart) this.banner = 'Старт: ' + World.launch.name + ' · ' + this.banner;
      this.bannerT = 4;
    } else {
      const P = this.player = this.makePlayer();
      const g = o.gun, gear = o.gear || [];
      this.gun = g; this.gear = gear;
      P.pos = [World.defend.x, World.ground(World.defend.x, World.defend.z), World.defend.z];
      this.unstick();
      P.yaw = Math.random() * 6.28; P.mag = g.mag;
      this.vest = gear.includes('vest'); this.hasJammer = gear.includes('jammer'); this.hasScope = gear.includes('scope');
      this.banner = 'Чужие дроны бьют по домам и по вам · слушайте жужжание'; this.bannerT = 4;
    }
    this.phase = 'fly';
  },
  launchDrone(first) {
    if (!first && this.randomStart && World.spots && World.spots.length > 1) {
      let L2 = World.launch;
      for (let i = 0; i < 10 && L2 === World.launch; i++) L2 = World.spots[Math.floor(Math.random() * World.spots.length)];
      World.launch = L2; War.losT = 0;
    }
    const d = this.drone, L = World.launch, s = this.specs;
    d.pos = [L.x, L.y + 8, L.z]; d.yaw = L.yaw; d.nose = 0; d.bank = 0;
    d.vel = s.type === 'wing' ? V.mul([-Math.sin(d.yaw), 0, -Math.cos(d.yaw)], s.minSpeed + 4) : [0, 0, 0];
    d.q = Q.ypr(d.yaw, 0, 0); d.bq = d.q; d.bat = 100; d.spin = 0; d.dead = false; d.hp = 100; d.downed = false;
    this.bombs = s.bombs || 0; this.sig = 1; this.noSig = 0; this.thr = s.type === 'wing' ? 0.6 : 0; this.lagIn = { yaw: 0, nose: 0 }; this.armT = 1;
    this.phase = 'fly'; this.camPos = null;
    if (!first) { this.banner = 'Борт № ' + (this.lost + 1) + (this.randomStart ? ' · ' + L.name : ''); this.bannerT = 2.6; }
    else if (this.randomStart) { this.banner = 'Старт: ' + L.name + ' · каждый борт взлетает с новой позиции'; this.bannerT = 4; }
  },
  tickMenu(dt) {
    this.time += dt;
    this.ageWorld(dt);
    War.update(dt);
    World.stepBodies(dt);
    this.stepFx(dt);
  },
  stepFx(dt) {
    for (const p of this.parts) {
      p.life -= dt;
      if (p.smoke) { p.vel = V.mul(p.vel, Math.max(0, 1 - 1.4 * dt)); p.vel[1] += 1.2 * dt; }
      else p.vel[1] -= (p.g != null ? p.g : 5) * dt;
      p.pos = V.add(p.pos, V.mul(p.vel, dt));
    }
    this.parts = this.parts.filter(p => p.life > 0);
    if (this.parts.length > 700) this.parts = this.parts.slice(-700);
    for (const f of this.floaters) f.life -= dt;
    this.floaters = this.floaters.filter(f => f.life > 0);
    for (const t of this.tracers) t.life -= dt;
    this.tracers = this.tracers.filter(t => t.life > 0);
    this.shake = Math.max(0, this.shake - dt * 1.4);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.hitMark = Math.max(0, this.hitMark - dt);
    this.hitT = Math.max(0, (this.hitT || 0) - dt);
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.smokeT = (this.smokeT || 0) - dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.12;
      for (const o of World.objs) {
        if (o.burn > 0) {
          o.burn -= 0.12;
          if (!this.near(o.c, 350)) continue;
          const alive = o.pieces.filter(p => !p.dead);
          const src = alive.length ? alive[Math.floor(Math.random() * alive.length)].p : [o.c[0] + rnd(-2, 2), o.lo[1] + 0.5, o.c[2] + rnd(-2, 2)];
          this.fireAt(src, o.fuel ? 1.6 : 1);
        }
      }
      for (const s of World.smokers) if (!s.pc.dead && this.near(s.p, 300) && Math.random() < (s.big ? 0.9 : World.map.season === 'winter' ? 0.5 : 0.15)) this.puff(s.p, [0.62, 0.62, 0.64], 1, { smoke: true, life: s.big ? 5 : 3, speed: 0.4, lift: 0.5, sz: s.big ? 90 : 36 });
    }
  },
  fireAt(p, k) {
    this.puff([p[0] + rnd(-1, 1), p[1] + 0.3, p[2] + rnd(-1, 1)], [1, 0.55, 0.15], Math.round(2 * k), { speed: 0.8, life: 0.6, lift: 0.8, g: -3 });
    if (Math.random() < 0.6) this.puff([p[0], p[1] + 1, p[2]], [0.16, 0.15, 0.14], 1, { smoke: true, life: 4, speed: 0.6, lift: 0.8, sz: 70 * k });
  },
  ageWorld(dt) {
    this.worldAge = (this.worldAge || 0) + dt;
    if (this.worldAge >= this.RESTORE) this.restore();
  },
  tick(dt, input) {
    this.time += dt;
    this.clock += dt;
    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);
    this.ageWorld(dt);
    World.stepBodies(dt);
    this.stepFx(dt);
    War.update(dt);
    if (this.mode === 'drone') this.stepMyBombs(dt);
    if (this.phase === 'boom') { this.boomT -= dt; if (this.boomT <= 0) this.afterBoom(); return; }
    if (this.phase !== 'fly') return;
    this.sortieT += dt;
    if (this.mode === 'drone') this.tickDrone(dt, input); else this.tickSoldier(dt, input);
  },
  /* ================= оператор ================= */
  tickDrone(dt, input) {
    const d = this.drone, s = this.specs;
    this.armT = Math.max(0, this.armT - dt);
    this.sig = War.signal(d.pos, s.resist, s.fiber);
    if (s.tether) { const L = World.launch, dist = Math.hypot(d.pos[0] - L.x, d.pos[2] - L.z); this.tetherLeft = s.tether - dist; if (dist > s.tether) { this.banner = 'Оптоволокно оборвалось'; this.bannerT = 2; this.sig = 0; this.noSig = 9; } }
    if (this.sig < 0.12) this.noSig += dt; else this.noSig = Math.max(0, this.noSig - dt * 2);
    const linked = this.noSig < 1.6 && !d.downed;
    if (!linked && !this.linkLost) { this.linkLost = true; if (!d.downed) { this.banner = 'Потеря связи'; this.bannerT = 2; Snd.wrong(); } }
    if (input.thermal) { this.camMode = this.camMode === 2 ? 0 : 2; this.thermal = this.camMode === 2; this.banner = this.thermal ? 'Чёрно-белый режим: светятся только цели' : 'Обычная камера'; this.bannerT = 1.2; Snd.click && Snd.click(); }
    let yawIn = input.yaw, pitch = input.pitch, climb = input.climb;
    let lookX = input.lookX, lookY = input.lookY;
    if (input.invert) { pitch = -pitch; lookY = -lookY; }
    if (input.throttleD) this.thr = clamp(this.thr + input.throttleD, s.type === 'wing' ? 0.35 : 0, 1);
    if (input.throttleSet != null) this.thr = input.throttleSet;
    const lag = 1 - Math.exp(-(4 + this.sig * 26) * dt);
    if (linked) {
      const n = (1 - this.sig);
      const drift = n > 0.35 ? (n - 0.35) * 1.4 : 0;
      this.lagIn.yaw = lerp(this.lagIn.yaw, -yawIn * s.turn * dt - lookX + Math.sin(this.time * 2.3) * drift * dt, lag);
      this.lagIn.nose = lerp(this.lagIn.nose, pitch * 1.3 * dt - lookY + Math.sin(this.time * 3.1 + 1) * drift * dt * 0.7, lag);
      d.yaw += this.lagIn.yaw;
      d.nose = clamp(d.nose + this.lagIn.nose, -1.45, 1.35);
      if (input.fire && this.armT <= 0) this.trigger();
    }
    const f = [-Math.sin(d.yaw) * Math.cos(d.nose), Math.sin(d.nose), -Math.cos(d.yaw) * Math.cos(d.nose)];
    const dead = d.bat <= 0 || !linked;
    if (s.type === 'wing') {
      const spd = V.len(d.vel);
      const want = dead ? spd : lerp(s.minSpeed, s.vmax, this.thr);
      let v = lerp(spd, want, 1 - Math.exp(-s.accel * 0.5 * dt));
      v += -f[1] * 9.8 * dt * 0.6;
      d.vel = V.mul(f, Math.max(dead ? 0 : s.minSpeed * 0.8, v));
      if (dead) d.vel[1] -= 9.8 * dt * 2;
    } else if (dead) {
      d.vel[1] -= 9.8 * dt; d.vel[0] *= 1 - 0.3 * dt; d.vel[2] *= 1 - 0.3 * dt;
    } else {
      const want = V.mul(f, this.thr * s.vmax);
      want[1] += climb * s.climb;
      const k = 1 - Math.exp(-s.accel * dt);
      d.vel = V.lerp(d.vel, want, k);
      if (this.thr < 0.02 && Math.abs(climb) < 0.05) d.vel[1] -= 0.4 * dt;
    }
    const prev = d.pos.slice();
    d.pos = V.add(d.pos, V.mul(d.vel, dt));
    const spd = V.len(d.vel);
    const yr = this.lagIn.yaw / Math.max(dt, 1e-3);
    d.bank = lerp(d.bank, clamp(yr * 0.3, -0.8, 0.8), 1 - Math.exp(-6 * dt));
    d.q = Q.ypr(d.yaw, d.nose, d.bank * (s.type === 'wing' ? 1.2 : 0.4));
    d.bq = s.type === 'wing' ? d.q : Q.ypr(d.yaw, -clamp(spd / s.vmax, 0, 1) * 0.35 + (s.type === 'fpv' ? 0 : 0), d.bank);
    d.spin += dt * (40 + this.thr * 90);
    d.bat = Math.max(0, d.bat - (0.3 + this.thr * 0.7 + Math.abs(climb) * 0.25) * (100 / s.endure) * dt);
    if (s.type === 'bomber') {
      const L = World.launch;
      if (Math.hypot(d.pos[0] - L.x, d.pos[2] - L.z) < 16 && d.pos[1] - World.ground(d.pos[0], d.pos[2]) < 10 && (this.bombs < s.bombs || d.bat < 95)) {
        if (this.bombs < s.bombs) { this.bombs = s.bombs; this.banner = 'Бомбы подвешены'; this.bannerT = 1.6; Snd.pickup(); }
        d.bat = Math.min(100, d.bat + 30 * dt);
      }
    }
    this.collideDrone(prev, spd);
    this.warnT = (this.warnT || 0) - dt;
    if (this.warnT <= 0) { this.warnT = 0.1; this.warn = this.predict(); }
    const tgt = War.nearestTarget(d.pos);
    this.target = tgt;
    if (!this.missionDone && War.targets().length === 0) { this.missionDone = true; this.score += 1500; this.banner = 'Задача выполнена! +1500'; this.bannerT = 3.5; Snd.beep(true); }
  },
  trigger() {
    const s = this.specs, d = this.drone;
    if (s.type === 'bomber') {
      if (this.bombs <= 0) { this.banner = 'Бомбы кончились — летите к оператору'; this.bannerT = 1.6; return; }
      this.bombs--; this.armT = 0.35;
      this.myBombs = this.myBombs || [];
      this.myBombs.push({ p: [d.pos[0], d.pos[1] - 0.5, d.pos[2]], vel: V.add(d.vel, [0, -0.5, 0]) });
      Snd.burst(600, 0.2, 'sine', 0.05, 250);
    } else { this.banner = 'БЧ контактная — взрыв только от удара'; this.bannerT = 1.2; }
  },
  droneHit(dmg, from) {
    const d = this.drone;
    if (this.mode !== 'drone' || this.phase !== 'fly' || d.downed) return;
    d.hp -= dmg; this.hurtFlash = Math.min(1, this.hurtFlash + 0.35); this.hitT = 1.2;
    this.dirTo = Math.atan2(from[0] - d.pos[0], -(from[2] - d.pos[2]));
    Snd.bump(0.4);
    d.vel = V.add(d.vel, [rnd(-1.5, 1.5), rnd(-1, 0.5), rnd(-1.5, 1.5)]);
    if (d.hp <= 0) { d.hp = 0; d.downed = true; this.banner = 'Дрон сбит'; this.bannerT = 2; Snd.wrong(); this.floaters.push({ pos: d.pos.slice(), text: 'Сбит', life: 1.4, bad: true }); }
  },
  farShot(p) {
    const d = V.dist(p, Render.cam);
    if (d > 320) return;
    Snd.far(clamp(1 - d / 320, 0.05, 1));
  },
  stepMyBombs(dt) {
    if (!this.myBombs) return;
    const s = this.specs;
    for (const b of this.myBombs) {
      b.vel[1] -= 9.8 * dt; b.p = V.add(b.p, V.mul(b.vel, dt));
      let hit = b.p[1] < World.ground(b.p[0], b.p[2]) + 0.1 || World.hits(b.p, 0.2).length > 0;
      if (!hit) for (const e of War.ents) if (e.alive && distAabb(b.p, e.box) < 0.3) hit = true;
      if (hit) { b.done = true; const f0 = this.feedId; this.hitReport(War.explode(b.p, s.power, s.R, s.warhead, 'drone'), b.p, f0); }
    }
    this.myBombs = this.myBombs.filter(b => !b.done);
  },
  predictBomb() {
    const d = this.drone;
    let p = [d.pos[0], d.pos[1] - 0.5, d.pos[2]], v = d.vel.slice();
    for (let i = 0; i < 200; i++) { v[1] -= 9.8 * 0.05; p = V.add(p, V.mul(v, 0.05)); if (p[1] < World.ground(p[0], p[2])) break; }
    p[1] = World.ground(p[0], p[2]);
    return p;
  },
  collideDrone(prev, spd) {
    const d = this.drone, s = this.specs, r = s.rad;
    const g = World.sample(d.pos[0], d.pos[2]);
    if (World.WATER > WATER_NONE && g < World.WATER && d.pos[1] < World.WATER + 0.2) { this.splash(); return; }
    let hit = d.pos[1] - r < g;
    if (!hit) {
      const hs = [];
      World.query(d.pos, r, o => { if (sphereObb(d.pos, r, o)) hs.push(o); });
      for (const o of hs) {
        const pc = o.piece;
        if (pc && pc.obj && pc.obj.kind === 'net' && !pc.dead && s.type !== 'bomber') {
          for (const q of pc.obj.pieces) if (!q.dead && q.role === 'roof') World.detach(q, d.pos, V.mul(d.vel, 0.3));
          d.vel = V.mul(d.vel, 0.6);
          this.puff(d.pos, [0.35, 0.36, 0.25], 6, { speed: 2, life: 0.6 });
          World.flushDirty && World.flushDirty();
        } else if (!(pc && pc.dead)) hit = true;
      }
    }
    let hitEnt = false;
    if (!hit) for (const e of War.ents) if (e.alive && Math.abs(e.pos[0] - d.pos[0]) < 8 && Math.abs(e.pos[2] - d.pos[2]) < 8 && distAabb(d.pos, e.box) < r + 0.2) { hit = true; hitEnt = true; }
    if (!hit) for (const t of War.troops) if (t.alive && V.dist(t.pos, d.pos) < 1.2) { hit = true; hitEnt = true; }
    if (!hit) for (const f of War.foes) if (!f.dead && V.dist(f.p, d.pos) < r + f.t.r + 0.35) { hit = true; hitEnt = true; }
    if (hit) {
      if (s.type === 'bomber' && !hitEnt && spd < 4.5 && !d.downed) {
        const n = d.pos[1] - r < g ? World.normal(d.pos[0], d.pos[2]) : V.norm(V.sub(prev, d.pos));
        d.pos = prev; const vn = V.dot(d.vel, n); if (vn < 0) d.vel = V.sub(d.vel, V.mul(n, vn * 1.3));
        if (d.pos[1] - r < g) d.pos[1] = g + r;
        return;
      }
      d.pos = V.lerp(prev, d.pos, 0.6);
      this.detonate(s.type === 'bomber' ? 'crash' : 'impact');
    }
    const E = World.HALF - 5;
    if (Math.abs(d.pos[0]) > E || Math.abs(d.pos[2]) > E) { d.pos[0] = clamp(d.pos[0], -E, E); d.pos[2] = clamp(d.pos[2], -E, E); d.vel = V.mul(d.vel, -0.3); this.banner = 'Край карты'; this.bannerT = 1; }
    if (d.pos[1] > 350) { d.pos[1] = 350; d.vel[1] = Math.min(0, d.vel[1]); }
  },
  predict() {
    const d = this.drone, r = this.specs.rad + 0.1;
    if (V.len(d.vel) < 7) return 0;
    for (const t of [0.3, 0.6, 1]) { const p = V.add(d.pos, V.mul(d.vel, t)); if (p[1] - r < World.ground(p[0], p[2]) || World.hits(p, r).length) return t; }
    return 0;
  },
  splash() {
    const d = this.drone;
    this.puff([d.pos[0], World.WATER, d.pos[2]], [0.85, 0.92, 1], 30, { speed: 3, life: 0.9, lift: 1.6 });
    Snd.splash();
    this.floaters.push({ pos: d.pos.slice(), text: 'Утонул', life: 1.4, bad: true });
    this.endBort(d.pos.slice());
  },
  detonate(why) {
    const d = this.drone, s = this.specs;
    if (this.phase !== 'fly') return;
    const p = d.pos.slice();
    const f0 = this.feedId;
    let out;
    if (s.type === 'bomber') { out = War.explode(p, s.power * 0.6 * Math.max(1, this.bombs * 0.5), s.R * 0.8, s.warhead, 'drone'); this.floaters.push({ pos: p, text: 'Бомбер разбит', life: 1.4, bad: true }); }
    else out = War.explode(p, s.power, s.R, s.warhead, 'drone');
    this.hitReport(out, p, f0);
    this.endBort(p);
  },
  /* если ничего не уничтожено — сказать, во что попали */
  hitReport(out, p, f0) {
    if (this.feedId !== f0) return;
    const e = out && out.dmg && out.dmg[0];
    if (e) { this.reward(3, [e.pos[0], e.pos[1] + 2, e.pos[2]], 'Попадание: ' + e.t.name + ' — ' + Math.max(1, Math.round(e.hp / e.t.hp * 100)) + '%', 'hit'); return; }
    let o = null;
    if (out && out.touched) for (const x of out.touched) if (x && x.name && x.kind !== 'fence' && x.kind !== 'lamp') { o = x; break; }
    if (o) { this.reward(o.mil || o.target ? 3 : 2, o.c, 'Попадание: ' + o.name, 'hit'); return; }
    this.floaters.push({ pos: p, text: 'Мимо', life: 1.2, bad: true }); this.combo = 0; this.feedNote('Мимо', 'miss');
  },
  endBort(p) {
    this.lost++;
    this.wreck = p; this.phase = 'boom'; this.boomT = 1.6; this.linkLost = false;
    this.drone.vel = [0, 0, 0];
  },
  afterBoom() {
    this.launchDrone(false);
  },
  /* Награда сразу в монетах: всплывает над целью и попадает в ленту справа */
  reward(base, pos, text, cls, combo) {
    const n = this.nightK();
    const c = Math.round(base * (1 + 0.3 * n) * (combo ? this.mult() : 1) * (base > 0 && this.boostT > 0 ? 2 : 1));
    this.score = Math.max(0, this.score + c);
    if (n > 0.5 && c > 0) this.nightCoins += c;
    const stack = this.floaters.filter(f => f.life > 0.9 && V.dist(f.pos, pos) < 5).length;
    this.floaters.push({ pos: [pos[0], pos[1] + stack * 1.9, pos[2]], text: (c >= 0 ? '+' : '') + c + ' ◆  ' + text, life: 1.9, big: c >= 25, bad: c < 0 });
    this.feed.unshift({ text, coins: c, cls, id: ++this.feedId, t: performance.now() });
    if (this.feed.length > 6) this.feed.length = 6;
    if (c > 0) Snd.coin && Snd.coin();
  },
  feedNote(text, cls) { this.feed.unshift({ text, coins: 0, cls, id: ++this.feedId, t: performance.now() }); if (this.feed.length > 6) this.feed.length = 6; },
  addScore(pts, pos, text) { this.reward(pts, pos, text, 'obj'); },
  mult() { return Math.min(2, 1 + 0.2 * Math.max(0, this.combo - 1)); },
  onKill(e, src) {
    if (this.mode !== 'drone' || src !== 'drone' && src !== 'chain') return;
    if (e.t.decoy) { this.combo = 0; this.reward(VEH_COINS.decoy, e.pos, 'Ложная цель: надувной танк', 'miss'); Snd.wrong(); return; }
    this.kills++; this.kk[e.kind] = (this.kk[e.kind] || 0) + 1;
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 12; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.hitMark = 0.5;
    this.reward(VEH_COINS[e.kind] || 15, [e.pos[0], e.pos[1] + 2, e.pos[2]], e.t.name + ' уничтожен' + ruEnd(e.t.name), 'veh', true);
    if (this.combo > 1) Snd.combo(this.combo);
  },
  onTroop(s, src) {
    if (this.mode !== 'drone' || src !== 'drone' && src !== 'chain') return;
    this.troopKills++;
    this.reward(5, s.pos, 'Пехотинец', 'troop');
  },
  onObj(o) {
    if (this.mode !== 'drone' || this.phase === 'menu' || !this.lastBlastOurs()) return;
    if (o.kind === 'fence' || o.kind === 'lamp' || o.kind === 'net') return;
    if (o.target) { this.kills++; this.objKills++; this.hitMark = 0.5; this.reward(Math.round(o.target.score / 20), o.c, o.name + ' разрушен' + ruEnd(o.name), 'obj', true); }
    else if (o.kind === 'house') { this.objKills++; this.reward(o.mil ? 10 : 6, o.c, o.name + ' разрушен' + ruEnd(o.name), 'house'); }
    else this.reward(o.mil ? 6 : 3, o.c, o.name + ' разрушен' + ruEnd(o.name), 'obj');
  },
  /* ================= стрелок ================= */
  tickSoldier(dt, input) {
    const P = this.player, g = this.gun;
    P.yaw -= input.lookX; P.pitch = clamp(P.pitch - (input.invert ? -input.lookY : input.lookY), -1.45, 1.45);
    P.yaw -= input.yaw * 2 * dt; P.pitch = clamp(P.pitch + input.pitch * 1.6 * dt, -1.45, 1.45);
    P.crouch = !!input.crouch;
    P.aim = lerp(P.aim, input.aim ? 1 : 0, 1 - Math.exp(-14 * dt));
    const sprint = input.sprint && !P.crouch && input.mz > 0 && P.aim < 0.2;
    const sp = (P.crouch ? 2.1 : sprint ? 6.6 : 4.3) * (g.slow || 1) * (1 - P.aim * 0.4);
    const fw = [-Math.sin(P.yaw), 0, -Math.cos(P.yaw)], rt = [Math.cos(P.yaw), 0, -Math.sin(P.yaw)];
    let mv = V.add(V.mul(fw, input.mz), V.mul(rt, input.mx));
    const ml = V.len(mv); if (ml > 1) mv = V.mul(mv, 1 / ml);
    const k = 1 - Math.exp(-(P.ground ? 12 : 2) * dt);
    P.vel[0] = lerp(P.vel[0], mv[0] * sp, k); P.vel[2] = lerp(P.vel[2], mv[2] * sp, k);
    if (input.jump && P.ground) { P.vel[1] = 4.6; P.ground = false; }
    P.vel[1] -= 9.8 * dt;
    P.pos = V.add(P.pos, V.mul(P.vel, dt));
    const gnd = World.ground(P.pos[0], P.pos[2]);
    if (P.pos[1] <= gnd) { P.pos[1] = gnd; P.vel[1] = 0; P.ground = true; } else if (P.pos[1] - gnd > 0.3) P.ground = false;
    for (const h of [0.45, 1.2]) {
      const c = [P.pos[0], P.pos[1] + h, P.pos[2]];
      for (const hit of World.hits(c, 0.36)) { const n = [hit.n[0], 0, hit.n[2]]; const nl = Math.hypot(n[0], n[2]); if (nl < 0.3) continue; P.pos[0] += n[0] / nl * hit.pen; P.pos[2] += n[2] / nl * hit.pen; }
      for (const e of War.ents) {
        if (Math.abs(e.pos[0] - c[0]) > 8 || Math.abs(e.pos[2] - c[2]) > 8) continue;
        const b = e.box; if (c[1] > b.max[1]) continue;
        const cx = clamp(c[0], b.min[0], b.max[0]), cz = clamp(c[2], b.min[2], b.max[2]);
        const dx = c[0] - cx, dz = c[2] - cz, dd = Math.hypot(dx, dz);
        if (dd < 0.36 && dd > 1e-4) { P.pos[0] += dx / dd * (0.36 - dd); P.pos[2] += dz / dd * (0.36 - dd); }
      }
    }
    P.pos[0] = clamp(P.pos[0], -World.HALF + 8, World.HALF - 8); P.pos[2] = clamp(P.pos[2], -World.HALF + 8, World.HALF - 8);
    const hs = Math.hypot(P.vel[0], P.vel[2]);
    P.bob += hs * dt * 1.9;
    P.kick = Math.max(0, P.kick - dt * 6);
    P.hurtT += dt;
    if (P.hurtT > 6 && P.hp < 100) P.hp = Math.min(100, P.hp + 7 * dt);
    if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) { P.mag = g.mag; Snd.click(); } }
    P.fireT -= dt;
    if (input.reload && P.reloadT <= 0 && P.mag < g.mag) { P.reloadT = g.reload; Snd.reload(); }
    const want = g.auto ? input.fireHeld : input.fire;
    if (want && P.reloadT <= 0 && P.fireT <= 0) {
      if (P.mag <= 0) { P.reloadT = g.reload; Snd.reload(); }
      else { this.shoot(hs); P.fireT = 1 / g.rate; P.mag--; if (P.mag === 0) { P.reloadT = g.reload; Snd.reload(); } }
    }
    P.jamOn = this.hasJammer && input.jam && P.jam > 2;
    if (P.jamOn) P.jam = Math.max(0, P.jam - 18 * dt); else P.jam = Math.min(100, P.jam + 7 * dt);
    this.threatDir = [];
    for (const f of War.foes) if (!f.dead && f.state !== 'fall') { const d = V.dist(f.p, P.pos); if (d < 160) this.threatDir.push({ a: Math.atan2(f.p[0] - P.pos[0], -(f.p[2] - P.pos[2])), d, kind: f.kind }); }
  },
  eye() {
    const P = this.player;
    return [P.pos[0], P.pos[1] + (P.crouch ? 1.05 : 1.62), P.pos[2]];
  },
  jamming(p) {
    const P = this.player;
    if (this.mode !== 'soldier' || !P.jamOn) return 0;
    const e = this.eye(), to = V.sub(p, e), d = V.len(to);
    if (d > 75) return 0;
    const f = [-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)];
    const c = V.dot(V.mul(to, 1 / d), f);
    return c > 0.82 ? (1 - d / 90) * 1.4 : 0;
  },
  shoot(moveSpd) {
    const P = this.player, g = this.gun;
    const cam = this.camera();
    const f = Q.rot(cam.q, [0, 0, -1]), r = Q.rot(cam.q, [1, 0, 0]), u = Q.rot(cam.q, [0, 1, 0]);
    const spread = g.spread * (1 + moveSpd * 0.25 + (P.ground ? 0 : 2)) * (P.crouch ? 0.7 : 1) * (1 - P.aim * (this.hasScope ? 0.65 : 0.45));
    const muzzle = V.add(cam.pos, V.add(V.mul(f, 0.8), V.add(V.mul(r, 0.16 * (1 - P.aim)), V.mul(u, -0.12))));
    let hitAny = false;
    for (let i = 0; i < g.pellets; i++) {
      const gx = (Math.random() + Math.random() - 1) * spread, gy = (Math.random() + Math.random() - 1) * spread;
      const dir = V.norm(V.add(f, V.add(V.mul(r, gx), V.mul(u, gy))));
      const ray = World.raycast(cam.pos, dir, g.range);
      let best = ray.t, foe = null;
      for (const fo of War.foes) {
        if (fo.dead || fo.state === 'fall') continue;
        const oc = V.sub(fo.p, cam.pos), tc = V.dot(oc, dir);
        if (tc < 0 || tc > best) continue;
        const d2 = V.dot(oc, oc) - tc * tc, rr = fo.t.r * 1.15;
        if (d2 < rr * rr) { best = tc; foe = fo; }
      }
      const end = V.add(cam.pos, V.mul(dir, best));
      if (i === 0 || i % 3 === 0) this.tracers.push({ a: muzzle, b: end, life: 0.09 });
      if (foe) {
        foe.hp -= g.dmg; hitAny = true;
        this.puff(end, [1, 0.8, 0.4], 3, { speed: 3, life: 0.3 });
        if (foe.hp <= 0) War.killFoe(foe, 'shot');
      } else if (best < g.range) this.puff(end, ray.hit && ray.hit.ground ? World.season.dirt : [0.7, 0.68, 0.64], 2, { speed: 1.5, life: 0.5, lift: 0.6 });
    }
    if (hitAny) { this.hitMark = 0.25; Snd.hit(); }
    P.kick = Math.min(1, P.kick + 0.5);
    P.pitch += g.kick * (1 - P.aim * 0.4); P.yaw += (Math.random() - 0.5) * g.kick * 0.5;
    this.flash = 0.05;
    Snd.shot(g.id);
  },
  playerBlast(p, dmg, R) {
    if (this.mode !== 'soldier' || this.phase !== 'fly') return;
    const P = this.player, c = [P.pos[0], P.pos[1] + 1, P.pos[2]];
    const d = V.dist(p, c);
    const near = Math.max(0, 1 - d / (R * 2.5));
    this.shake = Math.min(1, this.shake + near * 0.8);
    if (d > R) return;
    let k = Math.pow(1 - d / R, 1.1);
    if (!World.segClear(p, c)) k *= 0.3;
    if (P.crouch) k *= 0.8;
    const hurt = dmg * k * (this.vest ? 0.65 : 1);
    P.hp -= hurt; P.hurtT = 0;
    this.hurtFlash = Math.min(1, this.hurtFlash + hurt / 50);
    this.dirTo = Math.atan2(p[0] - P.pos[0], -(p[2] - P.pos[2]));
    if (hurt > 15) Snd.ring();
    if (P.hp <= 0) { P.hp = 0; this.phase = 'done'; this.over = true; this.reason = 'dead'; Snd.crash(); }
  },
  onFoe(f, how) {
    if (how !== 'shot' && how !== 'intercept') return;
    if (how === 'intercept') { this.intercepts++; this.hitMark = 0.5; this.reward(Math.round(FOE_COINS[f.kind] * 1.5), f.p, 'Перехват: ' + f.t.name, 'drone'); return; }
    this.kills++;
    this.foeKinds[f.kind] = (this.foeKinds[f.kind] || 0) + 1;
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 6; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.reward(FOE_COINS[f.kind] || 45, f.p, f.t.name + ' сбит' + ruEnd(f.t.name), 'drone', true);
  },
  lastBlastOurs() { return War.src === 'drone' || War.src === 'chain'; },
  finish() { if (this.phase === 'fly' || this.phase === 'boom') { this.phase = 'done'; this.over = true; this.reason = 'bank'; } },
  payout() { return Math.max(0, Math.round(this.score)); },
  /* ================= эффекты ================= */
  boomFx(p, R, power) {
    const near = V.dist(p, Render.cam);
    Snd.boom(clamp(1 - near / 260, 0.12, 1) * clamp(power / 120, 0.5, 1.4));
    this.shake = Math.min(1, this.shake + clamp(0.7 - near / 220, 0.03, 0.6) * clamp(power / 120, 0.5, 1.3));
    const s = clamp(R / 6, 0.6, 2.6);
    this.puff(p, [1, 0.74, 0.3], Math.round(16 * s), { speed: 6 * s, life: 0.5 });
    this.puff([p[0], p[1] + 0.6, p[2]], [1, 0.42, 0.12], Math.round(12 * s), { speed: 4 * s, life: 0.7 });
    this.puff([p[0], p[1] + 0.6, p[2]], [0.3, 0.28, 0.26], Math.round(12 * s), { smoke: true, life: 4, speed: 2.4 * s, lift: 0.7, sz: 60 * Math.sqrt(s) });
    this.puff(p, World.season.dirt, Math.round(14 * s), { speed: 7 * s, life: 1.1, lift: 1.5, g: 12 });
    this.flash = Math.max(this.flash || 0, clamp(0.25 - near / 500, 0, 0.2));
  },
  puff(p, col, n, opt) {
    const o = opt || {};
    const sp = o.speed || 3;
    for (let i = 0; i < n; i++) this.parts.push({
      pos: p.slice(), vel: [rnd(-sp, sp), rnd(1, 5) * (o.lift || 1), rnd(-sp, sp)],
      life: rnd(0.4, 1.1) * (o.life || 1), col, smoke: !!o.smoke, sz: o.sz || 0, g: o.g,
    });
  },
  /* ================= камера и отрисовка ================= */
  camera() {
    const sh = this.shake * 0.12;
    const jx = Math.sin(this.time * 41) * sh, jy = Math.cos(this.time * 33) * sh;
    if (this.phase === 'menu') {
      const a = this.time * 0.04 + 0.6;
      const c = { x: 0, z: 0 };
      const pos = [c.x + Math.cos(a) * 230, World.ground(c.x, c.z) + 75 + Math.sin(this.time * 0.13) * 8, c.z + Math.sin(a) * 230];
      const look = [c.x, World.ground(c.x, c.z) + 6, c.z];
      return { pos, q: Q.look(V.sub(look, pos), [0, 1, 0]) };
    }
    if (this.mode === 'soldier') {
      const P = this.player;
      const e = this.eye();
      const bob = P.ground ? Math.sin(P.bob * 2) * 0.035 * (1 - P.aim) : 0;
      const pos = [e[0] + jx, e[1] + bob + jy, e[2]];
      return { pos, q: Q.ypr(P.yaw, P.pitch + P.kick * 0.015, Math.sin(P.bob) * 0.006) };
    }
    if (this.phase === 'boom' || this.phase === 'done') {
      const w = this.wreck || this.drone.pos, a = this.time * 0.3;
      const pos = [w[0] + Math.cos(a) * 16, w[1] + 9, w[2] + Math.sin(a) * 16];
      pos[1] = Math.max(pos[1], World.ground(pos[0], pos[2]) + 2);
      return { pos, q: Q.look(V.sub(w, pos), [0, 1, 0]) };
    }
    const d = this.drone;
    if (this.view > 0) {
      const back = this.view === 2 ? 13 : 5.5 * this.specs.k, up = this.view === 2 ? 4 : 1.8 * this.specs.k;
      const want = [d.pos[0] + Math.sin(d.yaw) * back, d.pos[1] + up, d.pos[2] + Math.cos(d.yaw) * back];
      want[1] = Math.max(want[1], World.ground(want[0], want[2]) + 0.8);
      if (!this.camPos || V.dist(this.camPos, want) > 40) this.camPos = want.slice();
      this.camPos = V.lerp(this.camPos, want, 1 - Math.exp(-7 * (this.dtCam || 0.016)));
      const f = Q.rot(d.q, [0, 0, -1]);
      return { pos: [this.camPos[0] + jx, this.camPos[1] + jy, this.camPos[2]], q: Q.look(V.sub(V.add(d.pos, V.mul(f, 4)), this.camPos), [0, 1, 0]) };
    }
    const pos = V.add(d.pos, Q.rot(d.q, [0, 0.05, -0.3]));
    return { pos: [pos[0] + jx, pos[1] + jy, pos[2]], q: d.q };
  },
  draw() {
    Render.drawChunks();
    const env = this.env();
    for (const pd of World.ponds) Render.box([pd.x, World.WATER - 0.5, pd.z], Q0, [180, 1, 150], World.seasonId === 'winter' ? [0.72, 0.8, 0.86] : [0.2, 0.34, 0.4]);
    const cam = Render.cam;
    for (const b of World.bodies) Render.box(b.p, b.q, b.sc, b.col);
    War.draw(cam, this.camMode === 2 && this.phase === 'fly' && this.mode === 'drone');
    World.blinkers.forEach((b, i) => { if ((!b.pc || !b.pc.dead) && Math.sin(this.time * 3 + i) > 0.2) Render.box(b, Q0, [0.6, 0.6, 0.6], HOT_RED); });
    if (this.mode === 'drone') {
      for (const b of this.myBombs || []) Render.box(b.p, Q.look(b.vel[0] || b.vel[2] ? b.vel : [0, -1, 0.01], [1, 0, 0]), [0.2, 0.2, 0.55], [0.22, 0.24, 0.2]);
      const L = World.launch;
      if (this.phase === 'fly' && (this.view > 0)) this.drawCraft({ pos: this.drone.pos, bq: this.drone.bq, spin: this.drone.spin, bombs: this.bombs }, this.specs);
      if (this.phase === 'fly' && this.specs.type === 'bomber' && this.bombs > 0) {
        const ip = this.predictBomb();
        Render.flush(); Render.fadeBegin(0.55);
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + this.time; Render.box([ip[0] + Math.cos(a) * this.specs.R * 0.6, ip[1] + 0.2, ip[2] + Math.sin(a) * this.specs.R * 0.6], QY(-a), [0.3, 0.1, 1.2], HOT_RED); }
        Render.fadeEnd();
      }
      void L;
    }
    for (const t of this.tracers) {
      const pts = []; const k = Math.min(1, 0.4 + (0.11 - t.life) * 8);
      if (t.foe) { const a = V.lerp(t.a, t.b, Math.max(0, k - 0.35)), b = V.lerp(t.a, t.b, k); for (let i = 0; i <= 4; i++) pts.push(V.lerp(a, b, i / 4)); Render.points(pts, 4, [1, 0.7, 0.35], 'add'); }
      else { const s0 = Math.min(0.9, 5 / Math.max(1, V.dist(t.a, t.b))), a = Math.max(s0, k - 0.5); if (k > a) { for (let i = 0; i <= 8; i++) pts.push(V.lerp(t.a, t.b, a + (k - a) * i / 8)); Render.points(pts, 4, [1, 0.85, 0.5], 'add'); } }
    }
    Render.flush();
    const buckets = new Map();
    for (const p of this.parts) {
      const col = this.thermal && !p.smoke ? [1, 1, 1] : p.col;
      const k = col[0].toFixed(2) + ',' + col[1].toFixed(2) + ',' + col[2].toFixed(2) + ',' + (p.sz | 0) + ',' + (p.smoke ? 1 : 0);
      let list = buckets.get(k);
      if (!list) { list = []; buckets.set(k, list); }
      list.push(p.pos);
    }
    for (const [k, list] of buckets) {
      const a = k.split(',').map(Number), col = a.slice(0, 3);
      if (a[4]) { Render.points(list, a[3] || 40, col, 'alpha', 0.34); continue; }
      const hot = col[0] > 0.75 && col[1] < 0.9 && col[2] < 0.5;
      Render.points(list, a[3] || (hot ? 22 : 14), col, hot ? 'add' : 'alpha', hot ? 0.9 : 0.7);
    }
    if (this.mode === 'soldier' && this.phase === 'fly') this.drawGun();
    void env;
  },
  drawGun() {
    const P = this.player, g = this.gun, cam = this.camera();
    Render.clearDepth();
    const sw = Math.sin(P.bob) * 0.012 * (1 - P.aim), sw2 = Math.abs(Math.cos(P.bob)) * 0.01 * (1 - P.aim);
    const rl = P.reloadT > 0 ? Math.sin(clamp(P.reloadT / g.reload, 0, 1) * Math.PI) : 0;
    const base = [lerp(0.19, 0, P.aim) + sw, lerp(-0.2, -0.125, P.aim) - sw2 - rl * 0.12, lerp(-0.46, -0.6, P.aim) + P.kick * 0.05];
    if (g.scope && P.aim > 0.6) return;
    const gq = Q.mul(cam.q, Q.axis([1, 0, 0], -rl * 0.6 + P.kick * 0.06));
    const GS = 0.82, W = v => V.add(cam.pos, Q.rot(cam.q, V.add(base, Q.rot(Q.axis([1, 0, 0], -rl * 0.6 + P.kick * 0.06), V.mul(v, GS)))));
    const metal = [0.1, 0.1, 0.11], dark = [0.06, 0.06, 0.07], steel = [0.2, 0.2, 0.21], wood = [0.42, 0.26, 0.14], poly = [0.16, 0.17, 0.15];
    const glove = [0.13, 0.12, 0.1], sleeve = [0.27, 0.29, 0.21], sleeve2 = [0.21, 0.23, 0.16];
    const B = (v, sc, c, rx) => Render.box(W(v), rx ? Q.mul(gq, Q.axis([1, 0, 0], rx)) : gq, V.mul(sc, GS), c);
    // руки: правая на рукояти, левая на цевье, рукава уходят за кадр
    const hands = (gy, gz, fy, fz) => {
      B([0.005, gy - 0.02, gz], [0.06, 0.075, 0.08], glove, -0.25);
      B([0.04, gy - 0.07, gz + 0.13], [0.085, 0.09, 0.2], sleeve, -0.55);
      B([0.07, gy - 0.13, gz + 0.32], [0.1, 0.11, 0.24], sleeve2, -0.75);
      B([-0.01, fy - 0.03, fz], [0.075, 0.06, 0.1], glove);
      B([-0.07, fy - 0.07, fz + 0.12], [0.08, 0.085, 0.22], sleeve, -0.35);
      B([-0.15, fy - 0.13, fz + 0.3], [0.1, 0.1, 0.24], sleeve2, -0.5);
    };
    if (g.id === 'ak') {
      B([0, 0, 0], [0.05, 0.07, 0.36], metal);
      B([0, 0.042, 0.02], [0.046, 0.02, 0.3], steel);
      B([0, 0.03, -0.27], [0.03, 0.03, 0.18], steel);
      B([0, -0.008, -0.27], [0.058, 0.05, 0.2], wood);
      B([0, 0.012, -0.47], [0.022, 0.022, 0.32], dark);
      B([0, 0.012, -0.64], [0.034, 0.034, 0.06], metal);
      B([0, 0.045, -0.58], [0.01, 0.04, 0.012], dark);
      B([0, 0.045, -0.16], [0.012, 0.02, 0.02], metal);
      B([0, -0.08, -0.07], [0.034, 0.12, 0.06], [0.3, 0.17, 0.08], 0.25);
      B([0, -0.17, -0.11], [0.032, 0.09, 0.055], [0.3, 0.17, 0.08], 0.55);
      B([0, -0.06, 0.12], [0.035, 0.1, 0.045], wood, -0.3);
      B([0, -0.02, 0.32], [0.04, 0.06, 0.26], wood);
      hands(-0.07, 0.12, -0.02, -0.27);
    } else if (g.id === 'shotgun') {
      B([0, 0, -0.05], [0.055, 0.07, 0.32], metal);
      B([0, 0.01, -0.42], [0.03, 0.03, 0.46], dark);
      B([0, -0.025, -0.42], [0.026, 0.026, 0.4], metal);
      B([0, -0.03, -0.32 + rl * 0.05], [0.05, 0.045, 0.16], poly);
      B([0, -0.06, 0.1], [0.035, 0.1, 0.045], poly, -0.3);
      B([0, -0.03, 0.3], [0.045, 0.08, 0.32], poly);
      hands(-0.07, 0.1, -0.03, -0.32 + rl * 0.05);
    } else if (g.id === 'mg') {
      B([0, 0, 0], [0.075, 0.09, 0.42], metal);
      B([0, 0.05, -0.02], [0.07, 0.02, 0.28], steel);
      B([0, 0.012, -0.36], [0.06, 0.06, 0.2], [0.14, 0.15, 0.12]);
      B([0, 0.01, -0.62], [0.03, 0.03, 0.4], dark);
      B([0, 0.01, -0.83], [0.045, 0.045, 0.07], metal);
      B([0, 0.06, -0.78], [0.012, 0.05, 0.014], dark);
      B([0, -0.05, -0.74], [0.012, 0.1, 0.012], steel, 0.5);
      B([0.07, -0.09, -0.04], [0.11, 0.13, 0.15], [0.26, 0.3, 0.2]);
      B([0.05, -0.01, -0.06], [0.05, 0.015, 0.05], [0.55, 0.45, 0.2]);
      B([0, -0.08, 0.11], [0.035, 0.1, 0.045], poly, -0.3);
      B([0, -0.03, 0.34], [0.05, 0.08, 0.26], poly);
      hands(-0.08, 0.11, -0.02, -0.36);
    } else {
      B([0, 0, 0], [0.05, 0.07, 0.44], [0.3, 0.32, 0.26]);
      B([0, 0.01, -0.5], [0.024, 0.024, 0.4], dark);
      B([0, 0.01, -0.71], [0.034, 0.034, 0.05], metal);
      B([0, 0.075, -0.02], [0.045, 0.045, 0.26], metal);
      B([0, 0.075, -0.16], [0.055, 0.055, 0.03], dark);
      B([0, 0.075, 0.12], [0.05, 0.05, 0.03], dark);
      B([0, -0.07, -0.02], [0.035, 0.1, 0.05], metal);
      B([0, -0.06, 0.12], [0.035, 0.1, 0.045], [0.3, 0.32, 0.26], -0.3);
      B([0, -0.02, 0.34], [0.045, 0.08, 0.26], [0.3, 0.32, 0.26]);
      hands(-0.07, 0.12, -0.01, -0.25);
    }
    if (this.hasJammer && P.jamOn) B([-0.3, -0.05, -0.1], [0.1, 0.1, 0.3], [0.3, 0.34, 0.28]);
    if (this.flash > 0) { Render.box(W([0, 0.01, g.id === 'shotgun' ? -0.68 : g.id === 'mg' ? -0.78 : -0.66]), Q.mul(gq, QY(Math.random() * 3)), [0.12, 0.12, 0.12], [5, 4.7, 4.2]); this.flash -= 0.016; }
    Render.flush();
  },
  /* Детальная модель дрона: рама, моторы, размытые винты, камера, антенны, БЧ или бомбы. Чужие рисуются ею же. */
  drawCraft(st, c) {
    const q = st.bq, p = st.pos, k = c.k || 1;
    const P = v => V.add(p, Q.rot(q, [v[0] * k, v[1] * k, v[2] * k]));
    const S = v => [v[0] * k, v[1] * k, v[2] * k];
    const col = c.col, dark = [0.09, 0.09, 0.1], metal = [0.36, 0.37, 0.38], spin = st.spin || 0;
    const led = st.led || (Math.sin(this.time * 8 + (st.seed || 0)) > 0 ? HOT_RED : HOT_GREEN);
    if (c.type === 'wing') {
      Render.box(P([0, 0, 0]), q, S([0.34, 0.2, 1.5]), col);
      Render.box(P([0, -0.02, -0.68]), q, S([0.26, 0.16, 0.24]), [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8]);
      Render.box(P([0, 0.02, 0.12]), q, S([2.6, 0.05, 0.46]), col);
      for (const sd of [-1, 1]) Render.box(P([sd * 1.28, 0.1, 0.22]), q, S([0.04, 0.22, 0.3]), col);
      Render.box(P([0, 0.16, 0.6]), q, S([0.04, 0.3, 0.28]), col);
      Render.box(P([0, 0, 0.78]), Q.mul(q, Q.axis([0, 0, 1], spin)), S([0.56, 0.04, 0.06]), dark);
      Render.box(P([0, -0.06, -0.8]), q, S([0.1, 0.1, 0.04]), [0.05, 0.05, 0.06]);
      Render.box(P([0, 0.12, 0]), q, S([0.06, 0.06, 0.06]), led);
      return;
    }
    const bomber = c.type === 'bomber', n = bomber ? (c.id === 'tyazh' || c.heavy ? 8 : 6) : 4, L = bomber ? 0.46 : 0.4;
    // рама и электроника
    Render.box(P([0, 0, 0]), q, S([0.24, 0.05, 0.52]), dark);
    Render.box(P([0, 0.06, 0.02]), q, S([0.2, 0.08, 0.26]), col);
    Render.box(P([0, 0.12, 0.04]), q, S([0.16, 0.05, 0.2]), [col[0] * 0.75, col[1] * 0.75, col[2] * 0.75]);
    Render.box(P([0, 0.1, 0.17]), q, S([0.14, 0.02, 0.02]), [0.8, 0.2, 0.15]);
    // камера с линзой
    Render.box(P([0, 0.04, -0.27]), Q.mul(q, Q.axis([1, 0, 0], 0.35)), S([0.08, 0.08, 0.07]), [0.07, 0.07, 0.08]);
    Render.box(P([0, 0.05, -0.31]), q, S([0.045, 0.045, 0.02]), [0.18, 0.26, 0.36]);
    // антенны
    for (const sd of [-1, 1]) Render.box(P([sd * 0.08, 0.16, 0.24]), Q.mul(q, Q.axis([0, 0, 1], sd * 0.5)), S([0.012, 0.2, 0.012]), [0.15, 0.15, 0.16]);
    Render.box(P([0, 0.15, 0.19]), q, S([0.04, 0.03, 0.04]), led);
    if (c.fiber) Render.box(P([0, -0.06, 0.24]), Q.mul(q, Q.axis([0, 0, 1], 1.571)), S([0.1, 0.12, 0.1]), [0.55, 0.5, 0.36]);
    if (c.type === 'fpv') {
      const wc = c.warhead === 'heat' ? [0.3, 0.32, 0.26] : c.warhead === 'thermo' ? [0.5, 0.36, 0.2] : [0.3, 0.36, 0.24];
      Render.box(P([0, -0.1, -0.08]), q, S([0.13, 0.13, 0.5]), wc);
      Render.box(P([0, -0.1, -0.36]), q, S([0.09, 0.09, 0.08]), [0.5, 0.48, 0.4]);
      for (const z of [-0.2, 0.04]) Render.box(P([0, -0.03, z]), q, S([0.15, 0.02, 0.03]), [0.12, 0.12, 0.1]);
    } else {
      const nb = Math.min(st.bombs != null ? st.bombs : 4, 8);
      for (let i = 0; i < nb; i++) {
        const bp = P([(i % 2 - 0.5) * 0.16, -0.2, -0.15 + Math.floor(i / 2) * 0.11]);
        Render.box(bp, q, S([0.075, 0.22, 0.075]), [0.24, 0.26, 0.2]);
        Render.box(V.add(bp, Q.rot(q, [0, -0.13 * k, 0])), q, S([0.05, 0.04, 0.05]), [0.6, 0.55, 0.2]);
      }
      for (const sx of [-1, 1]) {
        Render.box(P([sx * 0.16, -0.16, 0]), Q.mul(q, Q.axis([0, 0, 1], sx * 0.25)), S([0.025, 0.3, 0.025]), dark);
        Render.box(P([sx * 0.2, -0.3, 0]), q, S([0.03, 0.03, 0.5]), dark);
      }
    }
    // лучи, моторы, винты
    const discs = [];
    for (let i = 0; i < n; i++) {
      const a = (n === 4 ? Math.PI / 4 : Math.PI / n) + i * Math.PI * 2 / n;
      const ax = Math.sin(a) * L, az = Math.cos(a) * L;
      const aq = Q.mul(q, QY(Math.atan2(ax, az)));
      Render.box(P([ax * 0.5, 0.01, az * 0.5]), aq, S([0.045, 0.03, L]), dark);
      const mp = P([ax, 0.05, az]);
      Render.box(mp, q, S([0.075, 0.06, 0.075]), metal);
      Render.box(V.add(mp, Q.rot(q, [0, 0.04 * k, 0])), q, S([0.03, 0.02, 0.03]), [0.7, 0.7, 0.72]);
      const pq = Q.mul(q, QY(spin * (i % 2 ? 1 : -1) + i));
      Render.box(V.add(mp, Q.rot(q, [0, 0.045 * k, 0])), pq, S([0.34, 0.008, 0.03]), [0.06, 0.06, 0.07]);
      discs.push([V.add(mp, Q.rot(q, [0, 0.045 * k, 0])), q]);
    }
    Render.fadeBegin(0.22);
    for (const d of discs) { Render.box(d[0], d[1], S([0.36, 0.004, 0.36]), [0.12, 0.12, 0.13]); Render.box(d[0], Q.mul(d[1], QY(0.785)), S([0.36, 0.004, 0.36]), [0.12, 0.12, 0.13]); }
    Render.fadeEnd();
  },
  snapDrone() {
    const d = this.drone, s = this.specs;
    const f = Q.rot(d.q, [0, 0, -1]);
    const L = World.launch;
    return {
      alt: d.pos[1] - World.ground(d.pos[0], d.pos[2]), spd: V.len(d.vel), bat: d.bat, sig: this.sig, noSig: this.noSig,
      pitch: Math.asin(clamp(f[1], -1, 1)), roll: d.bank * 0.4, heading: Math.atan2(f[0], -f[2]),
      home: Math.hypot(d.pos[0] - L.x, d.pos[2] - L.z), homeDir: Math.atan2(L.x - d.pos[0], -(L.z - d.pos[2])),
      thr: this.thr, lost: this.lost, hp: d.hp, downed: d.downed, hit: this.hitT || 0, bombs: this.bombs, type: s.type, warn: this.warn, target: this.target, time: this.sortieT, tether: s.tether ? this.tetherLeft : null,
    };
  },
};
function fmtT(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }
function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
