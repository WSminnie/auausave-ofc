import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(process.env.TEST_ROOT || '.');
const origin = 'http://127.0.0.1:8897';
// Every asset is local, all external requests are blocked, and saves round-trip
// through a stub that mirrors presenters' existing scalar artist_id column.
const fixture = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*|supabase-[^"]*)"[^>]*><\/script>/g, '')
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
  .replace('</body>', '<script>(' + initialize.toString() + ')();</script></body>');

function initialize() {
  const saved = sessionStorage.getItem('presenter-artists-fixture');
  db = saved ? JSON.parse(saved) : structuredClone(AUAUSAVE_DATA.seed);
  db.siteSettings ||= {};
  db.artists = db.artists.map(artist=>({...artist,id:canonicalArtistId(artist.id)}));
  if (!db.artists.some(artist=>artist.id==='AT04'))
    db.artists.push({id:'AT04',name:'MHIIPREAW',realName:'Fixture Praew',nameEN:'Fixture Praew',role:'Artist',initial:'MP',color:'#abcdef'});
  if (!saved) {
    db.presenters = [
      {id:'legacy-duo',brand:'Legacy Duo',category:'ambassador',artistId:'duo',role:'Presenter',color:'#123456',year:'2026',month:'12',day:'15'},
      {id:'legacy-solo',brand:'Legacy Praew',category:'trusted',artistId:'mp',role:'Presenter',color:'#123456',year:'2026',month:'12',day:'16'},
    ];
    delete db.siteSettings.presenterArtistIds;
  }
  ensureHomePageSettings();
  ensureLocalizationSettings();
  window.fixtureSaves = [];
  window.auausaveDB = {
    session:async()=>({data:{session:{user:{email:'fixture@example.test'}}}}),
    presenterCategoryReady:()=>true,
    save:async snapshot=>{
      const roundTrip = structuredClone(snapshot);
      for (const row of roundTrip.presenters) delete row.artistIds;
      fixtureSaves.push(roundTrip);
      sessionStorage.setItem('presenter-artists-fixture',JSON.stringify(roundTrip));
      return roundTrip;
    },
  };
  adminAuthenticated=true;
  adminDatabaseLoaded=true;
  adminTab='presenters';
  requestAdminAccess=async()=>admin();
  admin();
  document.documentElement.classList.remove('initial-route-loading');
}

const browser = await chromium.launch({
  headless:true,
  ...(process.platform === 'win32' ? {channel:'msedge'} : {}),
});
try {
  for (const width of [390,768,1440]) {
    const context = await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
    const errors = [], databaseRequests = [];
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/*',route=>{
      const url = new URL(route.request().url());
      if (/supabase/i.test(url.hostname)) databaseRequests.push(url.href);
      if (url.origin!==origin) return route.abort();
      if (route.request().isNavigationRequest()) return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
      const file = path.resolve(root,'.'+decodeURIComponent(url.pathname));
      return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()
        ? route.fulfill({path:file}) : route.fulfill({status:404});
    });
    await page.goto(origin+'/admin/?tab=presenters');
    assert.deepEqual(errors,[],`${width}px fixture initialization`);
    const modal = page.locator('#modal');
    const choice = id=>modal.locator(`[name="artistChoice"][value="${id}"]`);
    const duo = choice('AT01'), auau = choice('AT02'), save = choice('AT03'), praew = choice('AT04');
    const open = async id=>page.evaluate(id=>openForm('presenters',id),id);
    const derived = async checked=>{
      for (const input of [auau,save]) {
        assert.equal(await input.isChecked(),checked,`${width}px automatic individual tick`);
        assert.equal(await input.isDisabled(),checked,`${width}px automatic individual lock`);
      }
    };
    const submit = async()=>{
      await modal.locator('[type="submit"]').click();
      await modal.waitFor({state:'hidden'});
      await page.evaluate(()=>databaseSyncQueue);
    };
    await open();
    await duo.check();
    await praew.check();
    assert.ok(await duo.isChecked(),`${width}px selecting Praew must keep AUAUSAVE`);
    assert.ok(await praew.isChecked());
    await derived(true);
    await duo.uncheck();
    await derived(false);
    assert.ok(await praew.isChecked(),`${width}px unchecking pair keeps Praew`);
    await duo.check();
    assert.ok(await praew.isChecked(),`${width}px selecting pair after Praew keeps Praew`);
    await derived(true);
    await praew.uncheck();
    assert.ok(await duo.isChecked(),`${width}px unchecking Praew keeps pair`);
    await praew.check();
    await modal.locator('[name="brand"]').fill('Shared Presenter');
    await modal.locator('[name="role"]').fill('Shared role');
    await modal.locator('[name="adminDate"]').fill('2026-12-30');
    await submit();
    await page.waitForFunction(()=>fixtureSaves.some(snapshot=>snapshot.presenters.some(row=>row.brand==='Shared Presenter')));
    const id = await page.evaluate(()=>db.presenters.find(row=>row.brand==='Shared Presenter').id);
    const state = await page.evaluate(id=>{
      const row = db.presenters.find(row=>row.id===id);
      const groups = BrandPartners.groups([row]);
      const original = db.siteSettings.homePresenterArtistIds;
      db.siteSettings.homePresenterArtistIds=['AT04'];
      const matchesPraew = homePresenterMatchesScope(row);
      db.siteSettings.homePresenterArtistIds=original;
      return {
        ids:presenterArtistIds(row),
        stored:db.siteSettings.presenterArtistIds[id],
        count:db.presenters.filter(row=>row.brand==='Shared Presenter').length,
        groups:groups.map(group=>group.name),
        groupCounts:groups.map(group=>group.items.filter(item=>item.id===id).length),
        adminCells:rowCells('presenters',row),
        matchesPraew,
      };
    },id);
    assert.ok(state.ids.includes('AT01')&&state.ids.includes('AT04'),`${width}px selected artists persisted`);
    assert.ok(state.stored.includes('AT01')&&state.stored.includes('AT04'),`${width}px server-compatible settings retain both artists`);
    assert.equal(state.count,1,`${width}px shared presenter remains a single record`);
    assert.ok(state.groups.includes('#AUAUSAVE')&&state.groups.includes('MHIIPREAW'),`${width}px public grouping includes pair and Praew`);
    assert.ok(state.groupCounts.every(count=>count===1),`${width}px no duplicate cards within an artist group`);
    assert.match(state.adminCells,/#?AUAUSAVE/);
    assert.match(state.adminCells,/MHIIPREAW/);
    assert.equal(state.matchesPraew,true,`${width}px homepage scope recognizes Praew`);
    await page.reload();
    await open(id);
    assert.ok(await duo.isChecked(),`${width}px reload restores pair`);
    assert.ok(await praew.isChecked(),`${width}px reload restores Praew`);
    await derived(true);
    await praew.uncheck();
    await submit();
    await page.reload();
    await open(id);
    assert.ok(await duo.isChecked());
    assert.equal(await praew.isChecked(),false,`${width}px removing Praew persists after reload`);
    await derived(true);
    assert.equal(await page.evaluate(()=>db.presenters.filter(row=>row.brand==='Shared Presenter').length),1);
    await page.evaluate(()=>closeModal());
    await open('legacy-duo');
    assert.ok(await duo.isChecked(),`${width}px legacy duo alias opens correctly`);
    await derived(true);
    await page.evaluate(()=>closeModal());
    await open('legacy-solo');
    assert.ok(await praew.isChecked(),`${width}px legacy Praew alias opens correctly`);
    assert.equal(await duo.isChecked(),false);
    await derived(false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width}px no horizontal overflow`);
    assert.deepEqual(errors,[],`${width}px browser errors`);
    assert.deepEqual(databaseRequests,[],`${width}px test made no production database requests`);
    console.log(JSON.stringify({width,selection:'passed',saveReload:'passed',legacy:'passed',publicGroups:'passed',adminLabels:'passed',homeScope:'passed'}));
    await context.close();
  }
} finally {
  await browser.close();
}
