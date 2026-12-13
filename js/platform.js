'use strict';
// Telegram Mini App + реклама Adsgram. Игра работает только в Telegram и только с интернетом.
const ADS = { reward: '64405', inter: 'int-64406', task: 'task-64407' };
const TASK_COINS = 250;

const Platform = {
  sdk: null, tg: null, hidden: false, ad: false, auth: false, busy: false, offline: false, outside: false,
  booted: 0, lastReward: -1e9, lastFull: -1e9, name: '', cloud: null,
  adR: null, adI: null,
  get blocked() { return this.hidden || this.ad || this.offline || this.outside; },

  async init(loadDone) {
    this.booted = performance.now();
    const dev = /[?&]dev=1/.test(location.search);
    await Net.start();
    await need('https://telegram.org/js/telegram-web-app.js', () => window.Telegram && Telegram.WebApp);
    this.tg = window.Telegram && Telegram.WebApp || null;
    const inside = !!(this.tg && this.tg.initData);
    if (!inside && !dev) { this.outside = true; Net.screen('tg'); await new Promise(() => {}); }
    if (this.tg) {
      try { this.tg.ready(); this.tg.expand(); } catch (e) { }
      /* телефон: полный экран и фиксация горизонтали (Bot API 8.0+) */
      const mob = /android|ios/.test(String(this.tg.platform || ''));
      const v8 = this.tg.isVersionAtLeast && this.tg.isVersionAtLeast('8.0');
      if (mob && v8) {
        try { if (!this.tg.isFullscreen) this.tg.requestFullscreen(); } catch (e) { }
        let locked = false;
        const lock = () => { if (locked || innerWidth <= innerHeight) return; try { this.tg.lockOrientation(); locked = true; } catch (e) { } };
        lock(); addEventListener('resize', lock);
        try { this.tg.onEvent('fullscreenChanged', lock); } catch (e) { }
      }
      try { this.tg.disableVerticalSwipes && this.tg.disableVerticalSwipes(); } catch (e) { }
      try { this.tg.setHeaderColor('#0b0e09'); this.tg.setBackgroundColor('#0b0e09'); } catch (e) { }
      try { const u = this.tg.initDataUnsafe && this.tg.initDataUnsafe.user; if (u) this.name = u.first_name || u.username || ''; } catch (e) { }
      try { this.tg.onEvent('activated', () => { this.hidden = false; Snd.setForced(this.ad); Net.check(); }); this.tg.onEvent('deactivated', () => { this.hidden = true; Snd.setForced(true); if (this.flushSoon) this.flushSoon(); }); } catch (e) { }
    }
    await need('https://sad.adsgram.ai/js/sad.min.js', () => window.Adsgram);
    if (window.Adsgram) {
      try { this.adR = Adsgram.init({ blockId: ADS.reward }); } catch (e) { console.warn(e); }
      try { this.adI = Adsgram.init({ blockId: ADS.inter }); } catch (e) { console.warn(e); }
      const quiet = c => { if (!c) return; for (const ev of ['onBannerNotFound', 'onNonStopShow', 'onTooLongSession']) try { c.addEventListener(ev, () => { if (ev === 'onTooLongSession' && this.onNotice) this.onNotice('Сессия слишком долгая — перезапустите приложение, чтобы снова смотреть рекламу'); }); } catch (e) { } };
      quiet(this.adR); quiet(this.adI);
    }
    this.setupTask();
    this.cloud = await this.cloudLoad();
    await loadDone;
  },
  started() { },
  now() { return Date.now(); },

  /* ---------- сохранения: устройство + облако Telegram (кусками по 4000 символов) ---------- */
  cs() { try { const c = this.tg && this.tg.CloudStorage; return c && this.tg.isVersionAtLeast && this.tg.isVersionAtLeast('6.9') ? c : null; } catch (e) { return null; } },
  cloudLoad() {
    const cs = this.cs();
    if (!cs) return Promise.resolve(null);
    return new Promise(res => {
      const done = v => { clearTimeout(to); res(v); };
      const to = setTimeout(() => res(null), 5000);
      try {
        cs.getItem('nit_n', (err, n) => {
          n = parseInt(n, 10);
          if (err || !n) return done(null);
          const keys = Array.from({ length: n }, (_, i) => 'nit_' + i);
          cs.getItems(keys, (err2, vals) => {
            if (err2 || !vals) return done(null);
            try { done(JSON.parse(keys.map(k => vals[k] || '').join(''))); } catch (e) { done(null); }
          });
        });
      } catch (e) { done(null); }
    });
  },
  load() {
    let local = null;
    try { local = JSON.parse(localStorage.getItem('nit_save') || 'null'); } catch (e) { }
    const cloud = this.cloud;
    if (cloud && local) return (cloud.ts || 0) >= (local.ts || 0) ? cloud : local;
    return cloud || local;
  },
  save(data) {
    data.ts = Date.now();
    this.pending = data;
    try { localStorage.setItem('nit_save', JSON.stringify(data)); } catch (e) { }
  },
  flush() {
    const cs = this.cs(), data = this.pending;
    if (!cs || !data || this.offline) return Promise.resolve({ success: true });
    const s = JSON.stringify(data), parts = [];
    for (let i = 0; i < s.length; i += 4000) parts.push(s.slice(i, i + 4000));
    if (parts.length > 60) return Promise.resolve({ success: false });
    return new Promise(res => {
      let left = parts.length + 1, ok = true;
      const one = err => { if (err) ok = false; if (--left === 0) res({ success: ok }); };
      try {
        parts.forEach((p, i) => cs.setItem('nit_' + i, p, one));
        cs.setItem('nit_n', String(parts.length), one);
      } catch (e) { res({ success: false }); }
    });
  },
  async login() { },

  /* ---------- реклама Adsgram ---------- */
  async fullscreen() {
    if (!this.adI || this.busy || this.offline) return false;
    const t = performance.now();
    if (t - this.lastReward < 30000 || t - this.lastFull < 125000 || t - this.booted < 60000) return false;
    this.busy = true; this.ad = true; Snd.setForced(true);
    let shown = false;
    try { const r = await this.adI.show(); shown = !!(r && !r.error); } catch (e) { shown = false; }
    this.ad = false; this.busy = false; Snd.setForced(this.hidden);
    if (shown) this.lastFull = performance.now();
    return shown;
  },
  async rewarded() {
    if (!this.adR || this.busy || this.offline) return false;
    this.busy = true; this.ad = true; Snd.setForced(true);
    let reward = false;
    try { const r = await this.adR.show(); reward = !!(r && r.done && !r.error); } catch (e) { reward = false; }
    this.ad = false; this.busy = false; Snd.setForced(this.hidden);
    if (reward) this.lastReward = performance.now();
    return reward;
  },
  rewardSupported() { return !!this.adR; },

  /* ---------- задание Adsgram в меню ---------- */
  setupTask() {
    const box = document.getElementById('ag-box'), el = document.getElementById('ag-task');
    if (!box || !el) return;
    if (!window.customElements || !customElements.get('adsgram-task')) { box.hidden = true; return; }
    box.hidden = false;
    el.addEventListener('reward', () => { if (this.onTaskReward) this.onTaskReward(TASK_COINS); });
    const hide = () => { box.hidden = true; };
    el.addEventListener('onBannerNotFound', hide);
    el.addEventListener('onError', hide);
    el.addEventListener('onTooLongSession', hide);
  },
};

/* скрипт мог не загрузиться, если связь пропала при запуске — подгружаем заново */
function need(src, have) {
  if (have()) return Promise.resolve(true);
  return new Promise(res => {
    const sc = document.createElement('script');
    sc.src = src; sc.async = true;
    const to = setTimeout(() => res(!!have()), 8000);
    sc.onload = () => { clearTimeout(to); res(!!have()); };
    sc.onerror = () => { clearTimeout(to); res(false); };
    document.head.appendChild(sc);
  });
}

/* ---------- без интернета игра не работает ---------- */
const Net = {
  ok: true, fails: 0, timer: 0,
  screen(kind) {
    const el = document.getElementById('net');
    if (!el) return;
    el.querySelector('h2').textContent = kind === 'tg' ? 'ОТКРОЙТЕ В TELEGRAM' : 'НЕТ СВЯЗИ';
    el.querySelector('p').textContent = kind === 'tg' ? 'Нить работает как мини-приложение Telegram. Запустите игру из бота.' : 'Нить работает только с интернетом. Проверьте подключение — игра продолжится сама.';
    el.querySelector('button').hidden = kind === 'tg';
    el.hidden = !kind;
  },
  async ping() {
    if (navigator.onLine === false) return false;
    const ctl = window.AbortController ? new AbortController() : null;
    const to = setTimeout(() => ctl && ctl.abort(), 6000);
    try {
      const r = await fetch('ping.txt?t=' + Date.now(), { cache: 'no-store', signal: ctl && ctl.signal });
      return r.ok;
    } catch (e) { return false; } finally { clearTimeout(to); }
  },
  set(ok) {
    if (ok) this.fails = 0; else this.fails++;
    const off = !ok && (this.fails >= 2 || navigator.onLine === false);
    if (off === Platform.offline) return;
    Platform.offline = off;
    Snd.setForced(off || Platform.hidden || Platform.ad);
    this.screen(off ? 'net' : null);
    if (!off && Platform.flushSoon) Platform.flushSoon();
  },
  async check() { this.set(await this.ping()); },
  async start() {
    let ok = await this.ping();
    if (!ok) { this.fails = 2; this.set(false); }
    while (!ok) { await new Promise(r => setTimeout(r, 3000)); ok = await this.ping(); }
    this.set(true);
    clearInterval(this.timer);
    this.timer = setInterval(() => { if (!Platform.hidden) this.check(); }, 15000);
  },
};
addEventListener('offline', () => { Net.fails = 2; Net.set(false); });
addEventListener('online', () => Net.check());

document.addEventListener('visibilitychange', () => {
  Platform.hidden = document.hidden;
  Snd.setForced(document.hidden || Platform.ad || Platform.offline);
  if (document.hidden && Platform.flushSoon) Platform.flushSoon();
  if (!document.hidden) Net.check();
});
window.addEventListener('pagehide', () => { Platform.hidden = true; Snd.setForced(true); if (Platform.flushSoon) Platform.flushSoon(); });
