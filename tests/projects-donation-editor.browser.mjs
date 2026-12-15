// Exercise the real project editor and file uploader without a production database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8765';
const html = fs.readFileSync('admin/index.html', 'utf8')
  .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^\"]*|supabase-[^\"]*)"[^>]*><\/script>/g, '')
  .replace('</body>', `<script>
    window.auausaveDB = { save: async () => {} };
    adminAuthenticated = true; adminDatabaseLoaded = true;
    db.siteSettings.projects = { sections: [{id:'donation',title:'Donation'}], items: Array.from({length:12}, (_,index) => ({
      id:index ? 'fixture-'+index : 'fixture', title:'Donation fixture '+index, slug:index ? 'fixture-'+index : 'fixture', projectType:'donation',
      sectionId:'donation', status:'active', goal:62716, openingBalance:12.25, visible:true
    })) };
    ensureProjectSettings(); projectsAdmin(); openProjectForm('fixture');
  </script></body>`);

async function editor(viewport, run) {
  const browser = await chromium.launch({ headless: true, channel: process.platform === 'win32' ? 'msedge' : undefined });
  try {
    const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (route.request().isNavigationRequest()) return route.fulfill({ contentType:'text/html', body:html });
      const file = path.resolve('.' + decodeURIComponent(url.pathname));
      if (file.startsWith(process.cwd() + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path:file});
      return route.fulfill({status:404,body:'Missing fixture asset'});
    });
    await page.goto(origin + '/admin/projects');
    await page.locator('.pr-editor').waitFor();
    await run(page);
    assert.deepEqual(errors, [], 'editor has no JavaScript errors');
  } finally { await browser.close(); }
}

test('donation goal accepts satang and survives saving and reopening', async () => {
  await editor({width:1440,height:900}, async page => {
    const goal = page.locator('#modal [name="goal"]');
    for (const value of ['62716.50', '0.01', '0', '62716']) {
      await goal.fill(value);
      assert.equal(await goal.evaluate(input => input.checkValidity()), true, value + ' is valid');
    }
    await goal.fill('-0.01');
    assert.equal(await goal.evaluate(input => input.checkValidity()), false, 'negative goals remain invalid');
    await goal.fill('62716.50');
    await page.locator('#modal button[type="submit"]').click();
    await page.locator('#modal').waitFor({state:'detached'});
    assert.equal(await page.evaluate(() => db.siteSettings.projects.items[0].goal), 62716.5);
    await page.evaluate(() => openProjectForm('fixture'));
    assert.equal(await page.locator('#modal [name="goal"]').inputValue(), '62716.5');
  });
});

for (const viewport of [{width:1440,height:900}, {width:390,height:844}, {width:390,height:600}]) {
  test(`QR crop opens, cancels, applies and saves without moving the project dialog at ${viewport.width}x${viewport.height}`, async () => {
    await editor(viewport, async page => {
      if (viewport.width < 640) await page.locator('[data-editor-tab="finance"]').click();
      const png = await page.evaluate(() => {
        const canvas = document.createElement('canvas'); canvas.width = 200; canvas.height = 300;
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,200,300);
        ctx.fillStyle = '#000'; ctx.fillRect(20,20,60,60); ctx.fillRect(120,20,60,60); ctx.fillRect(20,120,60,60);
        return canvas.toDataURL('image/png').split(',')[1];
      });
      const file = { name:'qr-fixture.png', mimeType:'image/png', buffer:Buffer.from(png,'base64') };
      const input = page.locator('#modal [name="qrCode"]').locator('..').locator('input[type="file"]');
      for (const action of ['cancel', 'apply', 'cancel']) {
        const previous = await page.locator('#modal [name="qrCode"]').inputValue();
        const [chooser] = await Promise.all([
          page.waitForEvent('filechooser', {timeout:5000}),
          input.locator('..').locator('.pr-upload-button').click(),
        ]);
        await chooser.setFiles(file);
        const crop = page.locator('#cropImageModal');
        await crop.waitFor({timeout:5000});
        assert.equal(await page.locator('#modal button[type="submit"]').isDisabled(), true, 'finish cropping before saving');
        assert.equal(await page.locator('#modal [name="qrCode"]').inputValue(), previous, 'opening crop does not replace the saved image');
        assert.ok((await crop.locator('.modal').boundingBox()).y >= 0, 'crop dialog stays inside the viewport');
        if (action === 'apply') {
          await crop.locator('#cropZoom').focus();
          await page.keyboard.press('ArrowRight');
          assert.equal(await crop.locator('#cropZoom').inputValue(), '1.01');
          await crop.locator('.form-actions button:last-child').click({timeout:5000});
        } else {
          await crop.locator('.form-actions button:first-child').click({timeout:5000});
          assert.equal(await page.locator('#modal [name="qrCode"]').inputValue(), previous, 'cancel keeps the previous QR image');
        }
        await crop.waitFor({state:'detached'});
        assert.equal(await page.locator('#modal button[type="submit"]').isEnabled(), true);
        assert.equal(await input.inputValue(), '', 'same image can be selected again');
        const bounds = await page.locator('.pr-editor').boundingBox();
        assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height, 'uploading keeps the entire dialog inside the viewport');
      }
      const image = await page.locator('#modal [name="qrCode"]').inputValue();
      assert.match(image, /^data:image\/jpeg;base64,/, 'the applied crop is stored');
      assert.equal(await page.locator('#uploadPreview_qrCode img').count(), 1);
      await page.locator('#uploadPreview_qrCode img').evaluate(img => img.decode());
      assert.deepEqual(await page.locator('#uploadPreview_qrCode img').evaluate(img => [img.naturalWidth,img.naturalHeight]), [1000,1000]);
      assert.equal(await page.locator('#uploadPreview_qrCode img').evaluate(img => getComputedStyle(img).objectFit), 'contain');
      await page.locator('#modal button[type="submit"]').click({timeout:5000});
      await page.locator('#modal').waitFor({state:'detached'});
      assert.equal(await page.evaluate(() => db.siteSettings.projects.items[0].qrCode), image);
      await page.evaluate(() => openProjectForm('fixture'));
      assert.equal(await page.locator('#modal [name="qrCode"]').inputValue(), image);
    });
  });
}

for (const viewport of [{width:1920,height:980}, {width:1280,height:720}, {width:390,height:844}]) {
  test(`upload focus keeps the entire project dialog in the viewport at ${viewport.width}x${viewport.height}`, async () => {
    await editor(viewport, async page => {
      await page.locator(`[data-editor-tab="${viewport.width < 640 ? 'finance' : 'bank'}"]`).click();
      const input = page.locator('#modal [name="qrCode"]').locator('..').locator('input[type="file"]');
      const upload = input.locator('..').locator('.pr-upload-button');
      await upload.scrollIntoViewIfNeeded();
      const before = await page.locator('.pr-editor').boundingBox();
      // A native picker restores focus to the file input when it closes, even on cancel.
      await input.focus();
      await page.waitForTimeout(200);
      const geometry = await page.evaluate(() => {
        const backdrop = document.querySelector('#modal');
        const modal = backdrop.querySelector('.pr-editor');
        const rect = modal.getBoundingClientRect();
        return {top:rect.top,bottom:rect.bottom,backdropScroll:backdrop.scrollTop,modalScroll:modal.scrollTop};
      });
      assert.ok(geometry.top >= 0 && geometry.bottom <= viewport.height, 'the project dialog stays entirely inside the viewport');
      assert.equal(geometry.top, before.y, 'focusing the uploader does not move the dialog');
      assert.equal(geometry.backdropScroll, 0, 'the backdrop must not scroll');
      assert.equal(geometry.modalScroll, 0, 'only the editor content scrolls');
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), upload.click()]);
      await chooser.setFiles([]);
      assert.deepEqual(await page.locator('.pr-editor').boundingBox(), before, 'cancelling the native picker does not move the dialog');
      assert.equal(await page.locator('#modal .modal-head').evaluate(n => n.getBoundingClientRect().top >= 0), true);
      assert.equal(await page.locator('#modal button[type="submit"]').isEnabled(), true);
    });
  });
}
