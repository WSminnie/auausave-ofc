const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { sourceIndex } = require('./source-section.cjs');
const base = 'https://test.supabase.co/storage/v1/object/public/media/';

function setup(presenters = []) {
  const tables = new Map([['presenters', structuredClone(presenters)], ['site_settings', [{ id: 'homepage', settings: {} }]]]);
  const removed = [], uploaded = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'admin' } } } }) },
    storage: { from: () => ({
      upload: async (path) => { uploaded.push(path); return { error: null }; },
      getPublicUrl: path => ({ data: { publicUrl: base + path } }),
      remove: async paths => { removed.push(...paths); return { error: null }; },
    }) },
    from(table) {
      let keep = () => true, single = false, mutation;
      const q = {
        select: () => q, order: () => q,
        eq(key, value) { keep = row => row[key] === value; return q; },
        like(key, value) { keep = row => String(row[key] || '').startsWith(value.slice(0, -1)); return q; },
        maybeSingle() { single = true; return q; },
        delete() { mutation = () => tables.set(table, (tables.get(table) || []).filter(row => !keep(row))); return q; },
        in(key, values) { keep = row => values.includes(row[key]); return q; },
        upsert(values) { mutation = () => {
          const rows = tables.get(table) || [];
          for (const value of [].concat(values)) {
            const index = rows.findIndex(row => row.id === value.id);
            if (index < 0) rows.push(structuredClone(value));
            else rows[index] = { ...rows[index], ...structuredClone(value) };
          }
          tables.set(table, rows);
        }; return q; },
        then(resolve, reject) {
          mutation?.();
          const rows = structuredClone((tables.get(table) || []).filter(keep));
          return Promise.resolve({ data: mutation ? null : single ? rows[0] ?? null : rows, error: null }).then(resolve, reject);
        },
      };
      return q;
    },
  };
  const context = vm.createContext({
    fetch, structuredClone, console, setTimeout,
    localStorage: { setItem() {} },
    document: { querySelector: () => null },
    AdminChromeText: { status: { saving: 'saving', saved: 'saved', saveFailed: 'failed' } },
    toast() {},
    window: { SUPABASE_CONFIG: { url: 'https://test.supabase.co', publishableKey: 'test', mediaBucket: 'media' }, supabase: { createClient: () => client } },
  });
  vm.runInContext(fs.readFileSync('supabase-db.js', 'utf8'), context);
  return { db: context.window.auausaveDB, tables, removed, uploaded, context };
}
const presenter = (id, image = '') => ({ id, brand: id, artist_id: 'AT02', presenter_year: 2026, category: 'trusted', announcement_image_url: image });

test('repeated saves from an older tab retain rows added in another tab', async () => {
  const s = setup([presenter('ichitan')]);
  const snapshot = await s.db.load();
  s.tables.get('presenters').push(presenter('lancome'));
  await s.db.save(snapshot);
  await s.db.save(snapshot);
  assert.deepEqual(s.tables.get('presenters').map(row => row.id).sort(), ['ichitan', 'lancome']);
});

test('explicitly deleting a loaded record still deletes that record only', async () => {
  const s = setup([presenter('removed'), presenter('kept')]);
  const snapshot = await s.db.load();
  snapshot.presenters = snapshot.presenters.filter(row => row.id !== 'removed');
  await s.db.save(snapshot);
  assert.deepEqual(s.tables.get('presenters').map(row => row.id), ['kept']);
});

test('stale media values cannot replace a newer upload on repeated saves', async () => {
  const s = setup([presenter('ichitan', base + 'original.jpg')]);
  const snapshot = await s.db.load();
  s.tables.get('presenters')[0].announcement_image_url = base + 'newer.jpg';
  await s.db.save(snapshot);
  await s.db.save(snapshot);
  assert.equal(s.tables.get('presenters')[0].announcement_image_url, base + 'newer.jpg');
  assert.deepEqual(s.removed, []);
});

test('normal edits retain old uploads instead of deleting potentially shared media', async () => {
  const s = setup([presenter('ichitan', base + 'shared.jpg')]);
  const snapshot = await s.db.load();
  snapshot.presenters[0].announcementImage = base + 'replacement.jpg';
  await s.db.save(snapshot);
  assert.equal(s.tables.get('presenters')[0].announcement_image_url, base + 'replacement.jpg');
  assert.deepEqual(s.removed, []);
});

test('uploading a snapshot leaves the original values available for reconciliation', async () => {
  const s = setup([presenter('ichitan')]);
  const snapshot = await s.db.load();
  const data = 'data:image/jpeg;base64,aGVsbG8=';
  snapshot.presenters[0].announcementImage = data;
  const saved = await s.db.save(snapshot);
  assert.equal(snapshot.presenters[0].announcementImage, data);
  assert.match(saved.presenters[0].announcementImage, /^https:/);
});

test('queued saves reconcile uploaded media before taking the next snapshot', async () => {
  const s = setup([presenter('ichitan')]);
  s.context.db = await s.db.load();
  s.context.db.presenters[0].announcementImage = 'data:image/jpeg;base64,aGVsbG8=';
  const source = fs.readFileSync('app.js', 'utf8');
  const start = sourceIndex(source, 'let databaseSyncQueue = Promise.resolve();');
  const stop = sourceIndex(source, 'const artistName =', start);
  vm.runInContext(source.slice(start, stop), s.context);
  assert.deepEqual(await Promise.all([s.context.syncDatabaseInBackground(), s.context.syncDatabaseInBackground()]), [true, true]);
  assert.equal(s.uploaded.length, 1);
  assert.equal(s.context.db.presenters[0].announcementImage, s.tables.get('presenters')[0].announcement_image_url);
  assert.match(s.context.db.presenters[0].announcementImage, /^https:/);
});
