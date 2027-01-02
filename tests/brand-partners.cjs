const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { sourceIndex } = require("./source-section.cjs");

function page(presenters, sections, presenterArtistIds = {}) {
  const c = vm.createContext({
    window: {},
    Intl,
    Date,
    db: { presenters, artists: ["AT01", "AT02", "AT03", "AT04"].map(id => ({ id })), siteSettings: { presenterDates: {}, presenterArtistIds } },
    escapePageText: (v) => String(v).replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`),
    canonicalArtistId: (id) => id,
    sortedArtists: () => ["AT03", "AT04", "AT01", "AT02"].map((id) => ({ id })),
    artistName: (id) => ({ AT02: "AUAU", AT03: "SAVE", AT04: "MHIIPREAW" })[id] || id,
    pageText: () => ({ title: "BRAND PARTNERS", description: "Text", sections }),
    presenterYears: (items) => [...new Set(items.map((i) => i.year))].sort().reverse(),
    orderedPresentersForYear: (items, year) => items.filter((i) => i.year === year),
    orderedPresenters: () => presenters,
    presenterDateValue: (i) => i.year * 10000 + (i.month || 0) * 100 + (i.day || 0),
  });
  const app = fs.readFileSync("app.js", "utf8");
  vm.runInContext(app.slice(sourceIndex(app, "function presenterArtistIds("), sourceIndex(app, "function presenterArtistLabel(")), c);
  vm.runInContext(fs.readFileSync("presenters/redesign.js", "utf8"), c);
  return c.window.BrandPartners;
}
const item = (id, extra = {}) => ({ id, brand: id, role: "Presenter", artistId: "AT01", year: "2026", ...extra });
const sectionOf = (html, id) => html.match(new RegExp(`<section class="bp-section is-${id}[\\s\\S]*?</section>`))?.[0] || "";

test("groups run newest year first, then the pair, Auau, Save and every other artist", () => {
  const B = page([]);
  const rows = [item("m", { artistId: "AT04" }), item("s", { artistId: "AT03", year: "2025" }), item("a", { artistId: "AT02" }), item("old", { year: "2025" }), item("new")];
  assert.deepEqual(Array.from(B.groups(rows), (g) => `${g.name} ${g.year}`), ["#AUAUSAVE 2026", "AUAU 2026", "MHIIPREAW 2026", "#AUAUSAVE 2025", "SAVE 2025"]);
});
test("a shared presenter appears once under each selected artist using persisted settings", () => {
  const shared = item("shared"), rows = [shared];
  const before = JSON.stringify(rows);
  const B = page(rows, undefined, { shared: ["AT01", "AT04", "AT04"] });
  assert.deepEqual(Array.from(B.groups(rows), group => ({ name: group.name, ids: Array.from(group.items, row => row.id) })), [
    { name: "#AUAUSAVE", ids: ["shared"] },
    { name: "MHIIPREAW", ids: ["shared"] },
  ]);
  assert.equal(JSON.stringify(rows), before, "Grouping does not duplicate or mutate the stored presenter");
});
test("missing categories stay with ambassadors; four works turn on scrolling", () => {
  const three = page([item("a"), ...["x", "y", "z"].map((id) => item(id, { category: "collaboration" }))]).markup();
  assert.match(sectionOf(three, "ambassador"), />a<\/h4>/);
  assert.doesNotMatch(sectionOf(three, "collaboration"), /data-bp-scroll/);
  const four = page(["w", "x", "y", "z"].map((id) => item(id, { category: "collaboration" }))).markup();
  assert.match(sectionOf(four, "collaboration"), /data-bp-scroll/);
  assert.equal(sectionOf(four, "ambassador"), "");
});
test("latest partners use dates from both categories; content and links are safe", () => {
  const html = page([item("a", { month: 1 }), item("b", { month: 2 }), item("c", { month: 3 }), item("<b>new", { month: 9, category: "collaboration", url: "javascript:alert(1)" })]).markup();
  const latest = html.slice(html.indexOf("Latest partners"), html.indexOf("bp-section "));
  assert.match(latest, /&#60;b&#62;new<\/h3>[\s\S]*>c<\/h3>[\s\S]*>b<\/h3>/);
  assert.doesNotMatch(latest, />a<\/h3>/);
  assert.doesNotMatch(html, /javascript:|<b>new/);
});

test("latest partners shorten long roles; section cards keep the full role", () => {
  const html = page([item("a", { role: " Faces of Campaign – MIRACLE C " }), item("b", { role: "Pre-launch Friend" })]).markup();
  const latest = html.slice(html.indexOf("Latest partners"), html.indexOf("bp-section "));
  assert.match(latest, /bp-badge">Faces of Campaign</);
  assert.match(latest, /bp-badge">Pre-launch Friend</);
  assert.match(sectionOf(html, "ambassador"), /MIRACLE C/);
});
test("trusted by uses the same cards as the other sections, and is hidden without any", () => {
  const html = page([item("a"), item("New", { category: "trusted", month: 12 })]).markup();
  assert.match(sectionOf(html, "trusted"), /#AUAUSAVE<span>2026<[\s\S]*bp-badge">Presenter<[\s\S]*>New<\/h4>/);
  assert.doesNotMatch(sectionOf(html, "ambassador"), />New</);
  assert.match(html, /data-bp-jump="trusted">Trusted by</);
  assert.doesNotMatch(page([item("a")]).markup(), /trusted/);
});
test("saved section headings and descriptions are shown safely; empty ones use the defaults", () => {
  const B = page([item("a"), item("t", { category: "trusted" })], { ambassador: { title: "Our <b>brands", description: "Small text" }, trusted: { title: "" } });
  const html = B.markup();
  assert.match(sectionOf(html, "ambassador"), /<h2>Our &#60;b&#62;brands<\/h2><p>Small text<\/p>/);
  assert.match(sectionOf(html, "trusted"), /<h2>TRUSTED BY<\/h2><\/div>/);
  assert.equal((B.adminSections().match(/editSection/g) || []).length, 3);
});

async function database(rows) {
  const tables = new Map([["presenters", rows], ["site_settings", [{ id: "homepage", settings: {} }]]]);
  const client = { from(table) {
    let keep = () => true, single = false, sent;
    const q = {
      select: () => q, order: () => q, delete: () => q, in: () => q,
      eq(k, v) { keep = (r) => r[k] === v; return q; },
      like(k, v) { keep = (r) => r[k]?.startsWith(v.slice(0, -1)); return q; },
      maybeSingle() { single = true; return q; },
      upsert(values) { sent = [].concat(values); if (table === "presenters") client.sent = sent; return q; },
      then(done, fail) {
        const data = (tables.get(table) || []).filter(keep);
        return Promise.resolve({ data: sent ? null : single ? data[0] ?? null : data, error: null }).then(done, fail);
      },
    };
    return q;
  } };
  const c = vm.createContext({ window: { SUPABASE_CONFIG: { url: "t", publishableKey: "t" }, supabase: { createClient: () => client } } });
  vm.runInContext(fs.readFileSync("supabase-db.js", "utf8"), c);
  return { db: c.window.auausaveDB, client };
}
test("category round-trips and an old snapshot cannot reset it", async () => {
  const { db, client } = await database([{ id: "p", brand: "SENKA", category: "collaboration" }]);
  const data = await db.load();
  assert.equal(data.presenters[0].category, "collaboration");
  assert.equal(db.presenterCategoryReady(), true);
  delete data.presenters[0].category;
  await db.save(data);
  assert.equal(client.sent[0].category, "collaboration");
});
test("the trusted category is saved", async () => {
  const { db, client } = await database([{ id: "p", brand: "New", category: "trusted" }]);
  await db.save(await db.load());
  assert.equal(client.sent[0].category, "trusted");
});
test("admin saves still work before the category column exists", async () => {
  const { db, client } = await database([{ id: "p", brand: "SENKA" }]);
  const data = await db.load();
  assert.equal(db.presenterCategoryReady(), false);
  await db.save(data);
  assert.equal("category" in client.sent[0], false);
});

test("trusted presenter forms omit role and color without losing existing values", async (t) => {
  const path = require("node:path");
  const { chromium, webkit, devices } = require("playwright");
  const root = path.resolve(__dirname, "..");
  const origin = "http://127.0.0.1:8899";
  const useWebKit = process.env.BP_BROWSER === "webkit";
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
    .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*|supabase-[^"]*)"[^>]*><\/script>/g, "")
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, "")
    .replace("</body>", `<script>
      db = structuredClone(AUAUSAVE_DATA.seed);
      db.presenters = [
        {id:'existing-trusted',brand:'Existing Trusted',category:'trusted',artistId:'AT01',role:'Saved role',color:'#123456',year:'2026',month:'12',day:'15'},
        {id:'existing-ambassador',brand:'Existing Ambassador',category:'ambassador',artistId:'AT01',role:'Ambassador',color:'#abcdef',year:'2026',month:'12',day:'15'}
      ];
      ensureHomePageSettings(); ensureLocalizationSettings();
      window.fixtureSaves = [];
      window.auausaveDB = {
        session:async()=>({data:{session:{user:{email:'fixture@example.test'}}}}),
        presenterCategoryReady:()=>true,
        save:async data=>{fixtureSaves.push(structuredClone(data));return data;}
      };
      adminAuthenticated=true; adminDatabaseLoaded=true;
      adminTab='presenters'; requestAdminAccess=async()=>admin();
      openForm('presenters');
      document.documentElement.classList.remove('initial-route-loading');
    </script></body>`);
  const browser = await (useWebKit ? webkit : chromium).launch({
    headless: true,
    ...(!useWebKit && process.platform === "win32" ? { channel: "msedge" } : {}),
  });
  t.after(() => browser.close());
  const errors = [], productionRequests = [];
  for (const width of [390, 768, 1440]) {
    await t.test(`${width}px category changes, validation and saving`, async () => {
      const context = await browser.newContext({
        ...(useWebKit ? devices["iPhone 16 Pro Max"] : {}),
        viewport: { width, height: 1000 }, serviceWorkers: "block",
      });
      t.after(() => context.close());
      const page = await context.newPage();
      page.on("pageerror", error => errors.push(error.message));
      await context.route("**/*", route => {
        const url = new URL(route.request().url());
        if (/supabase/i.test(url.hostname)) productionRequests.push(url.href);
        if (url.origin !== origin) return route.abort();
        if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
        const file = path.resolve(root, "." + decodeURIComponent(url.pathname));
        return file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
          ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
      });
      await page.goto(origin + "/admin/");
      const modal = page.locator("#modal"), category = modal.locator('[name="category"]');
      const role = modal.locator('[name="role"]'), color = modal.locator('[name="color"]');
      assert.ok(await role.isVisible()); assert.ok(await color.isVisible());
      await role.fill("Draft role"); await color.fill("#456789");
      await category.selectOption("collaboration");
      assert.ok(await role.isVisible()); assert.ok(await color.isVisible());
      await category.selectOption("trusted");
      assert.equal(await role.isVisible(), false); assert.equal(await color.isVisible(), false);
      assert.ok(await role.isDisabled()); assert.ok(await color.isDisabled());
      assert.deepEqual(await modal.locator("form").evaluate(form => {
        const data = new FormData(form);
        return { role: data.has("role"), color: data.has("color"), validatesRole: form.elements.role.willValidate };
      }), { role: false, color: false, validatesRole: false });
      await category.selectOption("ambassador");
      assert.ok(await role.isVisible()); assert.ok(await color.isVisible());
      assert.equal(await role.inputValue(), "Draft role"); assert.equal(await color.inputValue(), "#456789");
      await role.fill(""); assert.equal(await role.evaluate(input => input.checkValidity()), false);
      await category.selectOption("trusted");
      await modal.locator('[name="brand"]').fill("New Trusted");
      await modal.locator('[name="artistChoice"]').first().check();
      await modal.locator('[name="adminDate"]').fill("2026-12-30");
      await modal.locator('[type="submit"]').click();
      await modal.waitFor({ state: "hidden" });
      await page.waitForFunction(() => fixtureSaves.some(s => s.presenters.some(p => p.brand === "New Trusted")));
      assert.deepEqual(await page.evaluate(() => {
        const item = db.presenters.find(p => p.brand === "New Trusted");
        return { category: item.category, role: Object.hasOwn(item, "role"), color: Object.hasOwn(item, "color") };
      }), { category: "trusted", role: false, color: false });
      await page.evaluate(() => openForm("presenters", "existing-trusted"));
      assert.equal(await role.isVisible(), false); assert.equal(await color.isVisible(), false);
      await modal.locator('[name="brand"]').fill("Existing Trusted edited");
      await modal.locator('[type="submit"]').click();
      await modal.waitFor({ state: "hidden" });
      assert.deepEqual(await page.evaluate(() => {
        const item = db.presenters.find(p => p.id === "existing-trusted");
        return [item.role, item.color];
      }), ["Saved role", "#123456"]);
      await page.evaluate(() => openForm("presenters", "existing-ambassador"));
      assert.ok(await role.isVisible()); assert.ok(await color.isVisible());
      assert.equal(await role.inputValue(), "Ambassador"); assert.equal(await color.inputValue(), "#abcdef");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await context.close();
    });
  }
  assert.deepEqual(errors, []); assert.deepEqual(productionRequests, []);
});
