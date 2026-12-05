import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const baseline = process.env.TEST_HOMEPAGE_BASELINE === '1';
const origin = 'http://127.0.0.1:8878';
const out = 'outputs/homepage-one';
const fixture = fs.readFileSync('tmp/homepage-management.html', 'utf8');
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
const reports = [];
fs.mkdirSync(out, { recursive: true });

try {
  for (const width of [390, 834, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (request.isNavigationRequest()) return route.fulfill({ contentType:'text/html; charset=utf-8', body:fixture });
      const file = path.resolve('.' + decodeURIComponent(url.pathname));
      return file.startsWith(process.cwd() + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
        ? route.fulfill({ path:file }) : route.fulfill({ status:404 });
    });
    await page.goto(origin + '/admin/?tab=artists');
    await page.locator('.artist-directory-card').first().waitFor();
    await page.evaluate(() => {
      db.siteSettings.homeBanners = [
        { id:'first', type:'image', duration:5, src:'/assets/pwa/icon-512.png' },
        { id:'second', type:'image', duration:5, src:'/assets/pwa/icon-192.png' },
      ];
      db.siteSettings.homeTimelineArtistIds = ['AT01'];
      db.siteSettings.homePresenterArtistIds = ['AT01'];
      db.siteSettings.timeline = [
        { id:'scope-duo', artistIds:['AT01'], title:'Fixture duo timeline', category:'series', year:'2026' },
        { id:'scope-auau', artistIds:['AT02'], title:'Fixture AUAU timeline', category:'series', year:'2026' },
      ];
      db.presenters = [
        { id:'scope-duo', artistId:'AT01', brand:'Fixture duo presenter', year:'2026' },
        { id:'scope-auau', artistId:'AT02', brand:'Fixture AUAU presenter', year:'2026' },
      ];
      sessionStorage.setItem('homepage-management-db', JSON.stringify(db));
      HomepageManagement.openHomepage();
      scrollTo(0, 0);
    });
    const sectionOrder = page.locator('.homepage-order-editor');
    const items = sectionOrder.locator('.builder-item');
    const arrow = (index, direction) => items.nth(index).getByRole('button', { name: direction < 0 ? /^เลื่อน.*ขึ้น$/ : /^เลื่อน.*ลง$/ });
    const savedSections = () => page.evaluate(() => db.siteSettings.homeSections.map(s => s.id));
    const banners = page.locator('.home-banner-admin');
    const bannerRows = banners.locator('.home-banner-admin-list article');
    const scope = page.locator('.homepage-front-scope-editor');
    const openContent = async () => {
      if (baseline) await page.locator('.home-builder-tabs').getByRole('button', { name:'แก้ไขหน้าแรก', exact:true }).click();
      await banners.waitFor();
    };

    assert.equal(await page.locator('[data-home-order="artists"]').count(), 1);
    assert.equal(await arrow(0, -1).isDisabled(), true);
    assert.equal(await arrow(await items.count() - 1, 1).isDisabled(), true);
    if (!baseline) {
      const layout = await page.locator('.admin-homepage').evaluate(node => {
        const panels = [...node.querySelectorAll('.home-builder-row > section')];
        const rows = panels.map(panel => panel.getBoundingClientRect());
        const columns = [...node.querySelectorAll('.home-builder-row')].map(row => getComputedStyle(row).gridTemplateColumns.split(' ').length);
        return { columns, panels:panels.map(panel => panel.querySelector('h2').textContent), content:parseFloat(getComputedStyle(node).width),
          overflow:document.documentElement.scrollWidth > innerWidth,
          ratios:[rows[0].width / rows[1].width, rows[2].width / rows[3].width],
          previewVisible:!!node.querySelector('.home-order-preview').getClientRects().length,
          minTarget:Math.min(...[...node.querySelectorAll('.builder-item button,.home-order-arrows button,.home-scope-options label,.home-banner-admin .actions button')]
            .map(control => control.getBoundingClientRect().height)) };
      });
      assert.deepEqual(layout.panels, ['จัดลำดับหน้าแรก','จัดลำดับศิลปินบนหน้าแรก','แบนเนอร์รูปและวิดีโอ','เลือกศิลปินที่จะแสดงบนหน้าบ้าน']);
      assert.deepEqual(layout.columns, width === 1440 ? [2,2] : [1,1], JSON.stringify(layout));
      assert.equal(layout.overflow, false);
      assert.equal(layout.previewVisible, width !== 390);
      if (width === 1440) {
        assert.ok(Math.abs(layout.ratios[0] - 1.25) < 0.02 && Math.abs(layout.ratios[1] - 1.4) < 0.02);
      } else if (width === 390) assert.ok(layout.minTarget >= 44, JSON.stringify(layout));
      assert.equal(await page.locator('.home-builder-tabs,.homepage-live-editor,.home-card-settings').count(), 0);
      assert.equal(await items.filter({hasText:'Fanbase Socials'}).getByRole('button', { name:'แก้ไขข้อความ' }).count(), 0);
      await page.screenshot({ path:`${out}/admin-${width}.png`, fullPage:true });
    } else {
      await page.screenshot({ path:`${out}/before-order-${width}.png`, fullPage:true });
    }

    const original = await savedSections();
    await arrow(0, 1).press('Enter');
    await page.waitForFunction(() => !homepageOrderSaving && window.previewFullSaves > 0);
    assert.deepEqual(await savedSections(), [original[1], original[0], ...original.slice(2)]);
    if (width === 1440) {
      await items.first().dragTo(items.nth(1));
      await page.waitForFunction(() => !homepageOrderSaving);
      assert.deepEqual(await savedSections(), original);
    }
    const ordered = await savedSections();
    const editedRow = items.filter({ hasText:'Artist Profiles' });
    await editedRow.getByRole('button', { name:'แก้ไขข้อความ', exact:true }).click();
    await page.locator('#modal [name="title"]').fill('Fixture homepage heading');
    await page.locator('#modal').getByRole('button', { name:'บันทึกข้อความ', exact:true }).click();
    await editedRow.getByText('Fixture homepage heading', { exact:true }).waitFor();

    await openContent();
    if (baseline) await page.screenshot({ path:`${out}/before-content-${width}.png`, fullPage:true });
    await banners.locator('input[type="file"]').setInputFiles('assets/pwa/icon-192.png');
    await bannerRows.nth(2).waitFor();
    const link = 'https://example.com/' + 'long-banner-url-'.repeat(12);
    const seconds = bannerRows.first().locator('input[type="number"]');
    await seconds.fill('9');
    await seconds.press('Tab');
    const url = bannerRows.first().locator('input[type="text"]');
    await url.fill(link);
    await url.press('Tab');
    await bannerRows.first().locator('button').nth(1).click();
    assert.equal(await page.evaluate(() => db.siteSettings.homeBanners[1].id), 'first');
    page.once('dialog', dialog => { assert.match(dialog.message(), /ลบ Banner/); return dialog.dismiss(); });
    await bannerRows.last().locator('button').last().click();
    assert.equal(await bannerRows.count(), 3);
    page.once('dialog', dialog => { assert.match(dialog.message(), /ลบ Banner/); return dialog.accept(); });
    await bannerRows.last().locator('button').last().click();
    assert.equal(await bannerRows.count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

    for (const name of ['homeTimelineArtistIds','homePresenterArtistIds']) {
      await scope.locator(`input[type="checkbox"][name="${name}"][value="AT02"]`).check();
      await scope.locator(`input[type="checkbox"][name="${name}"][value="AT01"]`).uncheck();
    }
    await scope.getByRole('button', { name:'บันทึกการแสดงผลหน้าบ้าน', exact:true }).click();
    await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('homepage-management-db')).siteSettings.homePresenterArtistIds.join() === 'AT02');
    await page.reload();
    await page.locator('.admin-main').waitFor();
    await page.evaluate(() => HomepageManagement.openHomepage());
    assert.deepEqual(await savedSections(), ordered);
    await editedRow.getByText('Fixture homepage heading', { exact:true }).waitFor();
    await openContent();
    assert.equal(await bannerRows.nth(1).locator('input[type="number"]').inputValue(), '9');
    assert.equal(await bannerRows.nth(1).locator('input[type="text"]').inputValue(), link);
    assert.ok(await scope.locator('input[name="homeTimelineArtistIds"][value="AT02"]').isChecked());
    assert.ok(await scope.locator('input[name="homePresenterArtistIds"][value="AT02"]').isChecked());
    await page.goto(origin + '/');
    await page.locator('#featured').getByText('Fixture homepage heading').waitFor();
    assert.match(await page.locator('.presenter-home').innerText(), /Fixture AUAU presenter/);
    assert.doesNotMatch(await page.locator('.presenter-home').innerText(), /Fixture duo presenter/);
    assert.match(await page.locator('.home-timeline').innerText(), /Fixture AUAU timeline/);
    assert.doesNotMatch(await page.locator('.home-timeline').innerText(), /Fixture duo timeline/);
    assert.deepEqual(errors, []);
    reports.push({ width, sectionOrder:'passed', banner:'passed', artistScope:'passed', layout:baseline?'baseline':'passed' });
    console.log(JSON.stringify(reports.at(-1)));
    await page.close();
  }
  fs.writeFileSync(`${out}/${baseline?'before':'after'}-results.json`, JSON.stringify(reports, null, 2));
} finally {
  await browser.close();
}
