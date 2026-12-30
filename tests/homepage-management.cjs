const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { sourceIndex } = require('./source-section.cjs');
const modulePath = '../admin/artist-management.js';
const api = fs.existsSync('admin/artist-management.js') ? require(modulePath) : {};

test('move retains IDs, supports drop and arrows, rejects missing and out-of-range destinations', () => {
  assert.equal(typeof api.moveIds, 'function');
  const ids = ['AT03', 'AT01', 'AT02'];
  assert.deepEqual(api.moveIds(ids, 'AT03', 2), ['AT01', 'AT02', 'AT03']);
  assert.deepEqual(api.moveIds(ids, 'AT01', 0), ['AT01', 'AT03', 'AT02']);
  for (const [id, to] of [['unknown', 0], ['AT03', -1], ['AT01', 3], ['AT03', NaN]])
    assert.deepEqual(api.moveIds(ids, id, to), ids);
  assert.deepEqual(ids, ['AT03', 'AT01', 'AT02']);
});

test('failed save rolls back the shared artist order and retry saves it to both fields', async () => {
  assert.equal(typeof api.createOrderSaver, 'function');
  const settings = { homeArtistOrder: ['a', 'b'], homeScheduleOrder: ['a', 'b'], homeTimelineArtistIds: ['b'] };
  const calls = [];
  let ok = false;
  const saver = api.createOrderSaver({ settings: () => settings, cache() {}, sync: async ids => { calls.push([...ids]); return ok; }, notify() {} });
  assert.equal(await saver.save('homeArtistOrder', ['b', 'a']), false);
  assert.deepEqual(settings.homeArtistOrder, ['a', 'b']);
  assert.deepEqual(settings.homeScheduleOrder, ['a', 'b']);
  assert.equal(saver.state('homeArtistOrder').status, 'error');
  ok = true;
  assert.equal(await saver.retry('homeArtistOrder'), true);
  assert.deepEqual(settings.homeArtistOrder, ['b', 'a']);
  assert.deepEqual(settings.homeScheduleOrder, ['b', 'a']);
  assert.deepEqual(settings.homeTimelineArtistIds, ['b']);
  assert.equal(saver.state('homeArtistOrder').status, 'saved');
  assert.deepEqual(calls, [['b', 'a'], ['b', 'a']]);
});

test('rejects parallel mutations until save finishes; thrown and unavailable sync roll back', async () => {
  assert.equal(typeof api.createOrderSaver, 'function');
  const settings = { homeArtistOrder: ['a', 'b'], homeScheduleOrder: ['a', 'b'] };
  let finish;
  const saver = api.createOrderSaver({ settings: () => settings, cache() {}, sync: () => new Promise(resolve => finish = resolve), notify() {} });
  const pending = saver.save('homeArtistOrder', ['b', 'a']);
  assert.equal(await saver.save('homeArtistOrder', ['a', 'b']), false);
  finish(true);
  assert.equal(await pending, true);
  assert.deepEqual(settings.homeScheduleOrder, ['b', 'a']);
  for (const sync of [async () => { throw new Error('offline'); }, async () => undefined]) {
    const failed = api.createOrderSaver({ settings: () => settings, cache() {}, sync, notify() {} });
    assert.equal(await failed.save('homeArtistOrder', ['a', 'b']), false);
    assert.deepEqual(settings.homeArtistOrder, ['b', 'a']);
    assert.deepEqual(settings.homeScheduleOrder, ['b', 'a']);
  }
});

test('Home resolves saved artist order across reads and appends new artists', () => {
  const source = fs.readFileSync('app.js', 'utf8');
  const artists = [{ id: 'AT01' }, { id: 'AT02' }, { id: 'AT03' }, { id: 'AT04' }];
  const settings = { homeArtistOrder: ['AT03', 'AT01', 'removed'], homeScheduleOrder: ['AT02', 'AT04', 'AT01'] };
  const ctx = vm.createContext({ db: { artists, siteSettings: settings },
    sortedArtists: () => artists, ensureHomePageSettings() {}, sameArtistId: (a, b) => a === b });
  vm.runInContext(source.slice(sourceIndex(source, 'function ensureHomepageArtistCards()'), sourceIndex(source, 'function homeArtistDragStart(')), ctx);
  for (const legacyOrder of [['AT02', 'AT04', 'AT01'], ['AT04', 'AT02', 'AT03']]) {
    settings.homeScheduleOrder = legacyOrder;
    assert.deepEqual(Array.from(ctx.homepageOrderedArtists(), artist => artist.id), ['AT03', 'AT01', 'AT02', 'AT04']);
  }
});

test('retired directory routes, entries and hashes go Home, individual artist URLs stay intact', () => {
  const routes = require('../public-routes.js');
  for (const path of ['/artists', '/artists/', '/artists/index.html'])
    assert.equal(routes.resolve({ pathname: path, hash: '' }), 'home');
  assert.equal(routes.canonicalHref('https://auausaveth.com/projects?x=1#artists'), 'https://auausaveth.com/?x=1');
  assert.equal(routes.canonicalHref('https://auausaveth.com/?__page=artists'), 'https://auausaveth.com/');
  assert.equal(routes.canonicalHref('https://auausaveth.com/savewrg/schedule'), 'https://auausaveth.com/savewrg/schedule');
});

test('retired artist hash keeps its section target through router and pageshow scroll calls', () => {
  const source = fs.readFileSync('app.js', 'utf8'), calls = [], frames = [];
  const ctx = vm.createContext({ route: 'home', keepScrollPosition: false, window: { homeArtistAnchorRequested: true, scrollTo: () => calls.push('top') },
    document: { querySelector: () => ({ scrollIntoView: () => calls.push('artists') }) }, requestAnimationFrame: fn => frames.push(fn) });
  vm.runInContext(source.slice(sourceIndex(source, 'function scrollPageToTop()'), sourceIndex(source, 'window.addEventListener("pageshow"')), ctx);
  ctx.scrollPageToTop(); ctx.scrollPageToTop();
  while (frames.length) frames.shift()();
  assert.ok(calls.length > 0); assert.ok(calls.every(value => value === 'artists'));
});
