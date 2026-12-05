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
  let app;
  try {
    app = await electron.launch({executablePath:exe,env,timeout:15000});
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile);
    const page=await app.firstWindow();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.locator('#slot-list button[data-action=new][data-slot="1"]').click();
    await page.locator('#gather').click();
    await page.locator('#quest-claim').click();
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('button',{name:'Save now'}).click();
    await page.reload();
    await page.getByRole('button',{name:'Continue Slot 1'}).click();
    assert.equal(await page.locator('#toe-count').textContent(),'13');
    assert.deepEqual(errors,[]);
    console.log('Packaged macOS app: opened, gathered, claimed a quest, saved and reloaded an isolated slot.');
  } finally {
    if (app) await app.close();
    await rm(profile,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
