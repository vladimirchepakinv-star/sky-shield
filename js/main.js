'use strict';
const $ = id => document.getElementById(id);
const view = $('view'), osd = $('osd');
const coarse = matchMedia('(pointer: coarse)').matches;
if (coarse) document.body.classList.add('touch');

const MODE_NAME = { drone: 'Оператор', soldier: 'Стрелок' };
const Save0 = () => ({
  coins: 0, v: 42, ts: 0,
  owned: { drones: ['osa'], guns: ['ak'], gear: [] }, drone: 'osa', gun: 'ak',
  up: { battery: 0, warhead: 0, antenna: 0, cassette: 0 },
  settings: { sound: true, invert: false, sens: 1, quality: 'high', fov: 'normal' },
  stats: { sorties: 0, kills: 0, foes: 0, time: 0, waves: 0, razed: 0 },
  best: {}, last: { season: 'summer', tod: 'day', start: -1 },
  tasks: { day: '', list: [] }, daily: '', adAt: 0, tutorial: false, lossAd: 0, boost: 0, boostAt: 0, trial: null,
});
const TASKS = [
  { id: 'kills', text: 'Уничтожьте 8 единиц техники', goal: 8, reward: 80, sum: r => r.vehKills },
  { id: 'tank', text: 'Подбейте танк', goal: 1, reward: 90, sum: r => r.kk.tank || 0 },
  { id: 'ew', text: 'Уничтожьте станцию РЭБ', goal: 1, reward: 90, sum: r => r.kk.ew || 0 },
  { id: 'obj', text: 'Разрушьте 2 военных объекта', goal: 2, reward: 80, sum: r => r.objKills },
  { id: 'intercept', text: 'Перехватите 2 чужих дрона своим FPV', goal: 2, reward: 150, sum: r => r.intercepts },
  { id: 'foes', text: 'Собейте 20 дронов', goal: 20, reward: 80, sum: r => r.foes },
  { id: 'survive', text: 'Продержитесь стрелком 5 минут', goal: 300, reward: 100, max: r => r.soldierT },
  { id: 'bomber', text: 'Собейте 3 бомбера', goal: 3, reward: 90, sum: r => (r.fk.bomber || 0) + (r.fk.heavy || 0) },
  { id: 'night', text: 'Заработайте 150 монет ночью', goal: 150, reward: 110, sum: r => r.nightCoins },
  { id: 'coins', text: 'Заработайте 300 монет в бою', goal: 300, reward: 90, sum: r => r.score },
];
function sanitize(s) {
  const d = Save0();
  if (!s || typeof s !== 'object') return d;
  d.coins = Math.max(0, s.coins | 0);
  if (s.v >= 40) {
    if (s.owned) {
      d.owned.drones = [...new Set(['osa'].concat((s.owned.drones || []).filter(id => DRONES.some(x => x.id === id))))];
      d.owned.guns = [...new Set(['ak'].concat((s.owned.guns || []).filter(id => GUNS.some(x => x.id === id))))];
      d.owned.gear = [...new Set((s.owned.gear || []).filter(id => GEAR.some(x => x.id === id)))];
    }
    d.drone = d.owned.drones.includes(s.drone) ? s.drone : 'osa';
    d.gun = d.owned.guns.includes(s.gun) ? s.gun : 'ak';
    for (const k of Object.keys(d.up)) d.up[k] = clamp((s.up && s.up[k]) | 0, 0, 4);
    if (s.stats) for (const k of Object.keys(d.stats)) d.stats[k] = Math.max(0, +s.stats[k] || 0);
    if (s.best && typeof s.best === 'object') for (const k in s.best) d.best[k] = Math.max(0, s.best[k] | 0);
    if (s.last && SEASONS[s.last.season]) d.last.season = s.last.season;
    if (s.last && TOD[s.last.tod]) d.last.tod = s.last.tod;
    if (s.last && s.last.start != null) d.last.start = clamp(s.last.start | 0, -1, 4);
    if (s.tasks && typeof s.tasks.day === 'string' && Array.isArray(s.tasks.list)) {
      d.tasks.day = s.tasks.day;
      d.tasks.list = s.tasks.list.filter(t => t && TASKS.some(x => x.id === t.id)).slice(0, 3).map(t => ({ id: t.id, prog: Math.max(0, t.prog | 0), claimed: !!t.claimed }));
    }
    d.tutorial = !!s.tutorial;
  } else {
    d.coins += Math.min(3000, Object.keys((s && s.owned) || {}).length * 150);
  }
  if (s.settings) for (const k of Object.keys(d.settings)) if (s.settings[k] !== undefined) d.settings[k] = s.settings[k];
  if ((s.v | 0) < 42) d.best = {};
  d.settings.sens = [0.7, 1, 1.35].includes(d.settings.sens) ? d.settings.sens : 1;
  d.settings.quality = d.settings.quality === 'low' ? 'low' : 'high';
  d.settings.fov = d.settings.fov === 'wide' ? 'wide' : 'normal';
  d.daily = typeof s.daily === 'string' ? s.daily : '';
  d.adAt = s.adAt | 0; d.ts = s.ts | 0; d.lossAd = clamp(s.lossAd | 0, 0, 50); d.boost = clamp(+s.boost || 0, 0, 900); d.boostAt = +s.boostAt || 0;
  return d;
}

let save = Save0();
let ui = 'load', paused = false, ending = false, run = null, mapOpen = false;
let thr = 0, mx = 0, my = 0, locked = false, lookPixX = 0, lookPixY = 0;
let fireTap = false, fireHeld = false, aimHeld = false, crouchOn = false, viewTap = false, thermalTap = false, reloadTap = false, jumpTap = false;
let upHold = false, downHold = false, jamHold = false;
const held = {};
const sticks = { L: null, R: null };
let flushAt = 0, lastBeep = 0;
const pick = { mode: 'drone', season: 'summer', tod: 'day', start: -1 };
let noiseCv = null;

function toast(text) {
  const el = $('toast');
  el.textContent = text; el.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 2400);
}
function persist(flush) {
  save.ts = Date.now(); save.v = 42;
  Platform.save(save);
  if (flush && performance.now() - flushAt > 4000) { flushAt = performance.now(); Platform.flush(); }
}
function show(name) {
  ui = name;
  for (const id of ['load', 'menu', 'deploy', 'shop', 'ups', 'recs', 'sets', 'help', 'pause', 'over']) $(id).classList.toggle('on', id === name);
  document.body.classList.toggle('flying', name === 'play');
  if (name !== 'play' && document.pointerLockElement) document.exitPointerLock();
  if (name !== 'play') mapOpen = false;
  if (name === 'menu') paintMenu();
  if (name === 'deploy') paintDeploy();
  if (name === 'shop') paintShop();
  if (name === 'ups') paintUps();
  if (name === 'recs') paintRecs();
  if (name === 'sets') paintSets();
  if (name === 'pause') paintPause();
  if (name === 'over' || name === 'menu') refreshAds();
}
const droneDef = () => DRONES.find(d => d.id === save.drone) || DRONES[0];
const gunDef = () => GUNS.find(g => g.id === save.gun) || GUNS[0];
function paintMenu() {
  $('m-coins').textContent = save.coins;
  $('m-drone').textContent = droneDef().name;
  $('m-gun').textContent = gunDef().name;
  $('m-pilot').textContent = (Platform.name ? 'Позывной: ' + Platform.name + '. ' : '') + 'Прогресс сохраняется в Telegram.';
  $('b-login').hidden = true;
  const wait = Math.ceil((save.adAt + 240000 - Platform.now()) / 1000);
  $('b-coins').textContent = wait > 0 ? 'Бонус через ' + fmtClock(wait) : '+' + adCoins() + ' монет за рекламу';
  paintTasks();
}
function rollTasks() {
  const day = new Date(Platform.now()).toISOString().slice(0, 10);
  if (save.tasks.day === day && save.tasks.list.length === 3) return;
  let h = 0; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = TASKS.map(t => t.id), list = [];
  while (list.length < 3) { h = (h * 1103515245 + 12345) >>> 0; list.push({ id: pool.splice(h % pool.length, 1)[0], prog: 0, claimed: false }); }
  save.tasks = { day, list }; persist(false);
}
function paintTasks() {
  rollTasks();
  $('m-tasks').innerHTML = save.tasks.list.map((t, i) => {
    const def = TASKS.find(x => x.id === t.id), done = t.prog >= def.goal, pct = Math.min(100, Math.round(t.prog / def.goal * 100));
    const right = t.claimed ? '<span class="tk-r">✓</span>' : done ? `<button class="btn claim" data-task="${i}">+${def.reward}</button>` : `<span class="tk-r">+${def.reward}</span>`;
    return `<div class="task${t.claimed ? ' claimed' : ''}"><div class="tk-t">${def.text}<i style="width:${pct}%"></i></div><div class="tk-n">${Math.min(t.prog, def.goal)}/${def.goal}</div>${right}</div>`;
  }).join('');
}
function trackTasks(r) {
  rollTasks();
  let ready = 0;
  for (const t of save.tasks.list) {
    const def = TASKS.find(x => x.id === t.id);
    if (!def || t.claimed) continue;
    const was = t.prog >= def.goal;
    if (def.sum) t.prog += def.sum(r) | 0; else t.prog = Math.max(t.prog, def.max(r) | 0);
    if (!was && t.prog >= def.goal) ready++;
  }
  return ready;
}
/* ---------- иконки ---------- */
const hex = v => '#' + v.slice(0, 3).map(x => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
function droneIcon(c) {
  let s = '<svg class="ico" viewBox="0 0 120 84">';
  if (c.type === 'wing') {
    s += `<path d="M60 10 L112 52 L96 58 L60 40 L24 58 L8 52 Z" fill="${hex(c.col)}" stroke="#d8d2bc" stroke-width="1.2"/><rect x="56" y="8" width="8" height="44" fill="#2a2c26"/><rect x="54" y="60" width="12" height="4" fill="#111"/>`;
    return s + '</svg>';
  }
  const n = c.type === 'bomber' ? (c.id === 'tyazh' ? 8 : 6) : 4, L = c.type === 'bomber' ? 30 : 26;
  for (let i = 0; i < n; i++) {
    const a = (n === 4 ? Math.PI / 4 : Math.PI / n) + i * Math.PI * 2 / n;
    const x = 60 + Math.sin(a) * L, y = 42 - Math.cos(a) * L * 0.95;
    s += `<line x1="60" y1="42" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#2b2d28" stroke-width="4"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${n > 4 ? 9 : 12}" fill="rgba(255,255,255,.05)" stroke="rgba(236,232,218,.35)" stroke-width="1.2"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" fill="#666"/>`;
  }
  s += `<rect x="52" y="${c.type === 'bomber' ? 30 : 26}" width="16" height="${c.type === 'bomber' ? 24 : 32}" rx="3" fill="${hex(c.col)}" stroke="#d8d2bc" stroke-width="1"/>`;
  if (c.type === 'fpv') s += `<rect x="56" y="34" width="8" height="26" rx="2" fill="${c.warhead === 'heat' ? '#6b6e58' : c.warhead === 'thermo' ? '#8a5c2c' : '#56663e'}"/>`;
  if (c.fiber) s += '<circle cx="60" cy="64" r="5" fill="none" stroke="#ffb21e" stroke-width="2"/>';
  return s + '</svg>';
}
function gunIcon(g) {
  const shapes = {
    ak: '<rect x="14" y="36" width="70" height="10" fill="#2a2b26"/><rect x="84" y="38" width="26" height="4" fill="#1a1a18"/><path d="M40 46 L46 46 L52 66 L44 66 Z" fill="#2a2b26"/><path d="M4 38 L18 36 L18 48 L6 52 Z" fill="#6b4425"/><rect x="58" y="36" width="24" height="9" fill="#6b4425"/>',
    shotgun: '<rect x="20" y="36" width="44" height="11" fill="#2a2b26"/><rect x="60" y="37" width="52" height="5" fill="#1a1a18"/><rect x="64" y="44" width="24" height="6" fill="#3a3b34"/><path d="M4 40 L22 36 L22 50 L6 54 Z" fill="#33352e"/>',
    dmr: '<rect x="16" y="36" width="64" height="10" fill="#4a4e3c"/><rect x="78" y="38" width="36" height="4" fill="#1a1a18"/><rect x="36" y="26" width="30" height="7" rx="3" fill="#1a1a18"/><path d="M4 38 L18 36 L18 48 L6 52 Z" fill="#4a4e3c"/><path d="M42 46 L48 46 L50 60 L44 60 Z" fill="#1a1a18"/>',
    mg: '<rect x="14" y="34" width="74" height="14" fill="#2a2b26"/><rect x="86" y="37" width="28" height="5" fill="#1a1a18"/><rect x="40" y="48" width="18" height="14" fill="#4c553a"/><path d="M2 38 L16 34 L16 50 L4 54 Z" fill="#33352e"/><path d="M96 42 L88 62 M96 42 L104 62" stroke="#1a1a18" stroke-width="2"/>',
  };
  return `<svg class="ico" viewBox="0 0 120 84">${shapes[g.id] || shapes.ak}</svg>`;
}
function gearIcon(g) {
  const s = { vest: '<path d="M36 14 L50 14 L60 24 L70 14 L84 14 L90 30 L84 70 L36 70 L30 30 Z" fill="#4c553a" stroke="#c8b98a"/><rect x="44" y="40" width="10" height="12" fill="#3a4130"/><rect x="66" y="40" width="10" height="12" fill="#3a4130"/>', jammer: '<rect x="20" y="34" width="60" height="16" fill="#3a3d34"/><path d="M80 30 L108 18 L108 66 L80 54 Z" fill="#4c553a" stroke="#c8b98a"/><path d="M30 50 L36 68 L44 68 L40 50 Z" fill="#2a2b26"/>', scope: '<rect x="30" y="34" width="60" height="16" rx="6" fill="#1a1a18"/><circle cx="34" cy="42" r="10" fill="#22241f" stroke="#c8b98a"/><circle cx="86" cy="42" r="10" fill="#22241f" stroke="#c8b98a"/><circle cx="86" cy="42" r="3" fill="#ff4b3a"/>' };
  return `<svg class="ico" viewBox="0 0 120 84">${s[g.id]}</svg>`;
}
/* ---------- развёртывание ---------- */
function ensureMap(season, done) {
  if (World.seasonId === season && World.H) { done && done(); return; }
  $('busy').classList.add('on');
  setTimeout(() => {
    const low = save.settings.quality === 'low' || coarse;
    Game.build(season, low);
    $('busy').classList.remove('on');
    done && done();
  }, 40);
}
function fmtClock(t) { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
function startPoints() { return pick.mode === 'drone' ? World.launches : World.defends; }
function paintDeploy() {
  $('d-coins').textContent = save.coins;
  $('d-title').textContent = pick.mode === 'drone' ? 'Вылет оператора' : 'Выход стрелка';
  const pts = startPoints();
  pick.start = -1;
  $('d-maps').innerHTML = pick.mode === 'drone'
    ? `<div class="mapb sel" data-start-i="-1"><b>Случайная позиция</b><em>?</em><small>Каждый борт взлетает с новой точки вдали от окопов — ${World.spots ? World.spots.length : 0} позиций по всей карте.</small></div>`
    : `<div class="mapb sel" data-start-i="-1"><b>Случайная позиция</b><em>?</em><small>Стрелок появляется в одной из ${pts.length} позиций обороны — у окопов, в посёлке, на базе и в промзоне.</small></div>`;
  for (const b of document.querySelectorAll('#d-season [data-season]')) b.classList.toggle('sel', b.dataset.season === pick.season);
  if (pick.mode === 'drone') {
    const c = droneDef();
    $('d-load').innerHTML = `${droneIcon(c)}<div><b>${c.name}</b>${c.type === 'bomber' ? 'Бомб: ' + c.bombs : 'БЧ: ' + WH_NAME[c.warhead] + ', контактная'}${c.fiber ? ' · оптоволокно' : ''}</div>`;
  } else {
    const g = gunDef();
    $('d-load').innerHTML = `${gunIcon(g)}<div><b>${g.name}</b>${g.mag} патр. ${save.owned.gear.length ? '· ' + save.owned.gear.map(id => GEAR.find(x => x.id === id).name).join(', ') : ''}</div>`;
  }
  const best = save.best[pick.mode] || 0;
  const ready = World.seasonId === pick.season;
  const bb = $('b-boost');
  bb.hidden = !Platform.rewardSupported();
  bb.disabled = save.boost > 0;
  bb.textContent = save.boost > 0 ? 'Монеты ×2 активны ещё ' + fmtClock(save.boost) + ' боя' : '▶ Монеты ×2 на 5 минут боя за рекламу';
  const tr = save.trial;
  $('d-trial').textContent = tr ? 'Испытание на этот выход: ' + (tr.cat === 'drones' ? DRONES : GUNS).find(x => x.id === tr.id).name : '';
  $('d-info').innerHTML = `<b style="color:var(--ink)">Карта 1,6 × 1,6 км, четыре района.</b> ${ready ? 'Целей сейчас: ' + War.targets().length + '. Восстановление через ' + fmtClock(Game.RESTORE - Game.worldAge) + '.' : 'Карта перестроится под новый сезон.'} Чужие дроны летают всё время и бьют по домам${pick.mode === 'soldier' ? ' и по вам' : ''}. ${best ? 'Рекорд выхода: ' + best + ' монет.' : ''}`;
  if (ready) drawMapTo($('d-map'), { deploy: true });
}
const WH_NAME = { frag: 'осколочная', he: 'фугасная', heat: 'кумулятивная', thermo: 'термобарическая' };
function drawMapTo(cv, o) {
  const g = cv.getContext('2d'), S = cv.width;
  g.clearRect(0, 0, S, S);
  g.drawImage(World.mapImg, 0, 0, S, S);
  const M = (x, z) => World.toMap(x, z, S);
  g.font = '700 11px "JetBrains Mono", monospace'; g.textAlign = 'center';
  const mark = (x, z, col, r, lab, shape) => {
    const m = M(x, z);
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2;
    if (shape === 'tri') { g.beginPath(); g.moveTo(m[0], m[1] - r); g.lineTo(m[0] + r, m[1] + r); g.lineTo(m[0] - r, m[1] + r); g.closePath(); g.stroke(); }
    else if (shape === 'sq') g.strokeRect(m[0] - r, m[1] - r, r * 2, r * 2);
    else { g.beginPath(); g.arc(m[0], m[1], r, 0, 6.3); g.fill(); }
    if (lab) { const lx = clamp(m[0], 34, S - 34), ly = Math.max(12, m[1] - r - 5); g.fillStyle = '#000'; g.fillText(lab, lx + 1, ly + 1); g.fillStyle = col; g.fillText(lab, lx, ly); }
  };
  const mode = o.mode || pick.mode;
  g.font = '700 10px "JetBrains Mono", monospace';
  for (const d of DISTRICTS) { const m = M(d.ox, d.oz - 330); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(d.name.toUpperCase(), m[0] + 1, m[1] + 1); g.fillStyle = 'rgba(236,232,218,.75)'; g.fillText(d.name.toUpperCase(), m[0], m[1]); }
  if (mode === 'drone') {
    for (const e of War.ents) if (e.alive) mark(e.pos[0], e.pos[2], e.t.ew ? '#ff4b3a' : '#ffb21e', e.t.ew ? 3 : 2, '', 'dot');
    for (const ob of World.objs) if (ob.target && ob.alive) mark(ob.c[0], ob.c[2], '#ffb21e', 3, '', 'sq');
    for (const e of War.ents) if (e.alive && e.t.ew) { const m = M(e.pos[0], e.pos[2]); g.strokeStyle = 'rgba(255,75,58,.45)'; g.setLineDash([4, 4]); g.beginPath(); g.arc(m[0], m[1], e.t.ew * S / World.S, 0, 6.3); g.stroke(); g.setLineDash([]); }
  }
  if (o.deploy && mode === 'drone' && pick.start < 0) (World.spots || []).forEach(p => mark(p.x, p.z, '#9fd36a', 5, '', 'tri'));
  else if (o.deploy) startPoints().forEach(p => mark(p.x, p.z, '#9fd36a', 5, '', 'tri'));
  else if (mode === 'drone') mark(World.launch.x, World.launch.z, '#9fd36a', 7, 'ОПЕРАТОР', 'tri');
  g.fillStyle = '#ff4b3a'; for (const f of War.foes) if (!f.dead) { const m = M(f.p[0], f.p[2]); g.fillRect(m[0] - 2, m[1] - 2, 4, 4); }
  if (o.drone) {
    const m = M(o.drone[0], o.drone[2]);
    g.save(); g.translate(m[0], m[1]); g.rotate(o.heading || 0);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
}
/* ---------- магазин ---------- */
let shopTab = 'drones';
function paintShop() {
  $('s-coins').textContent = save.coins;
  for (const b of document.querySelectorAll('#s-tabs [data-tab]')) b.classList.toggle('sel', b.dataset.tab === shopTab);
  const st = (v, m) => `<i class="meter"><b style="width:${Math.round(clamp(v / m, 0.05, 1) * 100)}%"></b></i>`;
  let html = '';
  if (shopTab === 'drones') html = DRONES.map(c => {
    const own = save.owned.drones.includes(c.id), sel = save.drone === c.id;
    return `<div class="card${sel ? ' sel' : ''}"><div class="hd"><h3>${c.name}</h3>${sel ? '<span class="chip">ВЫБРАН</span>' : `<span class="chip" style="background:var(--khaki)">${c.type === 'fpv' ? 'FPV' : c.type === 'bomber' ? 'БОМБЕР' : 'КРЫЛО'}</span>`}</div>${droneIcon(c)}
      <div class="wh">${c.type === 'bomber' ? 'БОМБЫ ×' + c.bombs + ' · ' + WH_NAME[c.warhead] : 'БЧ ' + WH_NAME[c.warhead]}${c.fiber ? ' · ОПТОВОЛОКНО' : ''}${c.thermal ? ' · ТЕПЛОВИЗОР' : ''}</div><p>${c.blurb}</p>
      <div class="specs"><span>Скорость</span>${st(c.vmax, 46)}<span>Манёвр</span>${st(c.turn, 2.3)}<span>Взрыв</span>${st(c.power * c.R, 270 * 11)}<span>Батарея</span>${st(c.endure, 520)}</div>
      <button class="btn ${own ? (sel ? '' : 'main') : 'buy'}" data-buy="drones:${c.id}" ${sel ? 'disabled' : ''}>${sel ? 'В бою' : own ? 'Выбрать' : 'Купить · ' + c.price}</button>${own ? '' : trialBtn('drones', c.id)}</div>`;
  }).join('');
  else if (shopTab === 'guns') html = GUNS.map(g => {
    const own = save.owned.guns.includes(g.id), sel = save.gun === g.id;
    return `<div class="card${sel ? ' sel' : ''}"><div class="hd"><h3>${g.name}</h3>${sel ? '<span class="chip">ВЫБРАН</span>' : ''}</div>${gunIcon(g)}<p>${g.blurb}</p>
      <div class="specs"><span>Урон</span>${st(g.dmg * g.pellets, 10)}<span>Темп</span>${st(g.rate, 11)}<span>Точность</span>${st(0.06 - g.spread, 0.06)}<span>Дальность</span>${st(g.range, 480)}<span>Магазин</span><em>${g.mag}</em></div>
      <button class="btn ${own ? (sel ? '' : 'main') : 'buy'}" data-buy="guns:${g.id}" ${sel ? 'disabled' : ''}>${sel ? 'В руках' : own ? 'Взять' : 'Купить · ' + g.price}</button>${own ? '' : trialBtn('guns', g.id)}</div>`;
  }).join('');
  else html = GEAR.map(g => {
    const own = save.owned.gear.includes(g.id);
    return `<div class="card${own ? ' sel' : ''}"><div class="hd"><h3>${g.name}</h3>${own ? '<span class="chip">ЕСТЬ</span>' : ''}</div>${gearIcon(g)}<p>${g.blurb}</p>
      <button class="btn ${own ? '' : 'buy'}" data-buy="gear:${g.id}" ${own ? 'disabled' : ''}>${own ? 'Куплено' : 'Купить · ' + g.price}</button></div>`;
  }).join('');
  $('s-cards').innerHTML = html;
}
function trialBtn(cat, id) {
  if (!Platform.rewardSupported()) return '';
  const on = save.trial && save.trial.id === id;
  return `<button class="btn ad small trial" data-trial="${cat}:${id}" ${on ? 'disabled' : ''}>${on ? 'Испытание готово к выходу' : '▶ Испытать 1 выход за рекламу'}</button>`;
}
function paintUps() {
  $('u-coins').textContent = save.coins;
  $('u-cards').innerHTML = UPGRADES.map(u => {
    const lv = save.up[u.id] | 0, maxed = lv >= u.max, cost = upCost(lv);
    const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    return `<div class="card"><div class="hd"><h3>${u.name}</h3><span class="pips">${pips}</span></div><p>${u.text}</p><button class="btn ${maxed ? '' : save.coins >= cost ? 'main' : 'buy'}" data-up="${u.id}" ${maxed ? 'disabled' : ''}>${maxed ? 'Максимум' : 'Улучшить · ' + cost}</button></div>`;
  }).join('');
}
function paintRecs() {
  const st = save.stats;
  const rows = `<div class="row"><span>Оператор, лучший выход</span><b>${save.best.drone || 0}</b></div><div class="row"><span>Стрелок, лучший выход</span><b>${save.best.soldier || 0}</b></div><div class="row"><span>Стрелок, дольше всего в живых</span><b>${fmtClock(save.stats.waves || 0)}</b></div>`;
  $('r-list').innerHTML = `<div class="bar" style="margin-bottom:12px"><span>Выходов <b>${st.sorties}</b></span><span>Техники <b>${st.kills}</b></span><span>Сбито дронов <b>${st.foes}</b></span><span>Обрушено <b>${st.razed}</b></span><span>В бою <b>${Math.floor(st.time / 60)} мин</b></span></div>${rows}`;
}
function paintSets() {
  const s = save.settings;
  $('o-sound').textContent = s.sound ? 'Вкл' : 'Выкл';
  $('o-inv').textContent = s.invert ? 'Вкл' : 'Выкл';
  $('o-sens').textContent = s.sens < 0.9 ? 'Низкая' : s.sens > 1.1 ? 'Высокая' : 'Средняя';
  $('o-q').textContent = s.quality === 'low' ? 'Экономная' : 'Обычная';
  $('o-fov').textContent = s.fov === 'wide' ? 'Широкий' : 'Обычный';
}
function paintPause() {
  $('p-stats').innerHTML = `<span>Монеты <b>+${Game.score}</b></span><span>Время <b>${Game.clockText()}</b></span>` + (Game.mode === 'drone' ? `<span>Потеряно бортов <b>${Game.lost}</b></span><span>Целей на карте <b>${War.targets().length}</b></span>` : `<span>Сбито <b>${Game.kills}</b></span><span>В строю <b>${fmtClock(Game.sortieT)}</b></span>`) + `<span>Восстановление <b>${fmtClock(Game.RESTORE - Game.worldAge)}</b></span>`;
}
async function refreshAds() {
  const buttons = ['b-coins', 'b-revive', 'b-double'].map($);
  if (!Platform.rewardSupported()) { buttons.forEach(b => b.hidden = true); return; }
  const can = Platform.rewardSupported() && !Platform.offline;
  for (const b of buttons) { b.hidden = false; b.disabled = !can; }
  $('b-revive').hidden = Game.reason !== 'dead' || !!(run && run.revived);
  $('b-revive').textContent = 'Второй шанс за рекламу';
  if (run && run.doubled) $('b-double').disabled = true;
}
/* ---------- ввод ---------- */
function resize() {
  const low = save.settings.quality === 'low' || coarse;
  let dpr = Math.min(window.devicePixelRatio || 1, low ? 1.1 : 1.75);
  const w = Math.max(1, view.clientWidth || innerWidth), h = Math.max(1, view.clientHeight || innerHeight);
  if (w * h * dpr * dpr > 2800 * 1600) dpr = Math.max(1, Math.sqrt((2800 * 1600) / (w * h)));
  const W = Math.floor(w * dpr), H = Math.floor(h * dpr);
  if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
  if (osd.width !== W || osd.height !== H) { osd.width = W; osd.height = H; }
  osd._w = w; osd._h = h; osd._d = dpr;
  const now = performance.now();
  if (!osd._in || now - (osd._inT || 0) > 500) {
    osd._inT = now;
    const sf = document.getElementById('safe'), r = sf ? sf.getBoundingClientRect() : null;
    osd._in = r && r.width > 50 ? [Math.round(r.top), Math.round(w - r.right), Math.round(h - r.bottom), Math.round(r.left)] : [0, 0, 0, 0];
  }
}
function readInput(dt) {
  const sens = save.settings.sens * (Game.mode === 'soldier' ? 1 - Game.player.aim * (Game.hasScope || (Game.gun && Game.gun.scope) ? 0.6 : 0.35) : 1);
  let lookX = lookPixX * 0.0022 * sens, lookY = lookPixY * 0.0019 * sens;
  lookPixX = 0; lookPixY = 0;
  let yaw = 0, pitch = 0, climb = 0, mxv = 0, mzv = 0;
  if (!coarse && !locked && (mx || my)) {
    const dz = v => Math.abs(v) < 0.08 ? 0 : (v - Math.sign(v) * 0.08) / 0.92;
    yaw += dz(mx) * 1.2 * sens; pitch -= dz(my) * sens;
  }
  if (sticks.R) { lookX += clamp((sticks.R.x - sticks.R.px), -60, 60) * 0.006 * sens; lookY += clamp((sticks.R.y - sticks.R.py), -60, 60) * 0.005 * sens; sticks.R.px = sticks.R.x; sticks.R.py = sticks.R.y; }
  let throttleSet = null;
  if (sticks.L) {
    const sx = clamp((sticks.L.x - sticks.L.ox) / 56, -1, 1), sy = clamp((sticks.L.y - sticks.L.oy) / 56, -1, 1);
    if (Game.mode === 'drone') { yaw += sx; throttleSet = clamp(sticks.L.t0 - sy * 0.9, 0, 1); }
    else { mxv += sx; mzv -= sy; }
  }
  if (Game.mode === 'drone') {
    if (held.KeyA || held.ArrowLeft) yaw -= 1;
    if (held.KeyD || held.ArrowRight) yaw += 1;
    if (held.ArrowUp) pitch += 1;
    if (held.ArrowDown) pitch -= 1;
    if (held.Space || held.KeyE || upHold) climb += 1;
    if (held.ShiftLeft || held.ShiftRight || held.KeyQ || downHold) climb -= 1;
  } else {
    if (held.KeyW) mzv += 1; if (held.KeyS) mzv -= 1; if (held.KeyA) mxv -= 1; if (held.KeyD) mxv += 1;
    if (held.ArrowLeft) yaw -= 1; if (held.ArrowRight) yaw += 1; if (held.ArrowUp) pitch += 1; if (held.ArrowDown) pitch -= 1;
  }
  let throttleD = 0;
  if (Game.mode === 'drone') { if (held.KeyW) throttleD += dt * 0.8; if (held.KeyS) throttleD -= dt * 1; }
  const gp = navigator.getGamepads ? navigator.getGamepads()[0] : null;
  if (gp) {
    const dz = v => Math.abs(v) < 0.14 ? 0 : v;
    if (Game.mode === 'drone') { yaw += dz(gp.axes[0] || 0); climb -= dz(gp.axes[1] || 0); lookX += dz(gp.axes[2] || 0) * 0.04 * sens; lookY += dz(gp.axes[3] || 0) * 0.035 * sens; const rt = gp.buttons[7] ? gp.buttons[7].value : 0, lt = gp.buttons[6] ? gp.buttons[6].value : 0; throttleD += (rt - lt) * dt; }
    else { mxv += dz(gp.axes[0] || 0); mzv -= dz(gp.axes[1] || 0); lookX += dz(gp.axes[2] || 0) * 0.05 * sens; lookY += dz(gp.axes[3] || 0) * 0.04 * sens; if (gp.buttons[7] && gp.buttons[7].pressed) fireHeld = true; aimHeld = !!(gp.buttons[6] && gp.buttons[6].pressed); }
    if (gp.buttons[0] && gp.buttons[0].pressed && !gp._a) { gp._a = true; fireTap = true; } if (gp.buttons[0] && !gp.buttons[0].pressed) gp._a = false;
  }
  const out = {
    yaw: clamp(yaw, -1, 1), pitch: clamp(pitch, -1, 1), climb: clamp(climb, -1, 1), lookX, lookY, throttleD, throttleSet,
    fire: fireTap, fireHeld: fireHeld || held.KeyF, aim: aimHeld, reload: reloadTap || held.KeyR, jump: jumpTap || held.Space, crouch: crouchOn || held.ControlLeft,
    sprint: held.ShiftLeft || held.ShiftRight, mx: clamp(mxv, -1, 1), mz: clamp(mzv, -1, 1), jam: jamHold || held.KeyE, thermal: thermalTap, invert: !!save.settings.invert,
  };
  if (Game.mode === 'drone' && held.KeyF && !readInput.f) out.fire = true;
  readInput.f = held.KeyF;
  fireTap = false; reloadTap = false; jumpTap = false; thermalTap = false;
  if (viewTap) { viewTap = false; Game.view = (Game.view + 1) % 3; Game.camPos = null; }
  return out;
}
/* ---------- HUD ---------- */
function project(p) {
  const m = Render.vp; if (!m) return null;
  const cx = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], cy = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], cw = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  if (cw <= 0.08) return null;
  const ins = osd._in || [0, 0, 0, 0];
  return [(cx / cw * 0.5 + 0.5) * osd._w - ins[3], (1 - (cy / cw * 0.5 + 0.5)) * osd._h - ins[0]];
}
function noiseCanvas() {
  if (noiseCv) return noiseCv;
  noiseCv = document.createElement('canvas'); noiseCv.width = noiseCv.height = 256;
  const g = noiseCv.getContext('2d'), img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  return noiseCv;
}
function drawOsd() {
  const ctx = osd.getContext('2d'), w0 = osd._w, h0 = osd._h, dd = osd._d;
  ctx.setTransform(dd, 0, 0, dd, 0, 0);
  ctx.clearRect(0, 0, w0, h0);
  if (ui !== 'play') return;
  /* HUD рисуется внутри безопасной зоны — не под вырезом и не под кнопками Telegram */
  const ins = osd._in || [0, 0, 0, 0], wi = w0 - ins[1] - ins[3], hi = h0 - ins[0] - ins[2];
  const k = clamp(Math.min(hi / 720, wi / 1100), 0.6, 1.3);
  osd._k = k;
  ctx.setTransform(dd * k, 0, 0, dd * k, ins[3] * dd, ins[0] * dd);
  const w = wi / k, h = hi / k;
  const P = p => { const r = project(p); return r ? [r[0] / k, r[1] / k] : null; };
  if (Game.mode === 'drone') drawDroneHud(ctx, w, h, P, k); else drawSoldierHud(ctx, w, h, P);
  if (mapOpen) {
    const S2 = Math.min(w, h) * 0.8, x0 = (w - S2) / 2, y0 = (h - S2) / 2;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, w, h);
    if (!drawOsd.mc) { drawOsd.mc = document.createElement('canvas'); drawOsd.mc.width = drawOsd.mc.height = 512; drawOsd.t = 0; }
    const now = performance.now();
    if (now - drawOsd.t > 250) { drawOsd.t = now; const dp = Game.mode === 'drone' ? Game.drone.pos : Game.player.pos; const f = Game.camera().q; const fw = Q.rot(f, [0, 0, -1]); drawMapTo(drawOsd.mc, { mode: Game.mode, drone: dp, heading: Math.atan2(fw[0], -fw[2]) }); }
    ctx.drawImage(drawOsd.mc, x0, y0, S2, S2);
    ctx.strokeStyle = '#ffb21e'; ctx.strokeRect(x0, y0, S2, S2);
    ctx.fillStyle = '#fff'; ctx.font = '700 12px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('M — ЗАКРЫТЬ', w / 2, y0 + S2 + 18);
  }
}
const MONO = '"JetBrains Mono", monospace';
function osdBanner(ctx, s, x, y, w) {
  const touch = document.body.classList.contains('touch'), lim = touch ? 0.46 : 0.62;
  if (touch) { x = w * 0.4; y += w * 0.02; }
  ctx.font = '800 15px ' + MONO;
  if (ctx.measureText(s).width <= w * lim) { osdText(ctx, s, x, y, 'center', 15, '#ffb21e'); return; }
  const parts = s.split(' · '), lines = [''];
  for (const p of parts) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' · ' + p : p; if (ctx.measureText(t).width > w * lim && lines[lines.length - 1]) lines.push(p); else lines[lines.length - 1] = t; }
  const size = w < 900 ? 13 : 15;
  lines.forEach((l, i) => osdText(ctx, l, x, y + (i - (lines.length - 1) / 2) * (size + 6), 'center', size, '#ffb21e'));
}
function osdText(ctx, s, x, y, align, size, col) {
  ctx.font = '800 ' + (size || 14) + 'px ' + MONO; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(s, x, y);
  ctx.fillStyle = col || '#f4f4ee'; ctx.fillText(s, x, y);
}
function drawDroneHud(ctx, w, h, P, k) {
  const LX = Math.max(70, 72 / k), touch = document.body.classList.contains('touch');
  const now = performance.now() / 1000;
  if (Game.phase === 'boom') {
    const t = 1.6 - Game.boomT;
    if (t < 0.5) { ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 0.85; const n = noiseCanvas(); ctx.drawImage(n, Math.random() * -60, Math.random() * -60, w + 60, h + 60); ctx.globalAlpha = 1; }
    osdText(ctx, 'СИГНАЛ ПОТЕРЯН', w / 2, h * 0.42, 'center', 22, '#ff4b3a');
    osdText(ctx, 'ГОТОВИМ БОРТ № ' + (Game.lost + 1), w / 2, h * 0.42 + 30, 'center', 14);
    return;
  }
  const s = Game.snapDrone(), white = '#f4f4ee', amber = '#ffb21e', red = '#ff4b3a', green = '#9fd36a';
  const fpv = Game.view === 0;
  // цели
  const tgts = [];
  for (const e of War.ents) if (e.alive) tgts.push({ p: [e.pos[0], e.pos[1] + 0.4, e.pos[2]], name: e.t.decoy ? 'Танк' : e.t.name, ew: !!e.t.ew });
  for (const o of World.objs) if (o.target && o.alive) tgts.push({ p: [o.c[0], o.lo[1] + 1.5, o.c[2]], name: o.name });
  let off = null, offD = 1e9;
  for (const t of tgts) {
    const d = V.dist(t.p, Game.drone.pos);
    const p = P(t.p);
    const on = p && p[0] > 20 && p[0] < w - 20 && p[1] > 20 && p[1] < h - 20;
    if (!on) { if (d < offD) { offD = d; off = t; } continue; }
    if (d > 320) continue;
    const r = clamp(300 / d, 6, 22), c = r * 0.5;
    ctx.strokeStyle = t.ew ? 'rgba(255,90,70,.9)' : 'rgba(255,200,120,.85)'; ctx.lineWidth = 1.5;
    const br = (x, y, dx, dy) => { ctx.beginPath(); ctx.moveTo(x, y + dy); ctx.lineTo(x, y); ctx.lineTo(x + dx, y); ctx.stroke(); };
    br(p[0] - r, p[1] - r, c, c); br(p[0] + r, p[1] - r, -c, c); br(p[0] - r, p[1] + r, c, -c); br(p[0] + r, p[1] + r, -c, -c);
    if (d < 170) osdText(ctx, t.name.toUpperCase() + ' ' + Math.round(d), p[0], p[1] + r + 9, 'center', 10, t.ew ? '#ff8a7a' : '#ffd8a0');
  }
  if (off && Game.phase === 'fly') {
    const cam = Game.camera(), inv = [-cam.q[0], -cam.q[1], -cam.q[2], cam.q[3]], lv = Q.rot(inv, V.sub(off.p, cam.pos));
    const ang = Math.atan2(lv[0], lv[1]);
    const ax = w / 2 + Math.sin(ang) * w * 0.4, ay = h / 2 - Math.cos(ang) * h * 0.36;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang); ctx.fillStyle = amber; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(10, 7); ctx.lineTo(0, 2); ctx.lineTo(-10, 7); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    osdText(ctx, Math.round(offD) + 'м', ax - Math.sin(ang) * 26, ay + Math.cos(ang) * 22, 'center', 11, amber);
  }
  if (s.type === 'bomber' && s.bombs > 0) {
    const ip = P(Game.predictBomb());
    if (ip) { ctx.strokeStyle = red; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ip[0], ip[1], 12, 0, 6.3); ctx.moveTo(ip[0] - 20, ip[1]); ctx.lineTo(ip[0] + 20, ip[1]); ctx.moveTo(ip[0], ip[1] - 20); ctx.lineTo(ip[0], ip[1] + 20); ctx.stroke(); osdText(ctx, 'СБРОС', ip[0], ip[1] + 26, 'center', 10, red); }
  }
  // центр
  if (fpv) {
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-s.roll);
    const hy = clamp(s.pitch * h * 0.5, -h * 0.4, h * 0.4);
    ctx.strokeStyle = white; ctx.lineWidth = 2; ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
    ctx.beginPath(); ctx.moveTo(-150, hy); ctx.lineTo(-60, hy); ctx.moveTo(60, hy); ctx.lineTo(150, hy); ctx.stroke();
    for (const dv of [-0.35, 0.35]) { const yy = hy + dv * h * 0.5; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(-60, yy); ctx.lineTo(-30, yy); ctx.moveTo(30, yy); ctx.lineTo(60, yy); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.restore(); ctx.shadowBlur = 0;
    ctx.strokeStyle = white; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w / 2 - 14, h / 2); ctx.lineTo(w / 2 - 5, h / 2); ctx.moveTo(w / 2 + 5, h / 2); ctx.lineTo(w / 2 + 14, h / 2); ctx.moveTo(w / 2, h / 2 - 5); ctx.lineTo(w / 2, h / 2 - 12); ctx.stroke();
    if (s.spd > 3) { const vp = P(V.add(Game.drone.pos, V.mul(Game.drone.vel, 2))); if (vp) { ctx.strokeStyle = green; ctx.beginPath(); ctx.arc(vp[0], vp[1], 6, 0, 6.3); ctx.moveTo(vp[0] - 11, vp[1]); ctx.lineTo(vp[0] - 6, vp[1]); ctx.moveTo(vp[0] + 6, vp[1]); ctx.lineTo(vp[0] + 11, vp[1]); ctx.stroke(); } }
  }
  // OSD поля
  const c = Game.specs;
  osdText(ctx, c.name.toUpperCase() + (Game.camMode === 2 ? '  [Ч/Б]' : ''), LX, 30, 'left', 14);
  osdText(ctx, s.type === 'bomber' ? 'БОМБЫ ' + '■'.repeat(s.bombs) + '□'.repeat(Math.max(0, c.bombs - s.bombs)) : 'БЧ ' + WH_NAME[c.warhead].toUpperCase() + ' · ВЗВЕДЕНА', LX, 50, 'left', 11, s.type === 'bomber' ? amber : '#ff8a7a');
  const hpc = s.hp < 35 ? red : s.hp < 70 ? amber : green;
  osdText(ctx, 'КОРПУС ' + Math.round(s.hp) + '%', LX, 68, 'left', 11, hpc);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(LX, 78, 90, 4); ctx.fillStyle = hpc; ctx.fillRect(LX, 78, 90 * s.hp / 100, 4);
  osdText(ctx, 'БОРТ № ' + (s.lost + 1) + ' · ВОССТ. ' + fmtClock(Game.RESTORE - Game.worldAge), LX, 94, 'left', 10, 'rgba(244,244,238,.7)');
  const hd = ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
  const dirs = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
  osdText(ctx, String(Math.round(hd)).padStart(3, '0') + '° ' + dirs[Math.round(hd / 45) % 8], w / 2, 26, 'center', 15);
  osdText(ctx, '◆ +' + Game.score + (Game.boostT > 0 ? ' [×2 ' + fmtClock(Game.boostT) + ']' : '') + (Game.combo > 1 ? '  СЕРИЯ ×' + Game.mult().toFixed(1) : '') + '   ' + Game.clockText() + (Game.nightK() > 0.5 ? ' ☾ ×1.3' : ''), w / 2, 48, 'center', 12, Game.combo > 1 ? amber : white);
  /* на телефоне справа сверху кнопки — счётчики целей уходят под блок слева */
  if (touch) { osdText(ctx, 'ЦЕЛИ ' + (War.total - War.targets().length) + '/' + War.total + '  ·  ЧУЖИХ ДРОНОВ ' + War.foes.length, LX, 112, 'left', 10, amber); }
  else osdText(ctx, 'ЦЕЛИ ' + (War.total - War.targets().length) + '/' + War.total, w - 24, 30, 'right', 13, amber);
  osdText(ctx, 'ВЫС ' + Math.round(s.alt) + 'м', touch ? w / 2 - 190 : 40, h / 2, 'left', 15, s.alt < 3 && s.spd > 8 ? red : white);
  osdText(ctx, Math.round(s.spd * 3.6) + ' км/ч', touch ? w / 2 + 190 : w - 40, h / 2, 'right', 15);
  const volt = (13.2 + s.bat / 100 * 3.6).toFixed(1);
  const bc = s.bat < 20 ? (Math.floor(now * 3) % 2 ? red : '#ffb0a0') : s.bat < 40 ? amber : white;
  osdText(ctx, 'АКБ ' + volt + 'V ' + Math.round(s.bat) + '%', 40, h - 56, 'left', 14, bc);
  osdText(ctx, Math.floor(s.time / 60) + ':' + String(Math.floor(s.time % 60)).padStart(2, '0'), 40, h - 34, 'left', 12);
  osdText(ctx, 'ГАЗ ' + Math.round(s.thr * 100) + '%', w / 2, h - 34, 'center', 12);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(w / 2 - 60, h - 22, 120, 5); ctx.fillStyle = s.thr > 0.85 ? amber : white; ctx.fillRect(w / 2 - 60, h - 22, 120 * s.thr, 5);
  const sc = s.sig < 0.3 ? red : s.sig < 0.6 ? amber : green;
  osdText(ctx, (c.fiber ? 'КАБЕЛЬ ' : 'СВЯЗЬ ') + Math.round(s.sig * 100) + '%', w - 40, h - 56, 'right', 14, sc);
  for (let i = 0; i < 5; i++) { ctx.globalAlpha = s.sig > (i + 0.5) / 5 ? 1 : 0.25; ctx.fillStyle = sc; ctx.fillRect(w - 64 + i * 5, h - 76 - i * 3, 3.5, 5 + i * 3); }
  ctx.globalAlpha = 1;
  const rel = s.homeDir - s.heading;
  osdText(ctx, 'ДОМ ' + Math.round(s.home) + 'м', w - 58, h - 34, 'right', 12);
  ctx.save(); ctx.translate(w - 44, h - 34); ctx.rotate(rel); ctx.fillStyle = white; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  if (s.tether != null) osdText(ctx, 'КАТУШКА ' + Math.max(0, Math.round(s.tether)) + 'м', w - 40, h - 98, 'right', 11, s.tether < 120 ? red : white);
  // мини-карта
  const mm = 110, mx0 = touch ? LX + 240 : w - mm - 20, my0 = touch ? 14 : 46;
  ctx.globalAlpha = 0.75;
  const span = 300, S = World.mapS, ppm = S / World.S;
  ctx.save(); ctx.beginPath(); ctx.arc(mx0 + mm / 2, my0 + mm / 2, mm / 2, 0, 6.3); ctx.clip();
  ctx.drawImage(World.mapImg, (Game.drone.pos[0] + World.HALF) * ppm - span * ppm / 2, (Game.drone.pos[2] + World.HALF) * ppm - span * ppm / 2, span * ppm, span * ppm, mx0, my0, mm, mm);
  const MM = (x, z) => [mx0 + (x - Game.drone.pos[0] + span / 2) / span * mm, my0 + (z - Game.drone.pos[2] + span / 2) / span * mm];
  for (const t of tgts) { const m = MM(t.p[0], t.p[2]); ctx.fillStyle = t.ew ? red : amber; ctx.fillRect(m[0] - 2, m[1] - 2, 4, 4); }
  const lm = MM(World.launch.x, World.launch.z); ctx.fillStyle = green; ctx.fillRect(lm[0] - 3, lm[1] - 3, 6, 6);
  ctx.fillStyle = '#ff5a4a'; for (const f of War.foes) { const m = MM(f.p[0], f.p[2]); ctx.beginPath(); ctx.arc(m[0], m[1], 2.2, 0, 6.3); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(mx0 + mm / 2, my0 + mm / 2, mm / 2, 0, 6.3); ctx.stroke();
  ctx.save(); ctx.translate(mx0 + mm / 2, my0 + mm / 2); ctx.rotate(s.heading); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill(); ctx.restore();
  // предупреждения
  const warn = [];
  if (s.downed) warn.push(['ДРОН СБИТ — ПАДАЕТ', red]);
  else if (s.noSig > 0.05) warn.push(['НЕТ СИГНАЛА ' + Math.max(0, 1.6 - s.noSig).toFixed(1), red]);
  if (s.hit > 0 && !s.downed) warn.push(['ОБСТРЕЛ С ЗЕМЛИ', red]);
  else if (s.sig < 0.45) warn.push(['ПОМЕХИ', amber]);
  if (s.warn > 0 && s.spd > 8) warn.push([s.alt < 6 ? 'ЗЕМЛЯ!' : 'ПРЕПЯТСТВИЕ', red]);
  if (s.bat < 20) warn.push(['НИЗКИЙ ЗАРЯД', red]);
  if (s.type === 'bomber' && s.bombs === 0) warn.push(['ПУСТО · ДОМОЙ ЗА БОМБАМИ', amber]);
  if (Game.RESTORE - Game.worldAge < 30) warn.push(['ВОССТАНОВЛЕНИЕ КАРТЫ ЧЕРЕЗ ' + Math.ceil(Game.RESTORE - Game.worldAge), amber]);
  warn.forEach((wv, i) => { ctx.globalAlpha = wv[1] === red ? 0.65 + Math.sin(now * 10) * 0.35 : 1; osdText(ctx, wv[0], w / 2, h / 2 + 70 + i * 22, 'center', 16, wv[1]); });
  ctx.globalAlpha = 1;
  if (Game.bannerT > 0) osdBanner(ctx, Game.banner, w / 2, h * 0.24, w);
  for (const f of Game.floaters) { const p = P(f.pos); if (!p) continue; ctx.globalAlpha = clamp(f.life, 0, 1); osdText(ctx, f.text, p[0], p[1] - (1.6 - f.life) * 24, 'center', f.big ? 15 : 12, f.bad ? '#ff8a7a' : f.big ? amber : white); }
  ctx.globalAlpha = 1;
  if (Game.hitMark > 0) { ctx.strokeStyle = `rgba(255,220,150,${Game.hitMark * 2})`; ctx.lineWidth = 3; ctx.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.moveTo(w / 2 + a * 10, h / 2 + b * 10); ctx.lineTo(w / 2 + a * 22, h / 2 + b * 22); } ctx.stroke(); }
  // помехи на видео
  const noise = clamp(1 - s.sig, 0, 1) + (s.noSig > 0 ? 0.4 : 0);
  if (fpv && noise > 0.12) {
    const n = noiseCanvas();
    ctx.globalAlpha = clamp((noise - 0.12) * 0.7, 0, 0.62);
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(n, -Math.random() * 120, -Math.random() * 120, w + 240, h + 240);
    ctx.globalCompositeOperation = 'source-over';
    const lines = Math.floor(noise * 24);
    for (let i = 0; i < lines; i++) { ctx.globalAlpha = Math.random() * 0.5 * noise; ctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000'; ctx.fillRect(0, Math.random() * h, w, 1 + Math.random() * 6 * noise); }
    if (noise > 0.6 && Math.random() < (noise - 0.6) * 0.5) { ctx.globalAlpha = 0.8; ctx.fillStyle = Math.random() > 0.5 ? '#111' : '#777'; ctx.fillRect(0, 0, w, h); }
    if (noise > 0.4) { ctx.globalAlpha = 0.05 * noise; ctx.fillStyle = Math.random() > 0.5 ? '#0f8' : '#f0a'; ctx.fillRect(0, Math.random() * h, w, h * 0.2); }
    ctx.globalAlpha = 1;
  }
  if (Game.flash > 0) { ctx.fillStyle = `rgba(255,230,190,${Math.min(0.3, Game.flash)})`; ctx.fillRect(0, 0, w, h); Game.flash -= 0.02; }
  if (s.hit > 0 && Game.dirTo != null) { const rel = angDiff(s.heading, Game.dirTo); ctx.strokeStyle = `rgba(255,60,40,${Math.min(0.85, s.hit)})`; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(w / 2, h / 2, 130, rel - Math.PI / 2 - 0.28, rel - Math.PI / 2 + 0.28); ctx.stroke(); }
  for (const f of War.foes) { if (f.state === 'fall') continue; const d = V.dist(f.p, Game.drone.pos); if (d > 260) continue; const p = P(f.p); if (!p) continue; ctx.strokeStyle = 'rgba(255,90,70,.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p[0], p[1] - 9); ctx.lineTo(p[0] + 9, p[1]); ctx.lineTo(p[0], p[1] + 9); ctx.lineTo(p[0] - 9, p[1]); ctx.closePath(); ctx.stroke(); if (d < 160) osdText(ctx, 'ЧУЖОЙ ' + f.t.name.toUpperCase() + ' ' + Math.round(d), p[0], p[1] + 18, 'center', 9, '#ff8a7a'); }
  if (s.bat < 20 && performance.now() - lastBeep > 1000) { lastBeep = performance.now(); Snd.beep(false); }
}
function drawSoldierHud(ctx, w, h) {
  const Pl = Game.player, g = Game.gun, now = performance.now() / 1000;
  const amber = '#ffb21e', red = '#ff4b3a', white = '#f4f4ee';
  const cx = w / 2, cy = h / 2;
  const scoped = g.scope && Pl.aim > 0.6;
  if (scoped) {
    const R = Math.min(w, h) * 0.42;
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.arc(cx, cy, R, 0, 6.3, true); ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    ctx.fillStyle = red; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, 6.3); ctx.fill();
  } else {
    const sp = Math.hypot(Pl.vel[0], Pl.vel[2]);
    const gap = 5 + (g.spread * 500) * (1 + sp * 0.25) * (1 - Pl.aim * 0.6) + Pl.kick * 10;
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 2; ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
    ctx.beginPath(); ctx.moveTo(cx - gap - 9, cy); ctx.lineTo(cx - gap, cy); ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + 9, cy); ctx.moveTo(cx, cy - gap - 9); ctx.lineTo(cx, cy - gap); ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + 9); ctx.stroke();
    if (Game.hasScope && Pl.aim > 0.5) { ctx.fillStyle = red; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, 6.3); ctx.fill(); }
    ctx.shadowBlur = 0;
  }
  if (Game.hitMark > 0) { ctx.strokeStyle = `rgba(255,80,60,${Game.hitMark * 4})`; ctx.lineWidth = 3; ctx.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.moveTo(cx + a * 7, cy + b * 7); ctx.lineTo(cx + a * 16, cy + b * 16); } ctx.stroke(); }
  const fw = Q.rot(Game.camera().q, [0, 0, -1]), heading = Math.atan2(fw[0], -fw[2]);
  let overhead = false;
  for (const t of Game.threatDir || []) {
    const rel = angDiff(heading, t.a);
    const a = clamp(1 - t.d / 160, 0.15, 1);
    ctx.strokeStyle = `rgba(255,75,58,${a})`; ctx.lineWidth = 4 + a * 4;
    ctx.beginPath(); ctx.arc(cx, cy, 110, rel - Math.PI / 2 - 0.16, rel - Math.PI / 2 + 0.16); ctx.stroke();
    if ((t.kind === 'bomber' || t.kind === 'heavy') && t.d < 55) overhead = true;
  }
  if (Game.hurtFlash > 0.05 && Game.dirTo != null) { const rel = angDiff(heading, Game.dirTo); ctx.strokeStyle = `rgba(255,30,20,${Math.min(0.9, Game.hurtFlash)})`; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, 150, rel - Math.PI / 2 - 0.3, rel - Math.PI / 2 + 0.3); ctx.stroke(); }
  // верх
  osdText(ctx, 'В СТРОЮ ' + fmtClock(Game.sortieT), cx, 26, 'center', 15, amber);
  osdText(ctx, 'ДРОНОВ В НЕБЕ: ' + War.foes.filter(f => f.state !== 'fall').length + ' · ВОССТ. ' + fmtClock(Game.RESTORE - Game.worldAge), cx, 48, 'center', 11, white);
  osdText(ctx, '◆ +' + Game.score + (Game.boostT > 0 ? ' [×2 ' + fmtClock(Game.boostT) + ']' : '') + (Game.combo > 1 ? '  ×' + Game.mult().toFixed(1) : ''), w - 30, 30, 'right', 15, amber);
  osdText(ctx, Game.clockText() + (Game.nightK() > 0.5 ? ' ☾ НОЧЬ ×1.3' : ''), w - 30, 50, 'right', 11, white);
  const hd = ((heading * 180 / Math.PI) % 360 + 360) % 360, dirs = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
  osdText(ctx, String(Math.round(hd)).padStart(3, '0') + '° ' + dirs[Math.round(hd / 45) % 8], Math.max(70, 72 / (osd._k)), 30, 'left', 13);
  // низ
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(30, h - 52, 220, 12);
  ctx.fillStyle = Pl.hp < 35 ? red : Pl.hp < 65 ? amber : '#9fd36a'; ctx.fillRect(30, h - 52, 220 * Pl.hp / 100, 12);
  osdText(ctx, 'ЗДОРОВЬЕ ' + Math.round(Pl.hp) + (Game.vest ? '  · БРОНЕЖИЛЕТ' : ''), 30, h - 66, 'left', 12);
  if (Game.hasJammer) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(30, h - 30, 140, 6); ctx.fillStyle = Pl.jamOn ? '#6ad3ff' : 'rgba(106,211,255,.6)'; ctx.fillRect(30, h - 30, 140 * Pl.jam / 100, 6); osdText(ctx, 'РЭБ ' + (Pl.jamOn ? 'ВКЛ' : 'E'), 178, h - 27, 'left', 10, '#6ad3ff'); }
  osdText(ctx, String(Pl.mag), w - 110, h - 52, 'right', 34, Pl.mag <= Math.ceil(g.mag * 0.2) ? red : white);
  osdText(ctx, '/' + g.mag, w - 104, h - 46, 'left', 14, 'rgba(244,244,238,.7)');
  osdText(ctx, g.name.toUpperCase(), w - 30, h - 22, 'right', 11, amber);
  if (Pl.reloadT > 0) { const t = 1 - Pl.reloadT / g.reload; ctx.strokeStyle = amber; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy + 40, 12, -Math.PI / 2, -Math.PI / 2 + t * 6.283); ctx.stroke(); osdText(ctx, 'ПЕРЕЗАРЯДКА', cx, cy + 64, 'center', 11, amber); }
  else if (Pl.mag === 0) osdText(ctx, 'R — ПЕРЕЗАРЯДКА', cx, cy + 50, 'center', 12, red);
  if (overhead) { ctx.globalAlpha = 0.6 + Math.sin(now * 10) * 0.4; osdText(ctx, '▲ ДРОН СВЕРХУ', cx, cy - 70, 'center', 15, red); ctx.globalAlpha = 1; }
  else if ((Game.threatDir || []).some(t => t.d < 60)) { ctx.globalAlpha = 0.6 + Math.sin(now * 12) * 0.4; osdText(ctx, 'ДРОН РЯДОМ', cx, cy - 70, 'center', 15, red); ctx.globalAlpha = 1; }
  if (Game.bannerT > 0) osdBanner(ctx, Game.banner, cx, h * 0.24, w);
  for (const f of Game.floaters) { const p = project(f.pos); if (!p) continue; const k = osd._k; ctx.globalAlpha = clamp(f.life, 0, 1); osdText(ctx, f.text, p[0] / k, p[1] / k - (1.6 - f.life) * 24, 'center', f.big ? 14 : 12, f.bad ? '#ff8a7a' : f.big ? amber : white); }
  ctx.globalAlpha = 1;
  if (Pl.hp < 40 || Game.hurtFlash > 0) {
    const a = Math.max((40 - Pl.hp) / 60, Game.hurtFlash * 0.7);
    const gr = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.7);
    gr.addColorStop(0, 'rgba(120,0,0,0)'); gr.addColorStop(1, `rgba(150,0,0,${clamp(a, 0, 0.7)})`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  }
  if (Game.phase === 'done' && Game.reason === 'dead') { ctx.fillStyle = 'rgba(60,0,0,.5)'; ctx.fillRect(0, 0, w, h); osdText(ctx, 'ВЫ ПОГИБЛИ', cx, cy, 'center', 30, red); }
}
/* ---------- лента наград ---------- */
let feedShown = 0;
const FEED_IC = {
  drone: '<svg viewBox="0 0 20 20"><g stroke="#ff7a5c" stroke-width="2" fill="none"><path d="M4 4l12 12M16 4L4 16"/><circle cx="4" cy="4" r="2.5"/><circle cx="16" cy="4" r="2.5"/><circle cx="4" cy="16" r="2.5"/><circle cx="16" cy="16" r="2.5"/></g></svg>',
  veh: '<svg viewBox="0 0 20 20"><g fill="#ffb21e"><rect x="2" y="10" width="16" height="5" rx="1"/><rect x="6" y="6" width="7" height="4"/><rect x="12" y="7" width="7" height="1.6"/></g></svg>',
  troop: '<svg viewBox="0 0 20 20"><g fill="#c8b98a"><circle cx="10" cy="4.5" r="2.6"/><path d="M6 9h8l-1 6h-2l-.6 4h-.8L9 15H7z"/></g></svg>',
  house: '<svg viewBox="0 0 20 20"><path d="M3 10l7-6 7 6v7H3z" fill="none" stroke="#c8b98a" stroke-width="1.8"/><path d="M8 17v-4h4v4" stroke="#c8b98a" stroke-width="1.5" fill="none"/></svg>',
  obj: '<svg viewBox="0 0 20 20"><rect x="3" y="7" width="14" height="10" fill="none" stroke="#ffb21e" stroke-width="1.8"/><path d="M3 7l7-4 7 4" fill="none" stroke="#ffb21e" stroke-width="1.8"/></svg>',
  hit: '<svg viewBox="0 0 20 20"><g stroke="#c8b98a" stroke-width="1.8" fill="none"><circle cx="10" cy="10" r="6"/><path d="M10 1v5M10 14v5M1 10h5M14 10h5"/></g></svg>',
  miss: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="6" fill="none" stroke="#888" stroke-width="1.8" stroke-dasharray="3 3"/></svg>',
};
function paintFeed() {
  const el = $('feed'), list = Game.feed || [], top = list.length ? list[0].id : 0, now = performance.now();
  if (top !== feedShown) {
    feedShown = top;
    el.innerHTML = list.slice(0, 5).map(f => `<div class="fi ${f.cls}" data-t="${f.t}">${FEED_IC[f.cls] || FEED_IC.obj}<span>${f.text}</span><b>${f.coins ? (f.coins > 0 ? '+' : '') + f.coins + ' ◆' : '—'}</b></div>`).join('');
  }
  for (const n of el.children) n.classList.toggle('old', now - +n.dataset.t > 7000);
}
/* ---------- сенсорное управление ---------- */
function bindStick(el, which, base, knob) {
  el.addEventListener('pointerdown', e => {
    if (ui !== 'play' || paused) return;
    el.setPointerCapture(e.pointerId);
    sticks[which] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, t0: Game.thr || 0 };
    if (which === 'L') { base.style.display = knob.style.display = 'block'; base.style.left = knob.style.left = e.clientX + 'px'; base.style.top = knob.style.top = e.clientY + 'px'; }
  });
  el.addEventListener('pointermove', e => {
    const s = sticks[which]; if (!s || s.id !== e.pointerId) return;
    s.x = e.clientX; s.y = e.clientY;
    if (which === 'L') { knob.style.left = (s.ox + clamp(s.x - s.ox, -54, 54)) + 'px'; knob.style.top = (s.oy + clamp(s.y - s.oy, -54, 54)) + 'px'; }
  });
  const end = e => { if (!sticks[which] || sticks[which].id !== e.pointerId) return; sticks[which] = null; base.style.display = knob.style.display = 'none'; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
for (const b of document.querySelectorAll('#touch [data-act]')) {
  const a = b.dataset.act;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); Snd.unlock();
    if (a === 'fire') { fireTap = true; fireHeld = true; }
    else if (a === 'up') upHold = true; else if (a === 'down') downHold = true;
    else if (a === 'view') viewTap = true; else if (a === 'map') mapOpen = !mapOpen; else if (a === 'thermal') thermalTap = true;
    else if (a === 'aim') { aimHeld = !aimHeld; b.classList.toggle('on', aimHeld); }
    else if (a === 'reload') reloadTap = true; else if (a === 'jump') jumpTap = true;
    else if (a === 'crouch') { crouchOn = !crouchOn; b.classList.toggle('on', crouchOn); }
    else if (a === 'jam') jamHold = true;
  });
  const up = () => { if (a === 'fire') fireHeld = false; if (a === 'up') upHold = false; if (a === 'down') downHold = false; if (a === 'jam') jamHold = false; };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
}
bindStick($('zL'), 'L', $('bL'), $('kL'));
bindStick($('zR'), 'R', $('bR'), $('kR'));
/* ---------- запуск и итоги ---------- */
function startRun(mode) {
  if (!save.tutorial) { run = { pending: mode }; show('help'); return; }
  ensureMap(pick.season, () => {
    run = { mode, revived: false, doubled: false, banked: 0, committed: false };
    save.last = { season: pick.season, tod: 'day', start: pick.start };
    ending = false; paused = false; mapOpen = false;
    Game.wideFov = save.settings.fov === 'wide';
    const tr = save.trial, useTr = tr && ((mode === 'drone' && tr.cat === 'drones') || (mode === 'soldier' && tr.cat === 'guns'));
    if (useTr) save.trial = null;
    const craft = useTr && mode === 'drone' ? DRONES.find(x => x.id === tr.id) || droneDef() : droneDef();
    const gun = useTr && mode === 'soldier' ? GUNS.find(x => x.id === tr.id) || gunDef() : gunDef();
    if (mode === 'drone') Game.begin({ mode, start: pick.start, craft, up: save.up });
    else Game.begin({ mode, start: pick.start, gun, gear: save.owned.gear });
    if (useTr) { Game.banner = 'Испытание: ' + (mode === 'drone' ? craft.name : gun.name) + ' на этот выход'; Game.bannerT = 3.5; }
    feedShown = 0; $('feed').innerHTML = '';
    Game.boostT = save.boost || 0;
    run.lostSeen = 0;
    document.body.classList.toggle('m-drone', mode === 'drone'); document.body.classList.toggle('has-jam', save.owned.gear.includes('jammer')); document.body.classList.toggle('no-fire', mode === 'drone' && droneDef().type !== 'bomber'); document.body.classList.toggle('m-soldier', mode === 'soldier');
    crouchOn = false; aimHeld = false; fireHeld = false;
    for (const b of document.querySelectorAll('#touch .tb')) b.classList.remove('on');
    lookPixX = lookPixY = 0; mx = my = 0;
    if (!coarse) { try { const r = view.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { } }
    save.stats.sorties++; persist(false);
    show('play'); Snd.unlock();
  });
}
/* реклама раз в 6 потерянных дронов — в паузе между бортами, пока экран «Сигнал потерян» */
let lossAdBusy = false;
async function lossAd() {
  if (lossAdBusy) return;
  lossAdBusy = true;
  const shown = await Platform.fullscreen();
  if (shown) { save.lossAd = 0; persist(false); }
  lossAdBusy = false;
}
async function finishSortie() {
  if (ending) return;
  ending = true; paused = false;
  await new Promise(r => setTimeout(r, Game.reason === 'dead' ? 1600 : 300));
  if (Game.mode === 'soldier' && Game.reason === 'dead') await Platform.fullscreen();
  if (Game.phase === 'fly') return;
  openResults();
}
function openResults() {
  const m = Game.mode;
  $('o-title').textContent = Game.reason === 'dead' ? 'Вы погибли' : m === 'drone' ? 'Итоги вылетов' : 'Итоги боя';
  countUp($('o-score'), Game.score);
  if (m === 'drone') {
    $('o-l1').textContent = 'ЦЕЛИ'; $('o-v1').textContent = Game.kills;
    $('o-l2').textContent = 'ПЕРЕХВАТЫ'; $('o-v2').textContent = Game.intercepts || 0;
    $('o-l4').textContent = 'БОРТОВ'; $('o-v4').textContent = Game.lost;
  } else {
    $('o-l1').textContent = 'СБИТО'; $('o-v1').textContent = Game.kills;
    $('o-l2').textContent = 'СЕРИЯ'; $('o-v2').textContent = Game.maxCombo > 1 ? '×' + Game.maxCombo : '—';
    $('o-l4').textContent = 'ЗДОРОВЬЕ'; $('o-v4').textContent = Math.round(Game.player.hp);
  }
  $('o-v3').textContent = fmtClock(Game.sortieT);
  $('o-coins').textContent = '+' + Game.payout() * (run && run.doubled ? 2 : 1);
  const prev = save.best[m] || 0;
  $('o-rec').textContent = Game.score > prev && Game.score > 0 ? 'Новый рекорд выхода!' : 'Рекорд выхода: ' + prev + ' монет';
  const tally = {};
  for (const k in Game.kk || {}) tally[VEH[k] ? VEH[k].name : k] = Game.kk[k];
  for (const k in Game.foeKinds || {}) tally[FOE[k].name] = (tally[FOE[k].name] || 0) + Game.foeKinds[k];
  if (Game.intercepts) tally['Перехваты'] = Game.intercepts;
  if (Game.troopKills) tally['Пехота'] = Game.troopKills;
  if (Game.objKills) tally['Постройки'] = Game.objKills;
  $('o-best').innerHTML = Object.keys(tally).map(k => `<span>${k} ×${tally[k]}</span>`).join('');
  show('over');
}
function countUp(el, to) {
  const t0 = performance.now();
  const step = () => { const t = clamp((performance.now() - t0) / 900, 0, 1); el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3))); if (t < 1) requestAnimationFrame(step); };
  step();
}
function payoutNow() {
  if (!run || run.banked == null) return 0;
  const total = Game.payout() * (run.doubled ? 2 : 1), add = Math.max(0, total - run.banked);
  run.banked = total;
  if (add) { save.coins += add; persist(true); }
  return total;
}
function commitRun() {
  if (!run || run.committed || run.pending) return;
  save.boost = Game.boostT || 0;
  const total = payoutNow();
  $('o-coins').textContent = total;
  const m = Game.mode;
  save.best[m] = Math.max(save.best[m] || 0, Game.score);
  save.stats.time += Math.floor(Game.sortieT);
  const kk = {}, fk = {};
  if (m === 'drone') { for (const k in Game.kk || {}) kk[k] = Game.kk[k]; save.stats.kills += Game.kills; }
  else { save.stats.foes += Game.kills; save.stats.waves = Math.max(save.stats.waves, Math.floor(Game.sortieT)); }
  for (const k in Game.foeKinds || {}) fk[k] = Game.foeKinds[k];
  save.stats.razed += Game.objKills || 0;
  const ready = trackTasks({ vehKills: m === 'drone' ? Game.kills - (Game.objKills || 0) : 0, kk, objKills: Game.objKills || 0, intercepts: Game.intercepts || 0, foes: m === 'soldier' ? Game.kills : 0, soldierT: m === 'soldier' ? Math.floor(Game.sortieT) : 0, fk, nightCoins: Game.nightCoins || 0, score: Game.score });
  if (ready) setTimeout(() => toast('Задача дня выполнена — заберите награду в меню'), 300);
  run.committed = true;
  persist(true);
}
async function watch(grant) {
  Snd.unlock();
  const ok = await Platform.rewarded();
  if (!ok) { toast('Реклама сейчас недоступна — попробуйте чуть позже'); return false; }
  grant(); return true;
}
/* ---------- цикл ---------- */
function loop(now) {
  try { loopBody(now); } catch (e) { window.__loopErr = String(e && e.stack || e); console.error(e); }
  requestAnimationFrame(loop);
}
function loopBody(now) {
  const dt = Math.min(0.05, (now - (loop.t || now)) / 1000);
  loop.t = now;
  resize();
  Game.dtCam = dt;
  const portrait = coarse && innerHeight > innerWidth;
  const live = ui === 'play' && !paused && !Platform.blocked && !portrait;
  if (live) Game.tick(dt, readInput(dt));
  else if (ui !== 'play' && ui !== 'over' && ui !== 'load' && ui !== 'pause') { if (Game.phase !== 'menu') { Game.phase = 'menu'; War.setMode('menu'); } Game.tickMenu(dt); }
  else if (ui === 'over') Game.tickMenu(dt);
  if (ui === 'play' && Game.over && !ending) finishSortie();
  if (ui === 'play' && Game.mode === 'drone' && run && Game.lost !== run.lostSeen) {
    const d = Game.lost - (run.lostSeen || 0); run.lostSeen = Game.lost;
    if (d > 0) { save.lossAd += d; if (save.lossAd >= 6 && Game.phase === 'boom') lossAd(); }
  }
  const cam = Game.camera(), env = Game.env();
  const aspect = view.width / Math.max(1, view.height);
  let fov = ui === 'play' ? (Game.wideFov ? 1.42 : 1.25) : 1.05;
  if (ui === 'play' && Game.mode === 'soldier') fov = lerp(Game.wideFov ? 1.38 : 1.22, Game.gun.scope ? 0.32 : Game.hasScope ? 0.62 : 0.85, Game.player.aim);
  if (ui === 'play' && Game.mode === 'drone' && Game.view === 0) fov += clamp(V.len(Game.drone.vel) / 50, 0, 1) * 0.1;
  Render.begin(cam.pos, cam.q, fov, aspect, env);
  Game.draw();
  Render.flush();
  if (ui === 'play' && Game.mode === 'drone' && Game.phase === 'fly') Snd.update(Math.max(Game.thr, 0.2), V.len(Game.drone.vel));
  else if (ui === 'play' && Game.mode === 'soldier') {
    let lvl = 0, pitch = 420;
    for (const f of War.foes) if (!f.dead) { const d = V.dist(f.p, Game.player.pos); const l = clamp(1 - d / 220, 0, 1); if (l > lvl) { lvl = l; pitch = f.kind === 'heavy' ? 160 : f.kind === 'bomber' ? 240 : 420 + (f.state === 'dive' ? 260 : 0); } }
    Snd.enemy(lvl, pitch);
  } else Snd.update(0, 0);
  drawOsd();
  if (ui === 'play') paintFeed();
  if (live && run && !run.committed && now - (loop.bank || 0) > 3000) { loop.bank = now; save.boost = Game.boostT; payoutNow(); }
  if (live && now - (loop.saved || 0) > 20000) { loop.saved = now; persist(true); }
}
/* ---------- события ---------- */
addEventListener('keydown', e => {
  held[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (ui === 'pause' && e.code === 'KeyP') { setPause(false); return; }
  if (ui !== 'play') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mapOpen && e.code === 'Escape') { mapOpen = false; return; } if (!paused) setPause(true); }
  if (paused || e.repeat) return;
  if (e.code === 'KeyV') viewTap = true;
  if (e.code === 'KeyM' || e.code === 'Tab') mapOpen = !mapOpen;
  if (e.code === 'KeyT') thermalTap = true;
  if (e.code === 'KeyC') crouchOn = !crouchOn;
  if (e.code === 'KeyR') reloadTap = true;
});
addEventListener('keyup', e => { held[e.code] = false; });
view.addEventListener('mousemove', e => {
  if (ui !== 'play' || paused || coarse) return;
  if (document.pointerLockElement === view) { lookPixX += e.movementX; lookPixY += e.movementY; }
  else { const r = view.getBoundingClientRect(); mx = clamp((e.clientX - r.left - r.width / 2) / (r.height * 0.38), -1, 1); my = clamp((e.clientY - r.top - r.height / 2) / (r.height * 0.38), -1, 1); }
});
view.addEventListener('mousedown', e => {
  if (ui !== 'play' || paused) return;
  Snd.unlock();
  if (document.pointerLockElement !== view && !coarse) { try { const r = view.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (er) { } if (Game.mode === 'drone') return; }
  if (e.button === 0) { fireTap = true; fireHeld = true; }
  if (e.button === 2) aimHeld = true;
});
addEventListener('mouseup', e => { if (e.button === 0) fireHeld = false; if (e.button === 2 && !coarse) aimHeld = false; });
view.addEventListener('wheel', e => { if (ui !== 'play') return; e.preventDefault(); if (Game.mode === 'drone') Game.thr = clamp(Game.thr - Math.sign(e.deltaY) * 0.06, Game.specs && Game.specs.type === 'wing' ? 0.35 : 0, 1); }, { passive: false });
view.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => {
  const was = locked; locked = document.pointerLockElement === view;
  if (!locked) { mx = 0; my = 0; fireHeld = false; aimHeld = false; }
  if (was && !locked && ui === 'play' && !paused && Game.phase === 'fly') setPause(true);
});
addEventListener('blur', () => { for (const k in held) held[k] = false; fireHeld = false; upHold = downHold = jamHold = false; });
function setPause(on) {
  if (ui !== 'play' && ui !== 'pause') return;
  paused = on;
  if (on) show('pause');
  else { show('play'); if (!coarse && !locked) { try { const r = view.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { } } }
}
document.addEventListener('click', e => { if (e.target.closest('.btn, .mode, .mapb')) Snd.ui(); });
for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => { Snd.unlock(); pick.mode = b.dataset.start; Object.assign(pick, { season: World.seasonId || save.last.season, start: pick.mode === 'soldier' ? Math.max(0, save.last.start) : save.last.start }); show('deploy'); };
$('b-dback').onclick = () => show('menu');

$('d-season').onclick = e => { const b = e.target.closest('[data-season]'); if (!b) return; pick.season = b.dataset.season; save.last.season = pick.season; paintDeploy(); ensureMap(pick.season, () => paintDeploy()); };
$('b-dshop').onclick = () => { shopTab = pick.mode === 'drone' ? 'drones' : 'guns'; shopBack = 'deploy'; show('shop'); };
$('b-go').onclick = () => startRun(pick.mode);
$('b-boost').onclick = () => watch(() => { save.boost = 300; save.boostAt = Platform.now(); persist(false); paintDeploy(); toast('Монеты ×2 на 5 минут боя'); });
let shopBack = 'menu';
$('b-shop').onclick = () => { shopBack = 'menu'; show('shop'); };
$('b-sback2').onclick = () => show(shopBack);
$('s-tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; shopTab = b.dataset.tab; paintShop(); };
$('s-cards').onclick = e => {
  const t = e.target.closest('[data-trial]');
  if (t) { const [cat, id] = t.dataset.trial.split(':'); watch(() => { save.trial = { cat, id }; persist(false); paintShop(); toast('Следующий выход — испытание. Покупать не нужно'); }); return; }
  const b = e.target.closest('[data-buy]'); if (!b) return;
  const [cat, id] = b.dataset.buy.split(':');
  const list = cat === 'drones' ? DRONES : cat === 'guns' ? GUNS : GEAR, item = list.find(x => x.id === id);
  if (save.owned[cat].includes(id)) { if (cat === 'drones') save.drone = id; if (cat === 'guns') save.gun = id; persist(false); paintShop(); return; }
  if (save.coins < item.price) { toast('Не хватает монет: нужно ещё ' + (item.price - save.coins)); return; }
  save.coins -= item.price; save.owned[cat].push(id);
  if (cat === 'drones') save.drone = id; if (cat === 'guns') save.gun = id;
  persist(true); paintShop(); toast(item.name + ' — куплено'); Snd.pickup();
};
$('b-up').onclick = () => show('ups');
$('b-uback').onclick = () => show('menu');
$('u-cards').onclick = e => {
  const id = e.target.dataset && e.target.dataset.up; if (!id) return;
  const u = UPGRADES.find(x => x.id === id), lv = save.up[id] | 0;
  if (lv >= u.max) return;
  const cost = upCost(lv);
  if (save.coins < cost) { toast('Не хватает монет'); return; }
  save.coins -= cost; save.up[id] = lv + 1; persist(true); paintUps(); Snd.pickup();
};
$('b-rec').onclick = () => show('recs');
$('b-rback').onclick = () => show('menu');
$('b-set').onclick = () => show('sets');
$('b-sback').onclick = () => show('menu');
$('o-sound').onclick = () => { save.settings.sound = !save.settings.sound; Snd.setEnabled(save.settings.sound); persist(false); paintSets(); };
$('o-inv').onclick = () => { save.settings.invert = !save.settings.invert; persist(false); paintSets(); };
$('o-sens').onclick = () => { const a = [0.7, 1, 1.35]; save.settings.sens = a[(a.indexOf(save.settings.sens) + 1) % 3]; persist(false); paintSets(); };
$('o-q').onclick = () => { save.settings.quality = save.settings.quality === 'low' ? 'high' : 'low'; persist(false); paintSets(); };
$('o-fov').onclick = () => { save.settings.fov = save.settings.fov === 'wide' ? 'normal' : 'wide'; persist(false); paintSets(); };
$('m-tasks').onclick = e => {
  const b = e.target.closest('[data-task]'); if (!b) return;
  const t = save.tasks.list[+b.dataset.task]; if (!t || t.claimed) return;
  const def = TASKS.find(x => x.id === t.id); if (!def || t.prog < def.goal) return;
  t.claimed = true; save.coins += def.reward; persist(true); Snd.pickup(); toast('+' + def.reward + ' монет'); paintMenu();
};
$('b-help').onclick = () => show('help');
$('b-ok').onclick = () => { save.tutorial = true; persist(false); if (run && run.pending) { const m = run.pending; run = null; startRun(m); } else show('menu'); };
$('g-pause').onclick = () => setPause(true);
$('b-resume').onclick = () => setPause(false);
$('b-bank').onclick = () => { Game.finish(); paused = false; show('play'); };
$('b-restart').onclick = () => { Game.finish(); commitRun(); paused = false; startRun(run.mode); };
$('b-pmenu').onclick = () => { Game.finish(); commitRun(); show('menu'); };
$('b-revive').onclick = () => watch(() => {
  if (!run || run.revived) return;
  run.revived = true; ending = false;
  Game.player.hp = 70; Game.player.hurtT = 9; Game.over = false; Game.reason = ''; Game.phase = 'fly';
  for (const f of War.foes) if (f.mission === 'player' && V.dist(f.p, Game.player.pos) < 60) f.mission = 'leave';
  show('play');
  if (!coarse) { try { const r = view.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { } }
});
$('b-double').onclick = () => watch(() => { if (!run || run.doubled) return; run.doubled = true; $('o-coins').textContent = payoutNow(); $('b-double').disabled = true; $('b-revive').hidden = true; toast('Монеты удвоены'); });
$('b-again').onclick = () => { commitRun(); startRun(run.mode); };
$('b-omenu').onclick = () => { commitRun(); show('menu'); };
function adCoins() { return 120 + Math.min(380, Math.floor((save.stats.time || 0) / 600) * 20); }
$('b-coins').onclick = () => {
  if (Platform.now() - save.adAt < 240000) { toast('Бонус ещё копится'); return; }
  const n = adCoins();
  watch(() => { save.coins += n; save.adAt = Platform.now(); persist(true); paintMenu(); toast('+' + n + ' монет'); });
};
$('b-login').onclick = async () => { await Platform.login(); persist(true); paintMenu(); };
$('b-reload').onclick = () => location.reload();
addEventListener('pointerdown', () => Snd.unlock());
Platform.onSaveError = reason => { if (reason === 'REVISION_CONFLICT') $('conflict').hidden = false; };
Platform.onAuth = () => { if (ui === 'menu') paintMenu(); };
Platform.flushSoon = () => persist(true);
Platform.onNotice = t => toast(t);
Platform.onTaskReward = n => { if (!save) return; save.coins += n; persist(true); if (ui === 'menu') paintMenu(); toast('Задание выполнено: +' + n + ' монет'); };
$('b-net').onclick = () => Net.check();

async function boot() {
  try {
    let local = null;
    try { local = JSON.parse(localStorage.getItem('nit_save') || 'null'); } catch (e) { }
    save = sanitize(local);
    resize();
    const low = save.settings.quality === 'low' || coarse;
    Render.init(view, low);
    Snd.setEnabled(save.settings.sound);
    const world = new Promise(resolve => setTimeout(() => { Game.build(save.last.season, low); resolve(); }, 30));
    await Platform.init(world);
    const merged = sanitize(Platform.load());
    if ((merged.ts || 0) >= (save.ts || 0)) save = merged;
    const day = new Date(Platform.now()).toISOString().slice(0, 10);
    if (save.daily !== day) { save.daily = day; save.coins += 40; persist(true); toast('Ежедневное довольствие: 40 монет'); }
    show('menu');
    Platform.started();
    requestAnimationFrame(loop);
  } catch (e) {
    $('err').style.display = 'flex';
    $('err').textContent = 'Не удалось запустить графику. Обновите браузер и попробуйте снова.';
    console.error(e); window.__bootErr = String(e && e.stack || e);
  }
}
addEventListener('error', ev => console.error(ev.error || ev.message));
boot();
