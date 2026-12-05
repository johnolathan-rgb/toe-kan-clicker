const {test,expect} = require('@playwright/test');
async function open(page, seed) {
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if (u.hostname !== '127.0.0.1') {external.push(u.href);return route.abort();}
    return route.continue();
  });
  if(seed) await page.addInitScript(({s})=>{
    if (!localStorage.getItem('toekan-save-slot-1')) {
      localStorage.setItem('toekan-save-slot-1',JSON.stringify(s));
      localStorage.setItem('toekan-current-slot','1');
    }
  },{s:seed});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Toe-Kan Clicker'})).toBeVisible();
  return () => {expect(errors).toEqual([]);expect(external).toEqual([]);};
}
const row=page=>page.locator('#slot-list [data-slot="1"]').first();
const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('toekan-save-slot-1')).state);
const seed=(overrides={})=>({savedAt:new Date().toISOString(),state:{saveVersion:2,toes:100,farms:{chicken:1},...overrides}});
test('plays fresh, claims quests, buys a coop, produces income and resumes',async({page})=>{
  const clean=await open(page);
  await row(page).getByRole('button',{name:'New',exact:true}).click();
  const gather=page.getByRole('button',{name:/Gather toe-kans/});
  await expect(gather).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#toe-count')).toHaveText('1');
  await page.locator('#quest-claim').click();
  await expect(page.locator('#toe-count')).toHaveText('13');
  await expect(page.locator('#quest-name')).toHaveText('A Place to Roost');
  for(let i=0;i<13;i++) await gather.click();
  await page.getByRole('button',{name:'Buy Chick Coop'}).click();
  await expect(page.locator('#per-sec')).toHaveText('2 /sec');
  await expect(page.locator('#farm-landscape .farm-animal-layer')).toBeVisible();
  await page.locator('#quest-claim').click();
  const count=Number(await page.locator('#toe-count').textContent());
  await expect.poll(async()=>Number(await page.locator('#toe-count').textContent())).toBeGreaterThan(count);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Save now'}).click();
  await expect(page.locator('.ng-header [data-save-status]')).toHaveText('Saved');
  const saved=await state(page);
  expect(saved.farms.chicken).toBe(1);
  expect(saved.claimedQuests).toEqual(['first-spark','coop']);
  expect(saved.totalClicks).toBe(14);
  await page.reload();
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  await expect(page.locator('#per-sec')).toHaveText('2 /sec');
  expect((await state(page)).totalClicks).toBe(14);
  clean();
});
test('v2 save unlocks worlds and offline grant is not repeated on re-opening',async({page})=>{
  const clean=await open(page,seed({lifetimeToes:10000,lastAccruedAt:Date.now()-3600000}));
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  const first=await state(page);
  expect(first.saveVersion).toBe(3);
  expect(first.toes).toBeGreaterThan(3600);
  expect(first.toes).toBeLessThan(3800);
  await page.getByRole('button',{name:'Worlds',exact:true}).click();
  await expect(page.locator('#dialog-body .ng-dialog-row')).toHaveCount(6);
  const locked = page.locator('.ng-dialog-row').filter({hasText:'Crown Canopy'}).getByRole('button',{name:'Travel'});
  await expect(locked).toBeDisabled();
  await page.evaluate(() => selectGameLevel('canopy'));
  await expect(page.locator('#game-level-status')).toContainText('Starter Garden');
  await page.locator('.ng-dialog-row').filter({hasText:'Aurora Peak'}).getByRole('button',{name:'Travel'}).click();
  await expect(page.locator('#game-level-status')).toContainText('Aurora Peak');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Save slots'}).click();
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  const reopened=await state(page);
  expect(reopened.toes-first.toes).toBeLessThan(25);
  expect(reopened.activeLevelKey).toBe('aurora');
  clean();
});
test('prestige confirms the reset, pays once, and unlocks research',async({page})=>{
  const now = Date.parse('2026-12-05T12:00:00Z');
  await page.clock.setFixedTime(now);
  const clean=await open(page,seed({toes:1000000,lifetimeToes:1000000,lastAccruedAt:now}));
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  await page.getByRole('button',{name:'Research',exact:true}).click();
  const dialog = page.getByRole('dialog');
  page.once('dialog',p=>p.dismiss());
  await dialog.getByRole('button',{name:'Prestige',exact:true}).click();
  expect(await page.evaluate(() => ({
    toes: save.toes, chicken: save.farms.chicken, feathers: save.goldenFeathers, prestiges: save.totalPrestiges,
  }))).toEqual({toes:1000000,chicken:1,feathers:0,prestiges:0});
  page.once('dialog',p=>p.accept());
  await dialog.getByRole('button',{name:'Prestige',exact:true}).click();
  await expect(dialog.getByRole('button',{name:'Prestige',exact:true})).toBeDisabled();
  expect(await state(page)).toMatchObject({toes:0,goldenFeathers:1,totalFeathers:1,totalPrestiges:1,farms:{chicken:0}});
  await dialog.locator('.ng-dialog-row').filter({hasText:'Bright Beak'}).getByRole('button',{name:'Buy · 1',exact:true}).click();
  expect((await state(page)).totalFeathers).toBe(1);
  expect((await state(page)).goldenFeathers).toBe(0);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  clean();
});
test('hiding and resuming grants half-rate income once, including after reload',async({page})=>{
  const now = Date.parse('2026-12-05T12:00:00Z');
  await page.clock.install({time:now-1000});
  await page.clock.pauseAt(now);
  const clean = await open(page,seed({lastAccruedAt:now}));
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  await expect(page.locator('#per-sec')).toHaveText('2 /sec');

  // Deliver the browser lifecycle event explicitly since headless tabs may stay visible.
  const setHidden = hidden => page.evaluate(value => {
    Object.defineProperty(document,'hidden',{value,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await setHidden(true);
  await page.clock.fastForward(30000);
  expect(await page.evaluate(() => save.toes)).toBe(100);

  await setHidden(false);
  await expect(page.locator('#toe-count')).toHaveText('130');
  expect(await state(page)).toMatchObject({toes:130,lastAccruedAt:now+30000});
  await page.reload();
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  await expect(page.locator('#toe-count')).toHaveText('130');
  expect(await state(page)).toMatchObject({toes:130,lastAccruedAt:now+30000});
  clean();
});
test('ascension spends exactly ten feathers, rounds down retained farms and boosts production',async({page})=>{
  const now = Date.parse('2026-12-05T12:00:00Z');
  await page.clock.setFixedTime(now);
  const clean = await open(page,seed({
    lastAccruedAt:now,toes:2500,farms:{chicken:9,cow:7,crop:3},
    goldenFeathers:10,totalFeathers:10,totalPrestiges:1,
  }));
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  const before = await state(page);
  await page.getByRole('button',{name:'Research',exact:true}).click();
  const ascend = page.getByRole('dialog').getByRole('button',{name:'Ascend',exact:true});
  page.once('dialog',dialog=>dialog.accept());
  await ascend.click();
  await expect(ascend).toBeDisabled();

  const after = await state(page);
  expect(after).toMatchObject({toes:0,goldenFeathers:0,totalFeathers:10,totalPrestiges:1,ascensionLevel:1});
  expect(Object.entries(after.farms).filter(([,count])=>count>0)).toEqual([['chicken',2],['cow',1]]);
  expect(after.mult).toBeCloseTo(before.mult*1.5);
  await page.reload();
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  expect(await state(page)).toMatchObject({
    goldenFeathers:0,ascensionLevel:1,farms:after.farms,mult:after.mult,
  });
  clean();
});
test('mobile uses natural Tab, exposes farm controls, and has no horizontal overflow',async({page}, info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const clean=await open(page,seed());
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  const gather=page.getByRole('button',{name:/Gather toe-kans/});
  await expect(gather).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(gather).not.toBeFocused();
  await page.keyboard.press('f');
  await expect(page.locator('#farm-shop [data-qty="1"]')).toBeFocused();
  await page.locator('[data-qty="10"]').click();
  await page.getByRole('button',{name:'Buy Chick Coop'}).click();
  await expect.poll(async()=>(await state(page)).farms.chicken).toBeGreaterThan(1);
  const geometry=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,
    farm:document.querySelector('#farm-shop').getBoundingClientRect().top,
    scene:document.querySelector('.ng-glade').getBoundingClientRect().bottom}));
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.width);
  expect(geometry.farm).toBeGreaterThanOrEqual(geometry.scene);
  if(process.env.TOEKAN_SCREENSHOTS) await page.screenshot({path:info.outputPath('mobile.png'),fullPage:true});
  clean();
});
test('valid import backs up a slot and invalid import leaves it alone; export downloads JSON',async({page})=>{
  const clean=await open(page,seed({toes:450,farms:{chicken:0}}));
  await page.locator('#home-screen').getByRole('button',{name:'Settings'}).click();
  const dialog=page.getByRole('dialog');
  async function upload(source) {
    const chooser=page.waitForEvent('filechooser');
    await dialog.getByRole('button',{name:'Import 1',exact:true}).click();
    await (await chooser).setFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(source)});
  }
  await upload('{"toes":-45,"farms":{}}');
  await expect(dialog.getByRole('status')).toContainText('Import failed');
  expect((await state(page)).toes).toBe(450);
  page.once('dialog',d=>d.accept());
  await upload('{"toes":100,"farms":{"cow":1}}');
  await expect(dialog.getByRole('status')).toHaveText('Imported Slot 1.');
  expect((await state(page)).farms.cow).toBe(1);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('toekan-save-slot-1-backup')).state.toes)).toBe(450);
  const pending=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Export 1',exact:true}).click();
  const download=await pending;
  expect(download.suggestedFilename()).toBe('toe-kan-slot-1.json');
  const file=await download.path();
  const exported=JSON.parse(require('node:fs').readFileSync(file,'utf8'));
  expect(exported.state.farms.cow).toBe(1);
  clean();
});
test('desktop Night Garden hero, farm art and status are visible',async({page},info)=>{
  const clean=await open(page,seed({toes:2500,farms:{chicken:1,cow:2,crop:3},lifetimeToes:5000}));
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  await expect(page.locator('.ng-scene')).toHaveCSS('background-image',/night-garden\.png/);
  await expect(page.locator('.ng-farm-icon').first()).toHaveCSS('background-image',/farm-atlas\.png/);
  await expect(page.getByRole('button',{name:'Buy Chick Coop'})).toBeVisible();
  if(process.env.TOEKAN_SCREENSHOTS) await page.screenshot({path:info.outputPath('desktop.png'),fullPage:true});
  clean();
});
test('original combo and fireworks fire while farm XP immediately raises production',async({page})=>{
  const clean=await open(page,seed({toes:50,farms:{chicken:1},farmExp:{chicken:99}}));
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  const before=await page.evaluate(()=>({rate:save.toePerSec,count:fireworks.length}));
  await page.getByRole('button',{name:/Gather toe-kans/}).click();
  const after=await page.evaluate(()=>({rate:save.toePerSec,boost:save.farmLevels.chicken,count:fireworks.length}));
  expect(after.boost).toBe(2);
  expect(after.rate).toBeGreaterThan(before.rate);
  expect(after.count).toBeGreaterThan(0);
  await expect(page.locator('#last-click-gain')).toContainText('+');
  await expect(page.locator('#combo-text')).toContainText('Combo: x1');
  clean();
});
test('a storage failure is shown instead of a false saved confirmation',async({page})=>{
  const clean=await open(page,seed());
  await page.getByRole('button',{name:'Continue Slot 1'}).click();
  const timestamp=(await state(page)).lastSavedAt;
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k==='toekan-save-slot-1') throw Error('Test quota');return set.call(this,k,v);};
  });
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Save now'}).click();
  await expect(page.locator('.ng-header [data-save-status]')).toHaveText('Save failed: Test quota');
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Save failed: Test quota');
  expect((await state(page)).lastSavedAt).toBe(timestamp);
  clean();
});
