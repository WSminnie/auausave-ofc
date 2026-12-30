const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { execFileSync } = require("node:child_process");
const { chromium, webkit, devices } = require("playwright");
const { fixtureHtml } = require("./prepare-brand-partners-browser.cjs");

test("Brand Partners public page, mock admin saves and unchanged Home at four widths", async (t) => {
  const root = path.resolve(__dirname, "..");
  const output = path.join(root, "tmp", "brand-partners-qa");
  fs.mkdirSync(output, { recursive: true });
  const useWebKit = process.env.BP_BROWSER === "webkit";
  // Production uses HTTPS. WebKit upgrades loopback HTTP assets under this CSP,
  // so omit it only from the Supabase-free local fixture.
  const html = useWebKit
    ? fixtureHtml().replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, "")
    : fixtureHtml();
  const baselineApp = execFileSync("git", ["show", "540d992:app.js"], { cwd: root, maxBuffer: 5e6 });
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (/supabase/i.test(url.pathname)) return response.writeHead(403).end("Fixture blocks Supabase");
    if (url.pathname === "/fixture.html" || url.pathname === "/baseline.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return response.end(url.pathname === "/baseline.html" ? html.replace(/src="app\.js\?[^"]+"/, 'src="baseline-app.js"').replace(/<link[^>]+href="presenters\/redesign\.css[^"]*"[^>]*>/, "") : html);
    }
    if (url.pathname === "/baseline-app.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(baselineApp);
    }
    const file = path.resolve(root, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
    fs.readFile(file, (error, data) => {
      if (error) return response.writeHead(404).end();
      const mime = { ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };
      response.setHeader("Content-Type", mime[path.extname(file)] || "application/octet-stream");
      response.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const browser = await (useWebKit ? webkit : chromium).launch({ headless: true, channel: !useWebKit && process.platform === "win32" ? "msedge" : undefined });
  t.after(() => browser.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const errors = [];
  const productionRequests = [];
  const context = await browser.newContext({ ...(useWebKit ? devices["iPhone 16 Pro Max"] : {}), reducedMotion: "reduce" });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (/supabase/i.test(url)) productionRequests.push(url);
    if (url.startsWith(origin + "/") || url.startsWith("data:")) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of process.env.BP_WIDTHS ? process.env.BP_WIDTHS.split(",").map(Number) : [390, 768, 1440, 1920]) {
    await t.test(`${width}px public groups, carousel, jumps, form and ordering`, async () => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(origin + "/fixture.html#presenters");
      await page.waitForSelector(".bp-page");
      assert.equal(await page.locator(".bp-hero h1").innerText(), "BRAND PARTNERS");
      assert.deepEqual(await page.locator('.is-ambassador > .bp-row .bp-group-title').allTextContents(), ["FIXTURE ARTIST2028", "AUAU2027", "#AUAUSAVE2026", "SAVE2026", "#AUAUSAVE2025"]);
      assert.deepEqual(await page.locator('.is-ambassador .bp-group').filter({ hasText: "#AUAUSAVE2026" }).locator(".bp-name").allTextContents(), ["Partner Three", "Partner One", "Partner Two"]);
      assert.deepEqual(await page.locator(".bp-latest .bp-name").allTextContents(), ["Future Partner", "Auau Partner", "SENKA"]);
      assert.equal(await page.locator('.is-collaboration .bp-row.is-static .bp-card').count(), 3);
      assert.equal(await page.locator('.is-collaboration [data-bp-scroll]').count(), 0);
      // Real posters are much wider than the rendered cards. Once they load,
      // Safari must not enlarge a group and leave an empty scrollable tail.
      await page.locator('.bp-section .bp-poster').evaluateAll(images => images.forEach(image => { image.loading = "eager"; }));
      await page.waitForFunction(() => [...document.querySelectorAll('.bp-section .bp-poster')].every(image => image.complete && image.naturalWidth > 0));
      const oversizedGroups = await page.locator('.bp-group').evaluateAll(groups => groups.flatMap(group => {
        const cards = [...group.querySelectorAll('.bp-card')];
        const first = cards[0].getBoundingClientRect(), last = cards.at(-1).getBoundingClientRect();
        const width = group.getBoundingClientRect().width;
        const expected = Math.max(last.right - first.left, group.querySelector('.bp-group-title').getBoundingClientRect().width);
        return width > expected + 1 ? [{ title: group.querySelector('.bp-group-title').textContent, width, expected }] : [];
      }));
      assert.deepEqual(oversizedGroups, [], "Loaded posters must not add blank scroll space after a group");
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        posters: [...document.querySelectorAll(".bp-section .bp-poster")].map((el) => { const r = el.getBoundingClientRect(); return r.width / r.height; }),
        names: [...document.querySelectorAll(".bp-section .bp-name")].map((el) => getComputedStyle(el).whiteSpace),
      }));
      assert.equal(layout.overflow, false);
      assert.ok(layout.posters.every((ratio) => Math.abs(ratio - 0.8) < 0.01));
      assert.ok(layout.names.every((value) => value === "nowrap"));
      const row = page.locator('.is-ambassador > .bp-row');
      await page.locator('.is-ambassador [data-bp-scroll="1"]').click();
      await page.waitForFunction(() => document.querySelector('.is-ambassador > .bp-row').scrollLeft > 10);
      assert.ok(await row.evaluate((el) => el.scrollLeft > 10));
      await page.locator('.is-ambassador [data-bp-scroll="-1"]').click();
      await page.waitForFunction(() => document.querySelector('.is-ambassador > .bp-row').scrollLeft <= 2);
      await page.locator('[data-bp-jump="collaboration"]').click();
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-bp-section="collaboration"]');
        const offset = parseFloat(getComputedStyle(el).scrollMarginTop) + (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
        return Math.abs(el.getBoundingClientRect().top - offset) < 5 || scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      });
      await page.locator('[data-bp-jump="ambassador"]').click();
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-bp-section="ambassador"]');
        const offset = parseFloat(getComputedStyle(el).scrollMarginTop) + (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
        return Math.abs(el.getBoundingClientRect().top - offset) < 5;
      });
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: path.join(output, `public-${width}-viewport.png`) });
      await page.screenshot({ path: path.join(output, `public-${width}.png`), fullPage: true });
      // Check the four-card threshold on the other category too.
      await page.evaluate(() => { db.presenters.push({ ...db.presenters.find((p) => p.id === "c3"), id: "c4", brand: "Fourth Collaboration" }); presenterPage(); });
      assert.equal(await page.locator('.is-collaboration [data-bp-scroll]').count(), 2);
      await page.goto(origin + "/fixture.html?view=admin#admin");
      await page.waitForSelector(".yearly-admin-tabs");
      await page.evaluate(() => { yearlyAdminTabs.presenters = "records"; admin(); });
      assert.ok((await page.locator(".data-table thead").innerText()).includes("หมวด"));
      await page.locator('button[onclick="openForm(\'presenters\')"]').filter({ visible: true }).first().click();
      assert.equal(await page.locator('#modal [name="category"]').inputValue(), "ambassador");
      await page.locator('#modal [name="brand"]').fill("Mock New Collaboration");
      await page.locator('#modal [name="role"]').fill("Brand Partner");
      await page.locator('#modal [name="category"]').selectOption("collaboration");
      await page.locator('#modal [data-multi-artist-picker] label').filter({ hasText: "#AUAUSAVE" }).locator('input').check();
      await page.locator('#modal [name="adminDate"]').fill("2029-01-02");
      await page.screenshot({ path: path.join(output, `admin-add-${width}.png`), fullPage: true });
      await page.locator('#modal button[type="submit"]').click();
      await page.waitForFunction(() => fixtureSaves.some((snapshot) => snapshot.presenters.some((p) => p.brand === "Mock New Collaboration" && p.category === "collaboration")));
      await page.evaluate(() => openForm("presenters", "c2"));
      assert.equal(await page.locator('#modal [name="category"]').inputValue(), "collaboration");
      await page.locator('#modal [name="category"]').selectOption("ambassador");
      await page.locator('#modal button[type="submit"]').click();
      await page.waitForFunction(() => fixtureSaves.some((snapshot) => snapshot.presenters.find((p) => p.id === "c2")?.category === "ambassador"));
      await page.evaluate(() => { fixtureCategoryReady = false; openForm("presenters", "c1"); });
      assert.equal(await page.locator('#modal [name="category"]').isDisabled(), true);
      await page.evaluate(() => { closeModal(); fixtureCategoryReady = true; db.presenters.find((p) => p.id === "c2").category = "collaboration"; yearlyAdminTabs.presenters = "order"; admin(); });
      const firstCategoryOrder = () => page.evaluate(() => orderedPresentersForYear(db.presenters, "2026").filter((p) => BrandPartners.categoryId(p) === "collaboration").map((p) => p.id));
      const otherBefore = await firstCategoryOrder();
      const up = page.locator('button[onclick="moveYearlyItem(\'presenters\',\'a1\',-1)"]');
      await up.click();
      await page.waitForFunction(() => !presenterOrderSaving && db.siteSettings.presenterOrderByYear["2026"][0] === "a1");
      assert.deepEqual(await firstCategoryOrder(), otherBefore);
      assert.deepEqual(await page.evaluate(() => orderedPresentersForYear(db.presenters, "2026").filter((p) => BrandPartners.categoryId(p) === "ambassador").map((p) => p.id)), ["a1", "a3", "a2", "a6"]);
      await page.locator('button[onclick="moveYearlyItem(\'presenters\',\'a1\',1)"]').click();
      await page.waitForFunction(() => !presenterOrderSaving && db.siteSettings.presenterOrderByYear["2026"][0] === "a3");
      assert.deepEqual(await firstCategoryOrder(), otherBefore);
      await page.screenshot({ path: path.join(output, `admin-order-${width}.png`), fullPage: true });
    });
    await t.test(`${width}px Home presenters match origin/main`, async () => {
      await page.goto(origin + "/fixture.html?view=home#home");
      await page.waitForSelector(".presenter-home");
      const home = await page.locator(".presenter-home").evaluate((el) => ({ html: el.outerHTML, widths: [...el.querySelectorAll(".presenter-card")].map((card) => card.getBoundingClientRect().width) }));
      await page.locator(".presenter-home").screenshot({ path: path.join(output, `home-${width}.png`) });
      await page.goto(origin + "/baseline.html?view=home#home");
      await page.waitForSelector(".presenter-home");
      const before = await page.locator(".presenter-home").evaluate((el) => ({ html: el.outerHTML, widths: [...el.querySelectorAll(".presenter-card")].map((card) => card.getBoundingClientRect().width) }));
      assert.deepEqual(home, before);
    });
  }
  assert.deepEqual(productionRequests, [], "No Supabase script or request may be made");
  assert.deepEqual(errors, [], "No browser runtime errors");
});
