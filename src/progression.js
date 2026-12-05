(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ToekanProgression = factory();
})(globalThis, function () {
  'use strict';
  const FARM_KEYS = Object.freeze('chicken cow pig sheep dog crop barn garden orchard pond mill temple ranch horse arena kingdom'.split(' '));
  const WORLDS = Object.freeze(['garden', 'beach', 'ember', 'aurora', 'moon', 'canopy']);
  const RESEARCH = Object.freeze({
    clickBoost: { name: 'Bright Beak', detail: '+12% manual power per rank' },
    farmBoost: { name: 'Moon Soil', detail: '+15% passive production per rank' },
    autoEfficiency: { name: 'Night Workers', detail: '+5 points of offline efficiency per rank' },
    goldenChance: { name: 'Golden Trail', detail: 'More chances to find golden sparks' }
  });
  const QUESTS = Object.freeze([
    { id: 'first-spark', name: 'First Spark', detail: 'Gather once.', reward: 12, done: s => s.totalClicks >= 1 },
    { id: 'coop', name: 'A Place to Roost', detail: 'Own a Chick Coop.', reward: 40, done: s => s.farms.chicken >= 1 },
    { id: 'fifty-sparks', name: 'Light the Night', detail: 'Gather 50 times.', reward: 125, done: s => s.totalClicks >= 50 },
    { id: 'market', name: 'Market Trail', detail: 'Earn 1,250 lifetime toe-kans.', reward: 250, done: s => s.lifetimeToes >= 1250 },
    { id: 'new-cycle', name: 'New Cycle', detail: 'Prestige once.', reward: 1000, done: s => s.totalPrestiges >= 1 }
  ]);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function object(value, name) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new Error('Invalid ' + name);
    return value;
  }
  function value(o, key, fallback, { min = 0, cap = Number.MAX_SAFE_INTEGER, integer = false, clamp = false } = {}) {
    if (!own(o, key)) return fallback;
    const num = o[key];
    if (typeof num !== 'number' || !Number.isFinite(num) || num < min ||
        (integer && !Number.isInteger(num)) || (!clamp && num > cap)) throw new Error('Invalid ' + key);
    return Math.min(cap, num);
  }
  function farmMap(s, key, fallback, options) {
    const map = own(s, key) ? object(s[key], key) : {};
    return Object.fromEntries(FARM_KEYS.map(k => [k, value(map, k, fallback, options)]));
  }
  function stamp(v) {
    const ms = typeof v === 'string' && v ? Date.parse(v) : v;
    return Number.isSafeInteger(ms) && ms >= 0 && ms <= 8.64e15 ? ms : null;
  }
  function normalizeSave(raw) {
    const s = object(raw, 'save');
    if (!own(s, 'toes') || !own(s, 'farms')) throw new Error('Save must include toes and farms');
    if (own(s, 'saveVersion') && ![1, 2, 3].includes(s.saveVersion)) throw new Error('Unsupported save version');
    const d = { saveVersion: 3, toes: value(s, 'toes', 0),
      farms: farmMap(s, 'farms', 0, {cap: 10000, integer: true}),
      farmLevels: farmMap(s, 'farmLevels', 1, {min: 1, cap: 100, integer: true, clamp: true}),
      farmExp: farmMap(s, 'farmExp', 0, {cap: 1e9, clamp: true}),
      toePerClick: value(s, 'toePerClick', 1), toePerSec: value(s, 'toePerSec', 0),
      mult: value(s, 'mult', 1), lifetimeToes: value(s, 'lifetimeToes', s.toes),
      activeLevelKey: WORLDS.includes(s.activeLevelKey) ? s.activeLevelKey : 'garden',
      milestones: [], achievements: {}, claimedQuests: [], featherUpgrades: {},
      lastAccruedAt: s.lastAccruedAt === null ? null : value(s, 'lastAccruedAt', stamp(s.lastSavedAt), {cap: 8.64e15, integer: true})
    };
    if (typeof s.lastSavedAt === 'string' && stamp(s.lastSavedAt) !== null) d.lastSavedAt = s.lastSavedAt;
    for (const k of ['totalClicks','goldenClicks','goldenFeathers','totalPrestiges','prestigeLevel','ascensionLevel']) {
      const fallback = k === 'prestigeLevel' ? (d.totalPrestiges || 0) : 0;
      d[k] = value(s, k, fallback, {integer:true});
    }
    d.totalFeathers = Math.max(d.goldenFeathers, value(s, 'totalFeathers', d.goldenFeathers, {integer:true}));
    if (own(s, 'milestones')) {
      if (!Array.isArray(s.milestones) || s.milestones.some(x => !Number.isFinite(x) || x < 0)) throw new Error('Invalid milestones');
      d.milestones = [...new Set(s.milestones)].slice(0, 200);
    }
    const achievements = own(s, 'achievements') ? object(s.achievements, 'achievements') : {};
    for (const k of ['first_click','ten_clicks','first_farm','level_5','first_prestige']) {
      if (own(achievements, k) && (achievements[k] === true || stamp(achievements[k]) !== null)) d.achievements[k] = achievements[k];
    }
    if (typeof s.lastAchievement === 'string') d.lastAchievement = s.lastAchievement.slice(0, 80);
    const research = own(s, 'featherUpgrades') ? object(s.featherUpgrades, 'featherUpgrades') : {};
    for (const k of Object.keys(RESEARCH)) d.featherUpgrades[k] = value(research, k, 0, {integer:true,cap:5,clamp:true});
    if (own(s, 'claimedQuests')) {
      if (!Array.isArray(s.claimedQuests)) throw new Error('Invalid claimed quests');
      d.claimedQuests = QUESTS.map(q=>q.id).filter(id => s.claimedQuests.includes(id));
    }
    return d;
  }
  const MAX = Number.MAX_SAFE_INTEGER;
  const bounded = n => Math.min(MAX, Math.max(0, n));
  function earn(s, n) {
    if (!Number.isFinite(n) || n <= 0) return 0;
    const amount = Math.min(n, MAX - s.toes);
    s.toes = bounded(s.toes + amount);
    s.lifetimeToes = bounded(s.lifetimeToes + amount);
    return amount;
  }
  function accrue(s, now, offline) {
    now = stamp(now);
    const last = stamp(s.lastAccruedAt);
    if (now === null || (last !== null && now <= last)) return { seconds:0, amount:0 };
    s.lastAccruedAt = now;
    const seconds = last === null ? 0 : Math.min(offline ? 28800 : 60, (now - last) / 1000);
    const efficiency = offline ? .5 + (s.featherUpgrades?.autoEfficiency || 0) * .05 : 1;
    return {seconds, amount:earn(s, seconds * s.toePerSec * s.mult * efficiency)};
  }
  const accrueOffline = (s, now) => accrue(s, now, true);
  const accrueActive = (s, now) => accrue(s, now, false);
  const prestigeCost = s => 1000000 * Math.pow(2.5, s.prestigeLevel || 0);
  const feathersFor = s => s.toes >= prestigeCost(s) ? Math.floor(Math.sqrt(s.toes / prestigeCost(s))) : 0;
  const prestigeMultiplier = s => 1 + (s.totalFeathers || 0) * .15;
  const productionMultiplier = s => prestigeMultiplier(s) * (1 + (s.ascensionLevel || 0) * .5);
  function reset(s, retain) {
    s.toes = 0;
    s.toePerClick = 1;
    s.toePerSec = 0;
    for (const k of FARM_KEYS) s.farms[k] = Math.floor(s.farms[k] * retain);
    s.milestones = [];
  }
  function doPrestige(s) {
    const gained = feathersFor(s);
    if (!gained || s.totalFeathers + gained > MAX) return 0;
    s.goldenFeathers += gained; s.totalFeathers += gained;
    s.prestigeLevel++; s.totalPrestiges++;
    reset(s, 0); return gained;
  }
  const canAscend = s => s.goldenFeathers >= 10 && s.prestigeLevel >= 1 && s.ascensionLevel < MAX;
  function doAscend(s) {
    if (!canAscend(s)) return false;
    s.goldenFeathers -= 10; s.ascensionLevel++;
    reset(s, .25); return true;
  }
  function researchCost(s, key) {
    if (!own(RESEARCH,key)) return Infinity;
    const level = s.featherUpgrades[key];
    return level < 5 ? level + 1 : Infinity;
  }
  function buyResearch(s, key) {
    const cost = researchCost(s,key);
    if (!Number.isFinite(cost) || s.goldenFeathers < cost) return false;
    s.goldenFeathers -= cost; s.featherUpgrades[key]++;
    return true;
  }
  function claimQuest(s, id) {
    const q = QUESTS.find(x => x.id === id);
    if (!q || s.claimedQuests.includes(id) || !q.done(s)) return false;
    s.claimedQuests.push(id); earn(s,q.reward); return true;
  }
  return { FARM_KEYS, WORLDS, RESEARCH, QUESTS, normalizeSave, stamp, earn, accrueOffline, accrueActive,
    prestigeCost, feathersFor, prestigeMultiplier, productionMultiplier, doPrestige, canAscend, doAscend,
    researchCost, buyResearch, claimQuest };
});
