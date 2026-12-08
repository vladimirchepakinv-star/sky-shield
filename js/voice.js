'use strict';
// ================= Речевой информатор (РИ) + руководитель полётов (РП) =================
// Озвучка: если в voice/ru/<id>.mp3 (и voice/en/<id>.mp3) лежат файлы — играют они (проверяется автоматически).
// Иначе говорит синтезатор речи браузера. Только бортовой речевой информатор («Рита»), женский голос.
let VOICE_FILES = false;
// Фразы, для которых есть записанные mp3 в voice/ru/. Остальные в режиме файлов молчат (текст на экране остаётся).
const VOICE_REC = new Set(['alt','eject','bounds','behind','aoa','autoOn','cobra','eng1','engL','engR','ext','fire1','fireL','fireR','fuel','gearDown','gearSpeed','gearUp','gearUpWarn','gearWarn','hit','hydro','lock','missileB','missileF','missileL','missileR','noAmmo','noFlr','noMsl','overg','overheat','rollFail','speed','wing']);
// who: 'ri' — бортовой речевой информатор, 'rp' — руководитель полётов (земля)
// pr — приоритет (больше = важнее, перебивает), cd — пауза перед повтором, сек
const VOICE = {
  alt: { who: 'ri', pr: 9, cd: 3.5, ru: 'Опасная высота', en: 'Altitude. Altitude' },
  speed: { who: 'ri', pr: 5, cd: 7, ru: 'Скорость мала', en: 'Speed low' },
  aoa: { who: 'ri', pr: 5, cd: 7, ru: 'Критический режим', en: 'Critical angle' },
  overg: { who: 'ri', pr: 4, cd: 7, ru: 'Перегрузка', en: 'Over-G' },
  fireL: { who: 'ri', pr: 8, cd: 6, ru: 'Пожар левого двигателя', en: 'Fire, left engine' },
  fireR: { who: 'ri', pr: 8, cd: 6, ru: 'Пожар правого двигателя', en: 'Fire, right engine' },
  fire1: { who: 'ri', pr: 8, cd: 6, ru: 'Пожар двигателя', en: 'Engine fire' },
  engL: { who: 'ri', pr: 7, cd: 7, ru: 'Отказ левого двигателя', en: 'Left engine failure' },
  engR: { who: 'ri', pr: 7, cd: 7, ru: 'Отказ правого двигателя', en: 'Right engine failure' },
  eng1: { who: 'ri', pr: 7, cd: 7, ru: 'Отказ двигателя', en: 'Engine failure' },
  hydro: { who: 'ri', pr: 6, cd: 9, ru: 'Отказ гидросистемы', en: 'Hydraulic failure' },
  wing: { who: 'ri', pr: 6, cd: 9, ru: 'Повреждение крыла', en: 'Wing damaged' },
  rollFail: { who: 'ri', pr: 7, cd: 8, ru: 'Отказ управления по крену', en: 'Roll control failure' },
  fuel: { who: 'ri', pr: 5, cd: 11, ru: 'Утечка топлива', en: 'Fuel leak' },
  hit: { who: 'ri', pr: 2, cd: 5, ru: 'Попадание', en: 'Hit' },
  missileB: { who: 'ri', pr: 9, cd: 3, ru: 'Ракета сзади', en: 'Missile, behind' },
  missileF: { who: 'ri', pr: 9, cd: 3, ru: 'Ракета спереди', en: 'Missile, ahead' },
  missileL: { who: 'ri', pr: 9, cd: 3, ru: 'Ракета слева', en: 'Missile, left' },
  missileR: { who: 'ri', pr: 9, cd: 3, ru: 'Ракета справа', en: 'Missile, right' },
  behind: { who: 'ri', pr: 7, cd: 9, ru: 'Противник сзади', en: 'Bandit behind' },
  lock: { who: 'ri', pr: 4, cd: 3, ru: 'Захват. Пуск разрешён', en: 'Lock' },
  noMsl: { who: 'ri', pr: 3, cd: 8, ru: 'Ракеты израсходованы', en: 'Missiles expended' },
  noFlr: { who: 'ri', pr: 3, cd: 8, ru: 'Ловушки израсходованы', en: 'Flares expended' },
  noAmmo: { who: 'ri', pr: 4, cd: 8, ru: 'Снаряды израсходованы', en: 'Gun ammo expended' },
  overheat: { who: 'ri', pr: 3, cd: 6, ru: 'Перегрев пушки', en: 'Gun overheat' },
  gearDown: { who: 'ri', pr: 4, cd: 2, ru: 'Шасси выпущено', en: 'Gear down' },
  gearUp: { who: 'ri', pr: 4, cd: 2, ru: 'Шасси убрано', en: 'Gear up' },
  gearWarn: { who: 'ri', pr: 7, cd: 6, ru: 'Выпусти шасси', en: 'Lower the gear' },
  gearUpWarn: { who: 'ri', pr: 3, cd: 15, ru: 'Убери шасси', en: 'Raise the gear' },
  gearSpeed: { who: 'ri', pr: 4, cd: 4, ru: 'Скорость велика для шасси', en: 'Speed too high' },
  autoOn: { who: 'ri', pr: 4, cd: 4, ru: 'Автоматический заход включён', en: 'Auto approach' },
  cobra: { who: 'ri', pr: 6, cd: 3, ru: 'Кобра', en: 'Cobra' },
  ext: { who: 'ri', pr: 5, cd: 5, ru: 'Пожар потушен', en: 'Fire out' },
  bounds: { who: 'ri', pr: 6, cd: 8, ru: 'Выход из зоны', en: 'Leaving the area' },
  eject: { who: 'ri', pr: 10, cd: 5, ru: 'Катапультируйся', en: 'Eject. Eject' },
};

const Radio = {
  cur: null, q: [], cd: {}, audio: null, cache: {}, on: true, tts: null, vF: null, vM: null,
  init() {
    // probe recorded files
    try { fetch('voice/' + (LANG === 'ru' ? 'ru' : 'en') + '/alt.mp3', { method: 'HEAD' }).then(r => { if (r.ok && /audio|mpeg|octet/.test(r.headers.get('content-type') || 'audio')) VOICE_FILES = true; }).catch(() => { }); } catch (e) { }
    const S = window.speechSynthesis; if (!S) return;
    this.tts = S;
    const pick = () => {
      const lang = LANG === 'ru' ? 'ru' : 'en';
      const vs = S.getVoices().filter(v => (v.lang || '').toLowerCase().startsWith(lang)); if (!vs.length) return;
      const fem = lang === 'ru' ? /milena|irina|alena|anna|ekaterina|elena|svetlana|daria|dariya|tatyana|female|жен|google русский/i : /samantha|zira|aria|jenny|female|google us english|karen|serena|victoria/i;
      const mal = lang === 'ru' ? /pavel|yuri|maxim|dmitri|male|муж/i : /david|guy|daniel|alex|male|fred/i;
      this.vF = vs.find(v => fem.test(v.name) && !/male(?!.)/i.test(v.name.replace(/female/i, ''))) || vs.find(v => fem.test(v.name)) || vs[0];
      this.vM = vs.find(v => mal.test(v.name) && !/female/i.test(v.name) && v !== this.vF) || null;
    };
    pick(); if (S.addEventListener) S.addEventListener('voiceschanged', pick); else S.onvoiceschanged = pick;
  },
  reset() { this.cur = null; this.q = []; this.cd = {}; this.stopAudio(); },
  say(id, extra) {
    const v = VOICE[id]; if (!v) return;
    const now = performance.now() / 1000;
    if (this.cd[id] && now < this.cd[id]) return;
    this.cd[id] = now + v.cd;
    const item = { id, v, extra: extra || '', t: 0, dur: 2.4 + (v[LANG] || v.ru).length * 0.03 };
    if (!this.cur || v.pr > this.cur.v.pr) { if (this.cur && this.cur.t < this.cur.dur * 0.6) this.q.unshift(this.cur); this.start(item); }
    else { this.q.push(item); this.q.sort((a, b) => b.v.pr - a.v.pr); if (this.q.length > 3) this.q.length = 3; }
  },
  start(item) {
    this.cur = item; item.t = 0;
    if (item.v.who === 'ri') { Snd.tone(1400, 1400, 0.06, 0.05, 'sine'); setTimeout(() => Snd.tone(1000, 1000, 0.06, 0.05, 'sine'), 80); }
    else Snd.noise(0.12, 3000, 1500, 0.12, 'bandpass', 2);
    this.play(item);
  },
  play(item) {
    if (!Snd.on || !this.on || (typeof Main !== 'undefined' && (Main.paused || Main.adOpen))) return;
    this.stopAudio();
    if (VOICE_FILES && !VOICE_REC.has(item.id)) return; // don't mix a synthetic voice with the recorded one
    if (VOICE_FILES && !item.extra) {
      try {
        const key = LANG + '/' + item.id;
        const a = this.cache[key] || (this.cache[key] = new Audio('voice/' + (LANG === 'ru' ? 'ru' : 'en') + '/' + item.id + '.mp3'));
        a.currentTime = 0; a.volume = 0.9; const p = a.play(); if (p && p.catch) p.catch(() => { });
        this.audio = a; return;
      } catch (e) { }
    }
    if (!this.tts) return;
    try {
      const ri = item.v.who === 'ri', u = new SpeechSynthesisUtterance(this.text(item).replace(/·/g, ','));
      u.lang = LANG === 'ru' ? 'ru-RU' : 'en-US';
      if (ri) { if (this.vF) u.voice = this.vF; u.pitch = 1.12; u.rate = 1.12; u.volume = 0.95; }
      else { if (this.vM) u.voice = this.vM; else if (this.vF) u.voice = this.vF; u.pitch = this.vM ? 0.9 : 0.62; u.rate = 1.05; u.volume = 0.85; }
      this.tts.speak(u);
      // keep subtitles on screen as long as speech lasts
      item.dur = Math.max(item.dur, 1.2 + this.text(item).length * 0.065);
    } catch (e) { }
  },
  stopAudio() { try { if (this.audio) { this.audio.pause(); } } catch (e) { } this.audio = null; try { this.tts && this.tts.cancel(); } catch (e) { } },
  update(dt) {
    if (!this.cur) { if (this.q.length) this.start(this.q.shift()); return; }
    this.cur.t += dt;
    if (this.cur.t >= this.cur.dur) { this.cur = null; if (this.q.length) this.start(this.q.shift()); }
  },
  text(item) { const v = item.v; return (v[LANG] || v.ru) + (item.extra ? ' · ' + item.extra : ''); },
};
