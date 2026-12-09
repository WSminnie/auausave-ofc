const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require("playwright");

test("Calendar responsive layout and mobile form preserve desktop and save contracts", async (t) => {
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
    if(innerWidth<1280&&!db.artists.some(a=>a.id==='AT04'))db.artists.push({id:'AT04',name:'MHIIPREAW',nickname:'MHIIPREAW',initial:'MP',bio:''});
    db.masterData.types=[['event','Event'],['live','Live'],['series','Series'],['private','Private'],['other','Other'],['dexx','DEXX'],['concert','Concert'],['series_broadcast','Series Broadcast'],['program','Program / Show']].map(([id,label])=>({id,label}));
    db.events=[{id:'cal-today',title:'MR. FANBOY FANMEET in JAPAN – Special Autograph Session',date:'2026-12-04',artistId:'duo',artistIds:['duo'],type:'Event | Series',place:'11.30 AM (GMT+9) | TOKYO FM HALL',participation:{access:['open'],gifts:true}},
    ...Array.from({length:5},(_,i)=>({id:'cal-next-'+i,title:'MR. FANBOY FANMEET in JAPAN Round '+(i+1),date:'2026-12-05',artistId:i%2?'save':'duo',artistIds:[i%2?'save':'duo'],type:i%2?'Live':'Event',place:'1 PM | TTF Hall 1000 (GMT+9)'})),
    {id:'cal-other',title:'THE MALL LIFESTORE THE GREAT HAPPY NEW YEAR',date:'2026-12-07',artistId:'auau',artistIds:['auau'],type:'Event',place:'TBC | The Mall Bangkapi'}];
    ensureHomePageSettings();ensureLocalizationSettings();
    window.fixtureSaves=[];window.fixtureFailSave=false;
    window.auausaveDB={session:async()=>({data:{session:{user:{email:'preview@example.test'}}}}),save:async(data)=>{if(window.fixtureFailSave)throw Error('Fixture offline');window.fixtureSaves.push(structuredClone(data));return data;}};
    adminAuthenticated=true;adminDatabaseLoaded=true;currentAdminEmail='preview@example.test';adminDatabaseStatus=AdminChromeText.status.saved;
    adminTab='events';adminMonth='2026-12';adminSelectedDate='2026-12-04';adminEventFilter='all';adminTypeFilter='all';requestAdminAccess=async()=>admin();admin();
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
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-12-04T05:00:00Z") });
  await page.route(/https:\/\//, (route) =>
    process.argv.includes("--visual-fonts") &&
    /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(route.request().url())
      ? route.continue()
      : route.abort(),
  );
  await page.goto("http://127.0.0.1:" + server.address().port + "/admin/?tab=events");
  await page.waitForSelector(".admin-calendar-main").catch(async (error) => {
    console.log("Fixture errors", errors, await page.locator("#app").innerText());
    throw error;
  });
  await page.evaluate(() => document.documentElement.classList.remove("initial-route-loading"));
  const snapshot = async () => ({
    html: await page.locator(".admin-calendar-main").innerHTML(),
    form: await page.locator("#modal").innerHTML(),
    bounds: await page
      .locator(".calendar-planner-shell,.admin-planner-day,#modal .modal")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        }),
      ),
    save: await page.evaluate(() => submitForm.toString()),
  });
  const baselineFile = path.join(root, "tmp/calendar-desktop-baseline.json");
  await page.evaluate(() => openForm("events"));
  if (process.argv.includes("--baseline")) {
    fs.writeFileSync(baselineFile, JSON.stringify(await snapshot()));
    await page.screenshot({ path: path.join(root, "tmp/calendar-desktop-form-before.png") });
    await page.evaluate(() => closeModal());
    await page.screenshot({
      path: path.join(root, "tmp/calendar-desktop-before.png"),
      fullPage: true,
    });
    return;
  }
  await t.test("1440 desktop calendar and event popup remain unchanged", async () => {
    if (fs.existsSync(baselineFile)) {
      const actual = await snapshot(),
        expected = JSON.parse(fs.readFileSync(baselineFile, "utf8"));
      for (const value of [actual, expected])
        value.html = await page.evaluate((html) => {
          const template = document.createElement("template");
          template.innerHTML = html;
          template.content.querySelector(".admin-global-header")?.remove();
          return template.innerHTML;
        }, value.html);
      // The recorded geometry uses local fallback fonts; visual capture loads web fonts.
      if (process.argv.includes("--visual-fonts")) {
        delete actual.bounds;
        delete expected.bounds;
      }
      assert.deepEqual(actual, expected);
    }
    await page.evaluate(() => closeModal());
  });
  await t.test("834 tablet calendar uses 84px cells and two panels below", async () => {
    await page.setViewportSize({ width: 834, height: 1194 });
    await page.reload();
    await page.waitForSelector(".admin-calendar-main");
    const cell = await page.locator(".admin-planner-day").first().boundingBox();
    assert.equal(cell.height, 84);
    const calendar = await page.locator(".calendar-planner-main").boundingBox(),
      rail = await page.locator(".calendar-day-rail").boundingBox();
    assert.ok(rail.y >= calendar.y + calendar.height);
    const selected = await page.locator(".calendar-selected-panel").boundingBox(),
      upcoming = await page.locator(".calendar-upcoming-panel").boundingBox();
    assert.equal(selected.y, upcoming.y);
    assert.equal(await page.locator(".calendar-upcoming-panel .planner-upcoming").count(), 3);
    const excel = page.getByRole("button", { name: "วางตารางงานจาก Excel", exact: true });
    assert.equal((await excel.boundingBox()).width, 48);
    assert.ok(await excel.getAttribute("title"));
    await page.screenshot({ path: path.join(root, "tmp/calendar-tablet.png"), fullPage: true });
  });
  await t.test(
    "390 mobile calendar has accessible day dots, filters and full row links",
    async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await page.waitForSelector(".admin-calendar-main");
      assert.equal(await page.locator(".calendar-management-head h1").innerText(), "CALENDAR");
      assert.equal(
        await page.locator('.sidebar [aria-current="page"]').getAttribute("data-admin-tab"),
        "events",
      );
      const day = page.locator('[data-calendar-date="2026-12-05"]');
      assert.equal((await day.boundingBox()).height, 52);
      assert.match(await day.getAttribute("aria-label"), /5 ธันวาคม.*5 งาน/);
      assert.equal(await day.locator(".planner-event-dot").count(), 3);
      assert.match(await day.innerText(), /\+2/);
      await page.screenshot({ path: path.join(root, "tmp/calendar-mobile.png"), fullPage: true });
      assert.ok(
        await page
          .locator(".calendar-responsive-filters")
          .evaluate((el) => el.scrollWidth > el.clientWidth),
      );
      assert.ok(await page.locator(".planner-upcoming").first().getAttribute("href"));
      assert.equal((await page.locator(".calendar-fab").boundingBox()).height, 56);
      await page.screenshot({ path: path.join(root, "tmp/calendar-mobile.png"), fullPage: true });
      await day.click();
      assert.match(await page.locator(".calendar-selected-panel").innerText(), /5 ธันวาคม/);
      await page.locator('[data-calendar-date="2026-12-06"]').click();
      assert.match(
        await page.locator(".calendar-selected-panel").innerText(),
        /ยังไม่มีงานในวันนี้/,
      );
      await page
        .locator(".calendar-selected-panel")
        .getByRole("button", { name: "+ เพิ่มงาน", exact: true })
        .click();
      assert.equal(await page.locator('#modal [name="date"]').inputValue(), "2026-12-06");
    },
  );
  await t.test(
    "mobile event form is fullscreen with inline validation and accessible chips",
    async () => {
      const modal = page.locator("#modal");
      const box = await modal.locator(".modal").boundingBox();
      assert.equal(box.x, 0);
      assert.equal(box.y, 0);
      assert.equal(box.width, 390);
      assert.equal(box.height, 844);
      assert.equal((await modal.locator(".modal-head").boundingBox()).height, 56);
      assert.equal(
        await modal.locator("fieldset.event-artist-picker legend").innerText(),
        "ศิลปิน *",
      );
      assert.equal(await modal.locator("[data-mobile-event-type][aria-pressed]").count(), 9);
      await page.screenshot({ path: path.join(root, "tmp/calendar-mobile-form.png") });
      await modal.getByRole("button", { name: "บันทึกข้อมูล", exact: true }).click();
      assert.ok((await modal.locator(".mobile-field-error").count()) >= 3);
      assert.equal(await page.evaluate(() => window.fixtureSaves.length), 0);
      assert.equal((await modal.locator(".modal").boundingBox()).y, 0);
      assert.equal(await modal.locator('[name="title"]').getAttribute("aria-invalid"), "true");
      assert.equal(
        await modal.locator('[name="title"]').evaluate((el) => el === document.activeElement),
        true,
      );
      assert.ok(
        await modal
          .locator('[name="title"]')
          .evaluate((el) => parseFloat(getComputedStyle(el).fontSize) >= 16),
      );
      await modal.locator('[name="title"]').fill("Mobile created event");
      await modal.locator('[name="eventArtistIds"]').first().check();
      await modal
        .locator("[data-mobile-event-type]")
        .filter({ hasText: /^Event$/ })
        .click();
      assert.equal(await modal.locator('[name="eventType"][value="Event"]').isChecked(), true);
    },
  );
  await t.test(
    "dirty form dismissal confirms and original submit saves mobile values",
    async () => {
      const modal = page.locator("#modal");
      const cancelDialog = page.waitForEvent("dialog").then((dialog) => {
        assert.equal(dialog.type(), "confirm");
        return dialog.dismiss();
      });
      await modal.getByRole("button", { name: "ปิด", exact: true }).click();
      await cancelDialog;
      assert.equal(await modal.count(), 1);
      await modal.getByRole("button", { name: "บันทึกข้อมูล", exact: true }).click();
      await modal.waitFor({ state: "detached" });
      await page.waitForFunction(() => window.fixtureSaves.length > 0);
      const saved = await page.evaluate(() =>
        db.events.find((e) => e.title === "Mobile created event"),
      );
      assert.equal(saved.date, "2026-12-06");
      assert.equal(saved.type, "Event");
      assert.equal(saved.artistIds.length, 1);
      await page.evaluate(() =>
        openForm("events", db.events.find((e) => e.title === "Mobile created event").id),
      );
      await page.locator('#modal [name="title"]').fill("Mobile edited event");
      await page
        .locator("#modal")
        .getByRole("button", { name: "บันทึกข้อมูล", exact: true })
        .click();
      await page.locator("#modal").waitFor({ state: "detached" });
      assert.ok(
        await page.evaluate(() => db.events.some((e) => e.title === "Mobile edited event")),
      );
    },
  );
  await t.test(
    "clean cancel, dirty Escape, month selection and breakpoint edges work",
    async () => {
      await page.evaluate(() => openAdminEventForDate("2026-12-06"));
      await page.locator("#modal").getByRole("button", { name: "ยกเลิก", exact: true }).click();
      assert.equal(await page.locator("#modal").count(), 0);
      await page.evaluate(() => openForm("events"));
      await page.locator('#modal [name="title"]').fill("Unsaved");
      const accepted = page.waitForEvent("dialog").then((dialog) => dialog.accept());
      await page.keyboard.press("Escape");
      await accepted;
      assert.equal(await page.locator("#modal").count(), 0);
      await page.locator(".calendar-responsive-month").click();
      await page.locator("#calendar-month-sheet input").fill("2027-01");
      await page
        .locator("#calendar-month-sheet")
        .getByRole("button", { name: "เลือกเดือนนี้" })
        .click();
      assert.equal(await page.evaluate(() => adminMonth), "2027-01");
      for (const width of [320, 390, 767, 768, 834, 1279, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => admin());
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          `overflow at ${width}`,
        );
      }
      assert.deepEqual(errors, []);
    },
  );
  await t.test(
    "open form preserves draft and restores original desktop presentation across breakpoints",
    async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => {
        adminTab = "events";
        admin();
        openAdminEventForDate("2026-12-06");
      });
      await page.locator('#modal [name="title"]').fill("Draft on resize");
      await page
        .locator("#modal [data-mobile-event-type]")
        .filter({ hasText: /^Event$/ })
        .click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForFunction(
        () => !document.querySelector("#modal").classList.contains("mobile-schedule-form"),
      );
      assert.equal(await page.locator('#modal [name="title"]').inputValue(), "Draft on resize");
      assert.equal(await page.locator("#modal [data-mobile-event-type]").count(), 0);
      assert.equal(await page.locator("#app").getAttribute("inert"), null);
      assert.equal(await page.locator("#modal form").evaluate((form) => form.noValidate), false);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator("#modal.mobile-schedule-form").waitFor();
      assert.equal(await page.locator('#modal [name="title"]').inputValue(), "Draft on resize");
      const accepted = page.waitForEvent("dialog").then((dialog) => dialog.accept());
      await page.locator("#modal").getByRole("button", { name: "ยกเลิก", exact: true }).click();
      await accepted;
    },
  );
  await t.test("broadcast-only edits are dirty and browser Back respects dismissal", async () => {
    await page.evaluate(() => {
      history.pushState(null, "", "/admin/?tab=dashboard");
      adminTab = "dashboard";
      admin();
      history.pushState(null, "", "/admin/?tab=events");
      adminTab = "events";
      admin();
      db.masterData.series.push({ id: "cal-series", label: "Test series", broadcasts: [] });
      db.events.push({
        id: "cal-broadcast",
        date: "2026-12-08",
        title: "Test series · EP.1",
        type: "Series Broadcast",
        scheduleType: "series_broadcast",
        seriesId: "cal-series",
        episode: 1,
        broadcasts: [{ mode: "live", channel: "Channel 1", time: "20:00", watchUrl: "" }],
        artistIds: [],
      });
      openForm("events", "cal-broadcast");
    });
    await page.locator("#modal [data-broadcast-channel]").fill("Edited channel");
    const rejected = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await page.locator("#modal").getByRole("button", { name: "ปิด", exact: true }).click();
    await rejected;
    assert.equal(await page.locator("#modal").count(), 1);
    const url = page.url();
    const stay = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
    await page.goBack();
    await stay;
    await page.waitForURL(url);
    assert.equal(page.url(), url);
    assert.equal(await page.locator("#modal").count(), 1);
    const leave = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await page.goBack();
    await leave;
    await page.locator("#modal").waitFor({ state: "detached" });
    assert.equal(await page.locator("#app").getAttribute("inert"), null);
    assert.equal(
      await page.evaluate(() =>
        document.documentElement.classList.contains("mobile-schedule-open"),
      ),
      false,
    );
  });
  await t.test(
    "new broadcast draft keeps custom channel and time instead of Master defaults on resize",
    async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => {
        adminTab = "events";
        admin();
        db.masterData.series.find((s) => s.id === "cal-series").broadcasts = [
          { channel: "Master channel", time: "20:00", mode: "live", watchUrl: "" },
        ];
        openAdminEventForDate("2026-12-08");
      });
      await page
        .locator("#modal [data-mobile-event-type]")
        .filter({ hasText: /^Series Broadcast$/ })
        .click();
      await page.locator('#modal [name="seriesId"]').selectOption("cal-series");
      await page.locator("#modal [data-broadcast-channel]").fill("Custom draft channel");
      await page.locator("#modal [data-broadcast-time]").fill("9:30 PM");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForFunction(
        () => !document.querySelector("#modal").classList.contains("mobile-schedule-form"),
      );
      assert.equal(
        await page.locator("#modal [data-broadcast-channel]").inputValue(),
        "Custom draft channel",
      );
      assert.equal(await page.locator("#modal [data-broadcast-time]").inputValue(), "9:30 PM");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator("#modal.mobile-schedule-form").waitFor();
      assert.equal(
        await page.locator("#modal [data-broadcast-channel]").inputValue(),
        "Custom draft channel",
      );
      const accepted = page.waitForEvent("dialog").then((dialog) => dialog.accept());
      await page.locator("#modal").getByRole("button", { name: "ยกเลิก", exact: true }).click();
      await accepted;
    },
  );
});
