'use strict';
// ================= Platform layer: Telegram Mini App + Adsgram (works in a normal browser too) =================
// Settings live in js/config.js (window.SKY_CONFIG): Adsgram block ids, debug flag.
const CFG = window.SKY_CONFIG || {};
const YSDK = {
  sdk: null, tg: null, lang: 'ru', onPause: null, onResume: null, adR: null, adI: null, cloud: false, saveT: null,
  async init() {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (tg && tg.initData) {
      this.tg = tg;
      try { tg.ready(); tg.expand(); } catch (e) { }
      const v = x => { try { return tg.isVersionAtLeast(x); } catch (e) { return false; } };
      try { if (v('7.7')) tg.disableVerticalSwipes(); } catch (e) { }
      try { if (v('6.2')) tg.enableClosingConfirmation(); } catch (e) { }
      try { if (v('6.1')) { tg.setHeaderColor('#0b1016'); tg.setBackgroundColor('#0b1016'); } } catch (e) { }
      try { if (v('8.0') && /android|ios/i.test(tg.platform || '') && CFG.fullscreen !== false) tg.requestFullscreen(); } catch (e) { }
      try { const l = tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code; if (l) this.lang = l; } catch (e) { }
      try { tg.onEvent('deactivated', () => this.onPause && this.onPause()); tg.onEvent('activated', () => this.onResume && this.onResume()); } catch (e) { }
      this.cloud = !!(tg.CloudStorage && v('6.9'));
      this.applySafe(); try { tg.onEvent('safeAreaChanged', () => this.applySafe()); tg.onEvent('contentSafeAreaChanged', () => this.applySafe()); tg.onEvent('fullscreenChanged', () => this.applySafe()); tg.onEvent('viewportChanged', () => this.applySafe()); } catch (e) { }
    } else this.lang = (navigator.language || 'ru').slice(0, 2);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.onPause && this.onPause(); else this.onResume && this.onResume(); });
    this.initAds(); if (!window.Adsgram) { let n = 0; const iv = setInterval(() => { if (window.Adsgram || ++n > 40) { clearInterval(iv); this.initAds(); } }, 250); }
  },
  initAds() {
    try {
      if (window.Adsgram) {
        if (CFG.adsgramReward && !this.adR) this.adR = window.Adsgram.init({ blockId: String(CFG.adsgramReward), debug: !!CFG.adsgramDebug });
        if (CFG.adsgramInter && !this.adI) this.adI = window.Adsgram.init({ blockId: String(CFG.adsgramInter), debug: !!CFG.adsgramDebug });
      }
    } catch (e) { console.warn('Adsgram init', e); }
  },
  ready() { },
  safeTop() { try { const t = this.tg; return t ? ((t.safeAreaInset && t.safeAreaInset.top) || 0) + ((t.contentSafeAreaInset && t.contentSafeAreaInset.top) || 0) : 0; } catch (e) { return 0; } },
  applySafe() { // mirror Telegram insets into our own CSS vars (Telegram also sets --tg-* vars itself)
    try { const t = this.tg; if (!t) return; const a = t.safeAreaInset || {}, b = t.contentSafeAreaInset || {}, r = document.documentElement.style;
      r.setProperty('--st', ((a.top || 0) + (b.top || 0)) + 'px'); r.setProperty('--sl', ((a.left || 0) + (b.left || 0)) + 'px'); r.setProperty('--sr', ((a.right || 0) + (b.right || 0)) + 'px'); r.setProperty('--sb', ((a.bottom || 0) + (b.bottom || 0)) + 'px'); } catch (e) { }
  },
  gameplay(on) { },
  haptic(kind) { try { const h = this.tg && this.tg.HapticFeedback; if (!h) return; if (kind === 'ok' || kind === 'error' || kind === 'warning') h.notificationOccurred(kind === 'ok' ? 'success' : kind); else h.impactOccurred(kind || 'light'); } catch (e) { } },
  get hasRewarded() { return !!this.adR || !this.tg; },
  // interstitial between sorties (Adsgram "int-" block)
  fullscreen(onOpen, onClose) {
    return new Promise(res => {
      this.initAds(); if (!this.adI) return res();
      let done = false; const fin = () => { if (done) return; done = true; onClose && onClose(); res(); };
      try { onOpen && onOpen(); this.adI.show().then(fin, fin); } catch (e) { fin(); }
      setTimeout(fin, 90000);
    });
  },
  // rewarded video: resolves true only if the ad was watched to the end
  rewarded(onOpen, onClose) {
    return new Promise(res => {
      this.initAds(); if (!this.adR) { if (!this.tg) setTimeout(() => res(true), 300); else res(false); return; } // browser dev: grant
      let done = false; const fin = ok => { if (done) return; done = true; onClose && onClose(); res(ok); };
      try { onOpen && onOpen(); this.adR.show().then(r => fin(!!(r && r.done)), () => fin(false)); } catch (e) { fin(false); }
    });
  },
  cloudGet(key) {
    return new Promise(res => { if (!this.cloud) return res(null); try { this.tg.CloudStorage.getItem(key, (err, val) => res(err ? null : val || null)); } catch (e) { res(null); } setTimeout(() => res(null), 3000); });
  },
  async load() {
    let a = null, b = null;
    try { a = JSON.parse(localStorage.getItem('skyshield_save') || 'null'); } catch (e) { a = null; }
    try { const c = await this.cloudGet('save'); b = c ? JSON.parse(c) : null; } catch (e) { b = null; }
    if (a && b) return (b.ts || 0) > (a.ts || 0) ? b : a;
    return a || b;
  },
  save(data) {
    data.ts = Date.now();
    const str = JSON.stringify(data);
    try { localStorage.setItem('skyshield_save', str); } catch (e) { }
    if (!this.cloud) return;
    if (str.length >= 4000 && data.records) { const d2 = Object.assign({}, data, { records: data.records.slice(0, 3) }); return this.save2(JSON.stringify(d2)); }
    clearTimeout(this.saveT); // CloudStorage is rate-limited: batch writes
    this.saveT = setTimeout(() => { try { if (str.length < 4000) this.tg.CloudStorage.setItem('save', str); } catch (e) { } }, 1500);
  },
  save2(str) { clearTimeout(this.saveT); this.saveT = setTimeout(() => { try { this.tg.CloudStorage.setItem('save', str); } catch (e) { } }, 1500); },
  async top() { return null; },
  async score(v) { },
};

// ================= i18n =================
const I18N = {
  ru: {
    threatUp: 'УРОВЕНЬ УГРОЗЫ', wingDownTxt: 'сбит — замена через 40 с', wingInTxt: 'в строю', resupplyTxt: 'ПОПОЛНЕНИЕ: +2 ракеты, +100 снарядов, +6 ЛТЦ',
    mslEvaded: 'РАКЕТА ПРОШЛА МИМО  +50', mslHint: 'РЕЗКИЙ ВИРАЖ ИЛИ ЛТЦ', upArmor: 'Броня', upEngine: 'Двигатель', upWeap: 'Боезапас', wingman: 'Ведомый',
    fFire: 'ПОЖАР ДВИГАТЕЛЯ', fEng: 'ОТКАЗ ДВИГАТЕЛЯ', fEngD: 'ДВИГАТЕЛЬ ПОВРЕЖДЁН', fHyd: 'ОТКАЗ ГИДРОСИСТЕМЫ', fWing: 'ПОВРЕЖДЕНИЕ КРЫЛА', fFuel: 'УТЕЧКА ТОПЛИВА', fGear: 'ШАССИ ПОВРЕЖДЕНО', faults: 'ОТКАЗЫ',
    hitCam: 'КАМЕРА ПОПАДАНИЙ', eFighter: 'Истребитель', eDrone: 'Беспилотник', eBomber: 'Бомбардировщик', destroyed: 'УНИЧТОЖЕН', hitsN: 'попаданий',
    leaders: 'МОИ РЕКОРДЫ', lbWorld: 'Все игроки', lbLocal: 'Мои лучшие вылеты', lbEmpty: 'Пока пусто — сделайте первый вылет!', lbLoading: 'Загрузка…', you: 'Вы', pilot: 'Пилот',
    hardLandTxt: 'ГРУБАЯ ПОСАДКА — шасси повреждено', bellyTxt: 'ПОСАДКА НА БРЮХО', wingLostTxt: 'КРЫЛО ОТОРВАНО — КАТАПУЛЬТИРУЙСЯ!',
    woundTxt: 'ПИЛОТ РАНЕН', woundHeavyTxt: 'ТЯЖЁЛОЕ РАНЕНИЕ ПИЛОТА', woundShort: 'РАНЕН', pilotDead: 'ПИЛОТ ПОГИБ', gearSpeedTxt: 'Скорость велика для выпуска шасси',
    touchTxt: 'КАСАНИЕ! Тормозите (тяга 0)', takeoffTxt: 'Отрыв! Уберите шасси', serviceTxt: 'РЕМОНТ И ПЕРЕЗАРЯДКА', serviceDoneTxt: 'Борт готов: ремонт, ракеты, снаряды, ловушки', readyTxt: 'Готов к взлёту: полная тяга и ручку на себя',
    brakeTxt: 'Тормозите до остановки — начнётся ремонт', runwayTxt: 'ПОЛОСА', gearIsDown: 'ШАССИ ВЫПУЩЕНО', gearIsUp: 'ВЫПУСТИТЕ ШАССИ', slowDown: 'СКОРОСТЬ < 450 км/ч', gearBtn: 'ШАССИ', shop: 'МАГАЗИН', statsT: 'Статистика пилота', sKills: 'сбито всего', sSorties: 'вылетов', sTime: 'налёт', sAcc: 'точность', sLands: 'посадок', sBombers: 'бомбардир.', sBest: 'рекорд', sDeaths: 'потерь',
    shopNote: 'Расходники действуют на один следующий вылет и тратятся автоматически.', buy: 'Купить', autoTO: 'АВТОВЗЛЁТ ПОСЛЕ РЕМОНТА', apTag: 'АВТОПИЛОТ', apEntry: 'выход к аэродрому', apFinal: 'посадочная прямая', apClimb: 'набор высоты', apTO: 'ремонт, затем взлёт', minShort: 'мин', adShort: 'реклама', adFree: 'Бесплатно за рекламу', repUsed: 'РЕМКОМПЛЕКТ: аварийный ремонт выполнен', owned: 'В запасе', freeCoins: 'Бесплатные монеты', freeCoinsD: 'Посмотрите рекламу — получите монеты.',
    iMsl: '+2 ракеты', iMslD: 'Сверх боекомплекта на старте вылета', iFlr: '+12 ловушек', iFlrD: 'Больше ЛТЦ против ракет', iExt: 'Огнетушитель', iExtD: 'Ещё одна попытка потушить пожар',
    iArm: 'Бронеплиты', iArmD: '+25% прочности на вылет', iX2: 'Двойные монеты', iX2D: 'Награда за вылет ×2', iRep: 'Ремкомплект', iRepD: 'Автоматический ремонт 50% при критическом уроне',
    invUsed: 'Расходники на вылет', bought: 'Куплено', noCoins: 'Не хватает монет', taskGo: 'Выполнить', taskClaim: 'Забрать', taskDone: 'Готово', taskTxt: 'Задание спонсора выполнено', rotate: 'Поверните телефон горизонтально', daily: 'Ежедневный бонус', dayN: 'день', noAds: 'Реклама сейчас недоступна, попробуйте позже', voiceOpt: 'Голос «Рита» и РП', selMode: 'ВЫБЕРИТЕ РЕЖИМ', mEndless: 'Бесконечный бой', mEndlessD: 'Нескончаемый поток врагов, угроза растёт. Рекорды и таблица лидеров.', mDefense: 'Оборона аэродрома', mDefenseD: 'Бомбардировщики идут на базу. Сбей их, пока аэродром цел.', mDuel: 'Дуэль асов', mDuelD: 'Один на один с асом. Каждый следующий опаснее.', mFree: 'Свободный полёт', mFreeD: 'Без угрозы: мишени-дроны, тренировка посадки и пилотажа.', baseHP: 'АЭРОДРОМ', duelN: 'ДУЭЛЬ', duelSub: 'Ас противника на подходе', duelAce: 'ас противника, будь внимателен', recShort: 'Рекорд', adCoins: '▶ +100 монет за рекламу', adWait: 'Бонус через', baseLostTxt: 'АЭРОДРОМ УНИЧТОЖЕН', baseHitTxt: 'АЭРОДРОМ ПОД УДАРОМ', modeTxt: 'Режим', landBtn: 'ПОСАДКА', autoBtn: 'АВТОПОСАДКА НА БАЗУ', autoOn: 'АВТОПИЛОТ: ЗАХОД НА ПОСАДКУ', autoOff: 'АВТОПИЛОТ ОТКЛЮЧЁН', glideHi: 'ВЫШЕ ГЛИССАДЫ ▼', glideLo: 'НИЖЕ ГЛИССАДЫ ▲', glideOk: 'НА ГЛИССАДЕ', latL: '◀ ЛЕВЕЕ', latR: 'ПРАВЕЕ ▶', autoHint: 'L — автопосадка', ammoAd: '▶ ПОПОЛНИТЬ БОЕЗАПАС (реклама)', ammoAdDone: 'БОЕЗАПАС ПОПОЛНЕН', extBtn: 'ТУШИТЬ', mapBtn: 'КАРТА',
    fireTxt: 'ПОЖАР', leakTxt: 'УТЕЧКА ТОПЛИВА', engTxt: 'ДВИГАТЕЛЬ ВЫВЕДЕН', engDmgTxt: 'ДВИГАТЕЛЬ ПОВРЕЖДЁН', wingTxt: 'КРЫЛО ОТОРВАНО', wingDmgTxt: 'КРЫЛО ПОВРЕЖДЕНО',
    tailTxt: 'ХВОСТ РАЗРУШЕН', tailDmgTxt: 'РУЛИ ПОВРЕЖДЕНЫ', pilotTxt: 'ПИЛОТ ВЫВЕДЕН', extTxt: 'ПОЖАР ПОТУШЕН', assist: 'Помощь в прицеливании', autofire: 'Автоогонь (телефон)',
    ejectHud: 'КАТАПУЛЬТИРУЙСЯ!', ejectBtn: 'КАТАП.', ejected: 'ПИЛОТ СПАСЁН', ejectedHud: 'КАТАПУЛЬТИРОВАНИЕ', ejectBonus: '+25% монет за спасение пилота',
    glocTxt: 'ПОТЕРЯ СОЗНАНИЯ — ПЕРЕГРУЗКА', wakeTxt: 'Пилот пришёл в себя', mapHint: 'Tab — карта',
    tailHud: 'ПРОТИВНИК НА ХВОСТЕ — КОБРА!', cobraBtn: 'КОБРА',
    sens: 'Чувствительность мыши', sLow: 'Низкая', sMid: 'Средняя', sHigh: 'Высокая',
    onTarget: 'ОГОНЬ!', autoPull: 'АВТОВЫВОД ИЗ ПИКЕ',
    title: 'НЕБЕСНЫЙ ЩИТ', sub: 'Воздушный бой от первого лица', play: 'В БОЙ', hangar: 'АНГАР', settings: 'НАСТРОЙКИ',
    best: 'Рекорд', coins: 'Монеты', back: 'НАЗАД', select: 'ВЫБРАТЬ', selected: 'ВЫБРАН', buy: 'КУПИТЬ', noCoins: 'Не хватает монет',
    speed: 'Скорость', agility: 'Манёвренность', armor: 'Прочность', missiles: 'Ракеты', sound: 'Звук', on: 'ВКЛ', off: 'ВЫКЛ',
    control: 'Управление', mouse: 'Мышь', keyboard: 'Клавиатура', invert: 'Инверсия тангажа', quality: 'Графика', high: 'Высокая', low: 'Экономная',
    paused: 'ПАУЗА', resume: 'ПРОДОЛЖИТЬ', toMenu: 'В МЕНЮ', wave: 'УГРОЗА', waveClear: 'ВОЛНА ОТРАЖЕНА', score: 'Очки', kills: 'Сбито', waveR: 'Уровень угрозы',
    over: 'САМОЛЁТ ПОТЕРЯН', revive: 'ПРОДОЛЖИТЬ БОЙ', double: '×2 МОНЕТЫ', again: 'ЕЩЁ РАЗ', earned: 'Получено монет', record: 'НОВЫЙ РЕКОРД!', ad: 'реклама',
    missileW: 'РАКЕТА', pullUp: 'ВЫСОТА', bounds: 'ВЕРНИТЕСЬ В ЗОНУ БОЯ', kill: 'ЦЕЛЬ ПОРАЖЕНА', bomberIn: 'БОМБАРДИРОВЩИК ИДЁТ НА АЭРОДРОМ', bomberKill: 'БОМБАРДИРОВЩИК СБИТ', bomberEsc: 'БОМБАРДИРОВЩИК ПРОРВАЛСЯ',
    lock: 'ЗАХВАТ', launch: 'ПР', overheat: 'ПЕРЕГРЕВ', ab: 'ФОРСАЖ', enemies: 'Цели', flares: 'ЛТЦ', gun: 'ГШ-30', fire: 'ОГОНЬ', rocket: 'Р-73', km: 'км', kmh: 'км/ч', m: 'м',
    view: 'ВИД', loading: 'Загрузка…', heal: 'Ремонт +35%', reloaded: 'Боезапас пополнен', crashed: 'СТОЛКНОВЕНИЕ С ЗЕМЛЁЙ', shot: 'ВАС СБИЛИ',
    camera: 'Камера', cockpit: 'Кабина', chase: 'Снаружи', tutDefense: 'Бомбардировщики идут на аэродром. Сбейте их, пока база цела. Повреждён — садитесь на полосу (L — автопосадка).', tutDuel: 'Один на один с асом. Он уклоняется и ставит ловушки — подходите с хвоста. При пуске ракеты: резкий вираж + ЛТЦ.', tutFree: 'Свободный полёт: дроны-мишени безоружны, боезапас бесконечен. Потренируйте пилотаж и посадку (L — автопосадка).', tutorial: 'Противники прибывают без конца — продержитесь как можно дольше. Ведите кружок на противника и держите огонь. Ракеты — захват в кольце. От ракет спасают ловушки. Повреждён или пусто — садитесь на аэродром для ремонта.',
    helpMouse: '<b>Мышь</b> — двигайте кружок, самолёт летит за ним · <b>ЛКМ / Пробел</b> — пушка (держите кружок на цели — самолёт сам ведёт упреждение) · <b>ПКМ / F</b> — ракета · <b>X</b> — ловушки · <b>Колесо, Shift / Z</b> — тяга · <b>B</b> — кобра (сбросить с хвоста) · <b>Tab</b> — карта · <b>J</b> — катапульта · <b>G</b> — шасси · <b>N</b> — огнетушитель · <b>C</b> (удерживать) — обзор кабины · <b>V</b> — вид · <b>Esc</b> — пауза',
    helpKb: '<b>W/S, ↑/↓</b> — вверх / вниз (держите — петля) · <b>A/D, ←/→</b> — поворот · <b>Q/E</b> — крен · <b>Пробел</b> — пушка · <b>F</b> — ракета · <b>X</b> — ловушки · <b>Shift / Z</b> — тяга · <b>B</b> — кобра (сбросить с хвоста) · <b>Tab</b> — карта · <b>J</b> — катапульта · <b>G</b> — шасси · <b>N</b> — огнетушитель · <b>C</b> (удерживать) — обзор кабины · <b>V</b> — вид · <b>Esc</b> — пауза',
    planeMig: 'Лёгкий и вёрткий фронтовой истребитель. Отличная манёвренность.', planeSu27: 'Тяжёлый истребитель завоевания господства в воздухе. Больше ракет и прочности.', planeSu30: 'Двухместный многоцелевой с ПГО. Сверхманёвренный и надёжный.', planeMig31: 'Скоростной перехватчик. Самый быстрый, мгновенный захват, но тяжёл в виражах.', planeSu35: 'Поколение 4++. Мощные двигатели, 8 ракет и лучшая броня.', planeSu57: 'Истребитель пятого поколения. Быстрый захват, малозаметность, 8 ракет.',
    wasd: 'Отпустите клавиши — самолёт сам выровняется. Инверсия: W — вниз, как у ручки.',
  },
  en: {
    threatUp: 'THREAT LEVEL', wingDownTxt: 'down — replacement in 40 s', wingInTxt: 'joined', resupplyTxt: 'RESUPPLY: +2 missiles, +100 rounds, +6 flares',
    mslEvaded: 'MISSILE MISSED  +50', mslHint: 'HARD TURN OR FLARES', upArmor: 'Armor', upEngine: 'Engine', upWeap: 'Ammo', wingman: 'Wingman',
    fFire: 'ENGINE FIRE', fEng: 'ENGINE FAILURE', fEngD: 'ENGINE DAMAGED', fHyd: 'HYDRAULIC FAILURE', fWing: 'WING DAMAGE', fFuel: 'FUEL LEAK', fGear: 'GEAR DAMAGED', faults: 'FAULTS',
    hitCam: 'HIT CAMERA', eFighter: 'Fighter', eDrone: 'Drone', eBomber: 'Bomber', destroyed: 'DESTROYED', hitsN: 'hits',
    leaders: 'MY RECORDS', lbWorld: 'All players', lbLocal: 'My best sorties', lbEmpty: 'Nothing yet — fly your first sortie!', lbLoading: 'Loading…', you: 'You', pilot: 'Pilot',
    hardLandTxt: 'HARD LANDING — gear damaged', bellyTxt: 'BELLY LANDING', wingLostTxt: 'WING TORN OFF — EJECT!',
    woundTxt: 'PILOT WOUNDED', woundHeavyTxt: 'PILOT BADLY WOUNDED', woundShort: 'WOUNDED', pilotDead: 'PILOT KILLED', gearSpeedTxt: 'Too fast to lower the gear',
    touchTxt: 'TOUCHDOWN! Brake (throttle 0)', takeoffTxt: 'Airborne! Raise the gear', serviceTxt: 'REPAIR & REARM', serviceDoneTxt: 'Aircraft ready: repaired and rearmed', readyTxt: 'Ready: full throttle and pull up',
    brakeTxt: 'Brake to a stop to start repairs', runwayTxt: 'RUNWAY', gearIsDown: 'GEAR DOWN', gearIsUp: 'LOWER THE GEAR', slowDown: 'SPEED < 450 km/h', gearBtn: 'GEAR', shop: 'SHOP', statsT: 'Pilot stats', sKills: 'total kills', sSorties: 'sorties', sTime: 'flight time', sAcc: 'accuracy', sLands: 'landings', sBombers: 'bombers', sBest: 'best', sDeaths: 'losses',
    shopNote: 'Consumables work for the next sortie and are used automatically.', buy: 'Buy', autoTO: 'AUTO TAKEOFF AFTER REPAIR', apTag: 'AUTOPILOT', apEntry: 'heading to base', apFinal: 'final approach', apClimb: 'climbing', apTO: 'repair, then takeoff', minShort: 'min', adShort: 'ad', adFree: 'Free for an ad', repUsed: 'REPAIR KIT: emergency repair done', owned: 'In stock', freeCoins: 'Free coins', freeCoinsD: 'Watch an ad to get coins.',
    iMsl: '+2 missiles', iMslD: 'On top of the loadout at takeoff', iFlr: '+12 flares', iFlrD: 'More flares against missiles', iExt: 'Extinguisher', iExtD: 'One more try to put out a fire',
    iArm: 'Armor plates', iArmD: '+25% durability for a sortie', iX2: 'Double coins', iX2D: 'Sortie reward ×2', iRep: 'Repair kit', iRepD: 'Auto-repairs 50% at critical damage',
    invUsed: 'Consumables for this sortie', bought: 'Bought', noCoins: 'Not enough coins', taskGo: 'Go', taskClaim: 'Claim', taskDone: 'Done', taskTxt: 'Sponsor task completed', rotate: 'Rotate your phone to landscape', daily: 'Daily bonus', dayN: 'day', noAds: 'No ads available right now, try later', voiceOpt: 'Voice warnings', selMode: 'SELECT MODE', mEndless: 'Endless battle', mEndlessD: 'An endless stream of enemies with rising threat. Records and leaderboard.', mDefense: 'Airfield defense', mDefenseD: 'Bombers are heading for the base. Shoot them down before it falls.', mDuel: 'Ace duel', mDuelD: 'One on one against an ace. Each next one is deadlier.', mFree: 'Free flight', mFreeD: 'No threat: target drones, landing and aerobatics practice.', baseHP: 'AIRFIELD', duelN: 'DUEL', duelSub: 'Enemy ace inbound', duelAce: 'enemy ace, stay sharp', recShort: 'Best', adCoins: '▶ +100 coins for an ad', adWait: 'Bonus in', baseLostTxt: 'AIRFIELD DESTROYED', baseHitTxt: 'AIRFIELD UNDER ATTACK', modeTxt: 'Mode', landBtn: 'LAND', autoBtn: 'AUTOLAND AT BASE', autoOn: 'AUTOPILOT: LANDING APPROACH', autoOff: 'AUTOPILOT OFF', glideHi: 'ABOVE GLIDESLOPE ▼', glideLo: 'BELOW GLIDESLOPE ▲', glideOk: 'ON GLIDESLOPE', latL: '◀ LEFT', latR: 'RIGHT ▶', autoHint: 'L — autoland', ammoAd: '▶ REARM (ad)', ammoAdDone: 'REARMED', extBtn: 'EXTING.', mapBtn: 'MAP',
    fireTxt: 'FIRE', leakTxt: 'FUEL LEAK', engTxt: 'ENGINE DEAD', engDmgTxt: 'ENGINE DAMAGED', wingTxt: 'WING TORN OFF', wingDmgTxt: 'WING DAMAGED',
    tailTxt: 'TAIL DESTROYED', tailDmgTxt: 'CONTROLS DAMAGED', pilotTxt: 'PILOT KNOCKED OUT', extTxt: 'FIRE EXTINGUISHED', assist: 'Aim assist', autofire: 'Auto-fire (phone)',
    ejectHud: 'EJECT!', ejectBtn: 'EJECT', ejected: 'PILOT RESCUED', ejectedHud: 'EJECTED', ejectBonus: '+25% coins for saving the pilot',
    glocTxt: 'G-LOC — PILOT BLACKED OUT', wakeTxt: 'Pilot recovered', mapHint: 'Tab — map',
    tailHud: 'BANDIT ON YOUR SIX — COBRA!', cobraBtn: 'COBRA',
    sens: 'Mouse sensitivity', sLow: 'Low', sMid: 'Medium', sHigh: 'High',
    onTarget: 'FIRE!', autoPull: 'AUTO PULL-UP',
    title: 'SKY SHIELD', sub: 'First-person air combat', play: 'FIGHT', hangar: 'HANGAR', settings: 'SETTINGS',
    best: 'Best', coins: 'Coins', back: 'BACK', select: 'SELECT', selected: 'SELECTED', buy: 'BUY', noCoins: 'Not enough coins',
    speed: 'Speed', agility: 'Agility', armor: 'Armor', missiles: 'Missiles', sound: 'Sound', on: 'ON', off: 'OFF',
    control: 'Controls', mouse: 'Mouse', keyboard: 'Keyboard', invert: 'Invert pitch', quality: 'Graphics', high: 'High', low: 'Saver',
    paused: 'PAUSED', resume: 'RESUME', toMenu: 'MENU', wave: 'THREAT', waveClear: 'WAVE CLEARED', score: 'Score', kills: 'Kills', waveR: 'Threat level',
    over: 'AIRCRAFT LOST', revive: 'CONTINUE', double: '×2 COINS', again: 'PLAY AGAIN', earned: 'Coins earned', record: 'NEW RECORD!', ad: 'ad',
    missileW: 'MISSILE', pullUp: 'PULL UP', bounds: 'RETURN TO COMBAT AREA', kill: 'TARGET DOWN', bomberIn: 'BOMBER HEADING FOR THE AIRFIELD', bomberKill: 'BOMBER DOWN', bomberEsc: 'BOMBER BROKE THROUGH',
    lock: 'LOCK', launch: 'SHOOT', overheat: 'OVERHEAT', ab: 'AFTERBURNER', enemies: 'Targets', flares: 'FLR', gun: 'GUN', fire: 'FIRE', rocket: 'R-73', km: 'km', kmh: 'km/h', m: 'm',
    view: 'VIEW', loading: 'Loading…', heal: 'Repair +35%', reloaded: 'Rearmed', crashed: 'GROUND COLLISION', shot: 'SHOT DOWN',
    camera: 'Camera', cockpit: 'Cockpit', chase: 'Chase', tutDefense: 'Bombers are heading for the airfield. Shoot them down while the base stands. Damaged — land on the runway (L — autoland).', tutDuel: 'One on one with an ace. He jinks and drops flares — get on his tail. On a missile launch: hard turn + flares.', tutFree: 'Free flight: target drones are unarmed, ammo is unlimited. Practice aerobatics and landing (L — autoland).', tutorial: 'Enemies keep coming — survive as long as you can. Put the circle on an enemy and hold fire. Missiles lock in the ring. Flares beat missiles. Damaged or empty — land at the airfield to repair.',
    helpMouse: '<b>Mouse</b> — move the circle, the jet follows · <b>LMB / Space</b> — gun (keep the circle on a target, the jet tracks the lead) · <b>RMB / F</b> — missile · <b>X</b> — flares · <b>Wheel, Shift / Z</b> — throttle · <b>B</b> — cobra (shake a tail) · <b>Tab</b> — map · <b>J</b> — eject · <b>G</b> — gear · <b>N</b> — extinguisher · <b>C</b> (hold) — look around · <b>V</b> — view · <b>Esc</b> — pause',
    helpKb: '<b>W/S, ↑/↓</b> — up / down (hold for a loop) · <b>A/D, ←/→</b> — turn · <b>Q/E</b> — roll · <b>Space</b> — gun · <b>F</b> — missile · <b>X</b> — flares · <b>Shift / Z</b> — throttle · <b>B</b> — cobra (shake a tail) · <b>Tab</b> — map · <b>J</b> — eject · <b>G</b> — gear · <b>N</b> — extinguisher · <b>C</b> (hold) — look around · <b>V</b> — view · <b>Esc</b> — pause',
    planeMig: 'Light, nimble front-line fighter. Superb agility.', planeSu27: 'Heavy air-superiority fighter. More missiles and armor.', planeSu30: 'Two-seat multirole with canards. Super-agile and tough.', planeMig31: 'High-speed interceptor. Fastest, instant lock, but heavy in turns.', planeSu35: 'Generation 4++. Powerful engines, 8 missiles, best armor.', planeSu57: 'Fifth-generation fighter. Fast lock, stealth, 8 missiles.',
    wasd: 'Release the keys and the jet levels itself. Invert: W — down, like a stick.',
  },
};
let LANG = 'ru';
const T = k => (I18N[LANG] && I18N[LANG][k]) || I18N.ru[k] || k;
