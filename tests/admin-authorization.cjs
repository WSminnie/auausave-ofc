const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(process.env.SECURITY_APP_SOURCE||'app.js','utf8');
function setup({allowed=true,rpcError=false,missing=false}={}) {
  const calls={signOut:0,admin:0,connect:0,messages:[]};
  const client={session:async()=>({data:{session:{user:{email:'admin@example.test'}}}}),signOut:async()=>{calls.signOut++}};
  if(!missing)client.isAdmin=async()=>{if(rpcError)throw Error('RPC unavailable');return {data:allowed,error:null}};
  const context=vm.createContext({console,window:{auausaveDB:client,PublicRoutes:{resolve:()=> 'admin'}},location:{hash:'#admin'},app:{innerHTML:''},renderAdminLogin:message=>calls.messages.push(message),connectAdminDatabase:async()=>{calls.connect++},admin:()=>{calls.admin++}});
  const start=source.indexOf('async function verifyAdminAccess()');
  const helpers=start<0?'':source.slice(start,source.indexOf('let adminDatabaseLoaded =',start));
  const request=source.slice(source.indexOf('async function requestAdminAccess()'),source.indexOf('async function adminSignIn(event)'));
  vm.runInContext('let adminAuthenticated=false,currentAdminEmail="",adminAuthRequest=0;let adminDatabaseLoaded=false;'+helpers+request,context);
  return {context,client,calls,run:()=>vm.runInContext('requestAdminAccess()',context),state:()=>vm.runInContext('({adminAuthenticated,currentAdminEmail,adminDatabaseLoaded})',context)};
}
test('approved admin retains access',async()=>{const s=setup();await s.run();assert.equal(s.calls.admin,1);assert.equal(s.state().adminAuthenticated,true);assert.equal(s.calls.signOut,0)});
test('ordinary authenticated user is denied before database hydration',async()=>{const s=setup({allowed:false});await s.run();assert.equal(s.calls.admin,0);assert.equal(s.calls.connect,0);assert.equal(s.state().adminAuthenticated,false);assert.equal(s.calls.signOut,1)});
for(const options of [{rpcError:true},{missing:true}])test('failed admin check clears privileges: '+JSON.stringify(options),async()=>{const s=setup(options);await s.run();assert.equal(s.calls.admin,0);assert.equal(s.calls.connect,0);assert.equal(s.state().adminAuthenticated,false);assert.equal(s.state().currentAdminEmail,'');assert.equal(s.calls.signOut,1)});
test('unauthenticated public visitor does not call admin RPC',async()=>{const s=setup();s.client.session=async()=>({data:{session:null}});s.client.isAdmin=()=>{throw Error('must not call')};await s.run();assert.equal(s.calls.admin,0);assert.equal(s.calls.signOut,0)});
test('stale denied response cannot sign out a newer approved session',async()=>{const s=setup();let answer;s.client.isAdmin=()=>new Promise(resolve=>{answer=resolve});const pending=s.run();await new Promise(setImmediate);vm.runInContext('++adminAuthRequest;adminAuthenticated=true;currentAdminEmail="new@example.test"',s.context);if(answer)answer({data:false});await pending;assert.equal(s.calls.signOut,0);assert.equal(s.state().adminAuthenticated,true);assert.equal(s.state().currentAdminEmail,'new@example.test')});
test('wrapper exports isAdmin with the scalar RPC response contract',async()=>{let called;const client={rpc:async name=>{called=name;return {data:true,error:null}}};const c=vm.createContext({window:{SUPABASE_CONFIG:{url:'fixture',publishableKey:'fixture'},supabase:{createClient:()=>client}}});vm.runInContext(fs.readFileSync(process.env.SECURITY_DB_SOURCE||'supabase-db.js','utf8'),c);assert.equal(typeof c.window.auausaveDB.isAdmin,'function');const r=await c.window.auausaveDB.isAdmin();assert.equal(called,'is_admin');assert.equal(r.data,true)});
test('legacy database login signs out when authorization RPC fails',async()=>{
  const s=setup({rpcError:true});s.client.signIn=async()=>({error:null});let saves=0;s.client.save=async()=>{saves++};
  s.context.FormData=class{get(name){return name==='email'?'admin@example.test':'fixture-password'}};
  s.context.alert=message=>s.calls.messages.push(message);
  const fn=source.slice(source.indexOf('async function databaseLogin(event)'),source.indexOf('const renderAdminWithDbStatus ='));
  vm.runInContext(fn,s.context);await s.context.databaseLogin({preventDefault(){},target:{querySelector:()=>({})}});
  assert.equal(saves,0);assert.equal(s.calls.signOut,1);assert.equal(s.state().adminAuthenticated,false);
});
test('login failure text cannot create HTML elements',()=>{
 const fn=source.slice(source.indexOf('function renderAdminLogin(message ='),source.indexOf('async function requestAdminAccess()'));
 const c=vm.createContext({app:{innerHTML:''},AdminChromeText:{viewWebsite:'Home'},escapePageText:value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')});
 vm.runInContext(fn,c);c.renderAdminLogin('<img src=x onerror=alert(1)>');assert.doesNotMatch(c.app.innerHTML,/<img src=x/);assert.match(c.app.innerHTML,/&lt;img/);
});
