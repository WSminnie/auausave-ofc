const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const earlySource=fs.readFileSync('early-data.js','utf8'),dbSource=fs.readFileSync('supabase-db.js','utf8');
const rowsFor=path=>path.includes('id=eq.homepage')?[{settings:{theme:'early'}}]:path.startsWith('site_settings')?[{id:'event-order:2026-12-30',settings:{eventIds:['e']}}]:[{id:path.split('?')[0]}];
function setup({route='home',fail=''}={}){
  const fetched=[],queried=[];
  const client={from(table){const q={select(){return q},order(){return q},eq(){q.one=true;return q},like(){return q},maybeSingle(){return q},then(done,no){queried.push(table);return Promise.resolve({data:q.one?{settings:{theme:'client'}}:[],error:null}).then(done,no)}};return q}};
  const window={location:{},PublicRoutes:{resolve:()=>route},SUPABASE_CONFIG:{url:'https://db.test',publishableKey:'key'},supabase:{createClient:()=>client}};
  const fetch=async(url,options)=>{const path=url.split('/rest/v1/')[1];fetched.push({path,options});return {ok:!(fail&&path.startsWith(fail)),status:500,json:async()=>rowsFor(path)}};
  const context=vm.createContext({window,fetch});
  vm.runInContext(earlySource,context);vm.runInContext(dbSource,context);
  return {window,fetched,queried,load:window.auausaveDB.load};
}
test('the public load reuses the early reads once, then reads live data',async()=>{
  const s=setup();assert.equal(s.fetched.length,11);
  const first=await s.load({early:true});
  assert.equal(s.queried.length,0);assert.equal(first.siteSettings.theme,'early');assert.equal(first.events.length,1);
  assert.deepEqual(Array.from(first.eventOrderByDate['2026-12-30']),['e']);
  assert.equal((await s.load({early:true})).siteSettings.theme,'client');assert.equal(s.queried.length,11);
});
test('admin pages never start early reads and plain loads never use them',async()=>{
  assert.equal(setup({route:'admin'}).fetched.length,0);
  const s=setup();assert.equal((await s.load()).siteSettings.theme,'client');
});
test('one failed early read falls back to the normal client',async()=>{
  const s=setup({fail:'events'});assert.equal((await s.load({early:true})).siteSettings.theme,'client');assert.equal(s.queried.length,11);
});
test('entry pages keep every stylesheet in the head and start data before them',()=>{
  for(const file of ['index.html','series/index.html','admin/index.html']){
    const [head,body]=fs.readFileSync(file,'utf8').split('<body>');
    assert.doesNotMatch(body,/rel="stylesheet"/,file);
    assert.ok(head.indexOf('supabase-config.js')<head.indexOf('early-data.js')&&head.indexOf('early-data.js')<head.indexOf('rel="stylesheet"'),file);
  }
});
test('every script is preloaded with the same URL, order and integrity',()=>{
  for(const file of ['index.html','series/index.html','admin/index.html']){
    const html=fs.readFileSync(file,'utf8');
    const scripts=[...html.matchAll(/<script src="([^"]+)"([^>]*)><\/script>/g)].map(m=>m[1]+m[2]);
    const preloads=[...html.matchAll(/<link rel="preload" as="script" href="([^"]+)"([^>]*)>/g)].map(m=>m[1]+m[2]);
    assert.ok(scripts.length>30);assert.deepEqual(preloads,scripts,file);
  }
});
