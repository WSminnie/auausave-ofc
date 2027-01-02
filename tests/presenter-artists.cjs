const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { sourceIndex } = require("./source-section.cjs");

const adapterSource = fs.readFileSync("supabase-db.js", "utf8");
const appSource = fs.readFileSync("app.js", "utf8");
const artistHelperSource = appSource.slice(
  sourceIndex(appSource, "function presenterArtistIds("),
  sourceIndex(appSource, "function presenterArtistLabel("),
);

function adapterFor(tables) {
  const client = { from(table) {
    let predicate = () => true, single = false, written = false;
    const query = {
      select() { return query; },
      order() { return query; },
      eq(key, value) { predicate = row => row[key] === value; return query; },
      like(key, value) { predicate = row => row[key]?.startsWith(value.slice(0, -1)); return query; },
      maybeSingle() { single = true; return query; },
      upsert(values) {
        const rows = tables.get(table) || [];
        for (const value of [].concat(values)) {
          const index = rows.findIndex(row => row.id === value.id);
          const stored = structuredClone(value);
          if (index < 0) rows.push(stored);
          else rows[index] = { ...rows[index], ...stored };
        }
        tables.set(table, rows);
        written = true;
        return query;
      },
      then(resolve, reject) {
        const rows = structuredClone((tables.get(table) || []).filter(predicate));
        return Promise.resolve({ data: written ? null : single ? rows[0] ?? null : rows, error: null })
          .then(resolve, reject);
      },
    };
    return query;
  } };
  const context = vm.createContext({
    window: { SUPABASE_CONFIG: { url: "test", publishableKey: "test" }, supabase: { createClient: () => client } },
    canonicalArtistId: id => id,
  });
  vm.runInContext(adapterSource, context);
  vm.runInContext(artistHelperSource, context);
  return {
    api: context.window.auausaveDB,
    selected(snapshot) {
      context.db = snapshot;
      return Array.from(context.presenterArtistIds(snapshot.presenters[0]));
    },
  };
}

test("presenter artist settings round-trip through Supabase and deselection replaces the array without duplicating the row", async () => {
  const tables = new Map([
    ["presenters", [{ id: "shared", artist_id: "AT01", brand: "Shared brand", role: "Presenter", presenter_year: 2026, category: "ambassador" }]],
    ["site_settings", [{ id: "homepage", settings: { theme: "saved-theme", presenterArtistIds: { another: ["AT02"] } } }]],
  ]);
  const first = adapterFor(tables), snapshot = await first.api.load();
  assert.deepEqual(first.selected(snapshot), ["AT01"], "Legacy scalar rows remain readable");
  snapshot.siteSettings.presenterArtistIds.shared = ["AT01", "AT04"];
  await first.api.save(snapshot);

  const second = adapterFor(tables), reloaded = await second.api.load();
  assert.deepEqual(second.selected(reloaded), ["AT01", "AT04"]);
  assert.equal(Object.hasOwn(reloaded.presenters[0], "artistIds"), false, "The real presenter mapping still has only a scalar artist column");
  assert.deepEqual(reloaded.presenters.map(row => ({ id: row.id, artistId: row.artistId })), [{ id: "shared", artistId: "AT01" }]);
  reloaded.siteSettings.presenterArtistIds.shared = ["AT01"];
  await second.api.save(reloaded);

  const third = adapterFor(tables), final = await third.api.load();
  assert.deepEqual(third.selected(final), ["AT01"], "Removed artists must not return during settings merge");
  assert.deepEqual(tables.get("site_settings")[0].settings.presenterArtistIds, { another: ["AT02"], shared: ["AT01"] });
  assert.equal(final.siteSettings.theme, "saved-theme");
  assert.deepEqual(tables.get("presenters").map(row => ({ id: row.id, artist_id: row.artist_id })), [{ id: "shared", artist_id: "AT01" }]);
});
