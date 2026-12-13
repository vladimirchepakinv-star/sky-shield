'use strict';
/* Живой мир: техника, склады, РЛС, РЭБ и пехота, которая неприцельно стреляет по близкому дрону.
   Над картой всё время летают чужие дроны: бьют по домам и объектам, а стрелка атакуют напрямую. */
const VEH = {
  truck: { name: 'Грузовик', hp: 90, armor: 'soft', score: 200, sz: [2.5, 2.8, 6.6] },
  apc: { name: 'Бронемашина', hp: 170, armor: 'light', score: 350, sz: [2.9, 2.5, 7.2] },
  tank: { name: 'Танк', hp: 260, armor: 'heavy', score: 650, sz: [3.5, 2.4, 7] },
  howitzer: { name: 'Гаубица', hp: 100, armor: 'soft', score: 400, sz: [2.6, 1.8, 6.4] },
  mlrs: { name: 'РСЗО', hp: 120, armor: 'soft', score: 500, sz: [2.6, 3, 7.6], ammo: true },
  fuel: { name: 'Бензовоз', hp: 70, armor: 'soft', score: 260, sz: [2.5, 2.9, 7.2], fuel: true },
  ammo: { name: 'Склад БК', hp: 55, armor: 'soft', score: 380, sz: [5, 1.6, 4], ammo: true },
  radar: { name: 'РЛС', hp: 90, armor: 'soft', score: 450, sz: [3, 4.2, 5] },
  ew: { name: 'Станция РЭБ', hp: 90, armor: 'soft', score: 520, sz: [2.6, 3.2, 6.8], ew: 170 },
  heli: { name: 'Вертолёт', hp: 110, armor: 'light', score: 750, sz: [3, 3.4, 12] },
  decoy: { name: 'Надувной танк', hp: 15, armor: 'soft', score: -60, decoy: true, sz: [3.5, 2.4, 7] },
};
const ARMOR_MUL = {
  frag: { soft: 1, light: 0.4, heavy: 0.1 }, he: { soft: 1.1, light: 0.8, heavy: 0.32 },
  heat: { soft: 0.85, light: 1.4, heavy: 1.3 }, thermo: { soft: 1.35, light: 0.75, heavy: 0.3 },
};
const FOE = {
  fpv: { name: 'FPV', hp: 1, speed: 27, score: 100, r: 0.5, blast: 6, dmg: 90, power: 110 },
  fiber: { name: 'FPV на оптоволокне', hp: 1, speed: 23, score: 160, r: 0.5, blast: 6.5, dmg: 90, power: 130, fiber: true },
  bomber: { name: 'Бомбер', hp: 3, speed: 13, score: 220, r: 0.7, drops: 4, bomb: { R: 6, dmg: 75, power: 110 } },
  heavy: { name: 'Тяжёлый бомбер', hp: 9, speed: 9, score: 500, r: 1.2, drops: 4, bomb: { R: 9, dmg: 120, power: 200 } },
  scout: { name: 'Разведчик', hp: 2, speed: 15, score: 250, r: 0.45 },
};
function camoCol() {
  const s = World.map ? World.map.season : 'summer';
  return s === 'winter' ? [0.7, 0.72, 0.7] : s === 'autumn' ? [0.4, 0.38, 0.26] : [0.33, 0.37, 0.25];
}
function aabbOf(p, yaw, sz) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const hx = (sz[0] * c + sz[2] * s) / 2, hz = (sz[0] * s + sz[2] * c) / 2;
  return { min: [p[0] - hx, p[1] - sz[1] / 2, p[2] - hz], max: [p[0] + hx, p[1] + sz[1] / 2, p[2] + hz] };
}
function distAabb(p, b) {
  return Math.hypot(Math.max(b.min[0] - p[0], 0, p[0] - b.max[0]), Math.max(b.min[1] - p[1], 0, p[1] - b.max[1]), Math.max(b.min[2] - p[2], 0, p[2] - b.max[2]));
}

const STRIKE = { house: 3, fuel: 2, tankfarm: 2, shelter: 2, checkpoint: 1, dugout: 1, tower: 1, wtower: 1, mast: 1, substation: 2, stack: 1, wagon: 1, car: 1, trench: 1 };
const War = {
  ents: [], troops: [], foes: [], bombs: [], pending: [], mode: 'menu',
  reset() {
    this.ents = []; this.troops = []; this.foes = []; this.bombs = []; this.pending = [];
    this.R = mkRng(9173);
    const camo = camoCol();
    for (const v of World.spawn.veh) {
      const t = VEH[v.kind];
      const e = { kind: v.kind, t, alive: true, hp: t.hp, pos: [v.x, 0, v.z], yaw: v.yaw || 0, path: v.path || null, wp: 0, col: v.kind === 'decoy' ? [camo[0] * 1.15, camo[1] * 1.15, camo[2] * 1.1] : camo.slice(), seed: this.R() * 6, burn: 0, aim: this.R() * 6 };
      this.placeEnt(e);
      this.ents.push(e);
    }
    /* без кучек: в окопе бойцы стоят вдоль хода, остальные — по одному-двое с разбросом */
    for (const s of World.spawn.troops) {
      const n = s.n || (s.trench ? 2 : 1 + (this.R() < 0.5 ? 1 : 0));
      for (let i = 0; i < n; i++) {
        let p;
        if (s.trench && s.path) { const k = (i + 0.3 + this.R() * 0.4) / n; p = [lerp(s.path[0][0], s.path[1][0], k), 0, lerp(s.path[0][1], s.path[1][1], k)]; }
        else { const a = this.R() * 6.28, r = 5 + this.R() * 9; p = [s.x + Math.cos(a) * r, 0, s.z + Math.sin(a) * r]; }
        p[1] = World.ground(p[0], p[2]) + 0.9;
        const path = s.path ? (i % 2 ? [s.path[1], s.path[0]] : s.path) : null;
        this.troops.push({ alive: true, pos: p, yaw: this.R() * 6, path, wp: i % 2, home: [p[0], p[2]], state: 'idle', t: this.R() * 3, crouch: false, seed: this.R() * 6, brave: this.R() < (s.trench ? 0.8 : 0.6), trench: !!s.trench, cd: this.R() * 2, burst: 0, losT: 0, los: false, act: null, actT: 0 });
      }
    }
    this.total = this.targets().length;
    this.spawnT = 2;
  },
  setMode(mode) {
    this.mode = mode;
    this.foes = []; this.bombs = []; this.spawnT = mode === 'soldier' ? 4 : 2;
  },
  placeEnt(e) {
    e.pos[1] = World.ground(e.pos[0], e.pos[2]) + e.t.sz[1] / 2;
    e.box = aabbOf(e.pos, e.yaw, e.t.sz);
  },
  targets() {
    const out = this.ents.filter(e => e.alive && !e.t.decoy);
    for (const o of World.objs) if (o.target && o.alive) out.push(o);
    return out;
  },
  nearestTarget(p) {
    let best = null, bd = 1e9;
    for (const t of this.targets()) { const c = t.pos || t.c; const d = Math.hypot(c[0] - p[0], c[2] - p[2]); if (d < bd) { bd = d; best = t; } }
    return best;
  },
  /* сигнал дрона: расстояние до оператора, рельеф между ними, станции РЭБ */
  signal(p, resist, fiber) {
    if (fiber) return 1;
    const L = World.launch;
    const ant = [L.x, L.y + 7, L.z];
    const d = V.dist(p, ant);
    let s = 1 - clamp((d - 520) / 800, 0, 0.5);
    if ((this.losT = (this.losT || 0) - 1) <= 0) { this.losT = 6; this.losOk = World.segClear(ant, p); }
    if (!this.losOk) s *= 0.62;
    for (const e of this.ents) {
      if (!e.alive || !e.t.ew) continue;
      const dd = Math.hypot(e.pos[0] - p[0], e.pos[2] - p[2]), R = e.t.ew;
      if (dd < R) s *= lerp(clamp(0.08 + resist * 0.12, 0.08, 0.6), 1, Math.pow(dd / R, 1.4));
    }
    return clamp(s, 0, 1);
  },
  focus() {
    const G = Game;
    if (G.phase === 'menu' || !G.phase) return [0, 0, 0];
    if (G.mode === 'soldier') return G.player.pos;
    return G.phase === 'fly' ? G.drone.pos : (G.wreck || [World.launch.x, 0, World.launch.z]);
  },
  update(dt) {
    const G = Game;
    for (const e of this.ents) {
      if (!e.alive) { if (e.burn > 0) { e.burn -= dt; if (Math.random() < dt * 8 && G.near(e.pos, 400)) G.fireAt(e.pos, 1.2); } continue; }
      if (e.path) {
        const t = e.path[e.wp % e.path.length];
        const dx = t[0] - e.pos[0], dz = t[1] - e.pos[2], l = Math.hypot(dx, dz);
        if (l < 3) e.wp++;
        else { const sp = 5 * dt; e.pos[0] += dx / l * sp; e.pos[2] += dz / l * sp; e.yaw = Math.atan2(dx, dz); }
        this.placeEnt(e);
      }
      if (e.kind === 'radar') e.aim += dt * 1.6;
    }
    for (const p of this.pending) p.t -= dt;
    const fire = this.pending.filter(p => p.t <= 0);
    this.pending = this.pending.filter(p => p.t > 0);
    for (const p of fire) this.explode(p.p, p.power, p.R, 'he', 'chain');
    this.updateTroops(dt);
    this.ambient(dt);
    this.updateFoes(dt);
  },
  /* ---------- пехота: прячется или стреляет по близкому дрону ---------- */
  updateTroops(dt) {
    const G = Game, fly = G.phase === 'fly';
    const drone = G.mode === 'drone' && fly && !G.drone.downed ? G.drone : null;
    const near = p => Math.abs(p[0] - Render.cam[0]) < 300 && Math.abs(p[2] - Render.cam[2]) < 300;
    const E = World.HALF - 6;
    let shooters = 0;
    for (const s of this.troops) {
      if (!s.alive) continue;
      s.t -= dt; s.cd -= dt; s.losT -= dt; s.actT -= dt;
      /* наш дрон рядом: смелые стреляют очередями и перебегают, остальные убегают в укрытие */
      if (drone) {
        const td = V.dist(s.pos, drone.pos);
        if (td < 130) {
          const eye = [s.pos[0], s.pos[1] + 0.5, s.pos[2]];
          if (s.losT <= 0) { s.losT = 0.45 + Math.random() * 0.3; s.los = World.segClear(eye, drone.pos); }
          if (!s.act || s.actT <= 0) {
            /* смелые стреляют; вблизи (до 45 м) не убегают, дальше чередуют очередь и перебежку */
            const can = s.los && td < 100 && (s.brave || (td < 28 && s.seed % 2 < 1.3));
            s.act = can && (td < 45 || s.act !== 'shoot' || Math.random() < 0.55) ? 'shoot' : 'run';
            s.actT = s.act === 'shoot' ? 2.2 + Math.random() * 2.2 : 1.2 + Math.random() * 1.8;
            if (s.act === 'run') s.flee = null;
          }
          if (s.act === 'shoot' && s.los && (shooters < 6 || td < 45)) {
            shooters++;
            s.state = 'shoot'; s.flee = null;
            const tgt = drone.pos;
            s.yaw = Math.atan2(tgt[0] - s.pos[0], tgt[2] - s.pos[2]);
            s.aimP = Math.atan2(tgt[1] - s.pos[1] - 0.5, Math.hypot(tgt[0] - s.pos[0], tgt[2] - s.pos[2]));
            s.crouch = s.trench || s.seed > 3;
            if (s.burst <= 0 && s.cd <= 0) s.burst = 4 + Math.floor(Math.random() * 5);
            if (s.burst > 0 && s.cd <= 0) { this.troopShot(s, eye, tgt, drone.vel, G.specs.rad + 0.25, td, null); s.burst--; s.cd = s.burst > 0 ? 0.09 + Math.random() * 0.04 : 0.7 + Math.random() * 1.1; }
            s.pos[1] = World.ground(s.pos[0], s.pos[2]) + (s.crouch ? 0.5 : 0.9);
            continue;
          }
          if (s.act === 'shoot') { s.act = 'run'; s.flee = null; }
          s.state = 'run';
          if (!s.flee) {
            const away = V.norm([s.pos[0] - drone.pos[0], 0, s.pos[2] - drone.pos[2]]);
            let best = null, bd = 1e9;
            World.query(s.pos, 28, o => {
              if (!o.piece || o.dead) return;
              const dx = o.c[0] - s.pos[0], dz = o.c[2] - s.pos[2], dd = Math.hypot(dx, dz);
              if (dd < 2 || dx * away[0] + dz * away[2] < -dd * 0.3) return;
              if (dd < bd) { bd = dd; best = o; }
            });
            const side = (Math.random() - 0.5) * 0.8;
            const dir = [away[0] - away[2] * side, away[2] + away[0] * side];
            s.flee = best ? [best.c[0] + away[0] * 2.5, best.c[2] + away[2] * 2.5] : [s.pos[0] + dir[0] * 26, s.pos[2] + dir[1] * 26];
            s.flee[0] = clamp(s.flee[0], -E, E); s.flee[1] = clamp(s.flee[1], -E, E);
          }
          const arrived = this.stepTo(s, s.flee, 5.4 * dt);
          s.crouch = arrived || Math.hypot(s.pos[0] - s.flee[0], s.pos[2] - s.flee[1]) < 1.5;
          s.pos[1] = World.ground(s.pos[0], s.pos[2]) + (s.crouch ? 0.5 : 0.9);
          continue;
        }
      }
      s.act = null;
      /* режим стрелка: пехота рядом с игроком помогает сбивать чужие дроны */
      if (!drone && near(s.pos) && s.brave) {
        let tgt = null, td = 1e9, foe = null;
        for (const f of this.foes) {
          if (f.dead || f.state === 'fall') continue;
          const d = V.dist(s.pos, f.p);
          if (d < 90 && d < td) { td = d; tgt = f.p; foe = f; }
        }
        if (tgt) {
          const eye = [s.pos[0], s.pos[1] + 0.5, s.pos[2]];
          if (s.losT <= 0) { s.losT = 0.5 + Math.random() * 0.3; s.los = World.segClear(eye, tgt); }
          if (s.los) {
            s.state = 'shoot'; s.flee = null;
            s.yaw = Math.atan2(tgt[0] - s.pos[0], tgt[2] - s.pos[2]);
            s.aimP = Math.atan2(tgt[1] - s.pos[1] - 0.5, Math.hypot(tgt[0] - s.pos[0], tgt[2] - s.pos[2]));
            s.crouch = s.seed > 3;
            if (s.burst <= 0 && s.cd <= 0) s.burst = 3 + Math.floor(Math.random() * 5);
            if (s.burst > 0 && s.cd <= 0) { this.troopShot(s, eye, tgt, foe.vel, foe.t.r, td, foe); s.burst--; s.cd = s.burst > 0 ? 0.1 + Math.random() * 0.05 : 1.3 + Math.random() * 2; }
            s.pos[1] = World.ground(s.pos[0], s.pos[2]) + (s.crouch ? 0.5 : 0.9);
            continue;
          }
        }
      }
      s.state = 'idle'; s.crouch = false; s.flee = null;
      if (!near(s.pos) && !drone) { /* далеко от камеры — стоят */ }
      else if (s.path) { const t = s.path[s.wp % 2]; if (this.stepTo(s, t, 1.4 * dt)) s.wp++; else s.state = 'walk'; }
      else if (s.t <= 0) { s.t = 3 + Math.random() * 5; s.goal = [s.home[0] + (Math.random() - 0.5) * 24, s.home[1] + (Math.random() - 0.5) * 24]; }
      else if (s.goal) { if (!this.stepTo(s, s.goal, 1.3 * dt)) s.state = 'walk'; }
      s.pos[1] = World.ground(s.pos[0], s.pos[2]) + 0.9;
    }
  },
  troopShot(s, muzzle, tgt, tv, tr, d, foe) {
    const lead = V.add(tgt, V.mul(tv || [0, 0, 0], d / 720 * (0.3 + Math.random() * 0.5)));
    let dir = V.norm(V.sub(lead, muzzle));
    const spread = 0.012 + d * 0.00028 + V.len(tv || [0, 0, 0]) * 0.0015;
    const r = V.norm(V.cross(dir, [0, 1, 0])), u = V.cross(r, dir);
    const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.4;
    dir = V.norm(V.add(dir, V.add(V.mul(r, g() * spread), V.mul(u, g() * spread))));
    const oc = V.sub(tgt, muzzle), tc = V.dot(oc, dir), d2 = V.dot(oc, oc) - tc * tc;
    const hit = tc > 0 && d2 < tr * tr;
    if (hit) {
      if (foe) { foe.hp -= 1; if (foe.hp <= 0) this.killFoe(foe, 'troops'); }
      else Game.droneHit(7 + Math.random() * 5, muzzle);
    }
    if (Math.random() < 0.55) Game.tracers.push({ a: muzzle.slice(), b: V.add(muzzle, V.mul(dir, Math.min(d + 50, 170))), life: 0.11, foe: true });
    Game.farShot(muzzle);
  },
  stepTo(s, t, dist) {
    const dx = t[0] - s.pos[0], dz = t[1] - s.pos[2], l = Math.hypot(dx, dz);
    if (l < 0.6) return true;
    const m = Math.min(dist, l);
    const nx = s.pos[0] + dx / l * m, nz = s.pos[2] + dz / l * m;
    const g = World.ground(nx, nz);
    if (!World.hits([nx, g + 0.9, nz], 0.3).length) { s.pos[0] = nx; s.pos[2] = nz; }
    else { s.pos[0] += -dz / l * m; s.pos[2] += dx / l * m; }
    s.yaw = Math.atan2(dx, dz);
    return false;
  },
  /* Взрыв: техника по броне, пехота, куски домов, вторичные подрывы */
  explode(p, power, R, kind, src) {
    const G = Game;
    const prevSrc = this.src; this.src = src;
    G.boomFx(p, R, power);
    const out = { kills: 0, score: 0, dmg: [], touched: null };
    for (const e of this.ents) {
      if (!e.alive) continue;
      const d = distAabb(p, e.box);
      if (d > R) continue;
      const mul = ARMOR_MUL[kind] ? ARMOR_MUL[kind][e.t.armor] : 1;
      const direct = d < 0.8 ? (kind === 'heat' ? 1.9 : 1.35) : 1;
      e.hp -= power * Math.pow(1 - d / R, 1.2) * mul * direct;
      if (e.hp <= 0) { this.killEnt(e, src); out.kills++; } else out.dmg.push(e);
    }
    for (const s of this.troops) {
      if (!s.alive) continue;
      const d = V.dist(s.pos, p);
      const r2 = R * (kind === 'frag' ? 1.6 : kind === 'thermo' ? 1.4 : 1.1) * (s.crouch ? 0.6 : 1);
      if (d < r2) { s.alive = false; G.onTroop(s, src); G.puff(s.pos, [0.5, 0.42, 0.34], 6, { speed: 3, life: 0.5 }); }
    }
    for (const f of this.foes) if (!f.dead && V.dist(f.p, p) < Math.max(2.5, R * 0.8)) this.killFoe(f, src === 'drone' ? 'intercept' : 'blast');
    out.touched = World.blast(p, power, R, kind);
    this.src = prevSrc;
    return out;
  },
  killEnt(e, src) {
    if (!e.alive) return;
    e.alive = false; e.burn = e.t.fuel ? 50 : 30;
    e.col = [0.13, 0.12, 0.11];
    const G = Game;
    if (e.kind === 'tank' || e.kind === 'apc') World.bodies.push({ p: [e.pos[0], e.pos[1] + 1.4, e.pos[2]], q: QY(e.aim), sc: e.kind === 'tank' ? [2.4, 0.9, 3] : [1.4, 0.6, 1.6], col: [0.14, 0.13, 0.12], vel: [rnd(-3, 3), rnd(9, 15), rnd(-3, 3)], axis: V.norm([rnd(-1, 1), 0.3, rnd(-1, 1)]), rot: rnd(2, 5), rest: 0, life: 0 });
    for (let i = 0; i < 5; i++) World.bodies.push({ p: V.add(e.pos, [rnd(-1, 1), rnd(0, 1), rnd(-1, 1)]), q: Q.id(), sc: [rnd(0.3, 0.9), rnd(0.15, 0.4), rnd(0.3, 1)], col: [0.16, 0.15, 0.13], vel: [rnd(-6, 6), rnd(4, 10), rnd(-6, 6)], axis: V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), rot: rnd(3, 8), rest: 0, life: 0 });
    if (e.t.fuel) this.pending.push({ p: [e.pos[0], e.pos[1] + 1, e.pos[2]], power: 160, R: 13, t: 0.35 });
    if (e.t.ammo) for (let i = 0; i < 5; i++) this.pending.push({ p: V.add(e.pos, [rnd(-3, 3), rnd(0, 4), rnd(-3, 3)]), power: 70, R: 7, t: 0.3 + i * rnd(0.3, 0.7) });
    G.onKill(e, src);
  },
  onObjDown(o) {
    if (o.fuel) this.pending.push({ p: o.c.slice(), power: o.kind === 'tankfarm' ? 260 : 150, R: o.kind === 'tankfarm' ? 22 : 12, t: 0.4 });
    if (o.target && o.target.ammo) for (let i = 0; i < 6; i++) this.pending.push({ p: V.add(o.c, [rnd(-4, 4), rnd(-1, 3), rnd(-4, 4)]), power: 90, R: 8, t: 0.4 + i * rnd(0.3, 0.6) });
    Game.onObj(o);
  },
  /* ---------- чужие дроны: летают всё время ---------- */
  ambient(dt) {
    const G = Game;
    const soldier = this.mode === 'soldier' && G.phase === 'fly';
    const alive = this.foes.filter(f => !f.dead).length;
    const max = G.phase === 'menu' ? 3 : soldier ? Math.min(11, 4 + Math.floor((G.sortieT || 0) / 50)) : (World.low ? 4 : 6);
    this.spawnT -= dt;
    if (this.spawnT <= 0 && alive < max) {
      this.spawnAmbient(this.focus(), soldier);
      this.spawnT = soldier ? 2.5 + this.R() * 4 : 3 + this.R() * 5;
    }
  },
  pickObj(focus, minD, maxD) {
    const list = [];
    let sum = 0;
    for (const o of World.objs) {
      if (!o.alive || !o.lo || !STRIKE[o.kind]) continue;
      const d = Math.hypot(o.c[0] - focus[0], o.c[2] - focus[2]);
      if (d < minD || d > maxD) continue;
      list.push(o); sum += STRIKE[o.kind];
    }
    if (!list.length) return null;
    let r = this.R() * sum;
    for (const o of list) { r -= STRIKE[o.kind]; if (r <= 0) return o; }
    return list[0];
  },
  aimAt(o) {
    const alive = o.pieces.filter(p => !p.dead && p.role !== 'misc');
    if (!alive.length) return null;
    const pc = alive[Math.floor(this.R() * alive.length)];
    return pc;
  },
  spawnAmbient(focus, soldier) {
    const r = this.R();
    const kind = r < 0.42 ? 'fpv' : r < 0.52 ? 'fiber' : r < 0.76 ? 'bomber' : r < 0.85 ? 'heavy' : 'scout';
    let mission = kind === 'scout' ? 'scout' : soldier && this.R() < 0.5 ? 'player' : 'obj';
    let obj = null;
    if (mission === 'obj') { obj = this.pickObj(focus, soldier ? 25 : 30, soldier ? 260 : 360) || this.pickObj(focus, 0, 700); if (!obj) mission = soldier ? 'player' : 'scout'; }
    const H = World.HALF - 20;
    const a = this.R() * Math.PI * 2, D = 330 + this.R() * 120;
    const x = clamp(focus[0] + Math.sin(a) * D, -H, H), z = clamp(focus[2] - Math.cos(a) * D, -H, H);
    const t = FOE[kind];
    const alt = kind === 'scout' ? 70 : kind === 'heavy' ? 42 : kind === 'bomber' ? 32 : 22 + this.R() * 10;
    const f = { kind, t, p: [x, World.topAt(x, z) + alt, z], vel: [0, 0, 0], hp: t.hp, state: 'approach', drops: t.drops || 0, dropT: 0, alt, seed: this.R() * 6, spin: 0, life: 0, jam: 0, mission, obj, pc: obj ? this.aimAt(obj) : null, home: [x, z], orbit: [focus[0], focus[2]] };
    this.foes.push(f);
  },
  updateFoes(dt) {
    const G = Game, P = G.player;
    const soldier = this.mode === 'soldier' && G.phase === 'fly';
    const head = soldier ? [P.pos[0], P.pos[1] + 1.4, P.pos[2]] : null;
    const scout = soldier && this.foes.some(f => f.kind === 'scout' && !f.dead && f.state !== 'lost');
    const H = World.HALF;
    for (const f of this.foes) {
      if (f.dead) continue;
      f.life += dt; f.spin += dt * 60;
      const t = f.t;
      const jam = !t.fiber && G.jamming(f.p);
      if (jam > 0) f.jam = Math.min(2, f.jam + dt * jam * 1.6); else f.jam = Math.max(0, f.jam - dt * 0.5);
      if (f.jam > 1 && f.state !== 'lost' && f.state !== 'fall') { f.state = 'lost'; f.vel = V.add(f.vel, [rnd(-3, 3), rnd(-1, 1), rnd(-3, 3)]); G.floaters.push({ pos: f.p.slice(), text: 'Подавлен', life: 1.2 }); }
      if (f.mission === 'player' && !soldier) { f.mission = 'leave'; }
      if (f.mission === 'obj' && (!f.obj || !f.obj.alive || !f.pc || f.pc.dead) && f.state !== 'fall' && f.state !== 'lost') {
        if (f.obj && f.obj.alive) f.pc = this.aimAt(f.obj);
        if (!f.obj || !f.obj.alive || !f.pc) { const o = this.pickObj([f.p[0], 0, f.p[2]], 0, 220); if (o) { f.obj = o; f.pc = this.aimAt(o); } else f.mission = 'leave'; }
      }
      let want = null;
      if (f.state === 'fall' || f.state === 'lost') {
        f.vel[1] -= 9.8 * dt * (f.state === 'lost' ? 0.6 : 1);
        if (f.state === 'lost') { f.vel[0] += Math.sin(f.life * 3 + f.seed) * 6 * dt; f.vel[2] += Math.cos(f.life * 2.4 + f.seed) * 6 * dt; }
      } else if (f.mission === 'leave' || f.drops < 0) {
        const away = V.norm([f.p[0] - f.home[0] + 0.01, 0, f.p[2] - f.home[1]]);
        want = V.add(V.mul(V.norm([-away[0], 0, -away[2]]), t.speed), [0, 1.5, 0]);
        if (Math.hypot(f.p[0] - f.home[0], f.p[2] - f.home[1]) < 20 || f.life > 120) { f.dead = true; f.gone = true; continue; }
      } else if (f.mission === 'scout') {
        const a = f.life * 0.22 + f.seed, c0 = soldier ? [P.pos[0], P.pos[2]] : f.orbit;
        const c = [c0[0] + Math.cos(a) * 80, World.topAt(c0[0], c0[1]) + f.alt, c0[1] + Math.sin(a) * 80];
        want = V.mul(V.sub(c, f.p), 0.6);
        if (V.len(want) > t.speed) want = V.mul(V.norm(want), t.speed);
        if (f.life > 90) f.mission = 'leave';
      } else {
        const toPlayer = f.mission === 'player';
        const aim = toPlayer ? head : f.pc.p;
        const aimVel = toPlayer ? P.vel : [0, 0, 0];
        const to = V.sub(aim, f.p), dist = V.len(to), hd = Math.hypot(to[0], to[2]);
        if (f.kind === 'fpv' || f.kind === 'fiber') {
          if (f.state === 'approach' && hd < (toPlayer ? 95 : 80)) { f.state = 'dive'; if (G.near(f.p, 160)) Snd.burst(1400, 0.2, 'sawtooth', 0.03, 2200); }
          if (f.state === 'approach') {
            const side = [-to[2] / (hd || 1), 0, to[0] / (hd || 1)];
            const jk = Math.sin(f.life * 1.3 + f.seed) * (scout ? 4 : 9);
            const tgtY = World.topAt(f.p[0], f.p[2]) + f.alt;
            want = V.add(V.mul([to[0] / hd, 0, to[2] / hd], t.speed), V.mul(side, jk));
            want[1] = clamp((tgtY - f.p[1]) * 0.8, -6, 6);
          } else {
            const lead = V.add(aim, V.mul(aimVel, clamp(dist / t.speed, 0, 1.2) * (scout ? 0.9 : 0.6)));
            const dir = V.norm(V.sub(lead, f.p));
            const wob = toPlayer ? (scout ? 1.1 : 2.2) : 0.6;
            want = V.add(V.mul(dir, t.speed * 1.12), [Math.sin(f.life * 7 + f.seed) * wob, Math.cos(f.life * 6 + f.seed) * wob * 0.6, Math.cos(f.life * 5 + f.seed) * wob]);
          }
          if (toPlayer && dist < 2.3) { this.foeBoom(f); continue; }
          if (!toPlayer && dist < 1.2) { this.foeBoom(f); continue; }
        } else {
          const over = toPlayer ? [P.pos[0] + P.vel[0] * 1.2, World.topAt(P.pos[0], P.pos[2]) + f.alt, P.pos[2] + P.vel[2] * 1.2] : [f.obj.c[0], f.obj.hi[1] + f.alt * 0.6, f.obj.c[2]];
          if (f.drops <= 0) { f.mission = 'leave'; }
          else {
            const to2 = V.sub(over, f.p), l = V.len(to2);
            want = V.mul(V.norm(to2), Math.min(t.speed, l * 0.8));
            f.dropT -= dt;
            if (Math.hypot(f.p[0] - over[0], f.p[2] - over[2]) < 3 && f.dropT <= 0) {
              f.drops--; f.dropT = f.kind === 'heavy' ? 3.5 : 2.6;
              const jitter = toPlayer ? [0, 0, 0] : [rnd(-1.5, 1.5), 0, rnd(-1.5, 1.5)];
              this.bombs.push({ p: V.add([f.p[0], f.p[1] - 0.6, f.p[2]], jitter), vel: V.add(V.mul(f.vel, 0.9), [0, -1, 0]), b: t.bomb, foe: true });
              if (G.near(f.p, 200)) Snd.burst(700, 0.25, 'sine', 0.04, 300);
            }
          }
        }
      }
      if (want) f.vel = V.lerp(f.vel, want, 1 - Math.exp(-2.6 * dt));
      f.p = V.add(f.p, V.mul(f.vel, dt));
      if (f.p[1] < World.ground(f.p[0], f.p[2]) + 0.3 || World.hits(f.p, t.r * 0.6).length) { this.foeBoom(f); continue; }
      if (Math.abs(f.p[0]) > H || Math.abs(f.p[2]) > H) f.dead = true;
    }
    for (const b of this.bombs) {
      b.vel[1] -= 9.8 * dt;
      b.p = V.add(b.p, V.mul(b.vel, dt));
      if (b.p[1] < World.ground(b.p[0], b.p[2]) + 0.1 || World.hits(b.p, 0.2).length) { b.done = true; this.bombBoom(b.p, b.b); }
    }
    this.bombs = this.bombs.filter(b => !b.done);
    this.foes = this.foes.filter(f => !f.dead);
    G.threat = this.foes.length;
  },
  foeBoom(f) {
    f.dead = true;
    if (f.t.blast || f.state === 'fall') {
      const R = f.t.blast || 3, pw = f.t.power || 40;
      this.explode(f.p, pw, R, f.state === 'fall' ? 'frag' : 'he', 'foe');
      Game.playerBlast(f.p, f.t.dmg || 30, R * 1.15);
    } else Game.boomFx(f.p, 2, 20);
  },
  bombBoom(p, b) {
    this.explode(p, b.power, b.R, 'he', 'foe');
    Game.playerBlast(p, b.dmg, b.R * 1.2);
  },
  killFoe(f, how) {
    if (f.dead || f.state === 'fall') return;
    Game.onFoe(f, how);
    if (f.kind === 'fpv' || f.kind === 'fiber') { f.state = 'fall'; f.vel = V.add(V.mul(f.vel, 0.5), [rnd(-2, 2), 2, rnd(-2, 2)]); }
    else { f.state = 'fall'; f.t = Object.assign({}, f.t, { blast: f.kind === 'heavy' ? 4 : 2, power: 40, dmg: 20 }); }
  },
  /* ---------- отрисовка ---------- */
  draw(cam, heat) {
    const t = Game.time;
    const near = (p, r) => Math.abs(p[0] - cam[0]) < r && Math.abs(p[2] - cam[2]) < r;
    const hr = heat ? (Game.specs && Game.specs.thermal ? 650 : 320) : 0;
    for (const e of this.ents) if (near(e.pos, 500)) { Render.hot = heat && near(e.pos, hr) && (e.alive ? !e.t.decoy : e.burn > 0); this.drawVeh(e, t); }
    for (const s of this.troops) if (s.alive && near(s.pos, heat ? Math.max(260, hr * 0.7) : 260)) { Render.hot = heat && near(s.pos, hr); this.drawTroop(s, t); }
    for (const f of this.foes) if (!f.dead && near(f.p, 650)) { Render.hot = heat && near(f.p, hr); this.drawFoe(f, t); }
    Render.hot = false;
    for (const b of this.bombs) Render.box(b.p, Q.look(b.vel, [1, 0, 0]), [0.22, 0.22, 0.6], [0.2, 0.22, 0.18]);
  },
  /* Боец: каска, бронежилет, рюкзак, руки с автоматом; шаг, бег, присед и стрельба */
  drawTroop(s, t) {
    const dt = Game.dtCam || 0.016;
    if (!s.prevP) s.prevP = s.pos.slice();
    const mv = Math.hypot(s.pos[0] - s.prevP[0], s.pos[2] - s.prevP[2]) / Math.max(dt, 0.001);
    s.prevP = s.pos.slice();
    s.spd = lerp(s.spd || 0, Math.min(mv, 7), 0.2);
    s.walk = (s.walk || 0) + s.spd * dt * 2.4;
    const amp = clamp(s.spd / 3, 0, 1);
    const crouch = s.crouch, shoot = s.state === 'shoot';
    const g = s.pos[1] - (crouch ? 0.5 : 0.9);
    const q = QY(s.yaw), base = [s.pos[0], g, s.pos[2]];
    const k = 0.9 + (s.seed % 1) * 0.2, c0 = camoCol();
    const cloth = [c0[0] * k, c0[1] * k, c0[2] * k], vest = [c0[0] * 0.72, c0[1] * 0.76, c0[2] * 0.68];
    const helm = [c0[0] * 0.82, c0[1] * 0.85, c0[2] * 0.78], skin = [0.78, 0.62, 0.5], boot = [0.11, 0.1, 0.09], gun = [0.09, 0.09, 0.1];
    const lean = shoot ? 0.05 : s.state === 'run' ? 0.28 * amp : 0.06 * amp;
    const tq = Q.mul(q, Q.axis([1, 0, 0], lean));
    const P = (v, qq) => V.add(base, Q.rot(qq || q, v));
    const hipY = crouch ? 0.55 : 0.92;
    const hip = [0, hipY, 0];
    const T = v => V.add(P(hip), Q.rot(tq, v));
    // ноги
    if (crouch) {
      Render.box(P([-0.12, 0.28, 0.12]), Q.mul(q, Q.axis([1, 0, 0], -1.2)), [0.15, 0.5, 0.17], cloth);
      Render.box(P([-0.12, 0.12, -0.12]), q, [0.15, 0.24, 0.17], cloth);
      Render.box(P([0.12, 0.22, 0.22]), Q.mul(q, Q.axis([1, 0, 0], -0.5)), [0.15, 0.46, 0.17], cloth);
      Render.box(P([0.12, 0.05, 0.3]), q, [0.14, 0.1, 0.26], boot);
      Render.box(P([-0.12, 0.05, -0.28]), q, [0.14, 0.1, 0.26], boot);
    } else {
      for (const sd of [-1, 1]) {
        const a = Math.sin(s.walk + (sd > 0 ? Math.PI : 0)) * 0.55 * amp;
        const lq = Q.mul(q, Q.axis([1, 0, 0], a));
        Render.box(V.add(P([sd * 0.11, hipY, 0]), Q.rot(lq, [0, -0.42, 0])), lq, [0.16, 0.84, 0.18], cloth);
        Render.box(V.add(P([sd * 0.11, hipY, 0]), Q.rot(lq, [0, -0.86, 0.06])), lq, [0.15, 0.12, 0.28], boot);
      }
    }
    // корпус, бронежилет, рюкзак, голова
    Render.box(T([0, 0.3, 0]), tq, [0.42, 0.6, 0.24], cloth);
    Render.box(T([0, 0.34, 0.02]), tq, [0.46, 0.4, 0.3], vest);
    for (const sd of [-1, 1]) Render.box(T([sd * 0.1, 0.28, 0.17]), tq, [0.12, 0.14, 0.06], [vest[0] * 0.8, vest[1] * 0.8, vest[2] * 0.8]);
    Render.box(T([0, 0.36, -0.22]), tq, [0.32, 0.42, 0.16], [c0[0] * 0.65, c0[1] * 0.68, c0[2] * 0.6]);
    const hq = shoot ? Q.mul(tq, Q.axis([1, 0, 0], -clamp(s.aimP || 0, -0.4, 1) * 0.5)) : tq;
    const head = T([0, 0.74, 0.02]);
    Render.box(head, hq, [0.19, 0.21, 0.2], skin);
    Render.box(V.add(head, Q.rot(hq, [0, 0.1, -0.01])), hq, [0.26, 0.13, 0.28], helm);
    Render.box(V.add(head, Q.rot(hq, [0, 0.05, 0.12])), hq, [0.27, 0.04, 0.06], helm);
    // руки и автомат
    if (shoot) {
      const ap = -clamp(s.aimP || 0, -0.4, 1.2);
      const gq = Q.mul(q, Q.axis([1, 0, 0], ap));
      const sh = T([0.13, 0.52, 0.06]);
      Render.box(V.add(sh, Q.rot(gq, [0, 0, 0.32])), gq, [0.07, 0.09, 0.78], gun);
      Render.box(V.add(sh, Q.rot(gq, [0, -0.07, 0.24])), gq, [0.05, 0.14, 0.06], gun);
      for (const sd of [-1, 1]) Render.box(V.add(T([sd * 0.2, 0.5, 0.05]), Q.rot(gq, [sd < 0 ? 0.12 : -0.02, -0.04, 0.2])), gq, [0.1, 0.1, 0.38], cloth);
      if (s.burst > 0 && Math.random() < 0.5) Render.box(V.add(sh, Q.rot(gq, [0, 0, 0.8])), gq, [0.15, 0.15, 0.15], HOT_FIRE);
    } else {
      const gq = Q.mul(tq, Q.mul(Q.axis([0, 0, 1], 0.9), Q.axis([0, 1, 0], 0.3)));
      Render.box(T([0, 0.32, 0.22]), gq, [0.07, 0.08, 0.72], gun);
      for (const sd of [-1, 1]) {
        const a = Math.sin(s.walk + (sd > 0 ? 0 : Math.PI)) * 0.25 * amp;
        const aq = Q.mul(tq, Q.axis([1, 0, 0], -0.7 + a));
        Render.box(V.add(T([sd * 0.25, 0.5, 0.02]), Q.rot(aq, [0, -0.18, 0])), aq, [0.1, 0.38, 0.11], cloth);
      }
    }
  },
  drawVeh(e, t) {
    const q = QY(e.yaw), c = e.col, dk = [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72], blk = [0.08, 0.08, 0.09];
    const P = v => V.add(e.pos, Q.rot(q, v));
    const sz = e.t.sz, by = -sz[1] / 2;
    const wheels = (n, x, len, r) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) Render.box(P([s * x, by + r, -len / 2 + len * (i + 0.5) / n]), q, [0.36, r * 2, r * 2], blk); };
    switch (e.kind) {
      case 'truck': case 'fuel': case 'ew': case 'mlrs': {
        wheels(3, 1.05, 5.2, 0.5);
        Render.box(P([0, by + 1, 0]), q, [2.2, 0.35, 6.4], dk);
        Render.box(P([0, by + 1.8, 2.5]), q, [2.3, 1.5, 1.6], c);
        Render.box(P([0, by + 2.1, 3.31]), q, [2, 0.6, 0.05], e.alive ? [0.3, 0.4, 0.45] : blk);
        if (e.kind === 'truck') { Render.box(P([0, by + 2, -0.9]), q, [2.4, 1.8, 4.4], c); Render.box(P([0, by + 2.95, -0.9]), q, [2.3, 0.2, 4.3], dk); }
        else if (e.kind === 'fuel') { Render.box(P([0, by + 2.1, -0.9]), q, [2, 1.9, 4.4], e.alive ? [0.6, 0.62, 0.6] : c); Render.box(P([0, by + 2.1, -0.9]), Q.mul(q, Q.axis([0, 0, 1], 0.785)), [1.9, 1.9, 4.3], e.alive ? [0.6, 0.62, 0.6] : c); }
        else if (e.kind === 'ew') {
          Render.box(P([0, by + 2.1, -0.9]), q, [2.4, 2.1, 4.4], c);
          for (const s of [-1, 1]) { Render.box(P([s * 0.8, by + 4.4, -1.6]), q, [0.1, 2.6, 0.1], [0.5, 0.5, 0.5]); Render.box(P([s * 0.8, by + 5.6, -1.6]), QY(e.yaw + t * 2 * s), [1.2, 0.06, 0.06], [0.6, 0.6, 0.6]); }
          if (e.alive && Math.sin(t * 6 + e.seed) > 0.4) Render.box(P([0, by + 3.3, -2.8]), q, [0.25, 0.25, 0.25], HOT_RED);
        } else { Render.box(P([0, by + 2.1, -1]), Q.mul(q, Q.axis([1, 0, 0], -0.35)), [2.2, 1.2, 4], dk); for (let i = 0; i < 3; i++) Render.box(P([-0.7 + i * 0.7, by + 2.3, -3]), Q.mul(q, Q.axis([1, 0, 0], -0.35)), [0.5, 0.5, 0.1], blk); }
        break;
      }
      case 'apc': {
        wheels(4, 1.3, 5.8, 0.55);
        Render.box(P([0, by + 1.4, 0]), q, [2.8, 1.3, 7], c);
        Render.box(P([0, by + 1.5, 3.7]), Q.mul(q, Q.axis([1, 0, 0], 0.7)), [2.6, 1.2, 0.8], c);
        Render.box(P([0, by + 2.3, 0.5]), QY(e.yaw + Math.sin(e.aim) * 0.3), [1.3, 0.6, 1.4], dk);
        Render.box(V.add(P([0, by + 2.35, 0.5]), Q.rot(QY(e.yaw + Math.sin(e.aim) * 0.3), [0, 0, 1.5])), QY(e.yaw + Math.sin(e.aim) * 0.3), [0.12, 0.12, 2], blk);
        break;
      }
      case 'tank': case 'decoy': {
        const wob = e.kind === 'decoy' && e.alive ? Math.sin(t * 1.3 + e.seed) * 0.015 : 0;
        for (const s of [-1, 1]) Render.box(P([s * 1.45, by + 0.55, 0]), q, [0.7, 1.1, 6.8], blk);
        Render.box(P([0, by + 1.3, 0]), Q.mul(q, Q.axis([0, 0, 1], wob)), [2.4, 0.9, 6.4], c);
        if (e.alive || e.kind === 'decoy') {
          const tq = QY(e.yaw + Math.sin(e.aim + t * 0.1) * 0.2);
          Render.box(P([0, by + 2.05, -0.4]), tq, [2.2, 0.7, 2.6], dk);
          Render.box(V.add(P([0, by + 2.1, -0.4]), Q.rot(tq, [0, 0, 3])), tq, [0.2, 0.2, 3.6], dk);
        }
        break;
      }
      case 'howitzer': {
        for (const s of [-1, 1]) { Render.box(P([s * 1.1, by + 0.55, 0.8]), q, [0.3, 1.1, 1.1], blk); Render.box(P([s * 0.6, by + 0.25, -1.6]), QY(e.yaw + s * 0.25), [0.2, 0.2, 3.4], dk); }
        Render.box(P([0, by + 1.05, 0.9]), q, [1.8, 0.9, 0.12], c);
        Render.box(P([0, by + 1.3, 2.4]), Q.mul(q, Q.axis([1, 0, 0], -0.35)), [0.26, 0.26, 4.6], dk);
        Render.box(P([0, by + 0.95, 0.4]), q, [0.8, 0.5, 1.4], c);
        break;
      }
      case 'ammo': {
        for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) Render.box(P([-1.6 + i * 1.6, by + 0.35 + k * 0.6, 0]), QY(e.yaw + (i + k) * 0.05), [1.4, 0.55, 3], e.alive ? [0.3, 0.36, 0.24] : c);
        break;
      }
      case 'radar': {
        wheels(2, 1.1, 3, 0.45);
        Render.box(P([0, by + 1.1, 0]), q, [2.4, 0.6, 4.4], c);
        Render.box(P([0, by + 2.2, 0]), q, [0.3, 1.8, 0.3], dk);
        if (e.alive) Render.box(P([0, by + 3.4, 0]), Q.mul(QY(e.aim), Q.axis([1, 0, 0], -0.3)), [3.4, 1.4, 0.12], [0.58, 0.6, 0.56]);
        break;
      }
      case 'heli': {
        Render.box(P([0, by + 1.6, 1]), q, [2.4, 2.2, 5], c);
        Render.box(P([0, by + 1.8, 3.6]), Q.mul(q, Q.axis([1, 0, 0], 0.4)), [2, 1.4, 1], e.alive ? [0.3, 0.4, 0.45] : blk);
        Render.box(P([0, by + 2, -3.4]), q, [0.5, 0.6, 5], c);
        Render.box(P([0, by + 2.6, -5.8]), q, [0.15, 1.6, 0.9], dk);
        for (const s of [-1, 1]) Render.box(P([s * 1.2, by + 0.2, 1]), q, [0.12, 0.12, 4.4], blk);
        if (e.alive) { Render.box(P([0, by + 3, 1]), QY(e.yaw + e.seed), [12, 0.06, 0.4], blk); Render.box(P([0, by + 3, 1]), QY(e.yaw + e.seed + 1.57), [12, 0.06, 0.4], blk); }
        break;
      }
    }
  },
  drawFoe(f, t) {
    const q = Q.look(Math.hypot(f.vel[0], f.vel[2]) > 0.5 ? [f.vel[0], 0, f.vel[2]] : [0, 0, -1], [0, 1, 0]);
    const tilt = f.state === 'fall' ? Q.mul(q, Q.axis([1, 0.3, 0], f.life * 4)) : Q.mul(q, Q.axis([1, 0, 0], -clamp(V.len(f.vel) / 40, 0, 0.6)));
    const look = FOE_LOOK[f.kind];
    if (look.type === 'fpv' && f.kind === 'scout') {
      Game.drawCraft({ pos: f.p, bq: tilt, spin: f.spin, seed: f.seed }, look);
      Render.box(V.add(f.p, Q.rot(tilt, [0, -0.12, -0.05])), tilt, [0.16, 0.14, 0.16], [0.1, 0.1, 0.12]);
    } else Game.drawCraft({ pos: f.p, bq: tilt, spin: f.state === 'fall' ? 0 : f.spin, bombs: f.drops, seed: f.seed, led: Math.sin(t * 9 + f.seed) > 0.3 ? HOT_RED : [0.2, 0.05, 0.05] }, look);
  },
};
