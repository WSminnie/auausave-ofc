const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function page(presenters, sections) {
  const c = vm.createContext({
    window: {},
    Intl,
    Date,
    db: { presenters, siteSettings: { presenterDates: {} } },
    escapePageText: (v) => String(v).replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`),
    canonicalArtistId: (id) => id,
    sortedArtists: () => ["AT02", "AT03", "AT01", "AT04"].map((id) => ({ id })),
    artistName: (id) => ({ AT02: "AUAU", AT03: "SAVE", AT04: "MHIIPREAW" })[id] || id,
    pageText: () => ({ title: "BRAND PARTNERS", description: "Text", sections }),
    presenterYears: (items) => [...new Set(items.map((i) => i.year))].sort().reverse(),
    orderedPresentersForYear: (items, year) => items.filter((i) => i.year === year),
    orderedPresenters: () => presenters,
    presenterDateValue: (i) => i.year * 10000 + (i.month || 0) * 100 + (i.day || 0),
  });
  vm.runInContext(fs.readFileSync("presenters/redesign.js", "utf8"), c);
  return c.window.BrandPartners;
}
const item = (id, extra = {}) => ({ id, brand: id, role: "Presenter", artistId: "AT01", year: "2026", ...extra });
const sectionOf = (html, id) => html.match(new RegExp(`<section class="bp-section is-${id}[\\s\\S]*?</section>`))?.[0] || "";

test("groups put the pair first, then artists and years, and include every artist", () => {
  const B = page([]);
  const rows = [item("m", { artistId: "AT04" }), item("s", { artistId: "AT03", year: "2025" }), item("a", { artistId: "AT02" }), item("old", { year: "2025" }), item("new")];
  assert.deepEqual(Array.from(B.groups(rows), (g) => `${g.name} ${g.year}`), ["#AUAUSAVE 2026", "#AUAUSAVE 2025", "AUAU 2026", "SAVE 2025", "MHIIPREAW 2026"]);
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
