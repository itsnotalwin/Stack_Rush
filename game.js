'use strict';
/*
 * Stack Rush: a one-thumb tower stacker.
 * Sections: config, sky, save data, sound, state, rules, drawing, input and boot. Colour sets live in sets.js, the share image in
 * share.js, and the stats, sets and share panels in screens.js (loaded after this file).
 * Plain top-level script (no build step), so every piece can be inspected from the browser console.
 */

/* ---------- config ---------- */
const W = 400;                // logical width of the play field; the height follows the screen
const MIN_H = 640;            // logical height the layout is designed for
const BLOCK_H = 28;
const MAX_W = 160;            // starting and maximum block width
const LEVEL_LEN = 10;         // blocks per level
const VIEW_ROWS = 6;          // tower rows kept on screen below the swinging block
const BASE_Y = 130;           // gap between the screen bottom and the base block
const SQUASH = 0.2;           // how much a block flattens when it lands (0.2 = 20%)
const SQUASH_TIME = 0.16;     // seconds the landing squash lasts
const RESUME_HOLD = 0.6;      // seconds the block stays still after Resume, so you can get ready
const HARD_START_W = 80;      // Hard mode starts with a narrow tower
const MODES = {
  classic: { name: 'Classic', note: 'Classic: the speed rises every level.' },
  zen:     { name: 'Zen',     note: 'Zen: the speed never rises. Levels and medals are not counted.' },
  hard:    { name: 'Hard',    note: 'Hard: you start with a narrow tower.' }
};
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];   // semitones above C4; a perfect streak climbs this scale
const PRACTICE_LEVEL = Math.min(999, Math.max(1, Math.floor(Number(new URLSearchParams(location.search).get('level'))) || 1));   // ?level=25 starts a practice run there
const PRACTICE = PRACTICE_LEVEL > 1;
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Balance numbers live here so tuning never means hunting through the code. */
const TUNING = {
  speedBase: 150, speedPerLevel: 24, speedCurve: 0.8, speedPerBlock: 3, speedCap: 760,   // block speed in logical px per second; speedCurve makes it climb faster at higher levels
  rushSpeed: 1.2, pulseDepth: 0.35, windPush: 0.3,                        // twist strengths
  perfectBase: 5, perfectPerSpeed: 0.009,                                 // a drop is perfect within this many px, a little wider when the block is faster
  widthBonus: 14, rushWidthBonus: 28,                                     // width given back at each level-up
  regrow: 8, regrowStreak: 3,                                             // a streak of 3+ perfects regrows the block by 8
  brittleCut: 0.06,                                                       // Brittle levels: a chop shaves 6% more off
  medalSilver: 6, medalGold: 9,                                           // perfect drops needed (out of 10) for each medal
  saveStreak: 6,                                                          // perfect streak that earns a second chance
  checkpointEvery: 5                                                      // every 5th level becomes a checkpoint
};
const MODIFIERS = [                                   // level twists: the first match wins, so a level has at most one
  { name: 'Rush',    every: 5, note: 'Faster, with a bigger width bonus' },
  { name: 'Pulse',   every: 3, note: 'Speed rises and falls' },
  { name: 'Brittle', every: 7, note: 'Chops cost extra width' },
  { name: 'Wind',    every: 4, note: 'The block speeds up one way' }
];
const modifierOf = lv => MODIFIERS.find(m => lv % m.every === 0)?.name || '';
const activeModifier = lv => (G.daily ? G.daily.twists[lv] || '' : save.variant === 'zen' ? '' : modifierOf(lv));   // Zen has no twists; a daily run has its own
const windDir = lv => ((Math.imul(lv, 2654435761) >>> 16) & 1 ? 1 : -1) * (G.daily ? G.daily.wind : 1);          // which way the wind blows on a Wind level
const modifierNote = name => MODIFIERS.find(m => m.name === name).note;
const medalFor = perfects => (perfects >= TUNING.medalGold ? 3 : perfects >= TUNING.medalSilver ? 2 : 1);

/* ---------- sky: a gradient that drifts through a day as the tower climbs ---------- */
const SKY_SPAN = 20;          // blocks between one sky and the next; the colours blend gradually in between
const NIGHT_STARS = true;     // set to false for a plain gradient at night
const STAR_COUNT = 160;       // stars in the night sky; they switch on one by one as the sky darkens, from block 100
const DARK_INK = '#17120F', LIGHT_INK = '#FBF7EF';
const ACC_ON_LIGHT = '#962B12', ACC_ON_DARK = '#FFB38A';     // accent colour for light skies and for dark skies
const STAGES = [              // top (zenith), bottom (horizon), how many stars show, and the block colours for that sky
  { name: 'Early morning', top: '#ECEFF5', bot: '#F4EFE6', stars: 0,   p: ['#2F6F6A', '#D9A441', '#E8643C', '#6B5B95'] },
  { name: 'Morning',     top: '#CFE2F3', bot: '#FBEFD9', stars: 0,   p: ['#2A6F97', '#E0A030', '#D95D39', '#6F58A8'] },
  { name: 'Midday',      top: '#8EC1EE', bot: '#E3F1FB', stars: 0,   p: ['#2E5E8E', '#D9822B', '#1F7A6B', '#7A4FA0'] },
  { name: 'Afternoon',   top: '#A9C8EC', bot: '#F8E7C2', stars: 0,   p: ['#2F6F6A', '#D9822B', '#B5383A', '#5B4A9B'] },
  { name: 'Golden hour', top: '#C9B8E8', bot: '#FBD3A0', stars: 0,   p: ['#3B5E8C', '#C8671E', '#A8323E', '#5B3F8E'] },
  { name: 'Sunset',      top: '#E7A0C0', bot: '#F9B27A', stars: 0.12,   p: ['#4A3A8A', '#1F7A70', '#A8323E', '#3B4B9B'] },
  { name: 'Dusk',        top: '#2E2A5C', bot: '#5A3A78', stars: 0.6, p: ['#7FD1C7', '#F2C14E', '#FF8A6B', '#B7A6FF'] },
  { name: 'Night',       top: '#0F1430', bot: '#26305E', stars: 1,   p: ['#4FB3A9', '#F2C14E', '#FF7A59', '#9B8CFF'] },
  { name: 'Deep night',  top: '#0A0A1F', bot: '#1B1440', stars: 1,   p: ['#6FE0D0', '#FFD166', '#FF6F91', '#B49CFF'] },
  { name: 'Pre-dawn',    top: '#1E2A5A', bot: '#4A3A7A', stars: 0.8, p: ['#7FD1C7', '#F2C14E', '#FF8A6B', '#B7A6FF'] },
  { name: 'First light', top: '#BFAEE0', bot: '#F7B8A0', stars: 0,   p: ['#2F3E7E', '#A83A5B', '#2F7F7A', '#5B3A8C'] },
  { name: 'Sunrise',     top: '#F6C9C9', bot: '#FDEBC8', stars: 0,   p: ['#2F6F6A', '#D9822B', '#C94A32', '#6B5B95'] }
];                            // after the last one the cycle starts again at the first

const toHex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
const parseHex = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function luminance([r, g, b]) {
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
STAGES.forEach(s => { s.rgbTop = parseHex(s.top); s.rgbBot = parseHex(s.bot); s.rgbP = s.p.map(parseHex); });
const DARK = parseHex(DARK_INK), LIGHT = parseHex(LIGHT_INK);
const ACC_ON_LIGHT_RGB = parseHex(ACC_ON_LIGHT), ACC_ON_DARK_RGB = parseHex(ACC_ON_DARK);
const mixArr = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const inkFor = bg => (contrast(DARK, bg) >= contrast(LIGHT, bg) ? DARK : LIGHT);   // whichever reads better on this colour

function stageAt(h) {                                    // h = height in blocks (may be fractional)
  const x = h / SKY_SPAN, i = Math.floor(x);
  return [STAGES[i % STAGES.length], STAGES[(i + 1) % STAGES.length], x - i];
}
function skyAt(h) {                                      // the sky colours at a height, blended between two stages
  const [a, b, t] = stageAt(h);
  return { top: mixArr(a.rgbTop, b.rgbTop, t), bot: mixArr(a.rgbBot, b.rgbBot, t), stars: a.stars + (b.stars - a.stars) * t, name: (t < 0.5 ? a : b).name };
}
function paletteAt(h) {                                  // block colours: the nearer stage's set, unless the other one reads clearly better
  const [a, b, t] = stageAt(h), sky = skyAt(h), mid = mixArr(sky.top, sky.bot, 0.5);
  const fit = st => Math.min(...st.rgbP.map(c => contrast(c, mid)));
  return ((t < 0.5 ? fit(a) * 1.15 >= fit(b) : fit(a) > fit(b) * 1.15) ? a : b).p;
}

/* ---------- save data ---------- */
const SAVE_DEFAULTS = {                               // also the list of fields a restored backup may set
  best: 0, bestZen: 0, bestHard: 0, level: 1, blocks: 0, games: 0, drops: 0, perfects: 0, streak: 0, checkpoint: 1,
  sound: true, vibrate: true, set: 'auto', variant: 'classic', installHidden: false, tutorial: false, medals: {}, daily: { last: '', streak: 0, longest: 0, days: [], today: '', best: 0, games: 0 }
};
function sanitizeSave(data) {                         // keeps only known fields of the right type, so odd or old saved data can never break the game
  const out = {};
  if (!data || typeof data !== 'object') return out;
  for (const key in SAVE_DEFAULTS) if (typeof data[key] === typeof SAVE_DEFAULTS[key] && data[key] !== null) out[key] = data[key];
  for (const key in out) if (typeof out[key] === 'number' && !Number.isFinite(out[key])) delete out[key];
  out.medals = Object.fromEntries(Object.entries(out.medals || {}).filter(([k, v]) => Number.isInteger(+k) && [1, 2, 3].includes(v)));
  if (out.variant && !(out.variant in MODES)) delete out.variant;
  const daily = { ...SAVE_DEFAULTS.daily }, src = out.daily || {};
  for (const k in daily) if (typeof src[k] === typeof daily[k] && src[k] !== null) daily[k] = src[k];
  daily.days = (Array.isArray(daily.days) ? daily.days : []).filter(x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(-21);
  out.daily = daily;
  return out;
}
const save = { ...SAVE_DEFAULTS, medals: {}, daily: { ...SAVE_DEFAULTS.daily, days: [] } };
try { Object.assign(save, sanitizeSave(JSON.parse(localStorage.getItem('sr-save') || '{}'))); } catch {}
const persist = () => { try { localStorage.setItem('sr-save', JSON.stringify(save)); } catch {} };

/* ---------- page elements ---------- */
const $ = id => document.getElementById(id);
const ui = {
  cv: $('cv'), score: $('score'), level: $('lvt'), saveDot: $('savedot'), bar: $('barf'), pop: $('pop'),
  coach: $('coach'), coachText: $('coachtext'), coachSkip: $('coachskip'), bestLbl: $('bestlbl'), banner: $('banner'), bannerTitle: $('bt'), bannerNote: $('bs'), bannerMedal: $('bm'), bannerCp: $('bc'), records: $('rec'), modeNote: $('modenote'),
  finalScore: $('fs'), newBest: $('nb'), stat: $('stat'), finalBest: $('fb'), share: $('share'),
  pauseBtn: $('pausebtn'), resume: $('resume'), endRun: $('endrun'), pauseStat: $('pstat')
};
const ctx = ui.cv.getContext('2d');
const rootStyle = document.documentElement.style;
const timers = new WeakMap();
function flashClass(el, ms) {
  el.classList.add('show');
  clearTimeout(timers.get(el));
  timers.set(el, setTimeout(() => el.classList.remove('show'), ms));
}

/* ---------- sound and haptics (both fail silently where unsupported) ---------- */
const sound = {
  ctx: null,
  unlock() {
    try {
      this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {}
  },
  tone(freq, { type = 'triangle', len = 0.2, gain = 0.15, delay = 0 } = {}) {
    const c = this.ctx;
    if (!c || !save.sound) return;
    const t = c.currentTime + delay, osc = c.createOscillator(), vol = c.createGain();
    osc.type = type; osc.frequency.value = freq;
    vol.gain.setValueAtTime(0.0001, t);
    vol.gain.linearRampToValueAtTime(gain, t + 0.01);          // short attack avoids clicks
    vol.gain.exponentialRampToValueAtTime(0.001, t + len);
    osc.connect(vol).connect(c.destination); osc.start(t); osc.stop(t + len);
  },
  land(combo) {
    if (!combo) return this.tone(196, { len: 0.18 });                       // a chop: one low, soft note
    const f = 261.63 * 2 ** (PENTATONIC[Math.min(combo - 1, PENTATONIC.length - 1)] / 12);
    this.tone(f); this.tone(f * 2, { gain: 0.04, len: 0.15 });              // the note plus a quiet octave, like a chime
  },
  fail() { this.tone(110, { type: 'sawtooth', len: 0.35 }); },
  second() { [523, 392].forEach((f, i) => this.tone(f, { delay: i * 0.08, len: 0.18 })); },
  levelUp() { [523, 659, 784].forEach((f, i) => this.tone(f, { delay: i * 0.09 })); }
};
const buzz = pattern => { try { if (save.vibrate) navigator.vibrate?.(pattern); } catch {} };

/* ---------- state ---------- */
const G = {
  mode: 'title',                       // 'title' | 'play' | 'over'
  blocks: [], mover: null, debris: [], sparks: [],
  score: 0, combo: 0, perfects: 0, clock: 0, cam: 0, shake: 0, newBest: false, landT: 1, hold: 0,
  saves: 0, levelPerfects: 0, medalsRun: 0, startLevel: 1, drops: 0, bestStreak: 0, daily: null, tutor: null,   // daily = the day's run while one is being played; tutor = the guided first run
  sky: 0, skyNow: null                  // sky = the height (in blocks) the background has drifted to; it eases toward the score
};
const V = { S: 1, H: MIN_H, ox: 0 };                 // canvas scale, logical height, left offset that centres the field
const level = () => Math.floor(G.score / LEVEL_LEN) + 1;
const topBlock = () => G.blocks[G.blocks.length - 1];
const rowY = row => V.H - BASE_Y - (row - G.cam) * BLOCK_H;   // top edge of a tower row

function fit() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  ui.cv.width = Math.round(innerWidth * dpr);
  ui.cv.height = Math.round(innerHeight * dpr);
  V.S = Math.min(ui.cv.width / W, ui.cv.height / MIN_H);
  V.H = ui.cv.height / V.S;
  V.ox = (ui.cv.width / V.S - W) / 2;
}

function setMode(mode) {
  G.mode = mode;
  document.body.dataset.mode = mode;
  document.body.classList.remove('show-over');
}

const skyVars = {};
function applySky(s) {                                   // page text and buttons follow the sky, always in the colour that reads best
  const bot = s.bot, mid = mixArr(s.top, s.bot, 0.5), ink = inkFor(mid);
  const vars = { '--top': toHex(s.top), '--bg': toHex(bot), '--ink': toHex(ink), '--mute': toHex(mixArr(ink, bot, 0.32).map(Math.round)), '--acc': toHex(contrast(ACC_ON_LIGHT_RGB, mid) >= contrast(ACC_ON_DARK_RGB, mid) ? ACC_ON_LIGHT_RGB : ACC_ON_DARK_RGB) };
  for (const key in vars) if (skyVars[key] !== vars[key]) { skyVars[key] = vars[key]; rootStyle.setProperty(key, vars[key]); }
}
function refreshSky() {
  const s = skyAt(G.sky);
  G.skyNow = { ...s, top: s.top.map(Math.round), bot: s.bot.map(Math.round) };
  applySky(G.skyNow);
}
const syncMeta = () => document.querySelector('meta[name=theme-color]')?.setAttribute('content', toHex(G.skyNow.top));

/* ---------- rules ---------- */
function speed() {
  if (save.variant === 'zen' && !G.daily) return TUNING.speedBase * 1.15;   // Zen: a calm, constant pace
  const lv = level(), mod = activeModifier(lv);
  const L = lv - 1;
  let s = TUNING.speedBase + L * TUNING.speedPerLevel + L * L * TUNING.speedCurve + (G.score % LEVEL_LEN) * TUNING.speedPerBlock;
  if (mod === 'Rush') s *= TUNING.rushSpeed;
  if (mod === 'Pulse') s *= 1 + TUNING.pulseDepth * Math.sin(G.clock * 3);
  if (G.daily) s *= G.daily.speed;
  return Math.min(s, TUNING.speedCap);
}
const perfectTolerance = () => TUNING.perfectBase + speed() * TUNING.perfectPerSpeed;   // logical px; grows with speed so fast levels stay fair

function blockLook(n, height) {                       // colour (and shine) of the n-th block, from the chosen colour set
  const set = activeSet();
  return { col: set.p ? set.p[n % 4] : paletteAt(height)[n % 4], shine: !!set.shine };
}

function spawnMover() {
  const t = topBlock(), fromLeft = G.blocks.length % 2 === 0;
  G.mover = { x: fromLeft ? 0 : W - t.w, w: t.w, dir: fromLeft ? 1 : -1, ...blockLook(G.blocks.length, G.score) };
}

function syncHud() {
  ui.score.textContent = G.score;
  const mod = activeModifier(level());
  ui.level.textContent = (G.daily ? 'Daily level ' : 'Level ') + level() + (mod ? ', ' + mod : '');
  ui.bar.style.width = (G.score % LEVEL_LEN) * 100 / LEVEL_LEN + '%';
  ui.saveDot.hidden = G.saves < 1;                    // a small ring appears while a second chance is held
}

const medalTotal = () => Object.values(save.medals).reduce((a, b) => a + b, 0);
const bestKey = () => ({ classic: 'best', zen: 'bestZen', hard: 'bestHard' }[save.variant]);
function rich(node, parts) {                          // numbers are shown in bold
  node.replaceChildren(...parts.map(p => {
    if (typeof p !== 'number') return document.createTextNode(p);
    const b = document.createElement('b'); b.textContent = p; return b;
  }));
}
function syncRecords() {                              // the title label and checkpoint buttons follow the saved records
  const v = save.variant;
  if (v === 'zen') rich(ui.records, ['Zen best: ', save.bestZen, ' blocks']);
  else rich(ui.records, [v === 'hard' ? 'Hard best: ' : 'Best: ', save[bestKey()], ' blocks, level ', save.level, ', ', medalTotal(), ' medals']);
  document.querySelectorAll('.cp').forEach(el => {
    el.hidden = save.checkpoint < TUNING.checkpointEvery;
    el.textContent = `Start at level ${save.checkpoint}`;
  });
}

function reset({ decor = false } = {}) {
  const baseW = G.daily ? G.daily.startW : save.variant === 'hard' ? HARD_START_W : MAX_W;
  Object.assign(G, {
    blocks: [{ x: (W - baseW) / 2, w: baseW, ...blockLook(0, 0) }],
    debris: [], sparks: [], score: 0, combo: 0, perfects: 0, clock: 0, cam: 0, shake: 0, newBest: false, landT: 1, hold: 0,
    saves: 0, levelPerfects: 0, medalsRun: 0, startLevel: 1, drops: 0, bestStreak: 0, tutor: null
  });
  if (decor) {                                        // a small leaning tower behind the title screen
    for (let i = 1; i < 5; i++) {
      const p = G.blocks[i - 1];
      G.blocks.push({ x: p.x + (i % 2 ? 3 : -2), w: p.w - i * 2, ...blockLook(i, 0) });
    }
  }
  spawnMover(); syncHud();
}

/* ---------- first-run tutorial: three guided drops, skippable, shown once ---------- */
const TUTOR_START = 'Tap anywhere to drop the block.';
const TUTOR_CHOP = 'Anything hanging over gets chopped off, so line up to keep your width.';
const tutoring = () => !!G.tutor && G.tutor.drops < 3;   // while true: the dashed outline shows and a clean miss is forgiven
function setCoach(text, step) {
  ui.coachText.textContent = text; ui.coach.hidden = false;
  ui.coach.querySelectorAll('.steps i').forEach((dot, i) => dot.classList.toggle('on', i < step));
}
const hideCoach = () => { ui.coach.hidden = true; };
function tutorialEnd() {                              // finished or skipped: it is not shown again unless you pick How to play
  G.tutor = null; hideCoach();
  if (!save.tutorial) { save.tutorial = true; persist(); }
}
function tutorialAfterDrop(perfect) {
  const n = ++G.tutor.drops;
  if (n === 1) setCoach(perfect ? 'Perfect! Now line up with the dashed outline.' : 'Close! Now line up with the dashed outline.', 1);
  else if (n === 2) setCoach(perfect ? 'Perfect again! Streaks of perfect drops regrow your block.' : TUTOR_CHOP, 2);
  else {
    setCoach('You’ve got it. Stack as high as you can!', 3);
    const t = G.tutor; setTimeout(() => { if (G.tutor === t) tutorialEnd(); }, 3500);
  }
}

function start(fromLevel = 1, daily = null, tutorial = false) {   // fromLevel > 1 is a checkpoint run; daily is the day's run; tutorial replays the guided first run
  sound.unlock(); G.daily = daily; reset(); setMode('play'); syncMeta();
  const lv = PRACTICE ? PRACTICE_LEVEL : fromLevel;   // ?level=N previews a level and never touches your records
  G.startLevel = lv;
  if (lv > 1) { G.score = (lv - 1) * LEVEL_LEN; G.sky = G.score; spawnMover(); syncHud(); }
  ui.banner.classList.remove('show');
  const firstRun = !save.tutorial && save.games === 0 && save.best === 0;
  if (!save.tutorial && !firstRun) { save.tutorial = true; persist(); }     // players who already have a history never see it
  if ((firstRun || tutorial) && lv === 1 && !daily && !PRACTICE) { G.tutor = { drops: 0 }; setCoach(TUTOR_START, 0); }
  else hideCoach();
}

function pause() {
  if (G.mode !== 'play') return;
  ui.pauseStat.textContent = `Score ${G.score}, level ${level()}`;
  setMode('pause');
}

function resume() {
  if (G.mode !== 'pause') return;
  setMode('play'); G.hold = RESUME_HOLD;
}

function recordDaily() {                              // only today's run counts; an older challenge link is just for fun
  const d = save.daily, today = todayUTC();
  if (d.today !== today) { d.today = today; d.best = 0; }
  const improved = G.score > d.best;
  d.best = Math.max(d.best, G.score); d.games++;
  if (d.last !== today) {
    d.streak = d.last === yesterdayOf(today) ? d.streak + 1 : 1;
    d.last = today; d.days = [...d.days, today].slice(-21); d.longest = Math.max(d.longest, d.streak);
  }
  return improved;
}

function endRun() {                                   // records for a normal run
  ui.bestLbl.textContent = 'Best';
  const fromStart = G.startLevel === 1;              // checkpoint runs count toward best level and medals, not best score
  const key = bestKey(), ranked = save.variant !== 'zen';   // Zen runs only have their own best score
  G.newBest = !PRACTICE && fromStart && G.score > save[key];
  if (!PRACTICE) {                                    // practice runs never touch your records
    if (fromStart) save[key] = Math.max(save[key], G.score);
    if (ranked) save.level = Math.max(save.level, level());
    save.blocks += G.score - (G.startLevel - 1) * LEVEL_LEN; save.games++;
    save.drops += G.drops; save.perfects += G.perfects; save.streak = Math.max(save.streak, G.bestStreak);
    persist();
  }
  ui.finalScore.textContent = G.score; ui.finalBest.textContent = save[key]; syncRecords();
  ui.newBest.textContent = G.newBest ? 'New best!' : '';
  const medals = G.medalsRun ? `, ${G.medalsRun} ${G.medalsRun === 1 ? 'medal' : 'medals'}` : '';
  ui.stat.textContent = `Level ${level()}, ${G.perfects} perfect ${G.perfects === 1 ? 'drop' : 'drops'}${medals}`;
}

function endDaily() {                                 // a daily run keeps its own best and streak, and never touches your other records
  const scored = !PRACTICE && G.daily.date === todayUTC(), beat = G.daily.beat;
  const improved = scored && recordDaily();
  if (scored) persist();
  ui.bestLbl.textContent = scored ? 'Best today' : 'This run';
  ui.finalScore.textContent = G.score; ui.finalBest.textContent = scored ? save.daily.best : G.score;
  ui.newBest.textContent = improved ? 'New best today!' : !beat ? '' : G.score > beat ? 'You beat the challenge!' : `Beat ${beat} to win`;
  ui.stat.textContent = `Daily run, level ${level()}, ${G.perfects} perfect ${G.perfects === 1 ? 'drop' : 'drops'}`;
  document.querySelectorAll('#over .cp').forEach(el => (el.hidden = true));
}

function end({ quit = false } = {}) {                 // quit = the player chose to end the run from the pause screen
  setMode('over'); G.tutor = null; hideCoach();
  G.shake = REDUCED_MOTION || quit ? 0 : 14;
  if (!quit) { buzz([40, 40, 80]); sound.fail(); }
  if (G.daily) endDaily(); else endRun();
  ui.share.textContent = 'Share score';
  setTimeout(() => { if (G.mode === 'over') document.body.classList.add('show-over'); }, quit ? 0 : 600);   // let the falling block land first
}

const chunk = (x, w, row, col, shine) => ({ x, w, row, col, shine, drop: 0, vy: 0 });

function drop() {
  if (G.mode !== 'play' || G.hold > 0) return;
  const t = topBlock(), m = G.mover, row = G.blocks.length;
  const left = Math.max(m.x, t.x), overlap = Math.min(m.x + m.w, t.x + t.w) - left;
  if (overlap <= 0) {                                 // a clean miss
    G.debris.push(chunk(m.x, m.w, row, m.col, m.shine));
    if (tutoring()) { spawnMover(); syncHud(); setCoach('That one missed. Tap again and line it up.', G.tutor.drops); return; }   // the tutorial forgives a miss
    if (G.saves < 1) { end(); return; }
    G.saves--; G.combo = 0; spawnMover(); syncHud();  // a second chance turns the miss into a retry
    ui.pop.textContent = 'Second chance used'; flashClass(ui.pop, 900); sound.second(); buzz([20, 30, 20]);
    return;
  }
  const perfect = Math.abs(m.x - t.x) < perfectTolerance();
  if (perfect) landPerfect(m, t, row);
  else landChopped(m, t, row, left, overlap);
  G.blocks.push({ x: m.x, w: m.w, col: m.col, shine: m.shine });
  G.score++; G.drops++; G.landT = 0;
  if (G.tutor) tutorialAfterDrop(perfect);
  if (G.score % LEVEL_LEN === 0) levelUp();
  syncHud(); spawnMover();
}

function landPerfect(m, t, row) {
  G.combo++; G.perfects++; G.levelPerfects++; G.bestStreak = Math.max(G.bestStreak, G.combo); m.x = t.x;
  if (G.combo >= TUNING.regrowStreak && m.w < MAX_W) { m.w = Math.min(MAX_W, m.w + TUNING.regrow); m.x = Math.min(m.x, W - m.w); }   // streaks regrow the block
  burst(m.x + m.w / 2, rowY(row) + BLOCK_H / 2, 14, m.col);
  if (G.combo % TUNING.saveStreak === 0 && G.saves < 1) { G.saves = 1; ui.pop.textContent = 'Second chance ready'; sound.second(); }
  else { ui.pop.textContent = 'Perfect x' + G.combo; sound.land(G.combo); }
  flashClass(ui.pop, 700); buzz(15);
}

function landChopped(m, t, row, left, overlap) {
  G.combo = 0;
  const cutX = m.x < t.x ? m.x : t.x + t.w, cutW = m.x < t.x ? t.x - m.x : m.x + m.w - (t.x + t.w);
  G.debris.push(chunk(cutX, cutW, row, m.col, m.shine));
  m.x = left; m.w = overlap;
  if (activeModifier(level()) === 'Brittle') { const cut = m.w * TUNING.brittleCut; m.x += cut / 2; m.w -= cut; }   // Brittle levels: chops cost extra
  sound.land(0); buzz(8);
}

function levelUp() {
  const lv = level(), done = lv - 1, mod = activeModifier(lv), t = topBlock();
  const w = Math.min(MAX_W, t.w + (mod === 'Rush' ? TUNING.rushWidthBonus : TUNING.widthBonus));   // reward: a wider tower
  t.x = Math.min(Math.max(0, t.x - (w - t.w) / 2), W - w); t.w = w;
  const medal = medalFor(G.levelPerfects);            // medal for the level just finished, from its perfect drops
  const ranked = !PRACTICE && !G.daily && save.variant !== 'zen';   // practice, daily and Zen runs never count toward your records
  if (ranked) G.medalsRun += medal;
  G.levelPerfects = 0;
  const before = unlockedIds(), checkpoint = ranked && lv % TUNING.checkpointEvery === 0 && lv > save.checkpoint;
  if (ranked) {
    save.medals[done] = Math.max(save.medals[done] || 0, medal);
    save.level = Math.max(save.level, lv);
    if (checkpoint) save.checkpoint = lv;
    persist(); syncRecords();
  }
  const fresh = ranked ? SETS.filter(x => setUnlocked(x) && !before.includes(x.id)) : [];
  for (let i = 0; i < 3; i++) burst(W / 2, rowY(G.blocks.length - 1), 14, blockLook(i, G.score).col);
  sound.levelUp(); buzz([20, 30, 20]);
  ui.bannerTitle.textContent = 'Level ' + lv;
  ui.bannerNote.textContent = mod ? `${mod}: ${modifierNote(mod)}` : G.skyNow.name;
  if (save.variant === 'zen' || G.daily) ui.bannerMedal.replaceChildren();
  else {
    const label = document.createElement('span'), dots = document.createElement('span');
    label.textContent = `Level ${done} medal`; dots.className = 'dots';
    dots.append(...[1, 2, 3].map(n => { const d = document.createElement('i'); if (n <= medal) d.className = 'on'; return d; }));
    ui.bannerMedal.replaceChildren(label, dots);
  }
  ui.bannerCp.textContent = [checkpoint ? `Checkpoint saved: you can start at level ${lv}` : '', fresh.length ? `Unlocked: ${fresh.map(x => x.name).join(', ')}` : ''].filter(Boolean).join('\n');
  flashClass(ui.banner, 2000);
}

function burst(x, y, n, col) {
  for (let i = 0; i < n; i++) G.sparks.push({ x, y, col, vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 260, life: 0.5 });
}

/* ---------- per-frame update ---------- */
function update(dt) {
  if (G.mode === 'pause') return;                     // everything freezes while paused
  G.clock += dt; G.landT += dt; G.hold = Math.max(0, G.hold - dt);
  if (G.mode === 'play' && G.hold === 0) {
    const m = G.mover;
    const lv = level(), wind = activeModifier(lv) === 'Wind' ? 1 + TUNING.windPush * (m.dir === windDir(lv) ? 1 : -1) : 1;   // Wind: faster one way, slower the other
    m.x += m.dir * speed() * wind * dt;
    if (m.x < 0) { m.x = 0; m.dir = 1; } else if (m.x + m.w > W) { m.x = W - m.w; m.dir = -1; }
  }
  G.cam += (Math.max(0, G.blocks.length - VIEW_ROWS) - G.cam) * Math.min(1, dt * 5);
  const gap = G.score - G.sky;                         // the sky glides toward the current height, faster when it is far behind
  G.sky += gap * Math.min(1, dt * (1.5 + Math.abs(gap) * 0.25));
  refreshSky();
  for (const d of G.debris) { d.vy += 1400 * dt; d.drop += d.vy * dt; }
  for (const s of G.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 800 * dt; s.life -= dt; }
  G.debris = G.debris.filter(d => d.drop < V.H);
  G.sparks = G.sparks.filter(s => s.life > 0);
  G.shake = G.shake > 0.3 ? G.shake * Math.pow(0.01, dt) : 0;
}

/* ---------- drawing: flat blocks on a transparent canvas (the page colour shows through) ---------- */
let seed = 7;                                            // fixed seed: the stars sit in the same places on every launch
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const STAR_TINTS = [LIGHT_INK, LIGHT_INK, LIGHT_INK, '#C9DAFF', '#FFE6BF'];   // mostly white, some cool and some warm
const STARS = Array.from({ length: STAR_COUNT }, (_, i) => {
  const big = i < Math.round(STAR_COUNT * 0.11);       // the first few are the bright ones: bigger, and the first to appear
  return {
    u: rand(), v: rand(), s: big ? 2.6 + rand() * 1.4 : 1.2 + rand() * 1.3, par: 0.06 + rand() * 0.3,   // par = depth: near stars drift faster
    ph: rand() * 6.28, sp: 0.8 + rand() * 1.6, at: big ? rand() * 0.15 : 0.1 + rand() * 0.75, c: STAR_TINTS[Math.floor(rand() * STAR_TINTS.length)]
  };
});

function drawSky() {
  const { top, bot, stars } = G.skyNow, w = ui.cv.width, h = ui.cv.height;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `rgb(${top})`); grad.addColorStop(1, `rgb(${bot})`);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  if (!NIGHT_STARS || stars < 0.01) return;
  for (const o of STARS) {                             // each star fades in once the sky is dark enough, then drifts down as you climb
    const k = Math.min(1, Math.max(0, (stars - o.at) / 0.15));
    if (k === 0) continue;
    ctx.globalAlpha = k * (REDUCED_MOTION ? 0.7 : 0.3 + 0.6 * Math.sin(G.clock * o.sp + o.ph) ** 2);
    ctx.fillStyle = o.c;
    ctx.fillRect(o.u * w, (o.v * h + G.cam * BLOCK_H * V.S * o.par) % h, o.s * V.S, o.s * V.S);
  }
  ctx.globalAlpha = 1;
  if (stars > 0.5) drawMoon(w, h, Math.min(1, (stars - 0.5) * 2));
  if (stars > 0.8 && !REDUCED_MOTION) drawShootingStar(w, h);
}

function drawMoon(w, h, k) {                          // a thin crescent that drifts down slowly as you climb
  const r = 22 * V.S, cx = w * 0.78, cy = h * 0.2 + G.cam * BLOCK_H * V.S * 0.03;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h);
  ctx.arc(cx + r * 0.5, cy - r * 0.12, r * 0.85, 0, Math.PI * 2); ctx.clip('evenodd');   // everything except a second, offset circle
  ctx.globalAlpha = 0.9 * k; ctx.fillStyle = LIGHT_INK;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

function drawShootingStar(w, h) {                     // every few seconds a streak crosses the night sky
  const period = 9, t = (G.clock % period) / 0.8;
  if (t >= 1) return;
  const n = Math.floor(G.clock / period), x0 = w * (0.1 + (n * 0.37) % 0.5), y0 = h * (0.08 + (n * 0.23) % 0.2);
  const dx = w * 0.3 * t, dy = h * 0.14 * t;
  ctx.globalAlpha = 1 - t; ctx.strokeStyle = LIGHT_INK; ctx.lineWidth = 2 * V.S; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 + dx - w * 0.08, y0 + dy - h * 0.035); ctx.lineTo(x0 + dx, y0 + dy); ctx.stroke();
  ctx.globalAlpha = 1;
}

function rrect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

const landSquash = () => (REDUCED_MOTION ? 1 : 1 - SQUASH * Math.max(0, 1 - G.landT / SQUASH_TIME) ** 2);

const tint = (hex, to, k) => toHex(mixArr(parseHex(hex), to, k).map(Math.round));   // blend a colour toward white or black

function drawBlock(x, y, w, col, squash = 1, shine = false, seed = 0) {   // squash < 1 flattens the block and widens it a touch, anchored at its base
  if (w <= 0 || y > V.H || y < -BLOCK_H) return;
  const h = (BLOCK_H - 3) * squash, grow = (1 - squash) * w * 0.25, top = y + (BLOCK_H - 3) - h, bx = x - grow / 2, bw = w + grow;
  if (!shine) { ctx.fillStyle = col; rrect(bx, top, bw, h, 6); ctx.fill(); return; }
  const g = ctx.createLinearGradient(0, top, 0, top + h);          // shiny sets: a metallic gradient and a moving glint
  g.addColorStop(0, tint(col, [255, 255, 255], 0.55)); g.addColorStop(0.45, col); g.addColorStop(1, tint(col, [0, 0, 0], 0.3));
  ctx.fillStyle = g; rrect(bx, top, bw, h, 6); ctx.fill();
  ctx.save(); rrect(bx, top, bw, h, 6); ctx.clip();
  const gx = bx + (REDUCED_MOTION ? bw * 0.3 : (G.clock * 70 + seed * 53) % (bw + 90) - 45);
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath();
  ctx.moveTo(gx, top); ctx.lineTo(gx + 12, top); ctx.lineTo(gx - 6, top + h); ctx.lineTo(gx - 18, top + h); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawGhost() {                                // tutorial only: a dashed outline where the next block should land
  const t = topBlock(), mid = mixArr(G.skyNow.top, G.skyNow.bot, 0.5);
  ctx.save(); ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.strokeStyle = `rgb(${inkFor(mid)})`; ctx.globalAlpha = 0.45;
  rrect(t.x, rowY(G.blocks.length), t.w, BLOCK_H - 3, 6); ctx.stroke(); ctx.restore();
}

function swayOf(i, last) {                            // on Wind levels the older blocks sway a little; the top of the tower stays still
  if (REDUCED_MOTION || activeModifier(level()) !== 'Wind') return 0;
  return Math.sin(G.clock * 1.4 + i * 0.5) * 4 * Math.min(1, Math.max(0, (last - i - 2) / 6));
}

function drawWindStreaks() {                          // faint streaks drift across the screen the way the wind blows
  const lv = level();
  if (REDUCED_MOTION || activeModifier(lv) !== 'Wind') return;
  const w = ui.cv.width, h = ui.cv.height, dir = windDir(lv), ink = inkFor(mixArr(G.skyNow.top, G.skyNow.bot, 0.5));
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.strokeStyle = `rgb(${ink})`; ctx.lineWidth = 2 * V.S; ctx.lineCap = 'round'; ctx.globalAlpha = 0.3;
  for (let i = 0; i < 6; i++) {
    const len = (60 + (i * 37) % 50) * V.S, span = w + 2 * len, y = h * (0.28 + i * 0.075);
    const x = ((((G.clock * 150 * dir + i * 97) * V.S) % span) + span) % span - len;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len * dir, y); ctx.stroke();
  }
  ctx.restore();
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawSky(); drawWindStreaks();
  const jx = (Math.random() - 0.5) * G.shake, jy = (Math.random() - 0.5) * G.shake;
  ctx.setTransform(V.S, 0, 0, V.S, (V.ox + jx) * V.S, jy * V.S);
  const last = G.blocks.length - 1;
  G.blocks.forEach((b, i) => drawBlock(b.x + swayOf(i, last), rowY(i), b.w, b.col, i === last ? landSquash() : 1, b.shine, i));
  if (G.mode === 'play' && tutoring()) drawGhost();
  if (G.mode === 'play') drawBlock(G.mover.x, rowY(G.blocks.length), G.mover.w, G.mover.col, 1, G.mover.shine, 99);
  for (const d of G.debris) drawBlock(d.x, rowY(d.row) + d.drop, d.w, d.col, 1, d.shine, 7);
  for (const s of G.sparks) { ctx.globalAlpha = Math.min(1, s.life * 2); ctx.fillStyle = s.col; ctx.fillRect(s.x, s.y, 4, 4); }
  ctx.globalAlpha = 1;
}

/* ---------- input and boot ---------- */
ui.cv.addEventListener('pointerdown', e => { e.preventDefault(); drop(); });
addEventListener('keydown', e => {
  if (e.code === 'Space' && G.mode === 'play') { e.preventDefault(); drop(); }
  else if (e.code === 'KeyP' || e.code === 'Escape') { if (G.mode === 'play') pause(); else if (G.mode === 'pause') resume(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });   // leaving the app pauses the run
ui.pauseBtn.addEventListener('click', pause);
ui.resume.addEventListener('click', resume);
ui.endRun.addEventListener('click', () => end({ quit: true }));
$('title').addEventListener('click', e => { if (!e.target.closest('.toggle, .pill, .seg, .strip, .link')) start(); });
$('again').addEventListener('click', () => start(1, G.daily));
$('howto').addEventListener('click', () => start(1, null, true));      // replay the guided first run
ui.coachSkip.addEventListener('click', tutorialEnd);    // a daily run repeats the same daily run
$('menu').addEventListener('click', () => { G.daily = null; setMode('title'); reset({ decor: true }); syncRecords(); syncDailyPill(); });
document.querySelectorAll('.cp').forEach(el => el.addEventListener('click', () => start(save.checkpoint)));

/* settings: the same toggle buttons appear on the title and pause screens */
const SETTING_LABELS = { sound: ['Sound on', 'Sound off'], vibrate: ['Vibration on', 'Vibration off'] };
function syncSettings() {
  document.querySelectorAll('.toggle').forEach(el => {
    const key = el.dataset.setting;
    el.textContent = SETTING_LABELS[key][save[key] ? 0 : 1];
    el.setAttribute('aria-pressed', save[key]);
    if (key === 'vibrate') el.hidden = !('vibrate' in navigator);   // iPhones have no vibration API
  });
}
document.querySelectorAll('.toggle').forEach(el => el.addEventListener('click', () => {
  const key = el.dataset.setting;
  save[key] = !save[key]; persist(); syncSettings();
  if (key === 'sound') { sound.unlock(); sound.tone(440); }       // a short tone confirms sound is on
  else buzz(20);
}));
addEventListener('resize', fit);

let lastTime = 0;
const STEP = 1 / 240;                                 // the game advances in fixed steps, so a run plays out the same on every phone
let acc = 0;
function frame(now) {
  acc = Math.min(acc + (now - lastTime) / 1000, 0.1);   // capped so a backgrounded tab never causes a jump
  lastTime = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}

syncSettings(); fit(); reset({ decor: true }); refreshSky(); syncMeta(); setMode('title');
syncRecords();
requestAnimationFrame(frame);
