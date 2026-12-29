const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const SECTIONS = [
  { id: "pair", slug: "auausave", name: "AUAUSAVE" },
  { id: "auau", slug: "auau", name: "AUAU" },
  { id: "save", slug: "save", name: "SAVE" },
  { id: "solo", slug: "solo-artist", name: "SOLO ARTIST", parentId: "auau" },
  { id: "dexx", slug: "dexx", name: "DEXX", parentId: "auau" },
];
const award = (id, date, places, extra = {}) => {
  const [year, month, day] = date.split("-");
  return { id, title: id, org: "Org", year, month, day, places, ...extra };
};
function page(awards, sections = SECTIONS) {
  const placements = (item) =>
    item.places.map((place) => ({ mainSectionId: place.split("/")[0], subsectionId: place.split("/")[1] || "" }));
  const context = vm.createContext({
    window: { matchMedia: () => ({ matches: true }) },
    CSS: { escape: String },
    db: { awards },
    escapePageText: (v) => String(v).replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`),
    pageText: () => ({ title: "AWARDS", description: "Text" }),
    deferContentImages: (html) => html,
    awardMainSections: () => sections.filter((s) => !s.parentId),
    awardSubsections: (id) => sections.filter((s) => s.parentId === id),
    awardSectionById: (id) => SECTIONS.find((s) => s.id === id),
    awardPlacements: placements,
    awardHasPlacement: (item, main, sub = "") =>
      placements(item).some((p) => p.mainSectionId === main && (sub === "all" || p.subsectionId === sub)),
    awardDateValue: (i) => i.year * 10000 + i.month * 100 + Number(i.day),
    awardDisplayDate: (i) => `${i.day}/${i.month}/${i.year}`,
    awardImage: (i) => i.image || "",
  });
  vm.runInContext(fs.readFileSync("awards/redesign.js", "utf8"), context);
  const { markup, bind } = context.window.AwardsPage;
  const html = markup();
  let click;
  const host = { innerHTML: html.slice(html.indexOf('class="aw-browser"')), querySelector: () => null, scrollIntoView() {}, addEventListener: (_, fn) => (click = fn) };
  bind({ querySelector: () => host, querySelectorAll: () => [] });
  return {
    html,
    names: () => [...host.innerHTML.matchAll(/data-award-id="([^"]+)"/g)].map((m) => m[1]),
    tabs: () => [...host.innerHTML.matchAll(/data-aw-sub="[^"]+"[^>]*>([^<]+)/g)].map((m) => m[1]),
    text: () => host.innerHTML,
    press(dataset) { click({ target: { closest: () => ({ dataset }) } }); return this; },
  };
}
const fixture = () => [
  award("best", "2026-11-28", ["pair"]),
  award("shared", "2026-12-30", ["pair", "auau", "save"]),
  award("group", "2026-12-29", ["auau/dexx"], { title: "DEXX · Trending 2026" }),
  award("elle", "2026-11-25", ["auau"], { title: "ELLE 2026", org: "ELLE 2026" }),
  award("solo", "2026-06-30", ["auau/solo"]),
  award("howe", "2026-10-20", ["save"]),
  award("hidden", "2026-12-31", []),
];
const latestIds = (html) =>
  [...html.slice(html.indexOf("Latest awards"), html.indexOf('class="aw-browser"')).matchAll(/data-award-id="([^"]+)"/g)].map((m) => m[1]);

test("latest shows one award per section and keeps shared and group awards out of AUAU and SAVE", () => {
  assert.deepEqual(latestIds(page(fixture()).html), ["shared", "elle", "howe"]);
});
test("opens on AUAUSAVE; shared awards stay in every assigned section and count once in ALL", () => {
  const p = page(fixture());
  assert.deepEqual(p.names(), ["shared", "best"]);
  assert.deepEqual(p.press({ awMain: "save" }).names(), ["shared", "howe"]);
  assert.deepEqual(p.press({ awMain: "all" }).names(), ["shared", "group", "best", "elle", "howe", "solo"]);
});
test("AUAU gets a button for awards outside its subsections", () => {
  const p = page(fixture()).press({ awMain: "auau" });
  assert.deepEqual(p.tabs(), ["ALL", "AUAU", "SOLO ARTIST", "DEXX"]);
  assert.deepEqual(p.names(), ["shared", "group", "elle", "solo"]);
  assert.deepEqual(p.press({ awSub: "general" }).names(), ["shared", "elle"]);
  assert.deepEqual(p.press({ awSub: "dexx" }).names(), ["group"]);
});
test("short titles drop the repeated year and group; the organizer is not repeated", () => {
  const html = page(fixture()).press({ awMain: "auau" }).text();
  assert.match(html, /aw-name">Trending<\/h3><span class="aw-detail">DEXX · Org</);
  assert.match(html, /aw-name">ELLE<\/h3><time/);
});
test("more than eight awards open and close; stored text and links are safe", () => {
  const rows = Array.from({ length: 10 }, (_, i) => award(`a${i}`, `2026-01-${10 + i}`, ["pair"]));
  rows[9] = { ...rows[9], title: "<b>x", source: "javascript:alert(1)" };
  rows[8].source = "https://example.com/a";
  const p = page(rows);
  assert.equal(p.names().length, 8);
  assert.match(p.text(), /View all 10 awards/);
  assert.match(p.text(), /href="https:\/\/example.com\/a" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(p.text(), /javascript:|<b>x/);
  assert.equal(p.press({ awMore: "" }).names().length, 10);
  assert.match(p.text(), /Show less/);
});
test("empty and hidden sections do not break the page", () => {
  const p = page([], SECTIONS.filter((s) => s.id !== "pair"));
  assert.match(p.text(), /<h2>AUAU<\/h2>[\s\S]*ยังไม่มีข้อมูลรางวัล/);
  assert.doesNotMatch(p.html, /Latest awards/);
});
