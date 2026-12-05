const test = require('node:test');
const assert = require('node:assert/strict');
let P; try { P = require('../src/progression.js'); } catch {}
test('v2 saves migrate without losing owned farms or feathers', () => {
  assert.ok(P, 'progression module exists');
  const s = P.normalizeSave({toes:150, farms:{chicken:3}, goldenFeathers:4, totalClicks:8});
  assert.equal(s.toes,150); assert.equal(s.farms.chicken,3); assert.equal(s.totalFeathers,4);
  assert.equal(s.farms.cow,0); assert.equal(s.saveVersion,3);
});
test('malformed saves cannot introduce infinite, negative or executable values', () => {
  assert.ok(P); assert.throws(()=>P.normalizeSave({toes:-1,farms:{}}));
  assert.throws(()=>P.normalizeSave({toes:Infinity,farms:{}}));
  assert.throws(()=>P.normalizeSave({toes:1,farms:[]}));
  assert.throws(()=>P.normalizeSave({toes:1,farms:{chicken:'<img>'}}));
  const s=P.normalizeSave({toes:0,farms:{chicken:2}, farmLevels:{chicken:1e9}});
  assert.equal(s.farmLevels.chicken,100);
});
test('offline income is capped, counted once and does not reward a future clock',()=>{
  assert.ok(P); const s=P.normalizeSave({toes:0,farms:{},toePerSec:10,mult:2,lastAccruedAt:1000});
  const now=1000+12*3600e3; const r=P.accrueOffline(s,now);
  assert.equal(r.seconds,8*3600); assert.equal(r.amount,288000); assert.equal(s.lifetimeToes,288000);
  assert.equal(P.accrueOffline(s,now).amount,0);
  s.lastAccruedAt=now+10000; assert.equal(P.accrueOffline(s,now).amount,0);
});
test('prestige cannot award feathers before the requirement',()=>{
  assert.ok(P); const s=P.normalizeSave({toes:999999,farms:{}});
  assert.equal(P.feathersFor(s),0); s.toes=1000000; assert.equal(P.feathersFor(s),1);
  s.prestigeLevel=1; assert.equal(P.prestigeCost(s),2500000);
});
test('research spending preserves earned feather bonus and enforces cap',()=>{
  assert.ok(P); const s=P.normalizeSave({toes:0,farms:{},goldenFeathers:20});
  const before=P.prestigeMultiplier(s); assert.equal(P.buyResearch(s,'clickBoost'),true);
  assert.equal(s.goldenFeathers,19); assert.equal(P.prestigeMultiplier(s),before);
  s.featherUpgrades.clickBoost=5; assert.equal(P.buyResearch(s,'clickBoost'),false);
  assert.equal(P.buyResearch(s,'made-up'),false);
});
test('quests require the objective and pay exactly once',()=>{
  assert.ok(P); const s=P.normalizeSave({toes:0,farms:{}});
  assert.equal(P.claimQuest(s,'first-spark'),false); s.totalClicks=1;
  assert.equal(P.claimQuest(s,'first-spark'),true); const balance=s.toes;
  assert.equal(P.claimQuest(s,'first-spark'),false); assert.equal(s.toes,balance);
});
