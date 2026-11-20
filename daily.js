'use strict';
/*
 * The daily challenge: one shared run per UTC day, built from the date alone, so every phone gets the same run with no server.
 * Loaded before game.js; nothing here runs until the game calls it.
 */
const todayUTC = () => new Date().toISOString().slice(0, 10);
const dayShift = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const yesterdayOf = date => dayShift(date, -1);
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && s <= todayUTC();
function weekOf(date) {                               // the seven dates, Monday to Sunday, of the week that contains `date`
  const dow = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => dayShift(date, i - dow));
}

function mulberry32(a) {                              // a small seeded random generator: the same seed always gives the same numbers
  return () => {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAILY_TWISTS = ['Pulse', 'Rush', 'Brittle', 'Wind'];   // names from MODIFIERS in game.js
function dailyFor(date) {                             // starting width, pace, wind direction and which level gets which twist
  const r = mulberry32(Number(date.replace(/-/g, ''))), twists = {};
  const startW = [80, 100, 120, 140][Math.floor(r() * 4)];
  const speed = Math.round((0.9 + r() * 0.25) * 1000) / 1000, wind = r() < 0.5 ? 1 : -1;
  for (let lv = 2; lv <= 80; lv++) if (r() < 0.5) twists[lv] = DAILY_TWISTS[Math.floor(r() * DAILY_TWISTS.length)];
  return { date, startW, speed, wind, twists };
}

function dailyFacts(run) {                            // plain-language lines for the Daily screen
  const first = Object.keys(run.twists).map(Number).sort((a, b) => a - b)[0];
  return [
    run.startW <= 80 ? 'Starts very narrow' : run.startW <= 100 ? 'Starts narrow' : run.startW <= 120 ? 'Starts medium width' : 'Starts wide',
    run.speed < 0.97 ? 'A calm pace' : run.speed < 1.07 ? 'A steady pace' : 'A quick pace',
    first ? `${run.twists[first]} from level ${first}` : 'No twists early on',
    'Everyone plays the same run'
  ];
}
