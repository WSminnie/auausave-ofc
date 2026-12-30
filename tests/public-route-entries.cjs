const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const routes = require('../public-routes.js');

function redirects(file, href) {
  const current = new URL(href), calls = [];
  const location = Object.assign({}, ...['href', 'origin', 'pathname', 'search', 'hash'].map(key => ({ [key]: current[key] })), { replace: value => calls.push(String(value)) });
  const context = vm.createContext({ URL, location, PublicRoutes: routes });
  context.window = context;
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/\bsrc=/.test(match[1])) vm.runInContext(match[2], context);
  }
  return calls;
}
test('top-level static entries load the shared app and restore clean URLs with query parameters', () => {
  for (const page of ['projects', 'presenters', 'awards', 'artists', 'schedule', 'auausave']) {
    const href = `https://auausaveth.com/${page}?utm_source=test`;
    const expected = page === "artists" ? "https://auausaveth.com/?utm_source=test" : href;
    const calls = redirects(`${page}/index.html`, href);
    assert.equal(calls.length, 1, page);
    assert.equal(routes.canonicalHref(calls[0]), expected, page);
  }
});

test('Series static entry serves the complete shared app without a JavaScript redirect', () => {
  assert.equal(fs.readFileSync('series/index.html', 'utf8'), fs.readFileSync('index.html', 'utf8'));
});
test('Admin web app launches the shared app directly with its own installation metadata', () => {
  const manifest = JSON.parse(fs.readFileSync('admin.webmanifest', 'utf8'));
  const launch = new URL(manifest.start_url, 'https://auausaveth.com');
  assert.equal(routes.resolve(launch), 'admin');
  assert.equal(launch.pathname, '/admin/');
  assert.equal(manifest.scope, '/admin/');
  assert.equal(routes.canonicalHref(launch.href), launch.href);
  assert.equal(routes.canonicalHref('https://auausaveth.com/admin'), launch.href);
  assert.equal(routes.canonicalHref('https://auausaveth.com/admin/index.html'), launch.href);
  const html = fs.readFileSync('admin/index.html', 'utf8');
  assert.match(html, /rel="manifest" href="\/admin\.webmanifest"/);
  assert.match(html, /rel="canonical" href="https:\/\/auausaveth\.com\/admin\/"/);
  assert.match(html, /property="og:url" content="https:\/\/auausaveth\.com\/admin\/"/);
  assert.match(html, /name="apple-mobile-web-app-title" content="AS Admin"/);
  assert.match(html, /rel="apple-touch-icon" href="\/assets\/pwa\/admin-apple-touch-icon\.png"/);
  assert.doesNotMatch(html, /location\.replace\(/);
  const scripts = page => page.match(/<script\s+src="[^"]+"[^>]*>/g);
  assert.deepEqual(scripts(html), scripts(fs.readFileSync('index.html', 'utf8')));
});
test('GitHub Pages fallback recovers dynamic details without changing the final shared URL', () => {
  for (const path of ['/project/final-episode', '/series/mr-fanboy', '/artist/custom-id']) {
    const href = `https://auausaveth.com${path}?utm_source=test`;
    const calls = redirects('404.html', href);
    assert.equal(calls.length, 1);
    assert.equal(new URL(calls[0]).pathname, '/');
    assert.equal(routes.canonicalHref(calls[0]), href);
  }
  assert.deepEqual(redirects('404.html', 'https://auausaveth.com/unknown'), []);
});
test('every shareable entry page carries the same share image as the home page', () => {
  const image = (file) => fs.readFileSync(file, 'utf8').match(/property="og:image" content="([^"]+)"/)?.[1];
  const tabs = ['', 'profile/', 'schedule/', 'journey/', 'awards/'];
  const artists = ['auautnp', 'savewrg', 'mhiipraew'].flatMap((artist) => tabs.map((tab) => artist + '/' + tab));
  for (const page of ['artists/', 'auausave/', 'awards/', 'presenters/', 'projects/', 'schedule/', 'series/', ...artists])
    assert.equal(image(page + 'index.html'), image('index.html'), page);
  assert.ok(fs.existsSync(new URL(image('index.html')).pathname.slice(1)));
});
