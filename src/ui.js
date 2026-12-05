(() => {
  'use strict';
  const by = id => document.getElementById(id);
  const dialog = by('ng-dialog');
  const contents = by('dialog-body');
  const names = { journal:'Journey journal', worlds:'Six worlds', research:'Feather research', settings:'Settings and saves' };
  const tiers = {2:'Own 5 tier-1 farms',3:'Own 10 tier-2 farms',4:'Own 15 tier-3 farms'};
  const atlas = 'chicken crop cow pig sheep dog barn garden orchard pond mill temple ranch horse arena kingdom'.split(' ');
  const rows = new Map();
  let quantity = '1', panel = null, audio = null;
  function pref(key, fallback) {
    try { return localStorage.getItem('toekan-night-' + key) ?? fallback; } catch { return fallback; }
  }
  let sound = pref('sound', 'off') === 'on';
  let motion = pref('motion','system');
  function setPref(key, val) {
    try { localStorage.setItem('toekan-night-' + key,val); }
    catch { notice('Could not save that preference.',true); }
  }
  function notice(text, failed = false) {
    const target = by('dialog-note');
    if (target) { target.textContent = text; target.dataset.failed = String(failed); }
    showToast(text);
  }
  function reducedMotion() { return motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function applyMotion() { document.documentElement.dataset.motion = reducedMotion() ? 'reduced' : 'system'; }
  function playSpark() {
    if (!sound) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
      const t = audio.currentTime, oscillator = audio.createOscillator(), volume = audio.createGain();
      oscillator.frequency.setValueAtTime(520,t);
      oscillator.frequency.exponentialRampToValueAtTime(860,t+.08);
      volume.gain.setValueAtTime(.055,t);
      volume.gain.exponentialRampToValueAtTime(.001,t+.13);
      oscillator.connect(volume).connect(audio.destination);
      oscillator.start(t); oscillator.stop(t+.14);
    } catch { /* silence is a supported state */ }
  }
  function refresh() {
    if (!rows.size) return;
    for (const {farm,button,meta} of rows.values()) {
      const n = save.farms[farm.key] || 0, tier = getTier(farm.key);
      const unlocked = isTierUnlocked(tier);
      const count = unlocked && gameStarted ? getMaxAffordableFarmPurchases(farm, quantity === 'max' ? Infinity : Number(quantity)) : 0;
      const label = unlocked ? 'Owned ' + n + ' · Lv. ' + getFarmLevel(farm.key) + ' · Next ' + (Number.isFinite(farmCost(farm)) ? fmt(farmCost(farm)) : '—') : tiers[tier];
      if (meta.textContent !== label) meta.textContent = label;
      button.disabled = !count;
      const caption = unlocked ? (count > 1 ? 'Buy ' + count : 'Buy') : 'Locked';
      if (button.textContent !== caption) button.textContent = caption;
    }
    const quest = P.QUESTS.find(q => !save.claimedQuests.includes(q.id));
    const done = !!quest?.done(save);
    by('quest-name').textContent = quest?.name || 'Journey complete';
    by('quest-detail').textContent = quest?.detail || 'Keep growing the garden and exploring worlds.';
    by('quest-claim').hidden = !quest;
    by('quest-claim').disabled = !done || !gameStarted;
    by('quest-progress').textContent = quest ? (done ? 'Ready to claim · ' : 'Reward · ') + fmt(quest.reward) + ' toe-kans' : '';
  }
  function setupShop() {
    for (const key of atlas) {
      const farm = FARMS.find(x => x.key === key);
      const row = document.createElement('div'); row.className='ng-item';
      const icon = document.createElement('span'); icon.className='ng-farm-icon'; icon.setAttribute('aria-hidden','true');
      const index=atlas.indexOf(key);
      icon.style.backgroundPosition = (index % 4 * 100 / 3) + '% ' + (Math.floor(index / 4) * 100 / 3) + '%';
      const text = document.createElement('div'), name = document.createElement('strong'), meta = document.createElement('small');
      name.textContent=farm.name; text.append(name,meta);
      const button = document.createElement('button'); button.type='button'; button.className='ng-gold';
      button.setAttribute('aria-label','Buy ' + farm.name);
      button.dataset.buy=key;
      button.onclick=()=> {
        buyFarm(FARMS.indexOf(farm),{max:quantity==='max',count:Number(quantity)});
        refresh();
      };
      row.append(icon,text,button); by('shop-items').append(row);
      rows.set(key,{farm,button,meta});
    }
  }
  function gather(e) {
    const rect=by('gather').getBoundingClientRect();
    handleCanvasPointer({
      isPrimary:e.type === 'pointerdown' ? e.isPrimary : true, pointerType:e.pointerType || 'keyboard', button:e.button ?? 0, preventDefault(){},
      clientX:e.detail && e.clientX != null ? e.clientX : rect.left+rect.width/2,
      clientY:e.detail && e.clientY != null ? e.clientY : rect.top+rect.height/2
    });
  }
  function claim(id) {
    if (!gameStarted || !P.claimQuest(save,id)) return;
    tickIncome(); checkAchievements(); updateHUD(); saveGame();
    notice('Quest reward claimed.');
    if (dialog.open) renderDialog();
  }
  function makeRow(title, detail, control) {
    const row=document.createElement('div'); row.className='ng-dialog-row';
    const info=document.createElement('div'), name=document.createElement('strong'), text=document.createElement('p');
    name.textContent=title; text.textContent=detail; info.append(name,text); row.append(info);
    if (control) row.append(control);
    contents.append(row);
  }
  function button(label, click, disabled = false) {
    const b=document.createElement('button'); b.type='button'; b.textContent=label; b.disabled=disabled;
    b.onclick=click; return b;
  }
  function checkbox(label, checked, change) {
    const l=document.createElement('label'), i=document.createElement('input');
    i.type='checkbox'; i.checked=checked; i.onchange=()=>change(i.checked);
    l.append(i, ' ' + label); return l;
  }
  function download(slot) {
    if (currentSlot===slot && gameStarted && !saveGame()) { notice('Save first before exporting.',true); return; }
    const result=Store.export(slot);
    if (!result.ok) { notice(result.error,true); return; }
    const url=URL.createObjectURL(new Blob([result.json],{type:'application/json'}));
    const anchor=document.createElement('a'); anchor.href=url; anchor.download='toe-kan-slot-'+slot+'.json';
    anchor.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    notice('Exported Slot ' + slot + '.');
  }
  function importFor(slot) {
    const picker=document.createElement('input'); picker.type='file'; picker.accept='.json,application/json';
    picker.onchange=async()=>{
      const f=picker.files[0]; if(!f) return;
      try {
        if (f.size > 1_000_000) throw new Error('Save file is too large.');
        const text=await f.text();
        window.ToekanSaveStore.decode(text);
        const before=Store.read(slot);
        if (!before.empty && !confirm('Replace Slot '+slot+'? Its previous contents will be kept as a backup.')) return;
        if (currentSlot===slot && gameStarted && !saveGame()) throw new Error('Could not save the current run before replacing it.');
        const result=Store.import(slot,text);
        if(!result.ok) throw new Error(result.error);
        if (currentSlot===slot && gameStarted) loadSlot(slot,true);
        refreshStartScreen();
        if (dialog.open) renderDialog();
        notice('Imported Slot '+slot+'.');
      } catch(error) { notice('Import failed: '+error.message,true); }
    };
    picker.click();
  }
  function renderDialog() {
    contents.replaceChildren(); by('dialog-title').textContent=names[panel];
    if (panel==='journal') {
      for (const q of P.QUESTS) {
        const claimed=save.claimedQuests.includes(q.id);
        makeRow(q.name,q.detail+' Reward: '+fmt(q.reward)+' toe-kans.',
          button(claimed?'Claimed':'Claim',()=>claim(q.id),claimed || !q.done(save) || !gameStarted));
      }
      for (const a of ACHIEVEMENTS) makeRow(a.name,a.desc+(save.achievements[a.key]?' · Earned':' · Not earned'));
    }
    if (panel==='worlds') {
      for (const w of GAME_LEVELS) {
        const active=activeLevelKey===w.key;
        makeRow(w.name,w.desc+' · Level '+w.minLevel,
          button(active?'Selected':'Travel',()=>{ selectGameLevel(w.key); dialog.close(); },active || !isGameLevelUnlocked(w)));
      }
    }
    if (panel==='research') {
      const reward=calculateFeathers();
      makeRow('Prestige','Cost: '+fmt(prestigeRequirement())+' toe-kans. Reward now: '+reward+
        ' feathers. Resets toe-kans and owned farms; keeps lifetime progress and farm levels.',button('Prestige',()=>{
        const amount=calculateFeathers();
        if (amount && confirm('Prestige for '+amount+' Golden Feather'+(amount===1?'':'s')+'? Toe-kans and farm ownership reset.')) {
          prestigeReset(); renderDialog();
        }
      },!reward));
      makeRow('Ascend','Costs 10 available feathers after the first prestige. Resets toe-kans, keeps 25% of each farm (rounded down), and adds +50% permanent production.',
        button('Ascend',()=>{if(canAscend() && confirm('Ascend for 10 Golden Feathers? You keep 25% of each farm.')) { ascend(); renderDialog(); }},!canAscend()));
      makeRow('Golden feathers',save.goldenFeathers+' available · '+save.totalFeathers+' earned lifetime · '+save.ascensionLevel+' ascensions');
      for (const [key, track] of Object.entries(P.RESEARCH)) {
        const cost=P.researchCost(save,key);
        makeRow(track.name,track.detail+' · '+save.featherUpgrades[key]+'/5',
          button(Number.isFinite(cost)?'Buy · '+cost:'Max rank',()=>{
            tickIncome();
            if(P.buyResearch(save,key)) { recalc(); updateHUD(); saveGame(); renderDialog(); }
          },!Number.isFinite(cost)||save.goldenFeathers<cost));
      }
    }
    if (panel==='settings') {
      makeRow('Sound','A short synthesized tone when gathering. Off by default.',checkbox('Sound on',sound,v=>{sound=v;setPref('sound',v?'on':'off');if(v)playSpark();}));
      makeRow('Motion','Follow your system or keep effects reduced in this game.',checkbox('Reduce motion',motion==='reduced',v=>{motion=v?'reduced':'system';setPref('motion',motion);applyMotion();}));
      makeRow('Slots','Save now, return to the start screen, or quit.',button('Save slots',()=>{ dialog.close(); showHomeScreen(); }));
      if(gameStarted) makeRow('Current game','Save progress to this device.',button('Save now',()=>{
        const saved=saveNow(false);
        const status=document.querySelector('.ng-header [data-save-status]');
        notice(saved ? 'Saved.' : status.textContent,!saved);
      }));
      for(let slot=1;slot<=3;slot++){
        const r=Store.read(slot), controls=document.createElement('div');
        controls.append(button('Export '+slot,()=>download(slot),!r.ok||r.empty),' ',button('Import '+slot,()=>importFor(slot)));
        makeRow('Slot '+slot,r.empty?'Empty':r.ok?'Saved on this device':'Unreadable save',controls);
      }
      makeRow('Quit','Makes a final save first.',button('Quit',()=>{dialog.close();quitGame();}));
    }
    const status=document.createElement('p'); status.id='dialog-note'; status.className='ng-note'; status.setAttribute('role','status'); contents.append(status);
  }
  window.NightGarden = {refresh,playSpark,reducedMotion};
  applyMotion();
  const motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
  motionQuery.addEventListener('change',applyMotion);
  setupShop();
  refresh();
  by('gather').addEventListener('click',gather);
  document.querySelector('.ng-scene').addEventListener('pointerdown',e=>{if(!e.target.closest('button')) gather(e);});
  by('quest-claim').onclick=()=>claim(P.QUESTS.find(q=>!save.claimedQuests.includes(q.id))?.id);
  for (const b of document.querySelectorAll('[data-panel]')) b.onclick=()=>{panel=b.dataset.panel;renderDialog();dialog.showModal();};
  for (const b of document.querySelectorAll('[data-qty]')) b.onclick=()=>{
    quantity=b.dataset.qty;
    for (const control of document.querySelectorAll('[data-qty]')) control.setAttribute('aria-pressed', String(control===b));
    refresh();
  };
})();
