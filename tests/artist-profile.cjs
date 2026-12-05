const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const api = fs.existsSync('artist-profile.js') ? require('../artist-profile.js') : {};

test('More About accepts arbitrary headings, leading prose and omits contentless blocks', () => {
  assert.equal(typeof api.parseMoreAbout, 'function');
  assert.deepEqual(api.parseMoreAbout('Intro\n\n## Pets\nTwo cats\n## Empty\n\n## Fun facts\nFootball'), [
    { heading: null, lines: ['Intro'] }, { heading: 'Pets', lines: ['Two cats'] }, { heading: 'Fun facts', lines: ['Football'] }
  ]);
  assert.deepEqual(api.parseMoreAbout('## Empty\n  \n'), []);
  assert.deepEqual(api.parseMoreAbout('Pets\nUnmigrated prose'), [{ heading: null, lines: ['Pets', 'Unmigrated prose'] }]);
});
test('More About renders safe platform links uniformly, never emails or injected HTML', () => {
  assert.equal(typeof api.renderMoreAbout, 'function');
  const html = api.renderMoreAbout('## Pet Instagram Accounts\n• Cat : @cat.name\n## X accounts\nName: @x_user\n## TikTok\n- Name : @tiktok_user\n## Facts\nhttps://example.com/?a=1&b=2\n<img src=x onerror=alert(1)>\nhello@example.com');
  for (const url of ['https://instagram.com/cat.name','https://x.com/x_user','https://tiktok.com/@tiktok_user','https://example.com/?a=1&amp;b=2']) assert.ok(html.includes(url), url);
  assert.match(html, /Cat · <a/); assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /&lt;img/); assert.doesNotMatch(html, /<img|instagram.com\/example|•/);
});
test('visibility defaults open, partial masks preserve unknown flags and hidden fields retain values', () => {
  assert.equal(typeof api.visibleProfile, 'function');
  const info = { zodiac:'Gemini', height:'174 cm', weight:'52 kg', favorites:'Food | Somtum', moreAbout:'## Pets\nTwo cats', motto:'Keep going' };
  const artist = { name:'SAVE', profileVisibility:{groups:{sizing:false},fields:{zodiac:false},futureFlag:123} };
  const original = JSON.stringify({artist,info});
  const data = api.visibleProfile(artist,info);
  assert.equal(data.groups.sizing,false); assert.equal(data.personal.length,0);
  assert.equal(data.moreAbout.length,1); assert.equal(data.motto,'Keep going');
  assert.equal(api.normalizeVisibility(artist.profileVisibility).futureFlag,123);
  assert.equal(JSON.stringify({artist,info}),original);
  assert.equal(api.visibleProfile({name:'Other'},info).sizing.length,2);
});
test('empty groups and every hidden group remove Profile including the birthday', () => {
  assert.equal(typeof api.hasVisibleProfile, 'function');
  assert.equal(api.hasVisibleProfile({name:'Empty'},{}),false);
  assert.equal(api.hasVisibleProfile({name:'Birthday',birth:'2003-06-27'},{}),true);
  const artist={birth:'2003-06-27',profileVisibility:{groups:{personal:false,sizing:false,more_about:false,favorites:false,motto:false}}};
  assert.equal(api.hasVisibleProfile(artist,{height:'174',motto:'hello'}),false);
  assert.equal(api.renderPersonalProfile(artist,{height:'174',motto:'hello'}), '');
});
test('favorites drop incomplete/blank rows and legacy sizing values remain supported', () => {
  assert.equal(typeof api.parseFavorites, 'function');
  assert.deepEqual(api.parseFavorites('Food | Somtum\n\nEmpty | \n|value\nColor | Red | Black'), [{label:'Food',value:'Somtum'},{label:'Color',value:'Red | Black'}]);
  const profile=api.visibleProfile({}, {sizing:'Bust | 31 in\nShirt/Tops | L\nShoe | 40 EU',fingerLeftT:'6',fingerRightI:'5.9-6'});
  assert.equal(profile.sizing.length,3); assert.equal(profile.fingers[1].right,'5.9–6');
  assert.equal(api.visibleProfile({profileVisibility:{fields:{finger_size:false}}},{fingerLeftT:'6'}).fingers.length,0);
});
test('public cards reflect only nonempty visible groups; sparse Personal expands and fingers use semantic headers', () => {
  assert.equal(typeof api.renderPersonalProfile, 'function');
  const html=api.renderPersonalProfile({name:'SAVE',birth:'2003-06-27'},{zodiac:'Gemini',fingerLeftT:'6',moreAbout:'## A\nOne\n## B\nTwo\n## C\nThree'});
  assert.match(html,/personal-basics/); assert.match(html,/personal-sizing/); assert.match(html,/data-block-count="3"/);
  for(const label of ['Hand','Thumb','Index','Middle','Ring','Little']) assert.ok(html.includes(`<th scope="col">${label}</th>`));
  assert.doesNotMatch(html,/personal-favorites|personal-empty|No information/);
  const sparse=api.renderPersonalProfile({name:'New'},{zodiac:'Gemini'});
  assert.match(sparse,/personal-profile-layout--single/); assert.doesNotMatch(sparse,/personal-sizing|<table/);
});

test('structured sizing clears override the preserved legacy textarea', () => {
  assert.equal(api.visibleProfile({}, {sizing:'Height | 174 cm',height:'',sizingStructured:true}).sizing.length,0);
});

test('custom artists have stable profile and fallback tab URLs', () => {
  const vm=require('node:vm');
  const ctx=vm.createContext({module:{exports:{}},db:{artists:[{id:'a1234567890123',name:'Future Artist'}]},artistPublicSlug:()=> 'FutureArtist'});
  vm.runInContext(fs.readFileSync('save-profile-tabs.js','utf8'),ctx);
  const tabs=ctx.module.exports;
  assert.equal(tabs.resolveArtist({pathname:'/artist/a1234567890123/schedule',hash:''}),'a1234567890123');
  assert.equal(tabs.path('schedule','a1234567890123'),'/artist/a1234567890123/schedule');
  assert.deepEqual(Array.from(tabs.availableTabs([],{},false)),['schedule','journey','awards']);
  const routes=require('../public-routes.js');
  assert.equal(routes.resolve({pathname:'/artist/a1234567890123/schedule',hash:''}),'artist/a1234567890123');
});

test('Supabase artist adapters round-trip explicit hidden masks and unknown flags', () => {
  const vm=require('node:vm'), source=fs.readFileSync('supabase-db.js','utf8');
  function adapter(name) {
    const start=source.indexOf('artists: (r) =>',source.indexOf('const '+name));
    const expression=source.slice(start+'artists:'.length,source.indexOf('events:',start)).trim().replace(/,$/,'');
    return vm.runInNewContext('('+expression+')',{window:{ArtistProfile:api}});
  }
  const row={id:'AT03',nickname:'SAVE',profile_visibility:{groups:{sizing:false},fields:{weight:false},futureFlag:'keep'}};
  const loaded=adapter('mapFromDb')(row), saved=adapter('mapToDb')(loaded);
  assert.equal(loaded.profileVisibility.groups.sizing,false);
  assert.equal(saved.profile_visibility.groups.sizing,false);
  assert.equal(saved.profile_visibility.fields.weight,false);
  assert.equal(saved.profile_visibility.groups.personal,true);
  assert.equal(saved.profile_visibility.futureFlag,'keep');
});
