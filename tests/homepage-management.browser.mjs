// Run after prepare-homepage-management-browser.cjs. The fixture serves its own local assets.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8876';
const browser = await chromium.launch({ headless: true, channel: process.platform === 'win32' ? 'msedge' : undefined });
const output = process.env.TEST_OUTPUT || 'outputs/homepage-management'; fs.mkdirSync(output, { recursive: true });
const fixture = fs.readFileSync('tmp/homepage-management.html', 'utf8');
const initialOrder = ['AT03', 'AT01', 'AT02', 'AT04'];
const report = [], errors = [];
try {
  for (const width of process.env.TEST_WIDTHS ? process.env.TEST_WIDTHS.split(',').map(Number) : [390, 834, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, hasTouch: width < 768, serviceWorkers: 'block' });
    page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (request.isNavigationRequest()) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture });
      const filename = path.resolve('.' + decodeURIComponent(url.pathname));
      if (filename.startsWith(process.cwd() + path.sep) && fs.existsSync(filename) && fs.statSync(filename).isFile()) {
        return route.fulfill({ path: filename });
      }
      return route.fulfill({ status: 404, body: 'Fixture asset not found' });
    });
    const upcoming = page.locator('main .unified-home-schedule');
    const cards = page.locator('main .homepage-artist-grid .artist-meta h3');
    const openHome = async () => {
      await page.goto(origin + '/');
      await upcoming.locator('.unified-schedule-row').first().waitFor();
    };
    const eventSnapshot = () => upcoming.locator('.unified-schedule-row').evaluateAll(rows => rows.map(row => ({
      id: row.dataset.eventId,
      date: row.querySelector('time').dateTime,
      display: row.innerText,
    })));
    await openHome();
    assert.deepEqual(await cards.allTextContents(), ['SAVE', 'AUAUSAVE', 'AUAU', 'MHIIPREAW']);
    const initialEvents = await eventSnapshot();
    assert.deepEqual(initialEvents.map(row => row.id), ['today', 'two', 'one', 'three']);
    assert.match(initialEvents[1].display, /10:00 - 11:30/);
    assert.match(initialEvents[2].display, /10:00 - 11:00/);
    assert.deepEqual(await upcoming.locator('.unified-schedule-group-title').allTextContents(), ['TODAY', 'UP NEXT']);

    await page.goto(origin + '/admin/?tab=artists');
    await page.locator('.artist-directory-card').first().waitFor();
    assert.equal(await page.locator('.artist-directory-card').count(), 4);
    assert.equal(await page.locator('[data-page-content-settings="artists"],.artists-schedule-admin').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'directory overflow ' + width);
    const columns = await page.locator('.artist-directory-grid').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length);
    assert.equal(columns, width < 768 ? 1 : 2);
    await page.screenshot({ path: `${output}/artists-${width}.png`, fullPage: true });
    const beforeSort = await page.evaluate(() => db.artists.map(artist => artist.id));
    await page.getByLabel('Search artists', { exact: true }).fill('SAVE');
    assert.equal(await page.locator('.artist-directory-card').count(), 2);
    await page.getByLabel('Search artists', { exact: true }).fill('missing-artist');
    assert.equal(await page.locator('.artist-directory-card').count(), 0);
    assert.match(await page.locator('.artist-directory-empty').innerText(), /No artists found/);
    await page.getByLabel('Search artists', { exact: true }).fill('');
    await page.getByLabel('Sort artists').selectOption('name');
    assert.deepEqual(await page.evaluate(() => db.artists.map(artist => artist.id)), beforeSort);
    const link = page.locator('.artist-directory-card a').first();
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.match(await link.getAttribute('href'), /^\/(?:AUAU|auau)/);
    await page.locator('.artist-directory-card button', { hasText: 'Manage profile' }).first().click();
    assert.equal(await page.evaluate(() => artistManagerTab), 'data');
    assert.equal(await page.locator('[data-artist-overview]').count(), 1);
    await page.evaluate(() => { artistManagerArtistId = ''; artistDirectoryAdmin(); });
    await page.locator('.artist-directory-home-note a').click();
    assert.equal(await page.locator('.home-order-panel').count(), 1);
    assert.equal(await page.locator('.homepage-artist-order-editor,.homepage-schedule-order-editor,[data-home-order="schedule"]').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'Homepage overflow ' + width);
    const oldCopy = await page.evaluate(() => structuredClone(db.siteSettings.homeCards));
    assert.equal(await page.getByRole('heading', { name: 'แก้ไขการ์ดหน้าแรก', exact: true }).count(), 0);
    assert.equal(await page.locator('.homepage-live-editor,.home-card-settings').count(), 0);
    assert.deepEqual(await page.evaluate(() => [typeof openHomeCardEditor, typeof saveHomeCard]), ['undefined', 'undefined']);
    for (const selector of ['.home-banner-admin', '.homepage-front-scope-editor', '.home-order-panel']) {
      assert.equal(await page.locator(selector).isVisible(), true, selector);
    }
    await page.screenshot({ path: `${output}/homepage-${width}.png`, fullPage: true });
    const panel = page.locator('[data-home-order="artists"]');
    const ids = () => panel.locator('[data-order-id]').evaluateAll(nodes => nodes.map(node => node.dataset.orderId));
    const buttons = panel.locator('li button');
    const firstUp = buttons.first();
    assert.deepEqual(await ids(), initialOrder);
    if (width < 768) {
      for (const button of await buttons.all()) {
        const bounds = await button.boundingBox();
        assert.ok(bounds.width >= 44 && bounds.height >= 44, 'mobile order buttons have 44 px targets');
      }
    }
    assert.equal(await firstUp.getAttribute('aria-disabled'), 'true');
    await firstUp.focus(); await page.keyboard.press('Enter'); assert.deepEqual(await ids(), initialOrder);
    await page.evaluate(() => window.previewSaveDelay = 200);
    if (width < 768) await buttons.nth(1).tap();
    else await buttons.nth(1).click();
    await page.waitForFunction(() => HomepageManagement.orderState().status === 'saved');
    const afterArrow = [initialOrder[1], initialOrder[0], ...initialOrder.slice(2)];
    assert.deepEqual(await ids(), afterArrow);
    assert.deepEqual(await page.evaluate(() => db.siteSettings.homeScheduleOrder), afterArrow);
    await page.evaluate(() => { window.previewSaveFailure = true; window.previewSaveDelay = 0; });
    await buttons.nth(1).click();
    await page.waitForFunction(() => HomepageManagement.orderState().status === 'error');
    assert.deepEqual(await ids(), afterArrow);
    assert.deepEqual(await page.evaluate(() => db.siteSettings.homeScheduleOrder), afterArrow);
    assert.match(await panel.getByRole('status').innerText(), /บันทึกไม่สำเร็จ/);
    await page.evaluate(() => window.previewSaveFailure = false);
    await panel.getByRole('button', { name: 'ลองอีกครั้ง' }).click();
    await page.waitForFunction(() => HomepageManagement.orderState().status === 'saved');
    assert.deepEqual(await ids(), initialOrder);
    assert.deepEqual(await page.evaluate(() => window.previewOrderSaves), [afterArrow, initialOrder, initialOrder]);
    assert.equal(await page.evaluate(() => window.previewFullSaves), 0);
    let savedOrder = afterArrow;
    if (width === 1440) {
      const rows = panel.locator('li');
      await rows.first().locator('.home-order-handle').dragTo(rows.nth(2));
      savedOrder = [initialOrder[1], initialOrder[2], initialOrder[0], initialOrder[3]];
    } else {
      await buttons.nth(1).click();
    }
    await page.waitForFunction(() => HomepageManagement.orderState().status === 'saved');
    assert.deepEqual(await ids(), savedOrder);
    await page.reload(); await page.locator('.admin-main').waitFor();
    await page.evaluate(() => HomepageManagement.openHomepage());
    assert.deepEqual(await page.evaluate(() => db.siteSettings.homeCards), oldCopy);
    assert.deepEqual(await ids(), savedOrder);
    assert.deepEqual(await page.evaluate(() => db.siteSettings.homeScheduleOrder), savedOrder);
    const expectedNames = await page.evaluate(ids => ids.map(id => artistById(id).name), savedOrder);
    await openHome();
    assert.deepEqual(await cards.allTextContents(), expectedNames);
    assert.deepEqual(await eventSnapshot(), initialEvents);
    assert.equal(await upcoming.locator('.unified-artist-group').count(), 0);
    assert.deepEqual(await upcoming.locator('.unified-schedule-group-title').allTextContents(), ['TODAY', 'UP NEXT']);
    await page.goto(origin + '/admin/?tab=artists');
    await page.locator('.artist-directory-menu summary').first().click();
    await page.getByRole('button', { name: 'Unpublish', exact: true }).first().click();
    await page.waitForFunction(() => document.querySelector('.artist-publish-state:not(.is-live)'));
    assert.equal(await page.evaluate(() => {
      const template = document.createElement('template'); template.innerHTML = artistCards();
      return template.content.querySelectorAll('.artist-card').length;
    }), 3);
    if (width === 1440) {
      const race = await page.evaluate(async () => {
        const before = [...db.siteSettings.homeArtistOrder];
        window.previewSaveDelay = 200; window.previewSaveFailure = true;
        const pending = HomepageManagement.publish('AT03');
        HomepageManagement.openHomepage();
        const attempt = HomepageManagement.move(before[0], 1), blocked = attempt === undefined;
        await attempt;
        await pending;
        window.previewSaveFailure = false; window.previewSaveDelay = 0;
        return { before, after: [...db.siteSettings.homeArtistOrder], blocked };
      });
      assert.equal(race.blocked, true, 'ordering blocks while publication saves');
      assert.deepEqual(race.after, race.before, 'publication and order cannot overlap');
      await page.evaluate(() => {
        db.artists.push({id:'a1760000000100',name:'Older artist',role:'Actor'}, {id:'a1760000000200',name:'Newest artist',role:'Actor'});
        artistManagerArtistId = ''; adminTab = 'artists'; admin(); HomepageManagement.sort('recent');
      });
      assert.equal(await page.locator('.artist-directory-card h2').first().innerText(), 'Newest artist');
      assert.equal(await page.locator('.artist-directory-card a').first().getAttribute('href'), '/artist/a1760000000200');
      const count = await page.locator('.artist-directory-card').count();
      page.once('dialog', dialog => dialog.dismiss());
      await page.locator('.artist-directory-menu summary').first().click();
      await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
      assert.equal(await page.locator('.artist-directory-card').count(), count);
      await page.evaluate(() => location.hash = 'artists');
      await page.waitForFunction(() => location.pathname === '/');
      await page.waitForTimeout(350);
      const anchor = await page.evaluate(() => {
        const section = document.querySelector('#featured,.home-artist-section');
        return { y:scrollY, top:section?.getBoundingClientRect().top,
          offset:parseFloat(getComputedStyle(section).scrollMarginTop) + parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) };
      });
      assert.ok(anchor.y > 0 && Math.abs(anchor.top - anchor.offset) < 3, 'legacy hash settles below the fixed header at Home artist cards: ' + JSON.stringify(anchor));
    }
    report.push({ width, columns, orderPanels: 1, savesAndRollback: 'passed', drag: width === 1440 ? 'passed' : 'arrow alternative passed' });
    await page.close();
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(`${output}/browser-results.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally { await browser.close(); }
