const {_electron: electron} = require('playwright');
const {mkdtemp, rm, access} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join,resolve} = require('node:path');
const assert = require('node:assert/strict');
(async()=>{
  const exe = resolve(process.argv[2] || 'dist/mac-arm64/Toe-Kan Clicker.app/Contents/MacOS/Toe-Kan Clicker');
  await access(exe);
  const profile=await mkdtemp(join(tmpdir(),'toekan-night-smoke-'));
  const env={...process.env,TOEKAN_SMOKE_PROFILE:profile};
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.TOEKAN_SMOKE_QUIT_MS;
  const errors = [];
  let app;
  async function launch() {
    app = await electron.launch({executablePath:exe,env,timeout:15000});
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile);
    const page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    return page;
  }
  async function quit() {
    const process = app.process();
    await app.close();
    assert.equal(process.exitCode,0,'Packaged app must fully exit before relaunch or profile cleanup');
    app = null;
  }
  async function assertImportedSlot(page) {
    assert.match(await page.locator('#game-level-status').textContent(),/Aurora Peak/);
    const state = await page.evaluate(() => JSON.parse(localStorage.getItem('toekan-save-slot-2')).state);
    assert.equal(state.farms.chicken,7);
    assert.equal(state.farms.cow,3);
    assert.equal(state.goldenFeathers,11);
    assert.equal(state.activeLevelKey,'aurora');
  }
  try {
    const page = await launch();
    await page.locator('#slot-list button[data-action=new][data-slot="1"]').click();
    await page.locator('#gather').click();
    await page.locator('#quest-claim').click();
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('button',{name:'Save now'}).click();
    await page.reload();
    await page.getByRole('button',{name:'Continue Slot 1'}).click();
    assert.equal(await page.locator('#toe-count').textContent(),'13');
    console.log('Launch 1: fresh slot restored 13 toe-kans after gathering, claiming a quest, saving and reloading.');

    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('button',{name:'Save slots'}).click();
    await page.locator('#home-screen').getByRole('button',{name:'Settings',exact:true}).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button',{name:'Import 2',exact:true}).click();
    await (await chooser).setFiles({
      name:'night-garden-v2-fixture.json',
      mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({
        savedAt:new Date().toISOString(),
        state:{
          saveVersion:2,toes:500,farms:{chicken:7,cow:3},lifetimeToes:10000,
          goldenFeathers:11,totalPrestiges:1,activeLevelKey:'aurora',
        },
      })),
    });
    await page.getByRole('dialog').getByText('Imported Slot 2.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Close dialog',exact:true}).click();
    await page.locator('#slot-list button[data-action=load][data-slot="2"]').click();
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('button',{name:'Save now'}).click();
    await page.getByRole('dialog').getByText('Saved.',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await assertImportedSlot(page);
    await quit();

    const relaunched = await launch();
    await relaunched.getByRole('button',{name:'Continue Slot 2'}).click();
    await assertImportedSlot(relaunched);
    await quit();
    assert.deepEqual(errors,[]);
    console.log('Launch 2: the same disposable profile restored the imported v2 slot with 7 Chick Coops, 3 cows, 11 Golden Feathers and Aurora Peak after a full quit.');
  } finally {
    if (app) await quit();
    await rm(profile,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
