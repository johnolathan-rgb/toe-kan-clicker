const test=require('node:test'); const assert=require('node:assert/strict');
let S; try {S=require('../src/save-store.js');} catch {}
function memory(){const m=new Map(); return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
test('existing v2 slot envelope round-trips using the original key',()=>{
 assert.ok(S,'save store exists'); const db=memory(),store=S.create(db);
 db.setItem('toekan-save-slot-1',JSON.stringify({state:{toes:22,farms:{chicken:1}},savedAt:'2026-01-01T00:00:00Z'}));
 const r=store.read(1);assert.equal(r.ok,true);assert.equal(r.state.toes,22);
 assert.equal(store.write(1,r.state,1000).ok,true);assert.equal(store.read(1).state.farms.chicken,1);
});
test('invalid import cannot replace current save',()=>{
 assert.ok(S);const db=memory(),store=S.create(db);store.write(1,{toes:5,farms:{}},1000);
 assert.equal(store.import(1,'{"toes":-10,"farms":{}}',2000).ok,false);
 assert.equal(store.read(1).state.toes,5);
});
test('valid import preserves occupied slot as a backup',()=>{
 assert.ok(S);const db=memory(),store=S.create(db);store.write(1,{toes:5,farms:{}},1000);
 assert.equal(store.import(1,JSON.stringify({state:{toes:12,farms:{}}}),2000).ok,true);
 assert.equal(JSON.parse(db.getItem('toekan-save-slot-1-backup')).state.toes,5);
 assert.equal(store.read(1).state.toes,12);
});
test('write failure returns failure without moving the saved timestamp',()=>{
 assert.ok(S);const state={toes:3,farms:{},lastSavedAt:'old'};
 const store=S.create({getItem:()=>null,setItem:()=>{throw Error('Quota exceeded')},removeItem:()=>{}});
 assert.equal(store.write(1,state,3000).ok,false); assert.equal(state.lastSavedAt,'old');
});
test('corrupt slot is distinguishable from an empty slot',()=>{
 assert.ok(S);const db=memory(),store=S.create(db);assert.equal(store.read(1).empty,true);
 db.setItem('toekan-save-slot-1','not json'); assert.equal(store.read(1).ok,false);assert.equal(store.read(1).empty,false);
});
