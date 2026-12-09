const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

test("Series Management uses the existing operations through its responsive controls", async (t) => {
  const root = path.resolve(__dirname, "..");
  const html = fs
    .readFileSync(path.join(root, "admin/index.html"), "utf8")
    .replace(
      /<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase|supabase-)[^"]*"[^>]*><\/script>/g,
      "",
    )
    .replace("</body>", '<script src="/tests/series-browser-fixture.js"></script></body>');
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/admin/") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return response.end(html);
    }
    const file = path.resolve(root, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
    fs.readFile(file, (error, data) => {
      if (error) return response.writeHead(404).end();
      const mime = { ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
      response.setHeader("Content-Type", mime[path.extname(file)] || "application/octet-stream");
      response.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const browser = await chromium.launch({
    headless: true,
    channel: process.platform === "win32" ? "msedge" : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://**/*", (route) => {
    const host = new URL(route.request().url()).hostname;
    return process.env.SERIES_VISUAL_FONTS &&
      ["fonts.googleapis.com", "fonts.gstatic.com"].includes(host)
      ? route.continue()
      : route.abort();
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/admin/?tab=series`);
  await page.locator("[data-series-row]").first().waitFor();
  await page.evaluate(() => {
    document.documentElement.classList.remove("initial-route-loading");
    window.seriesCalls = [];
    for (const name of ["reorder", "setVisible", "setDefault", "remove", "save"]) {
      const original = SeriesFeature.api[name];
      SeriesFeature.api[name] = (...args) => {
        window.seriesCalls.push([name, ...structuredClone(args)]);
        return original(...args);
      };
    }
  });
  const out = path.join(root, "tmp");
  fs.mkdirSync(out, { recursive: true });
  const screenshot = async (name) => {
    await page.locator("#toast.show").waitFor({ state: "detached" });
    await page.screenshot({
      path: path.join(out, `series-admin-${name}.png`),
      animations: "disabled",
    });
  };
  const tab = (name) =>
    page
      .getByRole("navigation", { name: "Series management" })
      .getByRole("button", { name, exact: true });
  const rows = page.locator("[data-series-row]:visible");
  const title = (index) => rows.nth(index).locator("h3").innerText();
  const menu = (index) => rows.nth(index).locator("[data-more]").click();
  const dialog = page.locator(".series-admin-modal");
  const listThumbnails = page.locator(
    "[data-series-row] img, .series-admin-group > summary img, .series-options-head img",
  );
  await page.getByRole("switch", { name: "Show Series in website menu" }).waitFor();
  assert.equal(await page.locator(".series-workspace .admin-global-header").count(), 1);
  assert.match(await rows.first().innerText(), /3 Episodes/);
  assert.equal(await listThumbnails.count(), 0);
  assert.equal(
    await rows.first().getByRole("button", { name: "Move A Story to Remember up" }).isDisabled(),
    true,
  );
  await menu(1);
  await screenshot("desktop");
  await page.getByRole("button", { name: "Set as Default" }).click();
  await rows.nth(1).locator(".series-default-badge").waitFor();
  assert.deepEqual(await page.evaluate(() => window.seriesCalls.at(-1)), [
    "setDefault",
    "fixture-two",
  ]);
  await rows.nth(1).getByRole("button", { name: "Move Another Story up" }).click();
  await page.waitForFunction(
    () => document.querySelector("[data-series-row] h3")?.textContent === "Another Story",
  );
  assert.deepEqual(await page.evaluate(() => window.seriesCalls.at(-1)), [
    "reorder",
    "series",
    ["fixture-two", "fixture-one", "fixture-hidden"],
    "",
  ]);
  await rows.first().locator("[draggable]").dragTo(rows.nth(2));
  await page.waitForFunction(
    () => document.querySelector("[data-series-row] h3")?.textContent === "A Story to Remember",
  );
  await rows.first().getByRole("switch").click();
  await rows.first().locator('[aria-checked="false"]').waitFor();
  assert.deepEqual(await page.evaluate(() => window.seriesCalls.at(-1)), [
    "setVisible",
    "series",
    "fixture-one",
    false,
  ]);
  await menu(2);
  await page.getByRole("button", { name: "Delete series…" }).click();
  await page
    .getByRole("dialog", { name: "Delete Another Story?" })
    .getByRole("button", { name: "Cancel" })
    .click();
  assert.equal(await rows.count(), 3);
  await tab("Episodes").click();
  const group = page.locator(".series-admin-group").filter({ hasText: "A Story to Remember" });
  await group.locator("summary").click();
  assert.equal(await listThumbnails.count(), 0);
  assert.match(
    await group.locator("[data-series-row]").first().innerText(),
    /Air date 1 Sept? 2026/,
  );
  await screenshot("episodes");
  await group.locator("[data-add-parent]").click();
  assert.equal(await dialog.locator('[name="series_id"]').inputValue(), "fixture-one");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  for (const name of ["Appearances", "Media", "Moments"]) {
    await tab(name).click();
    await group.locator("summary").click();
    await group.locator("[data-series-row]").first().waitFor();
    assert.equal(await listThumbnails.count(), 0);
    assert.equal(await page.locator("[data-add]").count(), 1);
  }
  await tab("Series").click();
  await page.locator("[data-add]").click();
  await dialog.waitFor();
  assert.equal((await dialog.boundingBox()).width, 920);
  await dialog.getByRole("button", { name: "2 Look" }).click();
  assert.equal(
    await dialog.getByRole("button", { name: "2 Look" }).getAttribute("aria-current"),
    "location",
  );
  await screenshot("editor-desktop");
  const png = await page.evaluate(
    () => document.createElement("canvas").toDataURL("image/png").split(",")[1],
  );
  await dialog
    .locator('input[type="file"][aria-label="Banner image"]')
    .setInputFiles({
      name: "banner.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await page
    .getByRole("dialog", { name: "Adjust image" })
    .getByRole("button", { name: "Use image" })
    .click();
  const dimensions = await dialog.locator("[data-banner-preview] img").evaluate(async (img) => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  assert.deepEqual(dimensions, [1600, 400]);
  await dialog.getByRole("button", { name: "Remove banner image" }).click();
  assert.equal(await dialog.locator('[name="banner_url"]').inputValue(), "");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  for (const width of [834, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await screenshot(String(width));
  }
  await menu(0);
  assert.equal(await listThumbnails.count(), 0);
  assert.equal(await page.getByRole("button", { name: "Move up", exact: true }).isDisabled(), true);
  await screenshot("options-mobile");
  await page.getByRole("button", { name: /Move down/ }).click();
  await page.waitForFunction(
    () => document.querySelector("[data-series-row] h3")?.textContent === "Hidden Story",
  );
  assert.equal(await title(1), "A Story to Remember");
  await page.locator("[data-add]").click();
  await dialog.waitFor();
  assert.equal((await dialog.boundingBox()).width, 390);
  assert.equal((await dialog.boundingBox()).height, 844);
  assert.deepEqual(
    await dialog
      .locator("[data-editor-section]")
      .evaluateAll((sections) => sections.map((section) => section.open)),
    [true, true, true, true, false, false],
  );
  await screenshot("editor-mobile");
  await dialog.locator('[name="title_en"]').fill("New archive story");
  await dialog.locator('[name="slug"]').fill("new-archive-story");
  assert.equal(await dialog.locator("[data-preview-title]").textContent(), "New archive story");
  assert.equal(await dialog.locator(".series-contrast").textContent(), "✓ Good contrast");
  page.once("dialog", (prompt) => prompt.dismiss());
  await dialog.getByRole("button", { name: "Cancel" }).click();
  assert.equal(await dialog.count(), 1);
  await dialog.getByRole("button", { name: "Save Series" }).click();
  await dialog.waitFor({ state: "detached" });
  const saved = await page.evaluate(() => window.seriesCalls.find((call) => call[0] === "save"));
  assert.equal(saved[2].slug, "new-archive-story");
  assert.equal(saved[2].visible, false);
  assert.deepEqual(saved[3], { cast: [], links: [] });
  await page.getByRole("heading", { name: "New archive story" }).waitFor();
  const lastIndex = (await rows.count()) - 1;
  await menu(lastIndex);
  await page.getByRole("button", { name: "Delete series…" }).click();
  await page
    .getByRole("dialog", { name: /^Delete / })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page.waitForFunction(() => window.seriesCalls.at(-1)?.[0] === "remove");
  await tab("Episodes").click();
  await group.locator("summary").waitFor();
  if (!(await group.evaluate((section) => section.open))) await group.locator("summary").click();
  await screenshot("episodes-mobile");
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  const dashboardUrl = page.url();
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  await page.getByRole("link", { name: "Series", exact: true }).click();
  const seriesUrl = page.url();
  await page.locator("[data-add]").click();
  await dialog.locator('[name="title"]').fill("Draft episode");
  const refuseBack = page.waitForEvent("dialog").then((prompt) => prompt.dismiss());
  await page.goBack();
  await refuseBack;
  await page.waitForURL(seriesUrl);
  assert.equal(await dialog.locator('[name="title"]').inputValue(), "Draft episode");
  const acceptBack = page.waitForEvent("dialog").then((prompt) => prompt.accept());
  await page.goBack();
  await acceptBack;
  await dialog.waitFor({ state: "detached" });
  await page.waitForURL(dashboardUrl);
  await page.goForward();
  await group.locator("summary").waitFor();
  if (!(await group.evaluate((section) => section.open))) await group.locator("summary").click();
  await menu(0);
  await page.goBack();
  await page.locator(".series-options").waitFor({ state: "detached" });
  await page.waitForURL(dashboardUrl);
  assert.deepEqual(errors, []);
});
