const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/progression.js');
const S = require('../src/save-store.js');
function memory() {
  const items = new Map();
  return {getItem:k=>items.get(k) ?? null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
}
test('future clock is never rewritten to make an earlier interval payable',()=>{
  const state=P.normalizeSave({toes:0,farms:{},toePerSec:10,lastAccruedAt:15000});
  assert.equal(P.accrueOffline(state,1000).amount,0);
  assert.equal(state.lastAccruedAt,15000);
  assert.equal(P.accrueOffline(state,16000).amount,5);
});
test('legacy migration copies only valid data into an empty set of slots',()=>{
  const db=memory(), store=S.create(db);
  const old=JSON.stringify({toes:10,farms:{cow:1}});
  db.setItem(S.LEGACY_KEY,old);
  assert.equal(store.migrateLegacy().migrated,true);
  assert.equal(store.read(1).state.farms.cow,1);
  assert.equal(db.getItem(S.LEGACY_KEY),old);
  assert.equal(store.migrateLegacy().migrated,false);
  assert.equal(store.write(4,{toes:123,farms:{}},1000).ok,false);
  assert.equal(store.read(1).state.toes,10);
});
test('failure to store an import backup leaves the occupied slot intact',()=>{
  const db=memory(), store=S.create(db);
  assert.equal(store.write(1,{toes:4,farms:{}},1000).ok,true);
  const set=db.setItem; db.setItem=(k,v)=>{if(k.endsWith('-backup')) throw Error('quota');set(k,v);};
  assert.equal(store.import(1,'{"toes":80,"farms":{}}',2000).ok,false);
  assert.equal(store.read(1).state.toes,4);
});
test('only a qualifying prestige or ascension can reset a run',()=>{
  const state=P.normalizeSave({toes:999999,farms:{chicken:4},goldenFeathers:10});
  assert.equal(P.doPrestige(state),0);
  assert.equal(P.doAscend(state),false);
  assert.equal(state.farms.chicken,4);
  state.toes=1e6;
  assert.equal(P.doPrestige(state),1);
  assert.equal(state.totalFeathers,11);
  state.farms.chicken=8;
  const before=P.productionMultiplier(state);
  assert.equal(P.doAscend(state),true);
  assert.equal(state.farms.chicken,2);
  assert.equal(state.goldenFeathers,1);
  assert.equal(P.productionMultiplier(state),before*1.5);
});
