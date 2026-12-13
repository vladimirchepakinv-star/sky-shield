'use strict';
/* Мир «Нити»: одна карта 1600 × 1600 м из четырёх районов — посёлок, военная база, линия обороны и промзона.
   Всё разрушаемое собрано из кусков: стены, перекрытия, крыши. Куски держат друг друга,
   без опоры падают, взрыв выбивает их и оставляет воронку. */
const WATER_NONE = -999;
const DISTRICTS = [
  { id: 'village', name: 'Посёлок Луговой', ox: -400, oz: -400, text: 'Частные дома, АЗС, магазин, школа, ферма и пруд. На окраине батарея гаубиц и склад.' },
  { id: 'base', name: 'Военная база', ox: 400, oz: -400, text: 'Забор, вышки, казармы, штаб, ангары, автопарк, склад ГСМ и вертолётная площадка.' },
  { id: 'front', name: 'Линия обороны', ox: 400, oz: 400, text: 'Поля, лесополосы, окопы и блиндажи. Техника под сетями, рядом разбитый хутор.' },
  { id: 'industry', name: 'Промзона', ox: -400, oz: 400, text: 'Нефтебаза, склады, цех с трубой, подстанция и железная дорога с цистернами.' },
];
const SEASON_LIST = [{ id: 'summer', name: 'Лето' }, { id: 'autumn', name: 'Осень' }, { id: 'winter', name: 'Зима' }];
const SEASONS = {
  summer: { grass: [[0.3, 0.46, 0.2], [0.36, 0.5, 0.23], [0.25, 0.41, 0.18]], dry: [0.56, 0.52, 0.3], fields: [[0.78, 0.68, 0.34], [0.42, 0.58, 0.24], [0.48, 0.37, 0.24], [0.66, 0.62, 0.3]], dirt: [0.45, 0.37, 0.26], leaf: [[0.2, 0.4, 0.16], [0.27, 0.46, 0.19], [0.22, 0.36, 0.15]], pine: [0.13, 0.3, 0.15], snow: 0 },
  autumn: { grass: [[0.44, 0.44, 0.24], [0.5, 0.46, 0.26], [0.38, 0.4, 0.22]], dry: [0.6, 0.52, 0.3], fields: [[0.52, 0.42, 0.26], [0.62, 0.56, 0.3], [0.4, 0.32, 0.22], [0.5, 0.48, 0.28]], dirt: [0.4, 0.32, 0.23], leaf: [[0.78, 0.5, 0.18], [0.66, 0.36, 0.14], [0.7, 0.62, 0.22], [0.5, 0.46, 0.2]], pine: [0.15, 0.28, 0.15], snow: 0 },
  winter: { grass: [[0.9, 0.92, 0.95], [0.86, 0.89, 0.93], [0.94, 0.95, 0.97]], dry: [0.84, 0.86, 0.9], fields: [[0.92, 0.93, 0.96], [0.88, 0.9, 0.94]], dirt: [0.52, 0.48, 0.44], leaf: null, pine: [0.12, 0.24, 0.15], snow: 1 },
};
function vnoise(x, z) {
  const i = Math.floor(x), k = Math.floor(z);
  const fx = x - i, fz = z - k;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash2(i, k), hash2(i + 1, k), u), lerp(hash2(i, k + 1), hash2(i + 1, k + 1), u), v);
}
function fbm(x, z, o) {
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < o; i++) { s += vnoise(x, z) * a; t += a; x = x * 2.03 + 17.3; z = z * 2.03 - 9.1; a *= 0.5; }
  return s / t;
}
function sstep(a, b, v) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function mkRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const QY = a => Q.axis([0, 1, 0], a);
const Q0 = [0, 0, 0, 1];
function yawTo(dx, dz) { return Math.atan2(-dx, -dz); }
function obbAabb(c, q, h) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const m = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
  const e = [0, 1, 2].map(r => Math.abs(m[r * 3]) * h[0] + Math.abs(m[r * 3 + 1]) * h[1] + Math.abs(m[r * 3 + 2]) * h[2]);
  return { min: [c[0] - e[0], c[1] - e[1], c[2] - e[2]], max: [c[0] + e[0], c[1] + e[1], c[2] + e[2]] };
}
function sphereObb(p, r, o) {
  const b = o.bb;
  if (p[0] < b.min[0] - r || p[0] > b.max[0] + r || p[1] < b.min[1] - r || p[1] > b.max[1] + r || p[2] < b.min[2] - r || p[2] > b.max[2] + r) return null;
  const l = Q.rot(o.qi, [p[0] - o.c[0], p[1] - o.c[1], p[2] - o.c[2]]);
  const h = o.h;
  const cx = clamp(l[0], -h[0], h[0]), cy = clamp(l[1], -h[1], h[1]), cz = clamp(l[2], -h[2], h[2]);
  const dx = l[0] - cx, dy = l[1] - cy, dz = l[2] - cz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 > 1e-9) {
    if (d2 > r * r) return null;
    const len = Math.sqrt(d2);
    return { n: Q.rot(o.q, [dx / len, dy / len, dz / len]), pen: r - len, o };
  }
  const ax = [h[0] - Math.abs(l[0]), h[1] - Math.abs(l[1]), h[2] - Math.abs(l[2])];
  let k = 0; if (ax[1] < ax[k]) k = 1; if (ax[2] < ax[k]) k = 2;
  const nl = [0, 0, 0]; nl[k] = l[k] >= 0 ? 1 : -1;
  return { n: Q.rot(o.q, nl), pen: r + ax[k], o };
}
function rayObb(a, dir, maxT, o) {
  const la = Q.rot(o.qi, V.sub(a, o.c)), ld = Q.rot(o.qi, dir);
  let t0 = 0, t1 = maxT, ax = -1, sg = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(la[i]) > o.h[i]) return -1; continue; }
    let ta = (-o.h[i] - la[i]) / ld[i], tb = (o.h[i] - la[i]) / ld[i], s = -1;
    if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
    if (ta > t0) { t0 = ta; ax = i; sg = s; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  return t0;
}
function segT(x, z, a, b) {
  const abx = b[0] - a[0], abz = b[1] - a[1];
  const l2 = abx * abx + abz * abz || 1;
  const t = clamp(((x - a[0]) * abx + (z - a[1]) * abz) / l2, 0, 1);
  return [Math.hypot(x - (a[0] + abx * t), z - (a[1] + abz * t)), t];
}
const WIN_W = [2.98, 2.84, 2.5], WIN_C = [2.82, 2.9, 2.98], WIN_OFF = [2.16, 2.2, 2.27];
const HOT_RED = [5, 4.12, 4.08], HOT_ORANGE = [5, 4.5, 4.12], HOT_GREEN = [4.3, 5, 4.5], HOT_CYAN = [4.3, 4.95, 5], HOT_FIRE = [5, 4.55, 4.1];
const WALLS = [[0.62, 0.3, 0.22], [0.86, 0.84, 0.78], [0.82, 0.74, 0.58], [0.5, 0.36, 0.24], [0.66, 0.74, 0.78], [0.78, 0.8, 0.66], [0.74, 0.62, 0.5]];
const ROOFS = [[0.55, 0.22, 0.16], [0.32, 0.38, 0.42], [0.3, 0.42, 0.3], [0.42, 0.32, 0.24], [0.46, 0.48, 0.5], [0.24, 0.3, 0.4]];

const World = {
  map: null, N: 128, CELL: 6.25, HALF: 400, CH: 16, WATER: WATER_NONE,
  build(season, low) {
    this.seasonId = SEASONS[season] ? season : 'summer';
    this.map = { season: this.seasonId, seed: 17, ew: 1 };
    this.low = !!low;
    this.S = 1600; this.HALF = 800;
    this.N = low ? 200 : 256; this.CELL = this.S / this.N; this.CH = 16;
    this.season = SEASONS[this.seasonId];
    this.rng = mkRng(9311);
    this.WATER = 0; this.ponds = [{ x: -650, z: -130 }];
    this.rb = []; this.cols = []; this.objs = []; this.cur = null; this.bodies = []; this.rubble = []; this.dirty = new Set();
    this.G = Math.ceil(this.S / 40); this.GC = 40; this.qid = 1;
    this.grid = Array.from({ length: this.G * this.G }, () => []);
    this.roads = []; this.flats = []; this.spawn = { veh: [], troops: [], cover: [] }; this.blinkers = []; this.smokers = []; this.lamps = [];
    this.launches = []; this.defends = [];
    this.loc = false; this.ox = 0; this.oz = 0;
    this.plan();
    this.heights();
    this.objects();
    this.bake();
    this.paintMap();
    this.builtAt = performance.now();
  },
  /* перевод локальных координат района в мировые (пока строится район) */
  wx(x) { return this.loc ? x + this.ox : x; },
  wz(z) { return this.loc ? z + this.oz : z; },
  wp(p) { return this.loc ? [p[0] + this.ox, p[1], p[2] + this.oz] : p; },
  district(x, z) { return DISTRICTS[x < 0 ? (z < 0 ? 0 : 3) : (z < 0 ? 1 : 2)]; },
  r() { return this.rng(); },
  rr(a, b) { return a + this.rng() * (b - a); },
  pick(a) { return a[Math.floor(this.rng() * a.length)]; },
  gi(i, k) { return k * (this.N + 1) + i; },
  /* ---------- план карты ---------- */
  plan() {
    const R = (pts, w, type) => this.roads.push({ pts: pts.map(p => [p[0] + this.ox, p[1] + this.oz]), w, type });
    const F = (x, z, r, k) => this.flats.push({ x: x + this.ox, z: z + this.oz, r, k });
    const LA = (x, z, yaw, name) => this.launches.push({ x: x + this.ox, z: z + this.oz, yaw, name });
    const DF = (x, z, name) => this.defends.push({ x: x + this.ox, z: z + this.oz, name });
    for (const d of DISTRICTS) {
      this.ox = d.ox; this.oz = d.oz; d.rbase = this.roads.length;
      if (d.id === 'village') {
        R([[-400, 8], [-200, -4], [0, 6], [200, -6], [400, 4]], 8, 'asphalt');
        R([[30, -400], [26, -150], [30, 0], [36, 150], [30, 400]], 7, 'asphalt');
        R([[-300, -100], [-120, -96], [26, -92], [260, -100]], 6, 'dirt');
        R([[-300, 104], [-120, 100], [36, 98], [260, 108]], 6, 'dirt');
        R([[-120, -96], [-122, 0], [-120, 100]], 5, 'dirt');
        R([[160, -100], [158, 0], [160, 108]], 5, 'dirt');
        F(30, 0, 260, 0.75);
        LA(-360, -340, yawTo(1, 1), 'Посадка у посёлка'); DF(-10, 40, 'Посёлок Луговой');
      } else if (d.id === 'base') {
        R([[0, 400], [0, 260], [0, 182]], 8, 'asphalt');
        R([[-200, 0], [200, 0]], 7, 'asphalt');
        R([[0, 182], [0, -170]], 7, 'asphalt');
        R([[-200, -160], [-200, 160]], 5, 'dirt');
        R([[200, -160], [200, 160]], 5, 'dirt');
        R([[-400, 300], [-150, 290], [0, 270]], 6, 'dirt');
        F(0, 0, 270, 0.95);
        LA(330, -350, yawTo(-1, 1), 'Лес за базой'); DF(-60, 230, 'У ворот базы');
      } else if (d.id === 'front') {
        R([[-400, -60], [-200, -40], [0, -70], [200, -50], [400, -60]], 5, 'dirt');
        R([[0, -400], [10, -200], [0, 0], [20, 150], [10, 400]], 5, 'dirt');
        R([[260, -400], [250, 0], [270, 400]], 5, 'dirt');
        F(0, 160, 90, 0.7);
        LA(360, 360, yawTo(-1, -1), 'Посадка у окопов'); DF(160, 10, 'Окопы');
      } else {
        R([[-400, 0], [-150, 0], [0, 0], [400, 0]], 8, 'asphalt');
        R([[0, -400], [0, 0], [0, 400]], 8, 'asphalt');
        R([[0, 120], [-260, 120]], 6, 'asphalt');
        R([[0, -120], [320, -120]], 6, 'asphalt');
        R([[-260, -260], [-260, 120]], 5, 'dirt');
        F(0, 0, 330, 0.92);
        LA(-360, 360, yawTo(1, -1), 'Лесополоса у промзоны'); DF(-40, 50, 'Промзона');
      }
    }
    this.ox = 0; this.oz = 0;
    this.roads.push({ pts: [[0, -790], [-6, -400], [0, 0], [6, 400], [0, 790]], w: 9, type: 'asphalt', main: true });
    this.roads.push({ pts: [[-790, 0], [-400, 6], [0, 0], [400, -6], [790, 0]], w: 9, type: 'asphalt', main: true });
    this.flats.push({ x: 0, z: 0, r: 60, k: 0.8 });
    this.launches.push({ x: 40, z: 40, yaw: yawTo(1, -1), name: 'Перекрёсток (центр)' });
    this.defends.push({ x: -30, z: 30, name: 'Перекрёсток' });
    this.launch = this.launches[0]; this.defend = this.defends[0]; this.attack = 0;
  },
  raw(x, z) {
    const sd = 17, hills = 10;
    const base = (x2, z2) => 5 + (fbm(x2 * 0.0042 + sd, z2 * 0.0042 - sd * 0.7, 4) - 0.5) * hills * 2.2;
    let h = base(x, z) + (vnoise(x * 0.05 + sd, z * 0.05) - 0.5) * 0.8;
    const e = Math.max(Math.abs(x), Math.abs(z));
    h += sstep(this.HALF - 90, this.HALF, e) * 16 * fbm(x * 0.01, z * 0.01, 2);
    for (const f of this.flats) {
      const d = Math.hypot(x - f.x, z - f.z);
      h = lerp(h, lerp(h, base(f.x, f.z), f.k), sstep(f.r + 60, f.r * 0.6, d));
    }
    h = Math.max(h, 1.4);
    for (const pd of this.ponds) {
      const d = Math.hypot(x - pd.x, (z - pd.z) * 1.3) + (fbm(x * 0.02, z * 0.02, 2) - 0.5) * 30;
      h = lerp(h, -3, sstep(75, 35, d));
    }
    return h;
  },
  heights() {
    const N = this.N, C = this.CELL, HF = this.HALF;
    const H = new Float32Array((N + 1) * (N + 1));
    for (let k = 0; k <= N; k++) for (let i = 0; i <= N; i++) H[this.gi(i, k)] = this.raw(-HF + i * C, -HF + k * C);
    this.H = H;
    const bestD = new Float32Array(H.length).fill(1e9), bestH = new Float32Array(H.length);
    for (const r of this.roads) {
      const p = [];
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
        for (let t = 0; t < n; t++) p.push([lerp(a[0], b[0], t / n), lerp(a[1], b[1], t / n)]);
      }
      p.push(r.pts[r.pts.length - 1].slice());
      let h = p.map(q => this.sample(q[0], q[1]));
      for (let pass = 0; pass < 4; pass++) h = h.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 5); j <= Math.min(h.length - 1, i + 5); j++) { s += h[j]; n++; } return s / n; });
      if (this.WATER > WATER_NONE) h = h.map(v => Math.max(this.WATER + 1.2, v));
      r.p = p; r.h = h;
      const rad = r.w + 9;
      for (let j = 0; j < p.length - 1; j++) {
        const a = p[j], b = p[j + 1];
        const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - rad + HF) / C)), i1 = Math.min(N, Math.ceil((Math.max(a[0], b[0]) + rad + HF) / C));
        const k0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - rad + HF) / C)), k1 = Math.min(N, Math.ceil((Math.max(a[1], b[1]) + rad + HF) / C));
        for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
          const [d, t] = segT(-HF + i * C, -HF + k * C, a, b);
          const id = this.gi(i, k);
          if (d < bestD[id]) { bestD[id] = d; bestH[id] = lerp(h[j], h[j + 1], t); }
        }
      }
      r.rad = r.w;
    }
    for (let id = 0; id < H.length; id++) if (bestD[id] < 16) H[id] = lerp(bestH[id], H[id], sstep(5, 16, bestD[id]));
    this.roadD = bestD;
  },
  sample(x, z) { return this.loc ? this.sampleW(x + this.ox, z + this.oz) : this.sampleW(x, z); },
  sampleW(x, z) {
    const C = this.CELL, N = this.N, H = this.H;
    const u = (x + this.HALF) / C, v = (z + this.HALF) / C;
    const i = clamp(Math.floor(u), 0, N - 1), k = clamp(Math.floor(v), 0, N - 1);
    const tx = clamp(u - i, 0, 1), tz = clamp(v - k, 0, 1);
    const h00 = H[this.gi(i, k)], h10 = H[this.gi(i + 1, k)], h01 = H[this.gi(i, k + 1)], h11 = H[this.gi(i + 1, k + 1)];
    if (tx >= tz) return h00 + (h10 - h00) * tx + (h11 - h10) * tz;
    return h00 + (h11 - h01) * tx + (h01 - h00) * tz;
  },
  normal(x, z) {
    const C = this.CELL, N = this.N, H = this.H;
    const u = (x + this.HALF) / C, v = (z + this.HALF) / C;
    const i = clamp(Math.floor(u), 0, N - 1), k = clamp(Math.floor(v), 0, N - 1);
    const tx = u - i, tz = v - k;
    const h00 = H[this.gi(i, k)], h10 = H[this.gi(i + 1, k)], h01 = H[this.gi(i, k + 1)], h11 = H[this.gi(i + 1, k + 1)];
    let a, b;
    if (tx >= tz) { a = h10 - h00; b = h11 - h10; } else { a = h11 - h01; b = h01 - h00; }
    return V.norm([-a / C, 1, -b / C]);
  },
  ground(x, z) { return Math.max(this.sampleW(x, z), this.WATER); },
  roadDist(x, z) {
    x = this.wx(x); z = this.wz(z);
    const C = this.CELL;
    const i = clamp(Math.round((x + this.HALF) / C), 0, this.N), k = clamp(Math.round((z + this.HALF) / C), 0, this.N);
    return this.roadD[this.gi(i, k)];
  },
  /* ---------- статика, куски, коллизии ---------- */
  add(p, q, sc, col, solid) {
    p = this.wp(p);
    const b = { p, q, sc, col };
    this.rb.push(b);
    if (this.curPiece) { b.piece = this.curPiece; this.curPiece.decor.push(b); }
    if (solid) this.colW(p, q, sc);
    return b;
  },
  addCol(c, q, sc, tag) { return this.colW(this.wp(c), q, sc, tag); },
  colW(c, q, sc, tag) {
    const h = [sc[0] / 2, sc[1] / 2, sc[2] / 2];
    const o = { c: c.slice(), q, qi: [-q[0], -q[1], -q[2], q[3]], h, mark: 0, tag: tag || '' };
    o.bb = obbAabb(c, q, h);
    this.gridAdd(o);
    this.cols.push(o);
    return o;
  },
  gridAdd(o) {
    const G = this.G, S = this.GC, HF = this.HALF;
    const i0 = clamp(Math.floor((o.bb.min[0] + HF) / S), 0, G - 1), i1 = clamp(Math.floor((o.bb.max[0] + HF) / S), 0, G - 1);
    const k0 = clamp(Math.floor((o.bb.min[2] + HF) / S), 0, G - 1), k1 = clamp(Math.floor((o.bb.max[2] + HF) / S), 0, G - 1);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) this.grid[k * G + i].push(o);
  },
  beginObj(kind, o) {
    const obj = Object.assign({ id: this.objs.length, kind, pieces: [], alive: true, burn: 0, hits: 0 }, o || {});
    this.objs.push(obj); this.cur = obj;
    return obj;
  },
  endObj() {
    const obj = this.cur; this.cur = null;
    if (!obj) return null;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const pc of obj.pieces) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], pc.col.bb.min[i]); mx[i] = Math.max(mx[i], pc.col.bb.max[i]); }
    obj.lo = mn; obj.hi = mx; obj.c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    obj.total = obj.pieces.length; obj.left = obj.total;
    obj.walls = obj.pieces.filter(p => p.role === 'wall').length;
    return obj;
  },
  piece(p, q, sc, col, o) {
    const op = o || {};
    p = this.wp(p);
    const pc = { p, q, sc, col: null, colr: col, hp: op.hp || 60, role: op.role || 'wall', below: op.below || null, obj: this.cur, dead: false, decor: [], mass: sc[0] * sc[1] * sc[2] };
    const b = { p, q, sc, col, piece: pc };
    this.rb.push(b); pc.decor.push(b);
    pc.col = this.colW(p, q, sc);
    pc.col.piece = pc;
    if (this.cur) this.cur.pieces.push(pc);
    this.curPiece = pc;
    if (op.decor) op.decor();
    this.curPiece = null;
    return pc;
  },
  query(p, r, fn) {
    const G = this.G, S = this.GC, HF = this.HALF;
    const id = ++this.qid;
    const i0 = clamp(Math.floor((p[0] - r + HF) / S), 0, G - 1), i1 = clamp(Math.floor((p[0] + r + HF) / S), 0, G - 1);
    const k0 = clamp(Math.floor((p[2] - r + HF) / S), 0, G - 1), k1 = clamp(Math.floor((p[2] + r + HF) / S), 0, G - 1);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      for (const o of this.grid[k * G + i]) {
        if (o.mark === id || o.dead) continue;
        o.mark = id;
        if (fn(o) === false) return;
      }
    }
  },
  hits(p, r) {
    const out = [];
    this.query(p, r, o => { const h = sphereObb(p, r, o); if (h) out.push(h); });
    return out;
  },
  free3(p, r) {
    if (p[1] - r < this.ground(p[0], p[2]) + 0.3) return false;
    let ok = true;
    this.query(p, r, o => { if (sphereObb(p, r, o)) { ok = false; return false; } });
    return ok;
  },
  footFree(x, z, r) {
    x = this.wx(x); z = this.wz(z);
    let ok = true;
    const g = this.sampleW(x, z);
    this.query([x, g, z], r, o => {
      if (o.bb.min[0] < x + r && o.bb.max[0] > x - r && o.bb.min[2] < z + r && o.bb.max[2] > z - r && o.bb.min[1] < g + 30) { ok = false; return false; }
    });
    return ok;
  },
  raycast(a, dir, maxT) {
    let best = maxT, hit = null;
    let prevT = 0, prevAbove = a[1] - this.ground(a[0], a[2]);
    for (let t = 1.2; t <= maxT + 1.2; t += 1.2) {
      const tt = Math.min(t, maxT);
      const y = a[1] + dir[1] * tt, g = this.ground(a[0] + dir[0] * tt, a[2] + dir[2] * tt);
      const above = y - g;
      if (above < 0) {
        let lo = prevT, hi = tt;
        for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; const yy = a[1] + dir[1] * m; if (yy - this.ground(a[0] + dir[0] * m, a[2] + dir[2] * m) < 0) hi = m; else lo = m; }
        best = hi; hit = { ground: true };
        break;
      }
      prevT = tt; prevAbove = above;
      if (tt >= maxT) break;
    }
    void prevAbove;
    const mid = V.add(a, V.mul(dir, best / 2));
    this.query(mid, Math.min(best / 2 + 2, 160), o => {
      const t = rayObb(a, dir, best, o);
      if (t >= 0 && t < best) { best = t; hit = { o, piece: o.piece || null }; }
    });
    return { t: best, hit };
  },
  segClear(a, b) {
    const d = V.sub(b, a), L = V.len(d);
    if (L < 1e-3) return true;
    const r = this.raycast(a, V.mul(d, 1 / L), L);
    return !r.hit || r.t >= L - 0.3;
  },
  topAt(x, z) {
    let m = this.ground(x, z);
    this.query([x, m, z], 6, o => { if (o.bb.min[0] < x + 6 && o.bb.max[0] > x - 6 && o.bb.min[2] < z + 6 && o.bb.max[2] > z - 6) m = Math.max(m, o.bb.max[1]); });
    return m;
  },
  /* ---------- строители ---------- */
  tree(x, z, kind, s) {
    const tx = this.wx(x), tz = this.wz(z);
    if (this.launches.some(L => Math.hypot(tx - L.x, tz - L.z) < 22)) return;
    const g = this.sample(x, z), S = this.season;
    if (kind === 'pine') {
      const c = S.pine;
      this.add([x, g + 1.5 * s, z], Q0, [0.4 * s, 3 * s, 0.4 * s], [0.34, 0.24, 0.16], false);
      this.add([x, g + 3.6 * s, z], QY(0.4), [4.2 * s, 2.6 * s, 4.2 * s], c, false);
      this.add([x, g + 5.8 * s, z], QY(1.1), [3 * s, 2.4 * s, 3 * s], [c[0] * 1.1, c[1] * 1.1, c[2]], false);
      this.add([x, g + 7.8 * s, z], QY(0.2), [1.7 * s, 2.2 * s, 1.7 * s], [c[0] * 1.2, c[1] * 1.2, c[2]], false);
      if (S.snow) { this.add([x, g + 4.95 * s, z], QY(0.4), [3.8 * s, 0.3 * s, 3.8 * s], [0.92, 0.94, 0.97], false); this.add([x, g + 8.95 * s, z], QY(0.2), [1.4 * s, 0.3 * s, 1.4 * s], [0.92, 0.94, 0.97], false); }
      this.addCol([x, g + 1.2 * s, z], Q0, [0.5 * s, 2.4 * s, 0.5 * s]);
      this.addCol([x, g + 5.6 * s, z], Q0, [3.2 * s, 6.4 * s, 3.2 * s]);
      return;
    }
    const yaw = this.r() * 3;
    this.add([x, g + 1.8 * s, z], Q0, [0.42 * s, 3.6 * s, 0.42 * s], [0.36, 0.27, 0.18], false);
    this.addCol([x, g + 1.5 * s, z], Q0, [0.5 * s, 3 * s, 0.5 * s]);
    if (!S.leaf) {
      for (let i = 0; i < 4; i++) {
        const a = yaw + i * 1.6, q = Q.mul(QY(a), Q.axis([1, 0, 0], 0.7));
        this.add(V.add([x, g + 4.4 * s, z], Q.rot(QY(a), [0, 0, 0.9 * s])), q, [0.16 * s, 2.6 * s, 0.16 * s], [0.32, 0.26, 0.22], false);
      }
      return;
    }
    const c = this.pick(S.leaf);
    this.add([x, g + 4.8 * s, z], QY(yaw), [4.4 * s, 3.4 * s, 4.4 * s], c, false);
    this.add([x, g + 6.9 * s, z], QY(yaw + 0.7), [2.9 * s, 1.7 * s, 2.9 * s], [c[0] * 1.12, c[1] * 1.1, c[2]], false);
    this.addCol([x, g + 5.4 * s, z], QY(yaw), [4 * s, 4.6 * s, 4 * s]);
  },
  treeLine(a, b, step, wide) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / step);
    const px = -(b[1] - a[1]) / L, pz = (b[0] - a[0]) / L;
    for (let i = 0; i <= n; i++) {
      const t = i / Math.max(1, n);
      for (let w = 0; w < (wide || 1); w++) {
        const off = (w - ((wide || 1) - 1) / 2) * 5 + this.rr(-1.5, 1.5);
        const x = lerp(a[0], b[0], t) + px * off + this.rr(-1.5, 1.5), z = lerp(a[1], b[1], t) + pz * off + this.rr(-1.5, 1.5);
        if (this.roadDist(x, z) < 7 || !this.footFree(x, z, 1.5)) continue;
        this.tree(x, z, this.r() < 0.25 ? 'pine' : 'leaf', this.rr(0.8, 1.2));
      }
    }
  },
  /* Дом из кусков. o: w, d, floors, roof: gable|flat|arch, wall, roofc, name, target, fuel, hp, win, door, bigWin */
  house(x, z, yaw, o) {
    const op = o || {};
    const floors = op.floors || 1, w = op.w || this.rr(7, 10), d = op.d || this.rr(8, 11), fh = op.fh || 2.9, th = 0.28;
    const q = QY(yaw);
    const L = (lx, ly, lz) => { const v = Q.rot(q, [lx, 0, lz]); return [x + v[0], ly, z + v[2]]; };
    let g = 1e9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = L(sx * w / 2, 0, sz * d / 2); g = Math.min(g, this.sample(c[0], c[2])); }
    const wc = op.wall || this.pick(WALLS), rc = op.roofc || this.pick(ROOFS);
    const shut = !op.mil && !op.bigWin && op.name === 'Частный дом' && this.r() < 0.45 ? this.pick([[0.22, 0.36, 0.5], [0.3, 0.42, 0.26], [0.5, 0.22, 0.16], [0.86, 0.84, 0.76]]) : null;
    const obj = this.beginObj(op.kind || 'house', { name: op.name || 'Дом', target: op.target || null, fuel: !!op.fuel, mil: !!op.mil });
    this.add([x, g - 0.6, z], q, [w + 0.3, 1.6, d + 0.3], [0.5, 0.5, 0.48], true);
    const base = g + 0.2, hp = op.hp || 70, winP = op.win != null ? op.win : 0.45;
    const sides = [[0, d / 2, w, 0], [0, -d / 2, w, Math.PI], [w / 2, 0, d, Math.PI / 2], [-w / 2, 0, d, -Math.PI / 2]];
    const below = {};
    for (let f = 0; f < floors; f++) {
      const y = base + f * fh + fh / 2;
      sides.forEach((sd, si) => {
        const len = sd[2], n = Math.max(2, Math.round(len / 2.6)), seg = len / n;
        const sq = Q.mul(q, QY(sd[3]));
        for (let i = 0; i < n; i++) {
          const along = -len / 2 + seg * (i + 0.5);
          const lp = Q.rot(QY(sd[3]), [along, 0, 0]);
          const c = L(sd[0] + lp[0], y, sd[1] + lp[2]);
          const key = si + ':' + i;
          const isDoor = op.door !== false && f === 0 && si === 0 && i === Math.floor(n / 2);
          const isWin = !isDoor && (op.bigWin ? (f === 0 && si < 2) : this.r() < winP) && seg > 1.6;
          const pc = this.piece(c, sq, [seg + 0.02, fh, th], wc, {
            hp, role: 'wall', below: below[key] || null,
            decor: () => {
              const out = Q.rot(sq, [0, 0, 1]);
              if (isDoor) {
                this.add(V.add(c, [out[0] * 0.15, -fh * 0.15, out[2] * 0.15]), sq, [1.1, fh * 0.7, 0.08], op.mil ? [0.28, 0.3, 0.26] : [0.36, 0.22, 0.14], false);
                if (!op.bigWin && !op.mil) {
                  this.add(V.add(c, [out[0] * 0.7, -fh / 2 + 0.1, out[2] * 0.7]), sq, [1.8, 0.2, 1.1], [0.55, 0.53, 0.5], false);
                  this.add(V.add(c, [out[0] * 0.65, fh * 0.28, out[2] * 0.65]), Q.mul(sq, Q.axis([1, 0, 0], 0.25)), [1.9, 0.08, 1.2], rc, false);
                }
              }
              else if (isWin) {
                const ww = op.bigWin ? seg * 0.8 : Math.min(1.3, seg * 0.6), wh = op.bigWin ? fh * 0.62 : 1.15;
                const lit = this.r() < 0.55;
                this.add(c, sq, [ww, wh, th + 0.1], lit ? (this.r() < 0.7 ? WIN_W : WIN_C) : WIN_OFF, false);
                this.add(V.add(c, [0, -wh / 2 - 0.06, 0]), sq, [ww + 0.2, 0.1, th + 0.18], [0.9, 0.9, 0.88], false);
                const fr = op.mil ? [0.5, 0.52, 0.46] : [0.92, 0.92, 0.9];
                this.add(c, sq, [0.07, wh, th + 0.14], fr, false);
                if (!op.bigWin) this.add(c, sq, [ww, 0.07, th + 0.14], fr, false);
                if (shut) for (const sd of [-1, 1]) this.add(V.add(c, Q.rot(sq, [sd * (ww / 2 + 0.22), 0, 0.05])), sq, [0.36, wh + 0.1, th + 0.1], shut, false);
              }
            },
          });
          below[key] = pc;
        }
      });
      if (f < floors - 1) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.piece(L(sx * w / 4, base + (f + 1) * fh, sz * d / 4), q, [w / 2, 0.25, d / 2], [0.55, 0.53, 0.5], { hp: hp * 1.2, role: 'floor' });
      }
    }
    const top = base + floors * fh;
    const roof = op.roof || 'gable';
    if (roof === 'gable') {
      const a = op.pitch || 0.6, rise = (w / 2) * Math.tan(a), sw = (w / 2) / Math.cos(a) + 0.45;
      const nk = Math.max(2, Math.round(d / 3.4)), seg = (d + 0.8) / nk;
      for (const s of [-1, 1]) for (let i = 0; i < nk; i++) {
        const lz = -(d + 0.8) / 2 + seg * (i + 0.5);
        this.piece(L(s * (w / 4 + 0.08), top + rise / 2, lz), Q.mul(q, Q.axis([0, 0, 1], -s * a)), [sw, 0.26, seg + 0.02], rc, {
          hp: hp * 0.8, role: 'roof',
          decor: this.season.snow ? () => { this.add(L(s * (w / 4 + 0.08), top + rise / 2 + 0.2, lz), Q.mul(q, Q.axis([0, 0, 1], -s * a)), [sw * 0.96, 0.16, seg], [0.93, 0.95, 0.98], false); } : null,
        });
      }
      for (const s of [-1, 1]) this.piece(L(0, top + rise * 0.36, s * (d / 2 - 0.05)), q, [w * 0.56, rise * 0.72, th], wc, { hp: hp * 0.6, role: 'roof', decor: () => { if (!op.mil && floors < 3 && w < 14) this.add(L(0, top + rise * 0.42, s * (d / 2 + 0.02)), q, [0.6, 0.6, 0.06], WIN_OFF, false); } });
      this.piece(L(0, top + rise + 0.08, 0), q, [0.36, 0.2, d + 0.9], [rc[0] * 0.7, rc[1] * 0.7, rc[2] * 0.7], { hp: hp * 0.5, role: 'roof' });
      if (!op.noChimney) {
        const ch = this.piece(L(w * 0.2, top + rise * 0.85, d * 0.2), q, [0.8, 2.2, 0.8], [0.5, 0.34, 0.28], { hp: 40, role: 'roof' });
        this.smokers.push({ pc: ch, p: this.wp(L(w * 0.2, top + rise * 0.85 + 1.2, d * 0.2)) });
      }
    } else if (roof === 'arch') {
      const steps = 4;
      for (const s of [-1, 1]) for (let i = 0; i < steps; i++) {
        const a0 = (i / steps) * Math.PI / 2, a1 = ((i + 1) / steps) * Math.PI / 2, am = (a0 + a1) / 2;
        const R = w / 2;
        const lx = s * Math.cos(am) * R * 0.98, ly = top + Math.sin(am) * R * 0.75;
        const len = R * (a1 - a0) * 1.08;
        const nk = Math.max(2, Math.round(d / 6));
        for (let k = 0; k < nk; k++) {
          const lz = -d / 2 + d / nk * (k + 0.5);
          this.piece(L(lx, ly, lz), Q.mul(q, Q.axis([0, 0, 1], s * (Math.PI / 2 - am))), [len, 0.3, d / nk + 0.02], rc, { hp: hp * 0.8, role: 'roof' });
        }
      }
    } else {
      const nx = Math.max(1, Math.round(w / 5)), nz = Math.max(1, Math.round(d / 5));
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) this.piece(L(-w / 2 + w / nx * (i + 0.5), top + 0.15, -d / 2 + d / nz * (k + 0.5)), q, [w / nx + 0.05, 0.3, d / nz + 0.05], rc, { hp: hp * 0.9, role: 'roof' });
      if (op.sign) this.piece(L(0, top + 1.1, d / 2 + 0.2), q, [Math.min(w * 0.7, 8), 1.1, 0.2], op.sign, { hp: 20, role: 'roof' });
    }
    const o2 = this.endObj();
    if (op.yard) this.fence(x, z, yaw, w + 10, d + 14, g);
    return o2;
  },
  fence(x, z, yaw, W, D, g) {
    const q = QY(yaw), col = this.pick([[0.5, 0.38, 0.26], [0.36, 0.42, 0.3], [0.6, 0.6, 0.58]]);
    this.beginObj('fence', { name: 'Забор' });
    const L = (lx, lz) => { const v = Q.rot(q, [lx, 0, lz]); return [x + v[0], z + v[2]]; };
    const edges = [[[-W / 2, D / 2], [-2, D / 2]], [[2, D / 2], [W / 2, D / 2]], [[W / 2, D / 2], [W / 2, -D / 2]], [[W / 2, -D / 2], [-W / 2, -D / 2]], [[-W / 2, -D / 2], [-W / 2, D / 2]]];
    for (const e of edges) {
      const len = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]), n = Math.max(1, Math.round(len / 3));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, lx = lerp(e[0][0], e[1][0], t), lz = lerp(e[0][1], e[1][1], t);
        const p = L(lx, lz), yy = this.sample(p[0], p[1]);
        this.piece([p[0], yy + 0.75, p[1]], Q.mul(q, QY(Math.atan2(e[1][0] - e[0][0], e[1][1] - e[0][1]) + Math.PI / 2)), [len / n, 1.5, 0.12], col, { hp: 18, role: 'misc' });
      }
    }
    this.endObj();
    void g;
  },
  tank(x, z, r, h, col, o) {
    const op = o || {};
    const g = this.sample(x, z);
    const obj = this.beginObj(op.kind || 'tankfarm', { name: op.name || 'Резервуар', fuel: !!op.fuel, target: op.target || null, mil: !!op.mil });
    const n = Math.max(1, Math.round(h / 3));
    let prev = null;
    for (let i = 0; i < n; i++) {
      const y = g + h / n * (i + 0.5);
      prev = this.piece([x, y, z], QY(0), [r * 1.75, h / n + 0.02, r * 1.75], col, {
        hp: op.hp || 90, role: 'wall', below: prev,
        decor: () => { this.add([x, y, z], QY(0.785), [r * 1.75, h / n + 0.01, r * 1.75], col, false); },
      });
    }
    this.piece([x, g + h + 0.3, z], QY(0.4), [r * 1.6, 0.6, r * 1.6], [col[0] * 0.85, col[1] * 0.85, col[2] * 0.85], { hp: 60, role: 'roof', below: prev });
    return this.endObj();
  },
  bags(a, b, h, o) {
    const op = o || {};
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.6)), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), g = this.sample(x, z);
      const rows = Math.max(1, Math.round(h / 0.45));
      let below = null;
      for (let r = 0; r < rows; r++) below = this.piece([x, g + 0.22 + r * 0.42, z], QY(yaw + (r % 2) * 0.04), [0.9, 0.42, L / n + 0.05], op.col || [0.56, 0.48, 0.34], { hp: 45, role: 'wall', below });
    }
  },
  logs(a, b, h) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, g = this.sample(x, z);
    let below = null;
    for (let r = 0; r < Math.round(h / 0.35); r++) below = this.piece([x, g + 0.18 + r * 0.34, z], QY(yaw), [0.34, 0.34, L], [0.42, 0.3, 0.18], { hp: 70, role: 'wall', below });
  },
  /* Окоп: бруствер из земли, мешки, доски и тёмное дно. По нему ходят и бегают бойцы. */
  trench(line, opt) {
    const o = opt || {}, S = this.season;
    const earth = S.snow ? [0.86, 0.88, 0.9] : this.seasonId === 'autumn' ? [0.4, 0.32, 0.22] : [0.36, 0.3, 0.2];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, px = -dz, pz = dx;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (o.check && (!this.footFree(mx, mz, 2.6) || this.roadDist(mx, mz) < 6)) continue;
      const yaw = Math.atan2(dx, dz);
      this.beginObj('trench', { name: 'Окоп', mil: true });
      for (const sd of [-1, 1]) this.bags([a[0] + px * 1.9 * sd, a[1] + pz * 1.9 * sd], [b[0] + px * 1.9 * sd, b[1] + pz * 1.9 * sd], 0.9);
      this.endObj();
      const n = Math.max(1, Math.round(L / 4));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), g = this.sample(x, z);
        this.add([x, g + 0.05, z], QY(yaw), [3, 0.1, L / n + 0.05], [0.22, 0.17, 0.12], false);
        for (const sd of [-1, 1]) {
          this.add([x + px * 2.9 * sd, g + 0.28, z + pz * 2.9 * sd], QY(yaw), [1.6, 0.56, L / n + 0.3], earth, false);
          this.add([x + px * 1.42 * sd, g + 0.5, z + pz * 1.42 * sd], QY(yaw), [0.12, 1, 0.12], [0.34, 0.24, 0.14], false);
        }
      }
      this.spawn.troops.push({ x: mx, z: mz, path: [a, b], trench: true });
    }
  },
  zig(x0, z0, x1, z1, n, amp) {
    const pts = [], L = Math.hypot(x1 - x0, z1 - z0), px = -(z1 - z0) / L, pz = (x1 - x0) / L;
    for (let i = 0; i <= n; i++) { const t = i / n, s = i % 2 ? amp : -amp; pts.push([lerp(x0, x1, t) + px * s * (i > 0 && i < n ? 1 : 0), lerp(z0, z1, t) + pz * s * (i > 0 && i < n ? 1 : 0)]); }
    return pts;
  },
  dugout(x, z, yaw, name) {
    const q = QY(yaw), g = this.sample(x, z);
    const L = (lx, ly, lz) => { const v = Q.rot(q, [lx, 0, lz]); return [x + v[0], ly, z + v[2]]; };
    this.beginObj('dugout', { name: name || 'Блиндаж', target: { score: 220 }, mil: true });
    for (const s of [-1, 1]) this.piece(L(s * 3, g + 0.8, 0), q, [0.5, 1.6, 6], [0.42, 0.3, 0.18], { hp: 90, role: 'wall' });
    this.piece(L(0, g + 0.8, -3), q, [6.5, 1.6, 0.5], [0.42, 0.3, 0.18], { hp: 90, role: 'wall' });
    for (let i = 0; i < 4; i++) this.piece(L(0, g + 1.8, -2.4 + i * 1.6), q, [7, 0.5, 1.6], [0.38, 0.27, 0.16], { hp: 110, role: 'roof' });
    for (let i = 0; i < 3; i++) this.piece(L(0, g + 2.35, -2 + i * 2), q, [6.6, 0.6, 2], this.season.snow ? [0.9, 0.92, 0.95] : [0.36, 0.42, 0.24], { hp: 120, role: 'roof' });
    this.add(L(0, g + 0.7, 3.05), q, [1.6, 1.4, 0.1], [0.04, 0.04, 0.04], false);
    this.endObj();
  },
  net(x, z, yaw, w, d, h) {
    const q = QY(yaw), g = this.sample(x, z);
    this.beginObj('net', { name: 'Маскировочная сеть' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const v = Q.rot(q, [sx * w / 2, 0, sz * d / 2]); this.piece([x + v[0], g + h / 2, z + v[2]], q, [0.15, h, 0.15], [0.3, 0.26, 0.2], { hp: 15, role: 'wall' }); }
    const c = this.map.season === 'winter' ? [0.78, 0.8, 0.82] : this.map.season === 'autumn' ? [0.44, 0.4, 0.24] : [0.28, 0.36, 0.2];
    for (let i = 0; i < 2; i++) this.piece([x, g + h + 0.05, z], Q.mul(q, QY(i * 0.03)), [w + 1.5, 0.08, d + 1.5], [c[0] + i * 0.04, c[1] + i * 0.03, c[2]], { hp: 10, role: 'roof' });
    this.endObj();
  },
  lattice(x, z, h, wd, col) {
    const g = this.sample(x, z);
    this.beginObj('mast', { name: 'Мачта связи' });
    let below = null;
    const n = Math.max(2, Math.round(h / 6));
    for (let i = 0; i < n; i++) {
      const s = wd * (1 - i / n * 0.6);
      below = this.piece([x, g + h / n * (i + 0.5), z], QY(i * 0.1), [s, h / n + 0.05, s], col, { hp: 60, role: 'wall', below, decor: () => { this.add([x, g + h / n * (i + 0.5), z], QY(i * 0.1), [s * 1.06, 0.2, s * 1.06], [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7], false); } });
    }
    const bl = this.wp([x, g + h + 0.6, z]); bl.pc = below; this.blinkers.push(bl);
    this.endObj();
  },
  watchtower(x, z) {
    const g = this.sample(x, z);
    this.beginObj('tower', { name: 'Вышка', mil: true });
    const legs = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(this.piece([x + sx * 1.4, g + 3.5, z + sz * 1.4], Q0, [0.3, 7, 0.3], [0.4, 0.34, 0.26], { hp: 40 }));
    this.piece([x, g + 7.1, z], Q0, [3.6, 0.25, 3.6], [0.42, 0.34, 0.24], { hp: 50, role: 'floor', below: legs[0] });
    for (const s of [-1, 1]) { this.piece([x + s * 1.75, g + 7.8, z], Q0, [0.12, 1.2, 3.6], [0.42, 0.34, 0.24], { hp: 25, role: 'misc', below: legs[1] }); this.piece([x, g + 7.8, z + s * 1.75], Q0, [3.6, 1.2, 0.12], [0.42, 0.34, 0.24], { hp: 25, role: 'misc', below: legs[2] }); }
    this.piece([x, g + 9.3, z], Q0, [4, 0.25, 4], [0.32, 0.36, 0.3], { hp: 30, role: 'roof', below: legs[3] });
    this.endObj();
  },
  car(x, z, yaw, col) {
    const q = QY(yaw), g = this.sample(x, z);
    this.beginObj('car', { name: 'Легковушка', fuel: this.r() < 0.3 });
    const c = col || this.pick([[0.75, 0.2, 0.18], [0.2, 0.35, 0.6], [0.85, 0.85, 0.82], [0.18, 0.18, 0.2], [0.55, 0.58, 0.6], [0.3, 0.45, 0.3]]);
    const pc = this.piece([x, g + 0.55, z], q, [1.8, 0.8, 4.1], c, { hp: 50, role: 'wall' });
    this.piece(V.add([x, g + 1.2, z], Q.rot(q, [0, 0, -0.2])), q, [1.6, 0.6, 2.2], [0.22, 0.28, 0.34], { hp: 30, role: 'roof', below: pc });
    for (const w of [[0.8, 1.3], [-0.8, 1.3], [0.8, -1.3], [-0.8, -1.3]]) this.add(V.add([x, g + 0.3, z], Q.rot(q, [w[0], 0, w[1]])), q, [0.25, 0.6, 0.6], [0.08, 0.08, 0.09], false);
    this.endObj();
  },
  poles(line, step) {
    const pts = [];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
      for (let k = 0; k < n; k++) pts.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
    }
    let prev = null;
    for (const p of pts) {
      if (!this.footFree(p[0], p[1], 0.6)) { prev = null; continue; }
      const g = this.sample(p[0], p[1]);
      this.add([p[0], g + 4.5, p[1]], Q0, [0.28, 9, 0.28], [0.36, 0.28, 0.2], true);
      this.add([p[0], g + 8.6, p[1]], Q0, [1.6, 0.14, 0.14], [0.36, 0.28, 0.2], false);
      const top = [p[0], g + 8.7, p[1]];
      if (prev) {
        const d = V.sub(top, prev), L = V.len(d), mid = V.lerp(prev, top, 0.5); mid[1] -= 0.8;
        const qq = Q.look(d, [0, 1, 0]);
        this.add(mid, qq, [0.06, 0.06, L], [0.1, 0.1, 0.1], false);
        this.addCol(mid, qq, [0.2, 0.2, L], 'wire');
      }
      prev = top;
    }
  },
  roadsBake() {
    const asphalt = this.season.snow ? [0.42, 0.4, 0.4] : [0.25, 0.26, 0.27], dirt = this.season.dirt;
    for (const r of this.roads) {
      for (let j = 0; j < r.p.length - 1; j++) {
        const a = r.p[j], b = r.p[j + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
        const q = Q.mul(QY(yaw), Q.axis([1, 0, 0], -Math.atan2(r.h[j + 1] - r.h[j], len)));
        const c = [(a[0] + b[0]) / 2, (r.h[j] + r.h[j + 1]) / 2 + 0.06, (a[1] + b[1]) / 2];
        this.add(c, q, [r.w, 0.26, len + 0.6], r.type === 'asphalt' ? asphalt : dirt, false);
        if (r.type === 'asphalt' && j % 2 === 0 && !this.season.snow) this.add([c[0], c[1] + 0.14, c[2]], q, [0.22, 0.04, 2.8], [0.88, 0.86, 0.78], false);
      }
    }
  },
  /* ---------- раскладки карт ---------- */
  objects() {
    this.roadsBake();
    for (const d of DISTRICTS) {
      this.dist = d; this.loc = true; this.ox = d.ox; this.oz = d.oz;
      const nv = this.spawn.veh.length, nt = this.spawn.troops.length, no = this.objs.length;
      if (d.id === 'village') this.layVillage();
      else if (d.id === 'base') this.layBase();
      else if (d.id === 'front') this.layFront();
      else this.layIndustry();
      const sh = p => [p[0] + d.ox, p[1] + d.oz];
      for (const v of this.spawn.veh.slice(nv)) { v.x += d.ox; v.z += d.oz; if (v.path) v.path = v.path.map(sh); }
      for (const t of this.spawn.troops.slice(nt)) { t.x += d.ox; t.z += d.oz; if (t.path) t.path = t.path.map(sh); }
      for (const o of this.objs.slice(no)) o.district = d.id;
      this.loc = false; this.ox = 0; this.oz = 0;
    }
    this.crossroads();
    this.lampsBake();
    this.findSpots();
    for (const L of this.spots) this.launchPad(L);
    this.scatterTroops();
    this.scatterTrees();
  },
  /* запасные позиции оператора по всей карте: каждый борт может взлетать с новой */
  /* позиции оператора: случайные по всей карте, подальше от окопов, пехоты и целей */
  findSpots() {
    const bad = [], trench = [], troop = [], veh = [];
    /* техника: стоянки и точки маршрутов — до них не ближе 220 м */
    for (const v of this.spawn.veh) { veh.push([v.x, v.z]); if (v.path) for (let i = 0; i < v.path.length - 1; i++) { const a = v.path[i], b = v.path[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40); for (let k = 0; k <= n; k++) veh.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } }
    for (const o of this.objs) if (o.target && o.c) bad.push([o.c[0], o.c[2]]);
    for (const t of this.spawn.troops) (t.trench ? trench : troop).push([t.x, t.z]);
    const far = (x, z, tr) => !bad.some(b => Math.hypot(x - b[0], z - b[1]) < 150) && !veh.some(b => Math.hypot(x - b[0], z - b[1]) < tr + 30) && !trench.some(b => Math.hypot(x - b[0], z - b[1]) < tr) && !troop.some(b => Math.hypot(x - b[0], z - b[1]) < 110);
    let tr = 190;
    for (let pass = 0; pass < 3; pass++, tr -= 30) {
    this.spots = this.launches.filter(L => far(L.x, L.z, tr));
    const E = this.HALF - 50;
    for (let gx = -E; gx <= E; gx += 160) for (let gz = -E; gz <= E; gz += 160) {
      for (let k = 0; k < 10; k++) {
        const x = clamp(gx + this.rr(-75, 75), -E, E), z = clamp(gz + this.rr(-75, 75), -E, E);
        if (this.spots.some(L => Math.hypot(x - L.x, z - L.z) < 150)) continue;
        if (!far(x, z, tr)) continue;
        if (this.roadDist(x, z) < 14 || !this.footFree(x, z, 12) || this.sampleW(x, z) < this.WATER + 1.5) continue;
        const n = this.normal ? this.normal(x, z) : [0, 1, 0];
        if (n[1] < 0.93) continue;
        const d = this.district(x, z);
        this.spots.push({ x, z, yaw: Math.atan2(x, z), name: d.name });
        break;
      }
    }
    if (this.spots.length >= 8) break;
    }
    const cnt = {};
    for (const L of this.spots) { const d = this.district(L.x, L.z); L.dist = d.name; cnt[d.name] = (cnt[d.name] || 0) + 1; L.name = d.name + ' · позиция ' + cnt[d.name]; }
  },
  /* пехота по всей карте: одиночки и пары в патрулях, без кучек и подальше от позиций оператора */
  scatterTroops() {
    const E = this.HALF - 30;
    let n = 0;
    for (let k = 0; k < 2500 && n < 150; k++) {
      const x = this.rr(-E, E), z = this.rr(-E, E);
      if (this.sampleW(x, z) < this.WATER + 1.2 || !this.footFree(x, z, 2)) continue;
      if (this.spots.some(L => Math.hypot(x - L.x, z - L.z) < 140)) continue;
      if (this.spawn.troops.some(t => Math.hypot(x - t.x, z - t.z) < 32)) continue;
      const a = this.rr(0, 6.28), len = this.rr(30, 70), ex = clamp(x + Math.cos(a) * len, -E, E), ez = clamp(z + Math.sin(a) * len, -E, E);
      const path = this.r() < 0.55 && this.footFree(ex, ez, 2) && this.sampleW(ex, ez) > this.WATER + 1.2 ? [[x, z], [ex, ez]] : null;
      this.spawn.troops.push({ x, z, path, roam: true, n: this.r() < 0.3 ? 2 : 1 });
      n++;
    }
  },
  crossroads() {
    this.dist = null;
    this.gasStation(-34, -30, Math.PI / 2);
    this.house(34, -34, -Math.PI / 2, { w: 12, d: 9, roof: 'flat', bigWin: true, wall: [0.86, 0.84, 0.78], roofc: [0.32, 0.34, 0.36], name: 'Кафе у трассы', noChimney: true, sign: [0.2, 0.5, 0.3] });
    this.beginObj('checkpoint', { name: 'Блокпост на трассе', mil: true, target: { score: 150 } });
    this.bags([18, 22], [18, 34], 1.3); this.bags([-18, -60], [-18, -48], 1.3);
    this.endObj();
    this.house(26, 40, 0, { w: 3, d: 3, roof: 'flat', win: 0.6, name: 'Будка поста', noChimney: true, hp: 40, mil: true });
    this.spawn.troops.push({ x: 22, z: 30 }, { x: -22, z: -54 });
    this.spawn.veh.push({ kind: 'truck', x: 0, z: -300, yaw: 0, path: [[0, -760], [0, 760]] });
    this.spawn.veh.push({ kind: 'apc', x: -300, z: 0, yaw: Math.PI / 2, path: [[-760, 0], [760, 0]] });
    for (const p of [[60, 120], [-120, -70], [110, -160]]) this.house(p[0], p[1], this.rr(0, 6), { yard: true, name: 'Частный дом' });
    this.trench(this.zig(24, 62, 90, 62, 4, 4), { check: true });
    this.trench(this.zig(-24, -70, -90, -70, 4, 4), { check: true });
    this.trench(this.zig(-70, 40, -70, 110, 4, 4), { check: true });
    this.trench(this.zig(70, -50, 70, -120, 4, 4), { check: true });
    if (this.footFree(-92, 90, 5)) this.dugout(-92, 90, 0.3);
  },
  lampsBake() {
    for (const r of this.roads) {
      if (r.type !== 'asphalt') continue;
      let acc = 0;
      for (let j = 0; j < r.p.length - 1; j++) {
        const a = r.p[j], b = r.p[j + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        acc += L;
        if (acc < 42) continue;
        acc = 0;
        const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, side = (j / 7 | 0) % 2 ? 1 : -1;
        const x = a[0] - dz * (r.w / 2 + 1.4) * side, z = a[1] + dx * (r.w / 2 + 1.4) * side;
        if (Math.abs(x) > this.HALF - 20 || Math.abs(z) > this.HALF - 20 || !this.footFree(x, z, 0.8)) continue;
        const g = this.sampleW(x, z), yaw = Math.atan2(dx, dz);
        this.beginObj('lamp', { name: 'Фонарь' });
        const pole = this.piece([x, g + 3.5, z], QY(yaw), [0.18, 7, 0.18], [0.42, 0.44, 0.46], { hp: 25, role: 'wall' });
        this.piece(V.add([x, g + 6.9, z], [dz * 0.8 * side, 0, -dx * 0.8 * side]), QY(yaw), [0.12, 0.12, 1.6], [0.42, 0.44, 0.46], { hp: 15, role: 'roof', below: pole, decor: () => { this.add(V.add([x, g + 6.8, z], [dz * 1.5 * side, 0, -dx * 1.5 * side]), QY(yaw), [0.5, 0.14, 0.3], WIN_W, false); } });
        this.endObj();
      }
    }
  },
  launchPad(p) {
    const g = this.sampleW(p.x, p.z);
    p.y = g;
    const q = QY(p.yaw), L = (lx, lz) => { const v = Q.rot(q, [lx, 0, lz]); return [p.x + v[0], p.z + v[2]]; };
    this.add([p.x, g + 0.4, p.z], q, [3, 0.8, 2], [0.36, 0.4, 0.3], true);
    const box = L(2.5, 1); this.add([box[0], g + 0.8, box[1]], q, [1.4, 1.6, 1.4], [0.3, 0.34, 0.26], true);
    const m = L(-2, -1.5); this.add([m[0], g + 3.5, m[1]], Q0, [0.1, 7, 0.1], [0.24, 0.24, 0.22], true);
    this.add([m[0], g + 6.9, m[1]], QY(p.yaw), [0.9, 0.2, 0.2], [0.24, 0.24, 0.22], false);
    const net = L(0, 3); this.add([net[0], g + 2.2, net[1]], q, [6, 0.06, 5], this.season.snow ? [0.82, 0.84, 0.86] : [0.3, 0.34, 0.22], false);
    for (const s of [[-3, 0.6], [3, 0.6], [-3, 5.4], [3, 5.4]]) { const c = L(s[0], s[1]); this.add([c[0], g + 1.1, c[1]], Q0, [0.1, 2.2, 0.1], [0.3, 0.26, 0.2], false); }
    this.bags(L(-3.5, -3), L(3.5, -3), 0.9);
  },
  streetHouses(road, from, to, side, gap, set) {
    const r = this.roads[this.dist.rbase + road];
    const pts = r.pts;
    for (let s = from; s < to; s += gap + this.rr(-3, 4)) {
      let acc = 0, a = pts[0], b = pts[1];
      for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (acc + l >= s) { a = pts[i]; b = pts[i + 1]; break; } acc += l; }
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = clamp((s - acc) / L, 0, 1);
      const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, px = -dz * side, pz = dx * side;
      const x = lerp(a[0], b[0], t) + px * (set || 15) - this.ox, z = lerp(a[1], b[1], t) + pz * (set || 15) - this.oz;
      if (!this.footFree(x, z, 7) || this.roadDist(x, z) < 8 || (this.WATER > WATER_NONE && this.sample(x, z) < this.WATER + 1)) continue;
      const yaw = Math.atan2(-px, -pz);
      const two = this.r() < 0.22;
      this.house(x, z, yaw, { floors: two ? 2 : 1, yard: this.r() < 0.75, name: 'Частный дом' });
      if (this.r() < 0.4) { const v = Q.rot(QY(yaw), [this.rr(-5, 5), 0, -9]); if (this.footFree(x + v[0], z + v[2], 2.5)) this.house(x + v[0], z + v[2], yaw, { w: 3.5, d: 4, roof: 'flat', win: 0, door: false, name: 'Сарай', noChimney: true, hp: 40 }); }
      if (this.r() < 0.5) { const v = Q.rot(QY(yaw), [this.rr(-8, 8), 0, 10]); if (this.footFree(x + v[0], z + v[2], 2)) this.tree(x + v[0], z + v[2], 'leaf', this.rr(0.7, 1)); }
    }
  },
  gasStation(x, z, yaw) {
    const q = QY(yaw), g = this.sample(x, z);
    const L = (lx, lz) => { const v = Q.rot(q, [lx, 0, lz]); return [x + v[0], z + v[2]]; };
    this.add([x, g + 0.08, z], q, [22, 0.16, 26], [0.45, 0.45, 0.44], false);
    const obj = this.beginObj('fuel', { name: 'АЗС', fuel: true, mil: false });
    const pil = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = L(sx * 5, sz * 6); pil.push(this.piece([p[0], g + 2.6, p[1]], q, [0.5, 5.2, 0.5], [0.85, 0.85, 0.84], { hp: 80 })); }
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) { const p = L(-3.25 + i * 6.5, -5 + k * 5); this.piece([p[0], g + 5.4, p[1]], q, [6.5, 0.5, 5], [0.92, 0.92, 0.9], { hp: 60, role: 'roof', below: pil[i * 2 + (k > 1 ? 1 : 0)], decor: () => { this.add([p[0], g + 5.1, p[1]], q, [6.4, 0.1, 4.9], [4.9, 4.9, 4.85], false); } }); }
    const sp = L(0, -6.2); this.add([sp[0], g + 5.4, sp[1]], q, [13.5, 0.9, 0.2], [0.85, 0.2, 0.15], false);
    for (const lz of [-3, 3]) { const p = L(0, lz); this.add([p[0], g + 0.2, p[1]], q, [1.4, 0.4, 3.4], [0.6, 0.6, 0.58], true); for (const lx of [-0.4, 0.4]) { const pp = L(lx, lz); this.piece([pp[0], g + 1.1, pp[1]], q, [0.6, 1.5, 1], [0.9, 0.22, 0.16], { hp: 30, role: 'misc', decor: () => { this.add([pp[0], g + 1.4, pp[1]], q, [0.62, 0.4, 0.7], [4.9, 4.9, 4.8], false); } }); } }
    const t = L(6, 10); this.piece([t[0], g + 0.6, t[1]], q, [3, 1.2, 6], [0.6, 0.62, 0.6], { hp: 40, role: 'misc' });
    this.endObj();
    void obj;
    const k = L(0, 12);
    this.house(k[0], k[1], yaw + Math.PI, { w: 10, d: 7, roof: 'flat', bigWin: true, wall: [0.92, 0.92, 0.9], roofc: [0.85, 0.2, 0.15], name: 'Магазин АЗС', noChimney: true, sign: [0.85, 0.2, 0.15] });
    const sg = L(10, -11);
    this.add([sg[0], g + 4, sg[1]], q, [0.35, 8, 0.35], [0.7, 0.7, 0.7], true);
    this.add([sg[0], g + 7.4, sg[1]], q, [2.6, 2.2, 0.3], [0.85, 0.2, 0.15], false);
    for (let i = 0; i < 3; i++) this.add([sg[0], g + 6.6 + i * 0.55, sg[1] + 0.01], q, [2.2, 0.36, 0.32], [4.95, 4.95, 4.9], false);
  },
  layVillage() {
    const winter = this.map.season === 'winter';
    this.streetHouses(0, 20, 780, 1, 20); this.streetHouses(0, 20, 780, -1, 20);
    this.streetHouses(2, 10, 540, 1, 21); this.streetHouses(2, 10, 540, -1, 21);
    this.streetHouses(3, 10, 540, 1, 21); this.streetHouses(3, 10, 540, -1, 21);
    this.streetHouses(1, 30, 300, 1, 22); this.streetHouses(1, 500, 760, -1, 22);
    this.gasStation(250, -26, Math.PI);
    this.house(56, 22, Math.PI, { w: 14, d: 9, roof: 'flat', bigWin: true, wall: [0.82, 0.8, 0.74], roofc: [0.3, 0.32, 0.36], name: 'Магазин', noChimney: true, sign: [0.2, 0.42, 0.7] });
    this.house(-60, -150, 0, { w: 30, d: 11, floors: 2, roof: 'flat', wall: [0.86, 0.78, 0.62], roofc: [0.4, 0.42, 0.44], name: 'Школа', noChimney: true, win: 0.8 });
    this.add([-60, this.sample(-60, -168) + 0.06, -170], Q0, [34, 0.1, 20], [0.4, 0.4, 0.4], false);
    for (let i = 0; i < 6; i++) this.house(150 + i * 4.2, 150, 0, { w: 4, d: 6.5, roof: 'flat', win: 0, door: false, wall: [0.62, 0.62, 0.6], roofc: [0.35, 0.36, 0.38], name: 'Гараж', noChimney: true, hp: 50 });
    const fx = -270, fz = -240;
    const barn = this.house(fx, fz, 0.1, { w: 14, d: 34, wall: [0.62, 0.22, 0.16], roofc: [0.35, 0.35, 0.36], name: 'Ферма', noChimney: true, hp: 80, win: 0.2 });
    barn.target = null;
    this.house(fx + 30, fz + 10, 0.1, { w: 12, d: 24, wall: [0.7, 0.66, 0.6], roofc: [0.4, 0.4, 0.42], name: 'Склад на ферме', noChimney: true, hp: 70, win: 0.1, target: { score: 400, ammo: true }, mil: true });
    for (let i = 0; i < 3; i++) this.tank(fx - 22, fz - 20 + i * 11, 3.2, 12, [0.72, 0.74, 0.76], { name: 'Силос', hp: 80 });
    const wtx = -150, wtz = 180, wg = this.sample(wtx, wtz);
    this.beginObj('wtower', { name: 'Водонапорная башня' });
    const legs = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(this.piece([wtx + sx * 2.2, wg + 7, wtz + sz * 2.2], Q0, [0.5, 14, 0.5], [0.45, 0.42, 0.4], { hp: 60 }));
    this.piece([wtx, wg + 16.5, wtz], Q0, [6, 5, 6], [0.56, 0.6, 0.62], { hp: 120, below: legs[0], role: 'roof' });
    this.piece([wtx, wg + 16.5, wtz], QY(0.785), [6, 5, 6], [0.56, 0.6, 0.62], { hp: 120, below: legs[3], role: 'roof' });
    this.endObj();
    this.add([36, this.sample(46, 16) + 1.4, 16], Q0, [4, 0.15, 1.6], [0.5, 0.56, 0.6], false);
    this.poles([[-390, 22], [0, 22], [390, 20]], 35);
    this.poles([[46, -390], [44, 0], [48, 390]], 35);
    for (let i = 0; i < 14; i++) { const x = this.rr(-300, 300), z = this.pick([-12, 14, -86, 112]) + this.rr(-1, 1); if (this.footFree(x, z, 3) && Math.abs(x - 30) > 12) this.car(x, z, Math.PI / 2 + (this.r() < 0.5 ? 0 : Math.PI)); }
    this.treeLine([-390, -330], [390, -330], 9, 2);
    this.treeLine([330, -320], [330, 320], 9, 2);
    // военное
    this.beginObj('checkpoint', { name: 'Блокпост', mil: true, target: { score: 150 } });
    this.bags([330, -16], [330, -6], 1.3); this.bags([330, 14], [330, 24], 1.3); this.bags([322, -16], [330, -16], 1.3);
    this.endObj();
    this.house(318, -22, Math.PI / 2, { w: 3, d: 3, roof: 'flat', win: 0.6, name: 'Будка КПП', noChimney: true, hp: 40, mil: true });
    for (let i = 0; i < 3; i++) { const x = 60 + i * 40, z = -290; this.net(x, z, 0.2, 9, 11, 3); this.spawn.veh.push({ kind: 'howitzer', x, z, yaw: Math.PI + 0.2 }); this.bags([x - 7, z + 7], [x + 7, z + 7], 0.9); this.spawn.troops.push({ x: x + 4, z: z + 3 }); }
    this.spawn.veh.push({ kind: 'truck', x: 180, z: -300, yaw: 0.3 });
    this.spawn.veh.push({ kind: 'ammo', x: 100, z: -312, yaw: 0 });
    this.spawn.veh.push({ kind: 'fuel', x: 258, z: -14, yaw: Math.PI / 2 });
    this.spawn.veh.push({ kind: 'ew', x: -40, z: -176, yaw: 0.4 });
    this.spawn.veh.push({ kind: 'apc', x: -94, z: 120, yaw: 0.1 });
    this.spawn.veh.push({ kind: 'apc', x: 120, z: -112, yaw: 1.4 });
    this.spawn.veh.push({ kind: 'tank', x: 300, z: 250, yaw: Math.PI });
    this.net(300, 250, 0, 7, 10, 3.2);
    this.spawn.veh.push({ kind: 'truck', x: 0, z: 0, yaw: Math.PI / 2, path: [[-200, -4], [0, 6], [200, -6]] });
    this.spawn.veh.push({ kind: 'truck', x: 30, z: -200, yaw: 0, path: [[26, -300], [30, 0], [36, 150]] });
    this.spawn.veh.push({ kind: 'decoy', x: 200, z: 200, yaw: 0.6 });
    this.spawn.veh.push({ kind: 'radar', x: -300, z: 40, yaw: 0 });
    for (let i = 0; i < 8; i++) this.spawn.troops.push({ x: this.rr(-150, 250), z: this.pick([-14, 16, -88, 110]) });
    if (winter) this.spawn.veh.push({ kind: 'ew', x: 320, z: 200, yaw: 1 });
    this.trench(this.zig(-270, -250, -40, -258, 8, 5), { check: true });
    this.trench(this.zig(305, -170, 300, 170, 10, 5), { check: true });
    this.trench(this.zig(-330, 120, -330, 260, 5, 4), { check: true });
    for (const d of [[-150, -272], [322, -40], [322, 90], [-352, 190]]) if (this.footFree(d[0], d[1], 5)) this.dugout(d[0], d[1], this.rr(0, 6));
  },
  layBase() {
    const fc = [0.66, 0.66, 0.64];
    this.beginObj('fence', { name: 'Забор части', mil: true });
    const ring = [[-220, -180], [220, -180], [220, 180], [12, 180], [-12, 180], [-220, 180], [-220, -180]];
    for (let i = 0; i < ring.length - 1; i++) {
      if (i === 3) continue;
      const a = ring[i], b = ring[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 3);
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); this.piece([x, this.sample(x, z) + 1.4, z], QY(yaw + Math.PI / 2), [3, 2.8, 0.25], fc, { hp: 110, role: 'wall' }); }
    }
    this.endObj();
    for (const c of [[-215, -175], [215, -175], [215, 175], [-215, 175]]) this.watchtower(c[0], c[1]);
    this.house(22, 190, 0, { w: 5, d: 4, roof: 'flat', win: 0.7, name: 'КПП', noChimney: true, mil: true, hp: 60 });
    for (let i = 0; i < 3; i++) this.house(-120, -130 + i * 34, Math.PI / 2, { w: 11, d: 40, roof: 'gable', pitch: 0.3, wall: [0.78, 0.76, 0.66], roofc: [0.36, 0.42, 0.34], name: 'Казарма', mil: true, target: { score: 300 }, win: 0.6, hp: 80 });
    this.house(70, -120, 0, { w: 22, d: 12, floors: 2, roof: 'flat', wall: [0.82, 0.8, 0.72], roofc: [0.4, 0.42, 0.4], name: 'Штаб', mil: true, target: { score: 500 }, win: 0.7, noChimney: true, hp: 90 });
    this.lattice(100, -150, 32, 2.2, [0.6, 0.6, 0.6]);
    for (const z of [30, 100]) this.house(130, z, Math.PI / 2, { w: 22, d: 34, floors: 1, fh: 4, roof: 'arch', wall: [0.5, 0.54, 0.48], roofc: [0.42, 0.46, 0.4], name: 'Ангар', mil: true, target: { score: 350 }, win: 0, door: false, noChimney: true, hp: 100 });
    const pg = this.sample(-90, 80);
    for (let i = 0; i < 2; i++) {
      this.beginObj('shelter', { name: 'Навес автопарка', mil: true });
      const z = 60 + i * 34;
      const pil = [];
      for (let k = 0; k < 5; k++) for (const s of [-1, 1]) pil.push(this.piece([-130 + k * 20, pg + 2.5, z + s * 7], Q0, [0.4, 5, 0.4], [0.55, 0.55, 0.55], { hp: 60 }));
      for (let k = 0; k < 4; k++) this.piece([-120 + k * 20, pg + 5.2, z], Q0, [20.4, 0.3, 15], [0.4, 0.46, 0.4], { hp: 70, role: 'roof', below: pil[k * 2] });
      this.endObj();
      for (let k = 0; k < 4; k++) this.spawn.veh.push({ kind: this.pick(['truck', 'apc', 'apc', 'tank', 'mlrs']), x: -125 + k * 20, z, yaw: Math.PI / 2 });
    }
    for (let i = 0; i < 4; i++) this.tank(-175 + (i % 2) * 18, 120 + Math.floor(i / 2) * 18, 5, 6, [0.56, 0.6, 0.5], { name: 'Склад ГСМ', fuel: true, target: { score: 250 }, mil: true, hp: 80 });
    this.bags([-196, 100], [-150, 100], 1.4, { col: [0.45, 0.4, 0.3] });
    for (let i = 0; i < 3; i++) this.dugout(170 + i * 14, -145, Math.PI, 'Хранилище БК');
    this.objs.slice(-3).forEach(o => { o.target = { score: 300, ammo: true }; });
    const hg = this.sample(0, 40);
    this.add([0, hg + 0.1, 40], Q0, [24, 0.2, 24], [0.42, 0.44, 0.42], false);
    for (let a = 0; a < 6; a++) this.add([Math.cos(a) * 7, hg + 0.22, 40 + Math.sin(a) * 7], QY(a), [3, 0.05, 0.6], [0.95, 0.95, 0.9], false);
    this.spawn.veh.push({ kind: 'heli', x: 0, z: 40, yaw: 0.3 });
    this.spawn.veh.push({ kind: 'radar', x: -190, z: -150, yaw: 0 });
    this.spawn.veh.push({ kind: 'ew', x: 0, z: -150, yaw: 0 });
    this.spawn.veh.push({ kind: 'ew', x: 175, z: 150, yaw: 1.2 });
    this.spawn.veh.push({ kind: 'fuel', x: -150, z: 140, yaw: 0 });
    this.spawn.veh.push({ kind: 'truck', x: 0, z: 150, yaw: 0, path: [[0, 170], [0, -160], [-200, -160], [-200, 0], [0, 0]] });
    this.spawn.veh.push({ kind: 'decoy', x: 60, z: 140, yaw: 0.4 });
    this.spawn.veh.push({ kind: 'decoy', x: -60, z: -40, yaw: 1.4 });
    for (let i = 0; i < 12; i++) this.spawn.troops.push({ x: this.rr(-180, 180), z: this.rr(-150, 150) });
    const sx = [[-300, 240], [-270, 250], [-240, 236], [-310, 320], [-260, 330]];
    for (const s of sx) if (this.footFree(s[0], s[1], 7)) this.house(s[0], s[1], this.rr(0, 6), { yard: true });
    this.treeLine([-390, -260], [390, -260], 8, 3);
    this.treeLine([280, -250], [280, 250], 8, 2);
    this.treeLine([-280, -250], [-280, 200], 8, 2);
    this.trench(this.zig(-250, -160, -250, 160, 10, 5), { check: true });
    this.trench(this.zig(-170, 255, -30, 255, 5, 4), { check: true });
    this.trench(this.zig(30, 255, 170, 255, 5, 4), { check: true });
    this.trench(this.zig(250, -160, 250, 160, 10, 5), { check: true });
    for (const d of [[-268, -60], [-268, 80], [100, 272], [268, 0]]) if (this.footFree(d[0], d[1], 5)) this.dugout(d[0], d[1], this.rr(0, 6));
  },
  layFront() {
    for (const x of [-220, -60, 100, 330]) this.treeLine([x, -390], [x, 390], 7, x === 100 ? 2 : 1);
    for (const z of [-200, 200]) this.treeLine([-390, z], [390, z], 7, 1);
    const tl = [];
    for (let z = -330; z <= 330; z += 36) tl.push([180 + ((z / 36) % 2 === 0 ? 0 : 9), z]);
    this.trench(tl);
    for (const br of [[[180, -150], [212, -140]], [[189, -6], [225, 10], [240, 50]], [[180, 150], [215, 160]]]) this.trench(br);
    for (const d of [[205, -120], [222, 30], [205, 175], [230, -260], [235, 260], [200, 80]]) this.dugout(d[0], d[1], Math.PI / 2 + this.rr(-0.3, 0.3));
    for (const m of [[172, -40], [172, 90], [172, -220]]) { this.bags([m[0] - 3, m[1] - 2], [m[0] - 3, m[1] + 2], 1.2); }
    const hz = [[-10, 150], [20, 170], [-30, 180], [10, 130], [40, 145]];
    for (const h of hz) {
      const ob = this.house(h[0], h[1], this.rr(0, 6), { yard: this.r() < 0.5, name: 'Разбитый дом' });
      for (const pc of ob.pieces) if (this.r() < 0.35) { pc.dead = true; pc.col.dead = true; for (const b of pc.decor) b.dead = true; }
    }
    this.add([0, this.sample(0, 160) + 0.1, 160], Q0, [60, 0.1, 50], [0.32, 0.28, 0.22], false);
    for (let i = 0; i < 3; i++) this.car(this.rr(-40, 40), this.rr(120, 190), this.rr(0, 6), [0.14, 0.12, 0.1]);
    for (const v of [['tank', 100, -90], ['apc', 96, 60], ['truck', 104, 220], ['apc', 330, -150], ['mlrs', 335, 100]]) { this.spawn.veh.push({ kind: v[0], x: v[1], z: v[2], yaw: Math.PI / 2 }); this.net(v[1], v[2], 0, 6, 9, 3.2); }
    for (let i = 0; i < 3; i++) { const x = 300 + i * 22, z = -320 + i * 10; this.net(x, z, 0.4, 9, 11, 3); this.spawn.veh.push({ kind: 'howitzer', x, z, yaw: -Math.PI / 2 }); this.spawn.troops.push({ x: x - 3, z: z + 4 }); }
    this.spawn.veh.push({ kind: 'ammo', x: 345, z: -290, yaw: 0 });
    this.spawn.veh.push({ kind: 'ew', x: 300, z: 20, yaw: 0 });
    this.spawn.veh.push({ kind: 'fuel', x: 250, z: 300, yaw: 0, path: [[250, 300], [255, -300]] });
    this.spawn.veh.push({ kind: 'decoy', x: 120, z: -260, yaw: 1 });
    this.spawn.veh.push({ kind: 'decoy', x: 340, z: 0, yaw: 2 });
    this.spawn.veh.push({ kind: 'radar', x: 360, z: 330, yaw: 0 });
  },
  layIndustry() {
    for (let i = 0; i < 6; i++) this.tank(200 + (i % 3) * 30, -330 + Math.floor(i / 3) * 34, 9, 11, [0.82, 0.82, 0.78], { name: 'Резервуар', fuel: true, target: { score: 300 }, hp: 140 });
    this.bags([180, -350], [180, -260], 1.6, { col: [0.5, 0.44, 0.34] });
    for (let i = 0; i < 4; i++) this.house(-200 + (i % 2) * 70, -60 + Math.floor(i / 2) * 60, 0, { w: 40, d: 20, fh: 6, roof: 'gable', pitch: 0.18, wall: [0.62, 0.64, 0.66], roofc: [0.45, 0.48, 0.5], name: i === 1 ? 'Склад с техникой' : 'Склад', target: i === 1 ? { score: 400, ammo: true } : null, mil: i === 1, win: 0.15, noChimney: true, hp: 90 });
    this.house(-120, 200, 0, { w: 50, d: 20, floors: 2, fh: 4, roof: 'flat', wall: [0.7, 0.56, 0.44], roofc: [0.38, 0.38, 0.4], name: 'Цех', win: 0.7, noChimney: true, hp: 100 });
    const cg = this.sample(-90, 225);
    this.beginObj('stack', { name: 'Заводская труба' });
    let below = null;
    for (let i = 0; i < 10; i++) below = this.piece([-90, cg + 3 + i * 4, 225], QY(i * 0.4), [3.4 - i * 0.12, 4.02, 3.4 - i * 0.12], i % 4 === 3 ? [0.8, 0.25, 0.2] : [0.62, 0.42, 0.34], { hp: 120, below });
    this.endObj();
    this.smokers.push({ pc: below, p: this.wp([-90, cg + 42, 225]), big: true });
    const sx = 140, sz = 160;
    this.add([sx, this.sample(sx, sz) + 0.06, sz], Q0, [40, 0.12, 30], [0.5, 0.48, 0.44], false);
    this.beginObj('substation', { name: 'Подстанция', target: { score: 350 }, fuel: true });
    for (let i = 0; i < 3; i++) { const g = this.sample(sx - 12 + i * 12, sz); const pc = this.piece([sx - 12 + i * 12, g + 1.6, sz], Q0, [4, 3.2, 3], [0.46, 0.5, 0.46], { hp: 70 }); this.piece([sx - 12 + i * 12, g + 4.2, sz], Q0, [0.4, 2, 0.4], [0.75, 0.6, 0.4], { hp: 20, below: pc }); }
    this.endObj();
    this.lattice(sx + 18, sz - 10, 22, 2, [0.6, 0.6, 0.62]);
    const rz = -150;
    for (let x = -390; x < 390; x += 6) { const g = this.sample(x, rz); for (const s of [-0.75, 0.75]) this.add([x, g + 0.15, rz + s], Q0, [6.1, 0.15, 0.12], [0.4, 0.38, 0.36], false); this.add([x, g + 0.06, rz], Q0, [0.5, 0.1, 2.4], [0.36, 0.28, 0.2], false); }
    for (let i = 0; i < 7; i++) {
      const x = -200 + i * 16, g = this.sample(x, rz);
      const isTank = i % 2 === 0;
      this.beginObj('wagon', { name: isTank ? 'Цистерна' : 'Вагон', fuel: isTank, target: isTank ? { score: 120 } : null });
      if (isTank) { this.piece([x, g + 2.2, rz], Q0, [14, 2.6, 2.8], [0.2, 0.2, 0.22], { hp: 80 }); this.piece([x, g + 2.2, rz], Q.axis([1, 0, 0], 0.785), [14, 2.6, 2.6], [0.2, 0.2, 0.22], { hp: 80 }); }
      else this.piece([x, g + 2.4, rz], Q0, [14, 3.4, 3], [0.45, 0.26, 0.2], { hp: 80 });
      this.endObj();
    }
    for (let i = 0; i < 6; i++) this.house(60 + i * 4.2, 70, 0, { w: 4, d: 6.5, roof: 'flat', win: 0, door: false, wall: [0.6, 0.6, 0.58], roofc: [0.35, 0.36, 0.38], name: 'Гараж', noChimney: true, hp: 50 });
    this.gasStation(70, -30, 0);
    for (const h of [[-300, 280], [-270, 300], [-330, 310], [-240, 270], [-300, 340]]) if (this.footFree(h[0], h[1], 7)) this.house(h[0], h[1], this.rr(0, 6), { yard: true });
    this.poles([[-390, 14], [390, 14]], 36);
    this.spawn.veh.push({ kind: 'truck', x: -165, z: -20, yaw: 0 }, { kind: 'apc', x: -150, z: 20, yaw: 0.4 }, { kind: 'mlrs', x: 230, z: -220, yaw: 1.5 });
    this.spawn.veh.push({ kind: 'fuel', x: 160, z: -260, yaw: 0 }, { kind: 'ew', x: -60, z: 120, yaw: 0 }, { kind: 'radar', x: 300, z: 300, yaw: 0 });
    this.spawn.veh.push({ kind: 'tank', x: 20, z: 300, yaw: Math.PI }, { kind: 'decoy', x: 250, z: 100, yaw: 0.3 }, { kind: 'ammo', x: -200, z: 20, yaw: 0 });
    this.spawn.veh.push({ kind: 'truck', x: 0, z: -300, yaw: 0, path: [[0, -390], [0, 390]] });
    for (let i = 0; i < 8; i++) this.spawn.troops.push({ x: this.rr(-220, 220), z: this.rr(-80, 160) });
    this.trench(this.zig(150, -250, 330, -250, 7, 4), { check: true });
    this.trench(this.zig(-340, -200, -340, -40, 6, 4), { check: true });
    this.trench(this.zig(-200, 230, 0, 240, 7, 4), { check: true });
    for (const d of [[240, -270], [-360, -120], [-100, 262]]) if (this.footFree(d[0], d[1], 5)) this.dugout(d[0], d[1], this.rr(0, 6));
  },
  scatterTrees() {
    const step = this.low ? 30 : 22, E = this.HALF - 12;
    for (let x = -E; x < E; x += step) for (let z = -E; z < E; z += step) {
      const jx = x + this.rr(-8, 8), jz = z + this.rr(-8, 8);
      const n = fbm(jx * 0.008 + 3, jz * 0.008, 2);
      if (n < 0.56 || this.r() > (n - 0.5) * 2.2) continue;
      if (this.roadDist(jx, jz) < 9 || !this.footFree(jx, jz, 3)) continue;
      if (this.sampleW(jx, jz) < this.WATER + 0.8) continue;
      if (this.spots.some(L => Math.hypot(jx - L.x, jz - L.z) < 18)) continue;
      this.tree(jx, jz, this.r() < (this.seasonId === 'winter' ? 0.6 : 0.3) ? 'pine' : 'leaf', this.rr(0.8, 1.3));
    }
  },
  /* ---------- цвет земли и сборка чанков ---------- */
  tint(x, z, h, ny) {
    const S = this.season;
    const g = hash2(Math.floor(x / 5), Math.floor(z / 5)), g2 = vnoise(x * 0.025, z * 0.025);
    if (h < this.WATER + 0.3) return S.snow ? [0.7, 0.74, 0.8] : [0.42, 0.4, 0.3];
    if (h < this.WATER + 1.3) return S.snow ? [0.86, 0.88, 0.9] : [0.6, 0.55, 0.4];
    if (ny < 0.82) return S.snow ? [0.78, 0.8, 0.84] : [0.46 + g * 0.04, 0.4, 0.32];
    const D = this.district(x, z), L = D.id, lx = x - D.ox, lz = z - D.oz;
    if (Math.hypot(x, z) < 70 && !S.snow) return [0.44 + g * 0.05, 0.43 + g2 * 0.05, 0.32];
    if ((L === 'front' || L === 'village') && S.fields) {
      const fi = Math.floor((x + 1000) / 160), fk = Math.floor((z + 1000) / 200);
      const ph = hash2(fi + this.map.seed, fk);
      if (L === 'front' || Math.hypot(lx - 30, lz) > 300) {
        const f = S.fields[Math.floor(ph * S.fields.length)];
        const stripe = S.snow ? 0 : (Math.sin((x * 0.7 + z * 0.3) * 0.9) > 0.6 ? 0.04 : 0);
        return [f[0] + g * 0.03 - stripe, f[1] + g * 0.03 - stripe, f[2]];
      }
    }
    if ((L === 'base' || L === 'industry') && Math.abs(lx) < 230 && Math.abs(lz) < 200 && !S.snow) return [0.44 + g * 0.05, 0.43 + g2 * 0.05, 0.3];
    const dry = g2 * 0.6 + g * 0.4;
    const c = S.grass[Math.floor(dry * S.grass.length * 0.999)];
    if (dry > 0.72) return [S.dry[0] + g * 0.03, S.dry[1], S.dry[2]];
    return [c[0] + g * 0.04, c[1] + g * 0.05, c[2] + g * 0.02];
  },
  bake() {
    const N = this.N, C = this.CELL, CH = this.CH;
    this.vnrm = new Float32Array((N + 1) * (N + 1) * 3); this.vcol = new Float32Array((N + 1) * (N + 1) * 3);
    this.scar = new Float32Array((N + 1) * (N + 1));
    this.shade(0, 0, N, N);
    const NC = this.NC = Math.ceil(N / CH);
    this.buckets = Array.from({ length: NC * NC }, () => []);
    for (const b of this.rb) this.bucket(b);
    Render.clearChunks();
    this.triCount = 0;
    const size = CH * C;
    for (let ck = 0; ck < NC; ck++) for (let ci = 0; ci < NC; ci++) {
      const arr = this.chunkData(ck * NC + ci);
      this.triCount += arr.length / 27;
      Render.addChunk(arr, -this.HALF + (ci + 0.5) * size, -this.HALF + (ck + 0.5) * size, size * 0.7072 + 30);
    }
  },
  shade(i0, k0, i1, k1) {
    const N = this.N, C = this.CELL, H = this.H;
    const hAt = (i, k) => H[this.gi(clamp(i, 0, N), clamp(k, 0, N))];
    for (let k = Math.max(0, k0); k <= Math.min(N, k1); k++) for (let i = Math.max(0, i0); i <= Math.min(N, i1); i++) {
      const n = V.norm([hAt(i - 1, k) - hAt(i + 1, k), 2 * C, hAt(i, k - 1) - hAt(i, k + 1)]);
      const id = this.gi(i, k);
      this.vnrm[id * 3] = n[0]; this.vnrm[id * 3 + 1] = n[1]; this.vnrm[id * 3 + 2] = n[2];
      const x = -this.HALF + i * C, z = -this.HALF + k * C;
      let c = this.tint(x, z, H[id], n[1]);
      const sc = this.scar[id];
      if (sc > 0) c = [lerp(c[0], 0.16, sc), lerp(c[1], 0.13, sc), lerp(c[2], 0.1, sc)];
      const ao = clamp(1 + (hAt(i, k) * 4 - hAt(i - 2, k) - hAt(i + 2, k) - hAt(i, k - 2) - hAt(i, k + 2)) * 0.03, 0.75, 1.08);
      this.vcol[id * 3] = c[0] * ao; this.vcol[id * 3 + 1] = c[1] * ao; this.vcol[id * 3 + 2] = c[2] * ao;
    }
  },
  bucket(b) {
    const size = this.CH * this.CELL, NC = this.NC;
    const ci = clamp(Math.floor((b.p[0] + this.HALF) / size), 0, NC - 1), ck = clamp(Math.floor((b.p[2] + this.HALF) / size), 0, NC - 1);
    b.ch = ck * NC + ci;
    this.buckets[b.ch].push(b);
  },
  chunkData(idx) {
    const N = this.N, C = this.CELL, H = this.H, CH = this.CH, NC = this.NC, nrm = this.vnrm, col = this.vcol;
    const ci = idx % NC, ck = Math.floor(idx / NC);
    const i0 = ci * CH, i1 = Math.min(N, i0 + CH), k0 = ck * CH, k1 = Math.min(N, k0 + CH);
    const boxes = this.buckets[idx].filter(b => !b.dead);
    this.buckets[idx] = boxes;
    const arr = new Float32Array(((i1 - i0) * (k1 - k0) * 6 + boxes.length * 30) * 9);
    let o = 0;
    const HF = this.HALF;
    const push = (i, k) => {
      const id = this.gi(i, k);
      arr[o++] = -HF + i * C; arr[o++] = H[id]; arr[o++] = -HF + k * C;
      arr[o++] = nrm[id * 3]; arr[o++] = nrm[id * 3 + 1]; arr[o++] = nrm[id * 3 + 2];
      arr[o++] = col[id * 3]; arr[o++] = col[id * 3 + 1]; arr[o++] = col[id * 3 + 2];
    };
    for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) {
      push(i, k); push(i + 1, k); push(i + 1, k + 1);
      push(i, k); push(i + 1, k + 1); push(i, k + 1);
    }
    for (const b of boxes) o = writeBox(arr, o, b.p, b.q, b.sc, b.col, 5);
    return arr;
  },
  flushDirty() {
    for (const ch of this.dirty) Render.replaceChunk(ch, this.chunkData(ch));
    this.dirty.clear();
  },
  /* ---------- разрушение ---------- */
  blast(p, power, R, kind) {
    const touched = new Set();
    const broke = [];
    this.query(p, R + 4, o => {
      const pc = o.piece;
      if (!pc || pc.dead) return;
      const b = o.bb;
      const d = Math.hypot(Math.max(b.min[0] - p[0], 0, p[0] - b.max[0]), Math.max(b.min[1] - p[1], 0, p[1] - b.max[1]), Math.max(b.min[2] - p[2], 0, p[2] - b.max[2]));
      if (d > R) return;
      const f = Math.pow(1 - d / R, 1.4);
      const dmg = power * f * (kind === 'thermo' ? 1.5 : kind === 'heat' ? 0.55 : kind === 'frag' ? 0.7 : 1);
      pc.hp -= dmg;
      touched.add(pc.obj);
      if (pc.hp <= 0) broke.push([pc, f]);
    });
    for (const [pc, f] of broke) this.detach(pc, p, 6 + f * 22 * Math.sqrt(power / 100));
    for (const obj of touched) if (obj) { obj.hits++; this.settle(obj, p); }
    this.crater(p, R);
    this.flushDirty();
    return touched;
  },
  detach(pc, from, imp) {
    if (pc.dead) return;
    pc.dead = true; pc.col.dead = true;
    for (const b of pc.decor) { b.dead = true; this.dirty.add(b.ch); }
    const obj = pc.obj;
    if (obj) obj.left--;
    let dir = from ? V.sub(pc.p, from) : [0, -1, 0]; const L = V.len(dir) || 1; dir = V.mul(dir, 1 / L);
    const k = imp / Math.max(1, Math.sqrt(pc.mass));
    const vel = from ? [dir[0] * k + rnd(-1, 1), Math.abs(dir[1]) * k * 0.6 + rnd(0.5, 3) * (imp > 3 ? 1 : 0.2), dir[2] * k + rnd(-1, 1)] : [rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5)];
    const ax = pc.sc[0] >= pc.sc[1] && pc.sc[0] >= pc.sc[2] ? 0 : pc.sc[1] >= pc.sc[2] ? 1 : 2, len = pc.sc[ax];
    const n = Math.min(8, Math.max(pc.mass > 2.5 && pc.role !== 'misc' ? 2 : 1, Math.ceil(len / 2.6)));
    for (let i = 0; i < n; i++) {
      const sc = pc.sc.slice(); sc[ax] = len / n * (n > 1 ? 0.92 : 1);
      if (n > 1) for (let j = 0; j < 3; j++) if (j !== ax) sc[j] *= 0.8 + Math.random() * 0.2;
      const ov = [0, 0, 0]; ov[ax] = n > 1 ? (-0.5 + (i + 0.5) / n) * len : 0;
      const off = Q.rot(pc.q, ov);
      this.bodies.push({ p: V.add(pc.p, off), q: pc.q.slice(), sc, col: pc.colr, vel: V.add(vel, [rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)]), axis: V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), rot: from ? rnd(1, 5) * Math.min(2, imp / 8) : rnd(0.2, 1), rest: 0, life: 0 });
    }
    if (this.bodies.length > 420) this.sleepBody(this.bodies[0]);
  },
  settle(obj, from) {
    let changed = true, guard = 0;
    while (changed && guard++ < 6) {
      changed = false;
      for (const pc of obj.pieces) if (!pc.dead && pc.below && pc.below.dead) { this.detach(pc, null, 0); changed = true; }
    }
    if (obj.walls) {
      const alive = obj.pieces.filter(p => !p.dead && p.role === 'wall').length / obj.walls;
      if (alive < 0.5) for (const pc of obj.pieces) if (!pc.dead && (pc.role === 'roof' || pc.role === 'floor')) this.detach(pc, null, 0);
      if (alive < 0.28) for (const pc of obj.pieces) if (!pc.dead) this.detach(pc, from, 2);
    }
    const frac = obj.left / Math.max(1, obj.total);
    if (obj.alive && frac < 0.45) { obj.alive = false; obj.destroyed = true; if (this.onObjDown) this.onObjDown(obj); }
    if (obj.hits && obj.kind !== 'fence') obj.burn = Math.max(obj.burn, obj.fuel ? 60 : (frac < 0.8 ? 25 : 0));
  },
  stepBodies(dt) {
    for (const b of this.bodies) {
      if (b.slept) continue;
      b.life += dt;
      b.vel[1] -= 9.8 * dt;
      b.p = V.add(b.p, V.mul(b.vel, dt));
      b.q = Q.norm(Q.mul(b.q, Q.axis(b.axis, b.rot * dt)));
      const hh = Math.min(b.sc[0], b.sc[1], b.sc[2]) * 0.5;
      const g = this.ground(b.p[0], b.p[2]);
      let contact = false;
      if (b.p[1] - hh < g) { b.p[1] = g + hh; if (b.vel[1] < 0) b.vel[1] *= -0.22; b.vel[0] *= 0.7; b.vel[2] *= 0.7; b.rot *= 0.6; contact = true; }
      else if (b.life > 0.05) {
        const hs = this.hits(b.p, hh + 0.05);
        for (const h of hs) { b.p = V.add(b.p, V.mul(h.n, h.pen)); const vn = V.dot(b.vel, h.n); if (vn < 0) b.vel = V.sub(b.vel, V.mul(h.n, vn * 1.25)); b.vel = V.mul(b.vel, 0.75); b.rot *= 0.7; contact = true; }
      }
      if (contact && V.len(b.vel) < 0.6) { b.rest += dt; if (b.rest > 0.5) this.sleepBody(b); }
      else b.rest = 0;
      if (b.life > 12) this.sleepBody(b);
    }
    this.bodies = this.bodies.filter(b => !b.slept);
    if (this.rubble.length && (this.rubbleT = (this.rubbleT || 0) - dt) <= 0) {
      this.rubbleT = 0.6;
      for (const r of this.rubble) { this.rb.push(r); this.bucket(r); this.dirty.add(r.ch); if (r.sc[0] * r.sc[1] * r.sc[2] > 1.2) { const o = this.addCol(r.p, r.q, r.sc); o.rubble = true; } }
      this.rubble = [];
      this.flushDirty();
    }
  },
  sleepBody(b) {
    if (b.slept) return;
    b.slept = true;
    const c = b.col;
    this.rubble.push({ p: b.p, q: b.q, sc: b.sc, col: [c[0] * 0.8, c[1] * 0.78, c[2] * 0.76] });
  },
  crater(p, R) {
    const g = this.sample(p[0], p[2]);
    if (p[1] - g > R * 0.6 || R < 2) return;
    const rc = clamp(R * 0.55, 1.6, 7), depth = clamp(R * 0.16, 0.3, 2.2) * (1 - (p[1] - g) / (R * 0.6));
    const C = this.CELL, HF = this.HALF;
    const i0 = Math.floor((p[0] - rc - C + HF) / C), i1 = Math.ceil((p[0] + rc + C + HF) / C), k0 = Math.floor((p[2] - rc - C + HF) / C), k1 = Math.ceil((p[2] + rc + C + HF) / C);
    for (let k = Math.max(0, k0); k <= Math.min(this.N, k1); k++) for (let i = Math.max(0, i0); i <= Math.min(this.N, i1); i++) {
      const x = -HF + i * C, z = -HF + k * C, d = Math.hypot(x - p[0], z - p[2]);
      const id = this.gi(i, k);
      if (d < rc + C * 0.7) { const t = clamp(1 - d / (rc + C * 0.7), 0, 1); this.H[id] -= depth * t * t; this.scar[id] = Math.max(this.scar[id], clamp(t * 1.4, 0, 0.85)); }
    }
    this.shade(i0 - 1, k0 - 1, i1 + 1, k1 + 1);
    const CH = this.CH;
    for (let k = Math.floor((k0 - 1) / CH); k <= Math.floor((k1 + 1) / CH); k++) for (let i = Math.floor((i0 - 1) / CH); i <= Math.floor((i1 + 1) / CH); i++) if (i >= 0 && k >= 0 && i < this.NC && k < this.NC) this.dirty.add(k * this.NC + i);
  },
  paintMap() {
    const S = 512, c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const N = this.N, src = document.createElement('canvas');
    src.width = N + 1; src.height = N + 1;
    const sg = src.getContext('2d');
    const img = sg.createImageData(N + 1, N + 1);
    for (let k = 0; k <= N; k++) for (let i = 0; i <= N; i++) {
      const id = this.gi(i, k), o = (k * (N + 1) + i) * 4;
      let r = this.vcol[id * 3], gg = this.vcol[id * 3 + 1], b = this.vcol[id * 3 + 2];
      if (this.H[id] < this.WATER) { r = 0.2; gg = 0.36; b = 0.44; }
      const L = (r + gg + b) / 3;
      img.data[o] = (r * 0.55 + L * 0.45) * 200; img.data[o + 1] = (gg * 0.55 + L * 0.45) * 210; img.data[o + 2] = (b * 0.55 + L * 0.45) * 180; img.data[o + 3] = 255;
    }
    sg.putImageData(img, 0, 0);
    g.drawImage(src, 0, 0, S, S);
    const M = (x, z) => [(x + this.HALF) / this.S * S, (z + this.HALF) / this.S * S];
    for (const r of this.roads) { g.strokeStyle = r.type === 'asphalt' ? 'rgba(40,40,40,.85)' : 'rgba(110,90,60,.8)'; g.lineWidth = r.w * S / this.S + 0.6; g.beginPath(); r.p.forEach((p, i) => { const m = M(p[0], p[1]); i ? g.lineTo(m[0], m[1]) : g.moveTo(m[0], m[1]); }); g.stroke(); }
    for (const o of this.objs) {
      if (!o.lo || o.kind === 'fence' || o.kind === 'net' || o.kind === 'lamp') continue;
      const a = M(o.lo[0], o.lo[2]), b = M(o.hi[0], o.hi[2]);
      g.fillStyle = o.mil ? 'rgba(70,80,50,.95)' : 'rgba(60,58,54,.85)';
      g.fillRect(a[0], a[1], Math.max(1.5, b[0] - a[0]), Math.max(1.5, b[1] - a[1]));
    }
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
    for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * S / 16, 0); g.lineTo(i * S / 16, S); g.moveTo(0, i * S / 16); g.lineTo(S, i * S / 16); g.stroke(); }
    this.mapImg = c; this.mapS = S;
  },
  toMap(x, z, S) { return [(x + this.HALF) / this.S * S, (z + this.HALF) / this.S * S]; },
};
