'use strict';
// ================= App / UI / input / loop =================
const $ = id => document.getElementById(id);
const Main = {
  save: { coins: 0, best: 0, owned: ['mig29'], sel: 'mig29', sound: true, ctrl: 'mouse', invert: false, quality: 1, view: 'fp', assist: true, autofire: false, sens: 1, records: [], up: {}, wingman: true, bestBy: {}, adT: 0, voice: true, stats: {}, inv: {}, adItemT: {} },
  paused: false, adOpen: false, earned: 0, doubled: false,

  async boot() {
    this.bootT = Date.now(); setInterval(() => { if (this.screen === 'menu' || this.screen === 'hangar') this.adBtn(); if (this.screen === 'shop' && !this.adOpen) this.renderShop(); }, 1000);
    try {
      GL.init($('gl')); HUD.init($('hud'));
    } catch (e) { $('err').style.display = 'flex'; $('err').textContent = 'WebGL недоступен / WebGL not available'; return; }
    await YSDK.init();
    LANG = ['ru', 'be', 'kk', 'uk', 'uz', 'tr'].includes(YSDK.lang) ? 'ru' : 'en';
    if (LANG !== 'ru') document.documentElement.lang = 'en';
    this.applyLang();
    const d = await YSDK.load();
    if (d && typeof d === 'object') Object.assign(this.save, d);
    else if ('ontouchstart' in window && navigator.maxTouchPoints > 0) this.save.quality = 0.6;
    if (!this.save.owned.includes('mig29')) this.save.owned.push('mig29');
    if (!PLANES[this.save.sel]) this.save.sel = 'mig29';
    Radio.init(); Radio.on = this.save.voice !== false;
    Input.mode = this.save.ctrl; Input.invert = this.save.invert; G.view = this.save.view || 'fp';
    await new Promise(r => setTimeout(r, 30));
    World.gen(this.save.quality);
    Models.init();
    G.menuPlane = this.save.sel;
    YSDK.onPause = () => this.extPause(true); YSDK.onResume = () => this.extPause(false);
    this.bindUI(); this.bindInput();
    this.show('menu'); G.state = 'menu'; this.daily();
    this.initTask();
    const orient = () => { const p = (Input.touchUI || matchMedia('(pointer:coarse)').matches) && innerHeight > innerWidth * 1.05; document.body.classList.toggle('portrait', p); if (p && G.state === 'play' && !this.paused) this.pause(true); };
    addEventListener('resize', orient); orient();
    YSDK.ready();
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
  },
  applyLang() {
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
    document.title = T('title') + ' — ' + T('sub');
  },
  show(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
    if (name) $('scr-' + name).classList.add('show');
    this.screen = name;
    try { const bb = YSDK.tg && YSDK.tg.BackButton; if (bb) { const map = { hangar: 'b-hback', modes: 'b-mback', leaders: 'b-lback', settings: 'b-sback', shop: 'b-shback' }; if (map[name]) { bb.offClick(this.bbFn || (() => { })); this.bbFn = () => $(map[name]).click(); bb.onClick(this.bbFn); bb.show(); } else bb.hide(); } } catch (e) { }
    if (name === 'menu') { $('m-best').textContent = this.save.best; $('m-coins').textContent = this.save.coins; $('m-help').innerHTML = Input.mode === 'mouse' ? T('helpMouse') : T('helpKb'); }
    if (name === 'menu') this.renderStats();
    if (name === 'shop') this.renderShop();
    if (name === 'hangar') { this.renderCards(); const sc = document.querySelector('#cards .card.sel'); if (sc) setTimeout(() => sc.scrollIntoView({ inline: 'center', block: 'nearest' }), 30); }
    if (name === 'modes') document.querySelectorAll('.card.mode').forEach(el => { const m = el.dataset.mode, b = (this.save.bestBy || {})[m]; el.querySelector('.mrec').textContent = m !== 'free' && b ? T('recShort') + ': ' + b : ''; });
    if (name === 'menu' || name === 'hangar') { this.adBtn(); const b = $('b-adcoins'); if (name === 'hangar') $('h-coins').parentNode.before(b); else $('b-settings').after(b); }
    if (name === 'settings') this.renderSettings();
  },
  persist() { YSDK.save(this.save); },
  // Adsgram Task: sponsor task widget in the main menu (Telegram only)
  initTask() {
    const id = CFG.adsgramTask, box = $('taskbox'); if (!id || !YSDK.tg || !box) return;
    const add = () => {
      if (!customElements.get('adsgram-task')) return false;
      const r = CFG.taskReward || 250, el = document.createElement('adsgram-task');
      el.setAttribute('data-block-id', id); el.setAttribute('data-debug', CFG.adsgramDebug ? 'true' : 'false'); el.className = 'task';
      el.innerHTML = `<span slot="reward" class="task__reward">+${r} 🪙</span><div slot="button" class="task__btn">${T('taskGo')}</div><div slot="claim" class="task__btn claim">${T('taskClaim')}</div><div slot="done" class="task__btn done">${T('taskDone')}</div>`;
      el.addEventListener('reward', () => { this.save.coins += r; this.persist(); Snd.fanfare(); YSDK.haptic('ok'); this.toast(T('taskTxt') + '<br>+' + r + ' 🪙'); if (this.screen === 'menu') $('m-coins').textContent = this.save.coins; });
      const hide = () => { box.classList.remove('on'); };
      el.addEventListener('onBannerNotFound', hide); el.addEventListener('onError', hide); el.addEventListener('onTooLongSession', hide);
      box.innerHTML = ''; box.appendChild(el); box.classList.add('on'); return true;
    };
    if (!add()) { let n = 0; const iv = setInterval(() => { if (add() || ++n > 40) clearInterval(iv); }, 250); }
  },
  toast(t, ms = 3200) { const el = $('toast'); el.innerHTML = t; el.style.display = 'block'; clearTimeout(this.toastT); this.toastT = setTimeout(() => el.style.display = 'none', ms); },
  daily() { // login streak: 40, 80 … 280 coins (day 7+)
    const day = Math.floor((Date.now() + 3 * 3600e3) / 86400e3), s = this.save;
    if (s.lastDay === day) return;
    s.streak = s.lastDay === day - 1 ? Math.min((s.streak || 0) + 1, 7) : 1; s.lastDay = day;
    const c = 40 * s.streak; s.coins += c; this.persist();
    setTimeout(() => { this.toast(T('daily') + ' · ' + T('dayN') + ' ' + s.streak + '<br>+' + c + ' 🪙'); if (this.screen === 'menu') $('m-coins').textContent = s.coins; }, 800);
  },
  adBtn() {
    const b = $('b-adcoins'); if (!b) return;
    const left = 300 - (Date.now() - (this.save.adT || 0)) / 1000;
    if (left > 0) { b.disabled = true; b.textContent = T('adWait') + ' ' + Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0'); }
    else { b.disabled = false; b.textContent = T('adCoins'); }
  },
  // interstitials: only between sorties and never more often than every 3 minutes
  async adThen(fn) {
    const now = Date.now();
    if (now - (this.lastInter || 0) > 180000 && now - (this.bootT || now) > 60000) {
      this.lastInter = now;
      await YSDK.fullscreen(() => this.extPause(true), () => { this.adOpen = false; Snd.setPaused(false); });
    }
    fn();
  },
  saveProgress() { /* coins only applied at game over */ },

  requestLock() {
    if (Input.touchUI || this.save.ctrl !== 'mouse') return;
    try { const r = $('gl').requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { }
  },
  exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } },
  // ---------- flows ----------
  play(mode) {
    Snd.init(); Snd.setOn(this.save.sound); Snd.resume();
    this.mode = mode || this.mode || 'endless';
    ['endless', 'defense', 'duel', 'free'].forEach(m => document.body.classList.toggle('m' + m, m === this.mode));
    G.startRun(this.save.sel, this.mode); G.state = 'play'; G.ammoAdUsed = false; this.paused = false; this.doubled = false;
    this.show(null); document.body.classList.add('playing');
    YSDK.gameplay(true); this.requestLock();
  },
  pause(p) {
    if (G.state !== 'play' || (G.player && G.player.dead)) return;
    this.paused = p;
    if (p) { this.exitLock(); this.show('pause'); $('b-pammo').style.display = G.ammoAdUsed || this.mode === 'free' ? 'none' : 'block'; Snd.silence(); Snd.setPaused(true); YSDK.gameplay(false); document.body.classList.remove('playing'); Input.lmb = false; }
    else { this.show(null); this.requestLock(); Snd.setPaused(this.adOpen); document.body.classList.add('playing'); YSDK.gameplay(true); this.last = performance.now(); }
  },
  extPause(p) {
    this.adOpen = p; Snd.setPaused(p);
    if (p && G.state === 'play' && !this.paused) this.pause(true);
  },
  async gameOver() {
    G.state = 'over'; document.body.classList.remove('playing'); this.exitLock();
    Snd.silence();
    const md = this.mode || 'endless';
    this.earned = md === 'free' ? 0 : Math.floor(G.score / 20 * (G.deathCause === 'eject' ? 1.25 : 1) * (md === 'duel' ? 1.3 : 1) * (G.coinMul || 1));
    this.recordStats(md);
    document.querySelector('#scr-over h2').textContent = G.deathCause === 'base' ? T('baseLostTxt') : G.deathCause === 'eject' ? T('ejected') : T('over');
    $('o-ejb').style.display = G.deathCause === 'eject' ? 'block' : 'none';
    this.save.coins += this.earned;
    const BB = this.save.bestBy = this.save.bestBy || {}; if (!BB.endless && this.save.best) BB.endless = this.save.best;
    const rec = md !== 'free' && G.score > (BB[md] || 0); if (rec) BB[md] = G.score;
    if (md === 'endless') this.save.best = BB.endless || 0;
    if (G.score > 0 && md !== 'free') { const R0 = this.save.records || []; R0.push({ s: G.score, w: G.wave, k: G.kills, p: this.save.sel, d: Date.now(), m: md }); R0.sort((a, b) => b.s - a.s); this.save.records = R0.slice(0, 10); }
    this.persist(); if (md === 'endless') YSDK.score(this.save.best);
    $('o-wave').textContent = G.wave; $('o-kills').textContent = G.kills; $('o-score').textContent = G.score; $('o-best').textContent = BB[md] || 0; $('o-coins').textContent = this.earned;
    $('o-rec').style.display = rec && G.score > 0 ? 'block' : 'none';
    $('b-revive').style.display = G.revived || md === 'free' ? 'none' : 'block';
    $('b-double').style.display = this.earned > 0 && !this.doubled ? 'block' : 'none';
    // Adsgram interstitial: natural break right after a defeat, at most once per 3 minutes, never mid-sortie
    const now = Date.now();
    if (md !== 'free' && G.t > 40 && now - (this.lastInter || 0) > 180000 && now - (this.bootT || now) > 60000) {
      this.lastInter = now; await YSDK.fullscreen(() => { this.adOpen = true; Snd.setPaused(true); }, () => { this.adOpen = false; Snd.setPaused(false); });
    }
    if (G.state === 'over') this.show('over');
  },
  // lifetime pilot statistics (deltas, so a revived sortie is not counted twice)
  recordStats(md) {
    const S = this.save.stats = this.save.stats || {}, st = G.st || {}, L = G.statLast || (G.statLast = { kills: 0, t: 0, shots: 0, hits: 0, bombers: 0, lands: 0 });
    const add = (k, v) => S[k] = (S[k] || 0) + Math.max(0, v);
    add('kills', G.kills - L.kills); add('time', G.t - L.t); add('shots', (st.shots || 0) - L.shots); add('hits', (st.hits || 0) - L.hits);
    add('bombers', (st.bombers || 0) - L.bombers); add('lands', (st.lands || 0) - L.lands);
    if (!G.revived) add('sorties', 1);
    add('deaths', 1);
    if (md === 'duel') S.aces = Math.max(S.aces || 0, G.kills);
    G.statLast = { kills: G.kills, t: G.t, shots: st.shots || 0, hits: st.hits || 0, bombers: st.bombers || 0, lands: st.lands || 0 };
  },
  renderStats() {
    const S = this.save.stats || {}, k = $('s-kills'); if (!k) return;
    k.textContent = S.kills || 0;
    const h = Math.floor((S.time || 0) / 3600), m = Math.floor((S.time || 0) % 3600 / 60);
    const acc = S.shots ? Math.round(100 * (S.hits || 0) / S.shots) + '%' : '—';
    const best = Math.max(...Object.values(this.save.bestBy || {}).concat([this.save.best || 0]));
    const cell = (v, l) => `<div><b>${v}</b><span>${T(l)}</span></div>`;
    $('s-grid').innerHTML = cell(S.sorties || 0, 'sSorties') + cell(h ? h + 'ч ' + m + 'м' : m + ' мин', 'sTime') + cell(acc, 'sAcc') + cell(best, 'sBest') + cell(S.bombers || 0, 'sBombers') + cell(S.lands || 0, 'sLands');
  },
  // ---------- shop: consumables for the next sortie (coins, or a rewarded ad for the cheap ones) ----------
  ITEMS: [
    { id: 'msl', ico: '🚀', p: 200, ad: true }, { id: 'flr', ico: '🎆', p: 120, ad: true }, { id: 'ext', ico: '🧯', p: 150, ad: true },
    { id: 'arm', ico: '🛡', p: 300 }, { id: 'rep', ico: '🔧', p: 350 }, { id: 'x2', ico: '💰', p: 400 },
  ],
  renderShop() {
    const inv = this.save.inv = this.save.inv || {}, box = $('shop-cards'); $('sh-coins').textContent = this.save.coins;
    const now = Date.now(), cool = 300000, nm = id => 'i' + id[0].toUpperCase() + id.slice(1);
    const mins = ms => Math.ceil(ms / 60000) + ' ' + T('minShort');
    const adLeft = cool - (now - (this.save.adT || 0));
    let html = `<div class="srow"><div class="ico">🪙</div><div class="txt"><h3>${T('freeCoins')}</h3><p>${T('freeCoinsD')}</p></div><div class="acts"><button class="btn ad" id="sh-ad" ${adLeft > 0 ? 'disabled' : ''}>${adLeft > 0 ? '⏳ ' + mins(adLeft) : '▶ +100 · ' + T('adShort')}</button></div></div>`;
    for (const it of this.ITEMS) {
      const n = inv[it.id] || 0, left = cool - (now - ((this.save.adItemT || {})[it.id] || 0)), full = n >= 3;
      html += `<div class="srow"><div class="ico">${it.ico}</div><div class="txt"><h3>${T(nm(it.id))}</h3><p>${T(nm(it.id) + 'D')}</p><div class="own">${n ? T('owned') + ': ' + n + '/3' : ''}</div></div><div class="acts">` +
        `<button class="btn primary" data-buy="${it.id}" ${full || this.save.coins < it.p ? 'disabled' : ''}>${it.p} 🪙</button>` +
        (it.ad ? `<button class="btn ad" data-adbuy="${it.id}" ${full || left > 0 ? 'disabled' : ''}>${left > 0 ? '⏳ ' + mins(left) : '▶ ' + T('adShort')}</button>` : '') + `</div></div>`;
    }
    const st = box.scrollTop; box.innerHTML = html; box.scrollTop = st;
    $('sh-ad').onclick = () => { Snd.click(); $('b-adcoins').click(); };
    box.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
      Snd.click(); const it = this.ITEMS.find(x => x.id === b.dataset.buy);
      if (this.save.coins < it.p) { this.toast(T('noCoins')); return; }
      this.save.coins -= it.p; inv[it.id] = (inv[it.id] || 0) + 1; this.persist(); Snd.fanfare(); YSDK.haptic('ok'); this.toast(T('bought') + ': ' + T(nm(it.id))); this.renderShop();
    });
    box.querySelectorAll('[data-adbuy]').forEach(b => b.onclick = async () => {
      Snd.click(); const id = b.dataset.adbuy;
      const ok = await YSDK.rewarded(() => { this.adOpen = true; Snd.setPaused(true); }, () => { this.adOpen = false; Snd.setPaused(false); });
      if (!ok) { this.toast(T('noAds')); return; }
      inv[id] = (inv[id] || 0) + 1; (this.save.adItemT = this.save.adItemT || {})[id] = Date.now(); this.persist(); Snd.fanfare(); YSDK.haptic('ok'); this.toast(T('bought') + ': ' + T(nm(id))); this.renderShop();
    });
  },
  // consumables are spent automatically at takeoff
  useInv(P, g) {
    const inv = this.save.inv = this.save.inv || {}, used = [];
    const take = (id, fn) => { if ((inv[id] || 0) > 0) { inv[id]--; fn(); used.push(T('i' + id[0].toUpperCase() + id.slice(1))); } };
    if (this.mode === 'free') return;
    take('msl', () => P.missiles += 2); take('flr', () => P.flares += 12); take('ext', () => P.ext += 1);
    take('arm', () => { P.hp = P.spec.hp * 1.25; }); take('rep', () => g.repKit = 1); take('x2', () => g.coinMul = 2);
    if (used.length) { this.persist(); setTimeout(() => g.msg(T('invUsed') + ': ' + used.join(', '), '#8DFFEA', 4), 2600); }
  },
  toMenu() {
    G.state = 'menu'; this.paused = false; document.body.classList.remove('playing');
    Snd.silence(); YSDK.gameplay(false); G.menuPlane = this.save.sel; this.show('menu');
  },

  // ---------- hangar ----------
  upCost(id, lvl) { return Math.round([450, 1000, 2000][lvl] * ({ mig29: 1, su27: 1.3, su30: 1.5, mig31: 1.6, su35: 1.8, su57: 2.2 }[id] || 1)); },
  getUp(id) { this.save.up = this.save.up || {}; return this.save.up[id] || (this.save.up[id] = { a: 0, e: 0, w: 0 }); },
  specFor(id) {
    const u = this.getUp(id), b = PLANES[id];
    return Object.assign({}, b, { hp: b.hp * (1 + 0.15 * u.a), vMax: b.vMax * (1 + 0.04 * u.e), accel: b.accel * (1 + 0.12 * u.e), pitch: b.pitch * (1 + 0.03 * u.e), missiles: b.missiles + u.w, ammo: 300 + 100 * u.w, flares: b.flares + 6 * u.w });
  },
  renderCards() {
    $('h-coins').textContent = this.save.coins;
    const box = $('cards'); box.innerHTML = '';
    for (const id of ['mig29', 'su27', 'su30', 'mig31', 'su35', 'su57']) {
      const p = PLANES[id], owned = this.save.owned.includes(id), sel = this.save.sel === id;
      const card = document.createElement('div'); card.className = 'panel card' + (G.menuPlane === id ? ' sel' : '');
      const bar = (lab, v) => `<div class="bar"><span>${T(lab)}</span><i><em style="width:${Math.round(v * 100)}%"></em></i></div>`;
      card.innerHTML = `<h3>${LANG === 'ru' ? p.name : p.nameEn}</h3><p>${T(p.desc)}</p>` +
        bar('speed', p.vMax / 420) + bar('agility', (p.pitch + p.roll / 2) / 3.75) + bar('armor', p.hp / 160) + bar('missiles', p.missiles / 8);
      const b = document.createElement('button'); b.className = 'btn' + (sel ? '' : owned ? ' primary' : '');
      b.textContent = sel ? T('selected') : owned ? T('select') : T('buy') + ' · ' + p.price;
      if (sel) b.disabled = true;
      if (!owned && this.save.coins < p.price) { b.disabled = true; b.title = T('noCoins'); }
      b.onclick = e => {
        e.stopPropagation(); Snd.init(); Snd.click();
        if (!owned) { if (this.save.coins < p.price) return; this.save.coins -= p.price; this.save.owned.push(id); }
        this.save.sel = id; G.menuPlane = id; this.persist(); this.renderCards();
      };
      card.onclick = () => { G.menuPlane = id; this.renderCards(); };
      card.appendChild(b);
      if (owned) {
        const u = this.getUp(id), ups = document.createElement('div'); ups.className = 'ups';
        for (const [k, lab] of [['a', 'upArmor'], ['e', 'upEngine'], ['w', 'upWeap']]) {
          const row = document.createElement('div'); row.className = 'uprow';
          const lvl = u[k], cost = lvl < 3 ? this.upCost(id, lvl) : 0;
          row.innerHTML = `<span>${T(lab)}</span><em>${'●'.repeat(lvl)}${'○'.repeat(3 - lvl)}</em>`;
          const ub = document.createElement('button'); ub.className = 'upbtn'; ub.textContent = lvl < 3 ? '+ ' + cost : 'MAX';
          ub.disabled = lvl >= 3 || this.save.coins < cost;
          ub.onclick = ev => { ev.stopPropagation(); if (lvl >= 3 || this.save.coins < cost) return; this.save.coins -= cost; u[k]++; Snd.init(); Snd.fanfare(); this.persist(); this.renderCards(); };
          row.appendChild(ub); ups.appendChild(row);
        }
        card.appendChild(ups);
      }
      box.appendChild(card);
    }
  },
  async showLeaders() {
    this.show('leaders');
    const box = $('lb-world'), loc = $('lb-local');
    const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const recs = this.save.records || [];
    loc.innerHTML = recs.length ? recs.map((r, i) => `<div class="lrow"><b>${i + 1}</b><span>${esc(LANG === 'ru' ? PLANES[r.p].name : PLANES[r.p].nameEn)} · ${esc(T('waveR'))} ${r.w} · ${esc(T('kills'))} ${r.k}</span><i>${r.s}</i></div>`).join('') : `<div class="lempty">${esc(T('lbEmpty'))}</div>`;
    if (!YSDK.sdk) { $('lb-world-wrap').style.display = 'none'; return; }
    $('lb-world-wrap').style.display = 'block'; box.innerHTML = `<div class="lempty">${esc(T('lbLoading'))}</div>`;
    const top = await YSDK.top();
    if (!top || !top.entries.length) { box.innerHTML = `<div class="lempty">${esc(T('lbEmpty'))}</div>`; return; }
    box.innerHTML = top.entries.map(e => `<div class="lrow${e.me ? ' me' : ''}"><b>${e.rank}</b><span>${esc(e.me ? T('you') : e.name || T('pilot'))}</span><i>${e.score}</i></div>`).join('');
  },
  renderSettings() {
    const s = this.save;
    $('o-sound').textContent = s.sound ? T('on') : T('off');
    $('o-ctrl').textContent = s.ctrl === 'mouse' ? T('mouse') : T('keyboard');
    $('o-inv').textContent = s.invert ? T('on') : T('off');
    $('o-q').textContent = s.quality > 0.8 ? T('high') : T('low');
    $('o-cam').textContent = G.view === 'fp' ? T('cockpit') : T('chase');
    $('o-assist').textContent = s.assist ? T('on') : T('off');
    $('o-wing').textContent = s.wingman !== false ? T('on') : T('off');
    $('o-voice').textContent = s.voice !== false ? T('on') : T('off');
    $('o-sens').textContent = (s.sens || 1) < 0.8 ? T('sLow') : (s.sens || 1) > 1.2 ? T('sHigh') : T('sMid');
    $('s-help').innerHTML = (s.ctrl === 'mouse' ? T('helpMouse') : T('helpKb')) + '<br>' + T('wasd');
  },

  bindUI() {
    const on = (id, fn) => $(id).addEventListener('click', e => { Snd.init(); Snd.resume(); Snd.click(); fn(e); });
    on('b-play', () => this.show('modes'));
    on('b-mback', () => this.show('menu'));
    document.querySelectorAll('.card.mode').forEach(el => el.addEventListener('click', () => { Snd.init(); Snd.resume(); Snd.click(); this.play(el.dataset.mode); }));
    on('b-adcoins', async () => {
      if (Date.now() - (this.save.adT || 0) < 300000) return;
      const ok = await YSDK.rewarded(() => { this.adOpen = true; Snd.setPaused(true); }, () => { this.adOpen = false; Snd.setPaused(false); });
      if (!ok) { this.toast(T('noAds')); return; }
      this.save.coins += 100; this.save.adT = Date.now(); YSDK.haptic('ok'); this.persist(); Snd.fanfare();
      if (this.screen === 'menu') $('m-coins').textContent = this.save.coins; if (this.screen === 'hangar') this.renderCards(); if (this.screen === 'shop') this.renderShop(); this.adBtn();
    });
    on('b-leaders', () => this.showLeaders());
    on('b-lback', () => this.show('menu'));
    on('b-hangar', () => { G.menuPlane = this.save.sel; this.show('hangar'); });
    on('b-shop', () => this.show('shop'));
    on('b-shback', () => this.show('menu'));
    on('b-hback', () => { G.menuPlane = this.save.sel; this.show('menu'); });
    on('b-settings', () => { this.settingsFrom = 'menu'; this.show('settings'); });
    on('b-psettings', () => { this.settingsFrom = 'pause'; this.show('settings'); });
    on('b-sback', () => this.show(this.settingsFrom || 'menu'));
    on('o-sound', () => { this.save.sound = !this.save.sound; Snd.setOn(this.save.sound); this.persist(); this.renderSettings(); });
    on('o-ctrl', () => { this.save.ctrl = this.save.ctrl === 'mouse' ? 'keyboard' : 'mouse'; Input.mode = this.save.ctrl; this.persist(); this.renderSettings(); });
    on('o-inv', () => { this.save.invert = !this.save.invert; Input.invert = this.save.invert; this.persist(); this.renderSettings(); });
    on('o-q', () => { this.save.quality = this.save.quality > 0.8 ? 0.6 : 1; this.persist(); this.renderSettings(); });
    on('o-cam', () => { G.view = G.view === 'fp' ? 'chase' : 'fp'; this.save.view = G.view; this.persist(); this.renderSettings(); });
    on('o-assist', () => { this.save.assist = !this.save.assist; this.persist(); this.renderSettings(); });
    on('o-sens', () => { const v = this.save.sens || 1; this.save.sens = v < 0.8 ? 1 : v < 1.2 ? 1.5 : 0.6; this.persist(); this.renderSettings(); });
    on('o-voice', () => { this.save.voice = this.save.voice === false; Radio.on = this.save.voice; if (!Radio.on) Radio.stopAudio(); this.persist(); this.renderSettings(); });
    on('o-wing', () => { this.save.wingman = this.save.wingman === false; this.persist(); this.renderSettings(); });
    on('b-resume', () => this.pause(false));
    on('b-pammo', async () => {
      if (G.ammoAdUsed || !G.player) return;
      const ok = await YSDK.rewarded(() => { this.adOpen = true; Snd.setPaused(true); }, () => { this.adOpen = false; Snd.setPaused(true); });
      if (!ok) { this.toast(T('noAds')); return; }
      const P = G.player; G.ammoAdUsed = true; P.missiles = Math.max(P.missiles, P.spec.missiles); P.ammo = P.spec.ammo || 300; P.flares = Math.max(P.flares, P.spec.flares); P.ext = Math.max(P.ext, 1);
      G.msg(T('ammoAdDone'), '#7dffa0', 3); Snd.fanfare(); YSDK.haptic('ok'); $('b-pammo').style.display = 'none';
    });
    on('b-pland', () => { this.pause(false); if (G.player && !G.auto) G.toggleAuto(G.player); });
    on('b-pmenu', () => this.toMenu()); // no ads while a sortie is in progress
    on('b-again', () => this.play());
    on('b-omenu', () => this.toMenu());
    on('b-revive', async () => {
      const ok = await YSDK.rewarded(() => this.extPause(true), () => { this.adOpen = false; Snd.setPaused(false); });
      if (!ok) return;
      this.save.coins -= this.earned; this.doubled = false; this.persist();
      G.revive(); G.state = 'play'; this.show(null); this.requestLock(); document.body.classList.add('playing'); this.last = performance.now();
    });
    on('b-double', async () => {
      const ok = await YSDK.rewarded(() => this.extPause(true), () => { this.adOpen = false; Snd.setPaused(false); });
      if (!ok) return;
      this.doubled = true; this.save.coins += this.earned; this.earned *= 2; this.persist();
      $('o-coins').textContent = this.earned; $('b-double').style.display = 'none';
    });
    on('g-pause', () => this.pause(true));
    on('g-view', () => { G.view = G.view === 'fp' ? 'chase' : 'fp'; this.save.view = G.view; });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { Snd.setPaused(true); if (G.state === 'play' && !this.paused) this.pause(true); }
      else if (!this.adOpen) Snd.setPaused(false);
    });
  },

  bindInput() {
    const gl = $('gl');
    let travel = 0;
    window.addEventListener('mousemove', e => {
      if (Input.touchUI) return;
      travel += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      if (Input.locked) {
        const inv = Input.invert ? -1 : 1;
        if (Input.lookKey || Input.mmb) { Input.lookYaw += (e.movementX || 0) * 0.004; Input.lookPitch -= (e.movementY || 0) * 0.004; return; }
        const sens = 0.0021 * (this.save.sens || 1);
        Input.mouseAcc = (Input.mouseAcc || 0) + (Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0)) * sens;
        Input.aimYaw += (e.movementX || 0) * sens; Input.aimPitch = clamp(Input.aimPitch - (e.movementY || 0) * sens * inv, -1.45, 1.45);
        if (Input.mode === 'keyboard' && this.save.ctrl === 'mouse') Input.mode = 'mouse';
        return;
      }
      Input.mx = e.clientX; Input.my = e.clientY; Input.mouseMoved = true;
      if (Input.mode === 'keyboard' && this.save.ctrl === 'mouse' && travel > 60) { Input.mode = 'mouse'; }
    });
    document.addEventListener('pointerlockchange', () => {
      Input.locked = document.pointerLockElement === gl;
      if (Input.locked) { if (G.player) G.resetAim(); }
      else if (G.state === 'play' && !this.paused && G.player && !G.player.dead) this.pause(true);
    });
    document.addEventListener('mouseleave', () => { Input.mouseMoved = false; Input.lmb = false; });
    gl.addEventListener('mousedown', e => {
      Snd.init(); Snd.resume(); travel = 0;
      if (G.state !== 'play' || this.paused) return;
      if (!Input.locked && this.save.ctrl === 'mouse' && !Input.touchUI) this.requestLock();
      if (e.button === 0) Input.lmb = true;
      if (e.button === 2) Input.msl = true;
      if (e.button === 1) { Input.mmb = true; e.preventDefault(); }
    });
    window.addEventListener('mouseup', e => { if (e.button === 0) Input.lmb = false; if (e.button === 1) Input.mmb = false; });
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('wheel', e => { if (G.state === 'play') Input.thrDelta -= e.deltaY * 0.0007; }, { passive: true });
    window.addEventListener('keydown', e => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      Snd.init(); Snd.resume();
      if (e.repeat) { Input.keys[e.code] = true; return; }
      Input.keys[e.code] = true;
      if (G.state === 'play') {
        if (e.code === 'Escape' || e.code === 'KeyP') { this.pause(!this.paused); return; }
        if (this.paused) return;
        if (e.code === 'KeyF') Input.msl = true;
        if (e.code === 'KeyX') Input.flare = true;
        if (e.code === 'KeyJ') Input.eject = true;
        if (e.code === 'KeyB') Input.cobra = true;
        if (e.code === 'KeyG') Input.gear = true;
        if (e.code === 'KeyL') Input.autoland = true;
        if (e.code === 'KeyN') Input.extin = true;
        if (e.code === 'KeyC') Input.lookKey = true;
        if (e.code === 'KeyV') { G.view = G.view === 'fp' ? 'chase' : 'fp'; this.save.view = G.view; }
        if (e.code === 'KeyM') { this.save.sound = !this.save.sound; Snd.setOn(this.save.sound); this.persist(); }
      }
    });
    window.addEventListener('keyup', e => { Input.keys[e.code] = false; if (e.code === 'KeyC') Input.lookKey = false; });
    window.addEventListener('blur', () => { Input.keys = {}; Input.lmb = false; });

    // touch
    const enableTouch = () => { if (!Input.touchUI) { Input.touchUI = true; document.body.classList.add('touch'); } };
    window.addEventListener('touchstart', () => { enableTouch(); Snd.init(); Snd.resume(); }, { passive: true, capture: true });
    // free look on the phone: drag on the right side of the screen
    const lz = $('lookzone');
    lz.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; Input.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY }; }, { passive: false });
    lz.addEventListener('touchmove', e => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        const L = Input.lookTouch; if (!L || t.identifier !== L.id) continue;
        Input.lookYaw += (t.clientX - L.x) * 0.008; Input.lookPitch -= (t.clientY - L.y) * 0.008; L.x = t.clientX; L.y = t.clientY;
      }
    }, { passive: false });
    const endLook = e => { for (const t of e.changedTouches) if (Input.lookTouch && t.identifier === Input.lookTouch.id) Input.lookTouch = null; };
    lz.addEventListener('touchend', endLook); lz.addEventListener('touchcancel', endLook);
    const sz = $('stickzone'), base = $('stickbase'), knob = $('stickknob');
    const R = 60;
    sz.addEventListener('touchstart', e => {
      e.preventDefault(); const t = e.changedTouches[0];
      Input.stick = { id: t.identifier, x0: t.clientX, y0: t.clientY }; Input.stickX = 0; Input.stickY = 0;
      base.style.display = knob.style.display = 'block';
      base.style.left = knob.style.left = t.clientX + 'px'; base.style.top = knob.style.top = t.clientY + 'px';
    }, { passive: false });
    sz.addEventListener('touchmove', e => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (!Input.stick || t.identifier !== Input.stick.id) continue;
        let dx = t.clientX - Input.stick.x0, dy = t.clientY - Input.stick.y0; const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        Input.stickX = dx / R; Input.stickY = -dy / R;
        knob.style.left = Input.stick.x0 + dx + 'px'; knob.style.top = Input.stick.y0 + dy + 'px';
      }
    }, { passive: false });
    const endStick = e => { for (const t of e.changedTouches) if (Input.stick && t.identifier === Input.stick.id) { Input.stick = null; base.style.display = knob.style.display = 'none'; } };
    sz.addEventListener('touchend', endStick); sz.addEventListener('touchcancel', endStick);
    const hold = (id, down, up) => { const el = $(id); el.addEventListener('touchstart', e => { e.preventDefault(); el.classList.add('on'); down(); }, { passive: false }); el.addEventListener('touchend', e => { e.preventDefault(); el.classList.remove('on'); up && up(); }); el.addEventListener('touchcancel', () => { el.classList.remove('on'); up && up(); }); };
    hold('t-fire', () => Input.fireTouch = true, () => Input.fireTouch = false);
    hold('t-msl', () => Input.msl = true);
    hold('t-flr', () => Input.flare = true);
    hold('t-ej', () => Input.eject = true);
    hold('t-cob', () => Input.cobra = true);
    hold('t-gear', () => Input.gear = true);
    hold('t-land', () => Input.autoland = true);
    hold('t-ext', () => Input.extin = true);
    hold('t-map', () => { this.mapOn = !this.mapOn; });
    const thr = $('t-thr'), fill = thr.querySelector('i');
    const setThr = e => { const r = thr.getBoundingClientRect(), t = e.touches[0] || e.changedTouches[0]; Input.thrSet = clamp(1 - (t.clientY - r.top) / r.height, 0, 1); };
    thr.addEventListener('touchstart', e => { e.preventDefault(); setThr(e); }, { passive: false });
    thr.addEventListener('touchmove', e => { e.preventDefault(); setThr(e); }, { passive: false });
    thr.addEventListener('touchend', () => { Input.thrSet = null; });
    this.thrFill = fill;
  },

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    GL.resize(this.save.quality > 0.8 ? 1 : 0.65);
    try {
      if (G.state === 'play' || G.state === 'over') {
        if (!this.paused && !this.adOpen) { G.update(dt); G.updateCamera(dt, 'play'); }
        G.render('play');
        if (G.state === 'play') HUD.draw(dt); else HUD.clear();
        document.body.classList.toggle('crit', !!G.critical);
        document.body.classList.toggle('tail', !!(G.onTail && !G.cobra && G.cobraCD <= 0));
        Input.lookActive = !!(Input.lookKey || Input.mmb || Input.lookTouch);
        const Pp = G.player;
        if (Pp) { document.body.classList.toggle('base', !!(G.nearBase && !Pp.onGround)); document.body.classList.toggle('fire', Pp.fire > 0 && Pp.ext > 0); document.body.classList.toggle('auto', !!G.auto); document.body.classList.toggle('ground', !!Pp.onGround); document.body.classList.toggle('hurt', !Pp.onGround && (Pp.hp < Pp.spec.hp * 0.5 || Pp.missiles === 0)); }
        if (G.mode === 'defense' && this.hbV !== G.baseHP) { this.hbV = G.baseHP; $('hb-v').textContent = G.baseHP + '%'; const bb = $('hb-bar'); bb.style.width = G.baseHP + '%'; bb.style.background = G.baseHP > 50 ? '#58c486' : G.baseHP > 25 ? '#ffb347' : '#ff5a4a'; }
        if (Input.touchUI && Pp) { const ba = $('b-ammo'); if (ba.textContent != Pp.ammo) ba.textContent = Pp.ammo; }
        if (Input.touchUI && G.player) { const bm = $('b-msl'), bf = $('b-flr'); if (bm.textContent != G.player.missiles) bm.textContent = G.player.missiles; if (bf.textContent != G.player.flares) bf.textContent = G.player.flares; }
        if (this.thrFill && G.player) this.thrFill.style.height = 'calc(' + Math.round(G.player.thr * 100) + '% - 8px)';
      } else if (G.state === 'menu') {
        G.updateCamera(dt, 'menu'); G.render('menu'); HUD.clear();
      }
    } catch (e) { console.error(e); }
    requestAnimationFrame(t => this.loop(t));
  },
};
window.G = G;
window.addEventListener('load', () => Main.boot());
