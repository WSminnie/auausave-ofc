const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require("playwright");

test("admin sidebar navigation, persistence, badge and responsive drawer", async (t) => {
  const root = path.resolve(__dirname, "..");
  fs.mkdirSync(path.join(root, "tmp"), { recursive: true });
  let html = fs
    .readFileSync(path.join(root, "index.html"), "utf8")
    .replace(
      /<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^\"]*|supabase-[^\"]*)"[^>]*><\/script>/g,
      "",
    );
  html = html.replace(
    "</body>",
    `<script>
    window.auausaveDB = {session: async () => ({data:{session:{user:{email:'preview@example.test'}}}})};
    adminAuthenticated=true; adminDatabaseLoaded=true; adminDatabaseStatus=AdminChromeText.status.saved;
    currentAdminEmail='preview@example.test';
    window.sidebarAuthChecks=0;
    requestAdminAccess=async()=>{window.sidebarAuthChecks++;admin();};
    dashYearFrom=2026;dashYearTo=2026;dashMonthFrom=1;dashMonthTo=12;
    db.events=[
      {id:'sidebar-past',title:'Past event',date:'2026-01-01',type:'event',artistId:'duo',place:'Bangkok'},
      {id:'sidebar-next',title:'Next event',date:'2026-12-05',type:'event',artistId:'duo',place:'Bangkok'},
      {id:'sidebar-future',title:'Future event',date:'2027-01-01',type:'event',artistId:'duo',place:'Bangkok'}
    ];
    admin();
  </script></body>`,
  );
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/admin/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html);
      return;
    }
    const file = path.resolve(root, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader(
        "Content-Type",
        file.endsWith(".css")
          ? "text/css"
          : file.endsWith(".js")
            ? "text/javascript"
            : "application/octet-stream",
      );
      res.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const browser = await chromium.launch({
    headless: true,
    channel: process.platform === "win32" ? "msedge" : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.clock.install({ time: new Date("2026-12-04T05:00:00Z") });
  const setViewportSize = async (viewport) => {
    await page.setViewportSize(viewport);
    await page.waitForFunction(() => {
      const sidebar = document.querySelector(".admin-sidebar");
      return (
        sidebar &&
        !adminSidebarDrawerOpen &&
        sidebar.classList.contains("is-collapsed") === adminSidebarIsCollapsed()
      );
    });
  };
  await page.route(/https:\/\//, (route) => {
    if (
      process.argv.includes("--visual-fonts") &&
      /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(route.request().url())
    )
      return route.continue();
    return route.abort();
  });
  const base = `http://127.0.0.1:${server.address().port}/admin/`;
  await page.goto(base);
  await page.waitForSelector(".dashboard-main");
  await page.evaluate(() => document.documentElement.classList.remove("initial-route-loading"));
  const content = () =>
    page.locator(".admin-main").evaluate((el) => {
      const copy = el.cloneNode(true);
      copy
        .querySelectorAll(
          ".admin-global-header,[data-sidebar-open],.admin-range-summary,.admin-type-cards",
        )
        .forEach((el) => el.remove());
      return copy.innerHTML;
    });
  const baselinePath = path.join(root, "tmp/admin-sidebar-main-before.json");
  if (process.argv.includes("--baseline")) {
    fs.writeFileSync(baselinePath, JSON.stringify(await content()));
    await page.screenshot({ path: path.join(root, "tmp/admin-sidebar-before.png") });
    return;
  }
  await t.test("all menus are grouped links with distinct icons and active state", async () => {
    assert.equal(await page.locator('nav[aria-label="Admin menu"]').count(), 1);
    assert.equal(await page.locator('nav[aria-label="Admin menu"] a').count(), 12);
    assert.equal(await page.locator('.sidebar [aria-current="page"]').innerText(), "Dashboard");
    assert.equal(await page.locator(".admin-sidebar-group-title").count(), 4);
    const icons = await page
      .locator(".side-nav .admin-sidebar-link svg")
      .evaluateAll((els) => els.map((el) => el.innerHTML));
    assert.equal(new Set(icons).size, 12);
  });
  await t.test("dashboard content and header remain identical", async () => {
    if (fs.existsSync(baselinePath)) {
      const expected = await page.evaluate(
        (html) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          template.content.querySelector(".admin-global-header")?.remove();
          return template.innerHTML;
        },
        JSON.parse(fs.readFileSync(baselinePath, "utf8")),
      );
      assert.equal(await content(), expected);
    }
    await page.screenshot({ path: path.join(root, "tmp/admin-sidebar-desktop-top.png") });
  });
  await t.test("badge matches filtered Dashboard upcoming count, including zero", async () => {
    assert.equal(
      await page.locator(".admin-sidebar-badge").innerText(),
      await page.locator(".dashboard-stats article:nth-child(2) b").innerText(),
    );
    await page.evaluate(() => setDashboardRange("monthTo", 1));
    assert.equal(await page.locator(".admin-sidebar-badge:visible").count(), 0);
    await page.evaluate(() => setDashboardRange("monthTo", 12));
    await page.evaluate(() => {
      db.siteSettings.dashboardTypeCounting ||= {};
      db.siteSettings.dashboardTypeCounting.event = false;
      dashboardAdmin();
    });
    assert.equal(await page.locator(".admin-sidebar-badge:visible").count(), 0);
    await page.evaluate(() => {
      db.siteSettings.dashboardTypeCounting.event = true;
      db.events.push({
        id: "sidebar-refreshed",
        title: "Refreshed data",
        date: "2026-12-06",
        type: "event",
        artistId: "duo",
        place: "Bangkok",
      });
      dashboardAdmin();
    });
    assert.equal(await page.locator(".admin-sidebar-badge").innerText(), "2");
    assert.equal(
      await page.locator(".admin-sidebar-badge").innerText(),
      await page.locator(".dashboard-stats article:nth-child(2) b").innerText(),
    );
  });
  await t.test("sidebar fills viewport at bottom and collapse persists", async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.screenshot({ path: path.join(root, "tmp/admin-sidebar-desktop.png") });
    const rect = await page.locator(".sidebar").boundingBox();
    assert.equal(rect.y, 0);
    assert.equal(rect.height, 900);
    assert.equal(rect.width, 248);
    await page.getByRole("button", { name: "Collapse menu", exact: true }).click();
    assert.equal((await page.locator(".sidebar").boundingBox()).width, 76);
    await page.screenshot({ path: path.join(root, "tmp/admin-sidebar-collapsed.png") });
    await page.reload();
    await page.waitForSelector(".dashboard-main");
    assert.equal((await page.locator(".sidebar").boundingBox()).width, 76);
    await page.getByRole("button", { name: "Expand menu", exact: true }).click();
  });
  await t.test("links navigate, reload and browser back restore active page", async () => {
    await page.locator('.sidebar a[data-admin-tab="events"]').click();
    assert.equal(await page.evaluate(() => window.sidebarAuthChecks), 0);
    assert.equal(
      await page.locator('.sidebar [aria-current="page"]').getAttribute("data-admin-tab"),
      "events",
    );
    await page.reload();
    await page.waitForSelector(".admin-calendar-main");
    assert.equal(
      await page.locator('.sidebar [aria-current="page"]').getAttribute("data-admin-tab"),
      "events",
    );
    await setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.goBack();
    await page.waitForSelector(".dashboard-main");
    assert.equal(new URL(page.url()).searchParams.get("tab"), null);
    assert.equal(await page.locator(".sidebar").isVisible(), false);
    await setViewportSize({ width: 1440, height: 900 });
  });
  await t.test("active Artist returns to directory", async () => {
    await page.locator('.sidebar a[data-admin-tab="artists"]').click();
    await page.evaluate(() => {
      artistManagerArtistId = db.artists[0].id;
      admin();
    });
    await page.locator('.sidebar a[data-admin-tab="artists"]').click();
    assert.equal(await page.evaluate(() => artistManagerArtistId), "");
    await page.locator('.sidebar a[data-admin-tab="dashboard"]').click();
  });
  await t.test("tablet defaults to 76px rail and expands over content", async () => {
    await setViewportSize({ width: 834, height: 1194 });
    await page.reload();
    await page.waitForSelector(".dashboard-main");
    assert.equal((await page.locator(".sidebar").boundingBox()).width, 76);
    const link = await page.locator(".side-nav a").first().boundingBox();
    assert.equal(link.width, 48);
    assert.equal(link.height, 44);
    const chart = await page.locator(".chart-panel").boundingBox(),
      artists = await page.locator(".path-panel").boundingBox();
    assert.equal(chart.y, artists.y);
    assert.ok(Math.abs(chart.width / artists.width - 1.5) < 0.03);
    const fields = await page
      .locator(".dash-filter-fields select,.dash-filter-fields button")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom));
    assert.ok(fields.every((y) => Math.abs(y - fields[0]) < 2));
    await page.screenshot({
      path: path.join(root, "tmp/admin-responsive-tablet.png"),
      fullPage: true,
    });
    const before = await page.locator(".admin-main").boundingBox();
    await page.getByRole("button", { name: "Expand menu", exact: true }).click();
    assert.equal((await page.locator(".sidebar").boundingBox()).width, 248);
    assert.equal((await page.locator(".admin-main").boundingBox()).x, before.x);
    assert.equal((await page.locator(".admin-main").boundingBox()).width, before.width);
    await page.screenshot({ path: path.join(root, "tmp/admin-responsive-tablet-overlay.png") });
    await page.keyboard.press("Escape");
    assert.equal((await page.locator(".sidebar").boundingBox()).width, 76);
    await page.locator('.sidebar a[data-admin-tab="events"]').click();
    await page.getByRole("button", { name: "Expand menu", exact: true }).click();
    await page.goBack();
    await page.waitForSelector(".dashboard-main");
    assert.equal(
      await page.locator('.sidebar [aria-current="page"]').getAttribute("data-admin-tab"),
      "dashboard",
    );
  });
  await t.test(
    "mobile drawer traps focus and closes on Escape, backdrop and navigation",
    async () => {
      await setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.locator(".sidebar").isVisible(), false);
      const open = page.getByRole("button", { name: "Open menu" });
      assert.equal((await page.locator(".admin-mobile-header").boundingBox()).height, 60);
      await open.click();
      assert.equal(await page.locator(".sidebar").isVisible(), true);
      assert.equal((await page.locator(".sidebar").boundingBox()).width, 304);
      assert.equal(
        await page.locator(".admin-sidebar-account-email").innerText(),
        "preview@example.test",
      );
      await page.screenshot({ path: path.join(root, "tmp/admin-sidebar-mobile-drawer.png") });
      assert.equal(await page.locator(".admin-main").getAttribute("inert"), "");
      const scrollY = await page.evaluate(() => window.scrollY);
      await page.mouse.move(370, 500);
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => window.scrollY), scrollY);
      await page.keyboard.press("Shift+Tab");
      assert.equal(
        await page.evaluate(() => document.activeElement.closest(".sidebar") !== null),
        true,
      );
      await page.keyboard.press("Escape");
      assert.equal(await page.locator(".sidebar").isVisible(), false);
      assert.equal(await open.evaluate((el) => el === document.activeElement), true);
      await open.click();
      await page.locator(".admin-sidebar-backdrop").click({ position: { x: 380, y: 400 } });
      assert.equal(await page.locator(".sidebar").isVisible(), false);
      await open.click();
      await page.locator('.sidebar a[data-admin-tab="master"]').click();
      assert.equal(await page.locator(".sidebar").isVisible(), false);
      await page.waitForFunction(() => document.activeElement.matches("[data-sidebar-open]"));
      await open.click();
      await page.locator('.sidebar a[data-admin-tab="master"]').click();
      await page.waitForFunction(() => document.activeElement.matches("[data-sidebar-open]"));
      await page.screenshot({ path: path.join(root, "tmp/admin-sidebar-mobile.png") });
    },
  );
  await t.test("every mobile destination keeps a working menu opener", async () => {
    for (const tab of [
      "dashboard",
      "analytics",
      "events",
      "series",
      "timeline",
      "projects",
      "artists",
      "presenters",
      "awards",
      "fanbases",
      "pagecontent",
      "master",
    ]) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.locator(`.sidebar a[data-admin-tab="${tab}"]`).click();
      // The lazy Series editor replaces its loading shell when its scripts arrive.
      if (tab === "series") await page.locator(".series-admin [data-series-manager]").waitFor();
      await page.getByRole("button", { name: "Open menu" }).waitFor({ state: "visible" });
      assert.equal(
        await page.locator('.sidebar [aria-current="page"]').getAttribute("data-admin-tab"),
        tab,
      );
    }
    await setViewportSize({ width: 768, height: 900 });
    assert.equal((await page.locator(".sidebar").boundingBox()).width, 76);
    assert.equal(await page.getByRole("button", { name: "Open menu" }).isVisible(), false);
  });
  await t.test(
    "all admin pages use English chrome on desktop, rail and mobile drawer",
    async () => {
      for (const width of [1440, 834, 390]) {
        await setViewportSize({ width, height: 900 });
        for (const tab of [
          "dashboard",
          "analytics",
          "events",
          "series",
          "timeline",
          "projects",
          "artists",
          "presenters",
          "awards",
          "fanbases",
          "pagecontent",
          "master",
        ]) {
          await page.evaluate((tab) => {
            adminTab = tab;
            admin();
          }, tab);
          await page.locator(".admin-sidebar").waitFor({ state: "attached" });
          const thai = await page
            .locator(
              ".admin-sidebar,.admin-mobile-header,.admin-global-header,.admin-sidebar-backdrop",
            )
            .evaluateAll((roots) =>
              roots
                .flatMap((root) => [root, ...root.querySelectorAll("*")])
                .flatMap((el) => [
                  el.textContent,
                  el.getAttribute("aria-label"),
                  el.getAttribute("title"),
                ])
                .filter((text) => text && /[\u0E00-\u0E7F]/.test(text)),
            );
          assert.deepEqual(thai, [], `${tab} at ${width}px`);
          assert.equal(await page.locator('nav[aria-label="Admin menu"]').count(), 1);
          assert.deepEqual(await page.locator(".admin-sidebar-group-title").allTextContents(), [
            "Overview",
            "Schedule & Events",
            "People & Works",
            "Website & System",
          ]);
          if (width === 390) {
            await page.getByRole("button", { name: "Open menu", exact: true }).click();
            await page.locator(".admin-sidebar-close").click();
          }
        }
      }
      await page.evaluate(() => {
        currentAdminEmail = "";
        admin();
      });
      assert.equal(
        await page.locator(".admin-mobile-header .admin-avatar").getAttribute("aria-label"),
        "Administrator",
      );
      await page.evaluate(() => {
        currentAdminEmail = "preview@example.test";
        admin();
      });
    },
  );
  await t.test("mobile filter sheet changes the shared range and restores focus", async () => {
    await setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      adminTab = "dashboard";
      admin();
    });
    const summary = page.locator(".admin-range-summary");
    await page.screenshot({
      path: path.join(root, "tmp/admin-responsive-mobile-dashboard.png"),
      fullPage: true,
    });
    await summary.click();
    const sheet = page.getByRole("dialog", { name: "เลือกช่วงเวลา" });
    assert.equal(await sheet.locator("select").count(), 4);
    await page.screenshot({ path: path.join(root, "tmp/admin-responsive-mobile-sheet.png") });
    await sheet.locator('[data-range="monthTo"]').selectOption("1");
    await sheet.getByRole("button", { name: "ใช้ช่วงเวลานี้" }).click();
    assert.equal(await sheet.count(), 0);
    assert.equal(await page.evaluate(() => dashMonthTo), 1);
    assert.equal(await page.locator(".admin-sidebar-badge:visible").count(), 0);
    await page.waitForFunction(() => document.activeElement.matches(".admin-range-summary"));
    await summary.click();
    await page.keyboard.press("Escape");
    assert.equal(await sheet.count(), 0);
    const cards = page.locator(".admin-type-cards");
    assert.ok(await cards.evaluate((el) => el.scrollWidth > el.clientWidth));
    assert.equal((await cards.locator("article").first().boundingBox()).width, 104);
    const stats = await page
      .locator(".dashboard-stats article")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y));
    assert.equal(stats[0], stats[1]);
    await summary.click();
    await page.goBack();
    await sheet.waitFor({ state: "detached" });
    assert.equal(
      await page.evaluate(() =>
        document.documentElement.classList.contains("admin-range-sheet-open"),
      ),
      false,
    );
  });
  await t.test("breakpoint edges preserve layout without horizontal overflow", async () => {
    await page.evaluate(() => {
      adminTab = "dashboard";
      admin();
    });
    for (const width of [320, 375, 390, 767, 768, 834, 1024, 1279, 1280, 1440]) {
      await setViewportSize({ width, height: 900 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `document overflow at ${width}`,
      );
      const main = await page.locator(".admin-main").boundingBox();
      assert.ok(main.x + main.width <= width + 1, `main overflow at ${width}`);
      if (width < 768) {
        const header = await page.locator(".admin-mobile-header").boundingBox();
        assert.equal(header.height, 60);
        const avatar = await page.locator(".admin-mobile-header .admin-avatar").boundingBox();
        assert.ok(avatar.x + avatar.width <= width, `header overflow at ${width}`);
        const top = await page.locator(".dashboard-main .admin-top").boundingBox();
        const action = await page.locator(".dashboard-main .admin-top > .btn").boundingBox();
        assert.ok(action.y + action.height <= top.y + top.height + 1);
      } else if (width < 1280) {
        assert.equal((await page.locator(".sidebar").boundingBox()).width, 76);
        const chart = await page.locator(".chart-panel").boundingBox(),
          artists = await page.locator(".path-panel").boundingBox();
        assert.equal(chart.y, artists.y);
      }
    }
  });
});
