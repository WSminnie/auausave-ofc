// Isolated local fixture: the generated page removes all Supabase scripts.
// It cannot authenticate with, read from, or write to the production database.
if(!['localhost','127.0.0.1'].includes(location.hostname))throw Error('Local fixture only');
let fixtureMode='data';
const sample={visitors:1284,views:3916,startedAt:'2026-10-01T00:00:00Z',pages:[
 {page:'home',visitors:1050,views:1502},{page:'schedule',visitors:642,views:1340},{page:'series',visitors:398,views:418},
 {page:'projects',visitors:265,views:281},{page:'presenters',visitors:214,views:223},{page:'awards',visitors:126,views:152}
],daily:[58,42,125,83,49,66,119,140,103,127,142,89,61,95,128].map((visitors,i)=>({day:i+1,visitors}))};
window.auausaveDB={client:{rpc:async(name,args)=>{
 await new Promise(resolve=>setTimeout(resolve,120));
 if(fixtureMode==='error')return {error:{message:'Fixture offline'}};
 if(fixtureMode==='empty'||args.p_month!=='2026-10-01')return {data:{visitors:0,views:0,pages:[],daily:[],startedAt:sample.startedAt}};
 return {data:sample};
}},session:async()=>({data:{session:{user:{email:'preview@example.test'}}}})};
adminAuthenticated=true;adminDatabaseLoaded=true;adminDatabaseStatus='UI PREVIEW · Sample data';currentAdminEmail='';adminTab='analytics';
requestAdminAccess=async()=>admin();
document.body.insertAdjacentHTML('afterbegin','<div id="analytics-fixture-tools" style="background:#fff3cf;padding:7px 16px;font-size:12px;position:relative;z-index:1100;text-align:center">UI PREVIEW — ข้อมูลตัวอย่าง <button onclick="fixtureMode=\'data\';Analytics.refresh()">มีข้อมูล</button> <button onclick="fixtureMode=\'empty\';Analytics.refresh()">ไม่มีข้อมูล</button> <button onclick="fixtureMode=\'error\';Analytics.refresh()">เชื่อมต่อไม่ได้</button></div>');
admin();
