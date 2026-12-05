(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./progression.js'));
  else root.ToekanSaveStore = factory(root.ToekanProgression);
})(globalThis, function (P) {
  'use strict';
  const LEGACY_KEY = 'toekan_save';
  const CURRENT_KEY = 'toekan-current-slot';
  const key = slot => {
    if (![1,2,3].includes(slot)) throw new Error('Invalid save slot');
    return 'toekan-save-slot-' + slot;
  };
  const error = e => ({ok:false, empty:false, error:e.message || String(e)});
  function decode(raw) {
    if (typeof raw !== 'string' || raw.length > 1_000_000) throw new Error('Invalid save file size');
    const envelope = JSON.parse(raw);
    const wrapped = envelope && Object.prototype.hasOwnProperty.call(envelope, 'state');
    const state = P.normalizeSave(wrapped ? envelope.state : envelope);
    const savedAt = (wrapped && P.stamp(envelope.savedAt) !== null) ? envelope.savedAt : state.lastSavedAt || null;
    if (state.lastAccruedAt === null) state.lastAccruedAt = P.stamp(savedAt);
    return {ok:true, empty:false, state, savedAt};
  }
  function create(storage) {
    function read(slot) {
      try {
        const raw = storage.getItem(key(slot));
        return raw === null ? {ok:true, empty:true} : decode(raw);
      } catch (e) { return error(e); }
    }
    function write(slot, state, now = Date.now()) {
      try {
        if (P.stamp(now) === null) throw new Error('Invalid save time');
        const clean = P.normalizeSave(state);
        const savedAt = new Date(now).toISOString();
        clean.lastSavedAt = savedAt;
        storage.setItem(key(slot), JSON.stringify({state:clean, savedAt}));
        state.lastSavedAt = savedAt;
        return {ok:true, savedAt};
      } catch (e) { return error(e); }
    }
    function importSave(slot, raw, now = Date.now()) {
      try {
        const k = key(slot), next = decode(raw).state;
        if (P.stamp(now) === null) throw new Error('Invalid import time');
        const previous = storage.getItem(k);
        if (next.lastAccruedAt === null) next.lastAccruedAt = now;
        if (previous !== null) storage.setItem(k + '-backup', previous);
        return write(slot,next,now);
      } catch (e) { return error(e); }
    }
    function migrateLegacy() {
      try {
        if ([1,2,3].some(slot=>storage.getItem(key(slot)) !== null)) return {ok:true,migrated:false};
        const raw = storage.getItem(LEGACY_KEY);
        if (raw === null) return {ok:true,migrated:false};
        decode(raw);
        storage.setItem(key(1),raw);
        return {ok:true,migrated:true};
      } catch(e) { return error(e); }
    }
    function exportSave(slot) {
      const r = read(slot);
      return r.ok && !r.empty ? {ok:true,json:JSON.stringify({state:r.state,savedAt:r.savedAt},null,2)} :
        r.ok ? {ok:false,error:'Save slot is empty'} : r;
    }
    function remove(slot) {
      try {storage.removeItem(key(slot)); return {ok:true};} catch(e) {return error(e);}
    }
    return {read,write,import:importSave,export:exportSave,migrateLegacy,remove};
  }
  return {create,decode,key,CURRENT_KEY,LEGACY_KEY};
});
