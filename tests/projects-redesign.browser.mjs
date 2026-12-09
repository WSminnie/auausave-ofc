// Isolated browser verification: no connected database or remote requests.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8765';
const output = 'outputs/projects-redesign';
fs.mkdirSync(output, { recursive: true });
let html = fs.readFileSync('index.html', 'utf8').replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^\"]*|supabase-[^\"]*)"[^>]*><\/script>/g, '');
const bootHtml=html;
html = html.replace('</body>', `<script>
window.fixtureWrites=0;
window.auausaveDB={save:async()=>{window.fixtureWrites++}};
window.fixtureSheetCalls=[];
const art='/tests/series-fixture.svg';
const base={projectType:'donation',sectionId:'p',visible:true,goal:9000,openingBalance:125.25,cardImage:art,banner:art,qrCode:art,bankName:'Fixture bank',accountNumber:'123-456',accountName:'Fixture account',sheetUrl:'https://docs.google.com/spreadsheets/d/fixture/edit',formUrl:'https://example.test/form',personalSupportFormUrl:'https://example.test/queue',personalQueueEnabled:true,donationLiveEnabled:true};
db.siteSettings.projects={sections:[{id:'p',title:'Projects'},{id:'q',title:'Food Support Queue'}],items:[
 {...base,id:'soon',slug:'soon',title:'Upcoming fixture',status:'upcoming'},
 {...base,id:'open',slug:'open',title:'Open fixture',status:'active'},
 {...base,id:'closed',slug:'closed',title:'Closed fixture',status:'closed',finalDonationAmount:12000,actualExpense:8000,remainingAmount:4000,closedAt:'2026-09-08T12:00',summaryReportUrl:'https://example.test/report',showExpenseCoverageNote:true},
 {...base,id:'queue',slug:'queue',title:'Queue fixture',status:'active',projectType:'personalSupportQueue',sectionId:'q'},
 {...base,id:'hidden',slug:'hidden',title:'Hidden fixture',status:'active',visible:false},
 {...base,id:'orphan',slug:'orphan',title:'Unassigned fixture',status:'active',sectionId:''}
]};
ensureProjectSettings();window.fixtureInitial=JSON.stringify(db.siteSettings.projects);
loadGoogleSheetTable=async()=>{window.fixtureSheetCalls.push('donation'); await new Promise(r=>setTimeout(r,35)); return {cols:[{label:'Timestamp'},{label:'Donation Amount'}],rows:Array.from({length:23},(_,i)=>({c:[{v:'Date(2026,11,8,13,10,0)'},{v:100+i}]}))}};
loadFoodSupportTable=async()=>({cols:[{label:'Timestamp'},{label:'X Account'}],rows:Array.from({length:14},(_,i)=>({c:[{v:'Date(2026,11,8,13,10,0)'},{v:'@fixture_'+i}]}))});
adminAuthenticated=true; adminDatabaseLoaded=true;
projectHubPage();
</script></body>`);
const browser=await chromium.launch({headless:true,channel:process.platform==='win32'?'msedge':undefined});
fs.writeFileSync('tmp/projects-redesign.html',html);
const errors=[];
try {
 for (const width of [390,834,1440]) {
  const page=await browser.newPage({viewport:{width,height:1000},serviceWorkers:'block'});
  let useBootHtml=false;const externalSheets=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin){if(u.pathname.includes('/gviz/'))externalSheets.push(u.href);return route.abort();}
   if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:useBootHtml?bootHtml:html});
   const file=path.resolve('.'+decodeURIComponent(u.pathname));
   if(file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:404,body:'Missing fixture asset'});
  });
  await page.goto(origin);
  await page.waitForTimeout(150);
  const shot=async name=>{if(process.env.TEST_SCREENSHOTS==='0')return;await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:output+'/'+name+'-'+width+'.png',fullPage:true})};
  assert.equal(await page.locator('.pr-tabs [aria-selected="true"]').innerText(),'Open');
  assert.equal(await page.locator('.pr-hub-card').count(),2);
  const footer=await page.locator('.pr-hub').evaluate(n=>n.nextElementSibling.outerHTML);
  await page.getByRole('tab',{name:'All',exact:true}).click();
  assert.equal(await page.locator('.pr-hub-card').count(),4);
  await shot('projects');
  await page.getByRole('tab',{name:'Coming soon',exact:true}).click();
  assert.match(await page.locator('.pr-hub-card').innerText(),/Payment details will appear/);
  await page.evaluate(()=>projectDetailPage('soon'));
  assert.equal(await page.locator('[data-donation-total],.project-payment-grid,.project-form-callout').count(),0);
  assert.equal(await page.locator('.pr-detail').evaluate(n=>n.nextElementSibling.outerHTML),footer);
  await shot('upcoming');
  await page.evaluate(()=>projectDetailPage('open'));
  await page.waitForTimeout(150);
  const copy=page.getByRole('button',{name:'Copy account number',exact:true});
  assert.equal(await copy.count(),1,'active transfer card provides a copy action');
  await page.evaluate(()=>{window.copiedAccount='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.copiedAccount=value}}});document.querySelector('.pr-transfer dl>div:nth-child(2) dd').textContent='shown-9876'});
  await copy.click();
  assert.equal(await page.evaluate(()=>window.copiedAccount),'shown-9876');
  await page.getByRole('button',{name:'Copied',exact:true}).waitFor();
  await copy.waitFor({state:'visible',timeout:3000});
  const downloadEvent=page.waitForEvent('download');
  await page.getByRole('button',{name:'Save QR',exact:true}).click();
  const qrDownload=await downloadEvent;
  const qrPath=await qrDownload.path();
  assert.deepEqual(fs.readFileSync(qrPath),fs.readFileSync('tests/series-fixture.svg'),'download contains the displayed image bytes');
  assert.equal(await page.locator('[data-donation-list] > div:not(.donation-carry-over-row) time').first().innerText(),'1:10 PM');
  assert.equal(await page.locator('[data-donation-list] > div:not([hidden])').count(),11);
  await page.getByRole('button',{name:'View all 23 records',exact:true}).click();
  assert.equal(await page.locator('[data-donation-list] > div:not([hidden])').count(),24);
  await page.getByRole('button',{name:'Show less',exact:true}).click();
  await shot('donation');
  await page.evaluate(()=>projectDetailPage('closed'));
  await page.waitForTimeout(150);
  assert.equal(await page.locator('[data-donation-total]').innerText(),'฿12,000.00');
  assert.match(await page.locator('[data-completed-anonymous]').innerText(),/฿/);
  await shot('closed');
  await page.evaluate(()=>projectDetailPage('queue'));
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.food-queue-row:visible').count(),10);
  await page.getByRole('button',{name:'View all 14 queues',exact:true}).click();
  assert.equal(await page.locator('.food-queue-row:visible').count(),14);
  await shot('queue');
  assert.equal(await page.evaluate(()=>JSON.stringify(db.siteSettings.projects)===window.fixtureInitial),true);
  await page.evaluate(()=>projectsAdmin());
  assert.equal(await page.locator('.pr-admin-filters button').count(),5);
  assert.equal(await page.locator('.project-admin-item').count(),6);
  assert.equal(await page.locator('.project-admin-item').evaluateAll(rows=>rows.every(row=>[...row.children].every(n=>n.getBoundingClientRect().right<=row.getBoundingClientRect().right+1))),true,'admin controls stay inside each row');
  await shot('admin');
  await page.evaluate(()=>openProjectForm('soon'));
  assert.equal(await page.locator('#modal .modal-head').evaluate(n=>n.getBoundingClientRect().top>=0),true,'editor header stays visible');
  assert.equal(await page.locator('.pr-status-choice[aria-checked="true"]').innerText().then(s=>s.includes('เร็ว ๆ นี้')),true);
  const fields=await page.locator('#modal form').evaluate(f=>Array.from(f.elements).filter(e=>e.name).map(e=>e.name));
  for(const name of ['title','slug','status','projectType','sectionId','goal','openingBalance','startDate','cardImage','banner','qrCode','bankName','accountNumber','accountName','formUrl','sheetUrl','sheetName','maximumQueue','googleFormMainUrl','donationFormUrl','personalSupportFormUrl','donationLiveEnabled','personalQueueEnabled','finalDonationAmount','actualExpense','remainingAmount','closedAt','summaryReportUrl','showExpenseCoverageNote','visible'])assert.ok(fields.includes(name),name);
  await shot('editor');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+width);
  await page.evaluate(()=>closeModal());
  await page.evaluate(()=>openFoodQueueAdmin('queue'));
  await page.waitForTimeout(100);
  assert.equal(await page.locator('[data-food-admin-list] select').count(),14);
  await shot('queue-admin');
  assert.equal(await page.evaluate(()=>window.fixtureWrites),0,'rendering must not persist data');
  await page.evaluate(()=>closeModal());
  // Native validation must reveal required fields on hidden mobile tabs.
  await page.evaluate(()=>openProjectForm());
  await page.locator('#modal button[type="submit"]').click();
  await page.waitForTimeout(50);
  assert.equal(await page.locator('#modal [name="title"]').isVisible(),true,'invalid title is revealed');
  await page.evaluate(()=>closeModal());
  await page.evaluate(()=>openProjectForm('queue'));
  await page.locator('.pr-status-choice[data-status-value="closed"]').click();
  assert.equal(await page.locator('#modal [name="closedAt"]').isVisible(),false,'queue hides Donation closing fields');
  assert.equal(await page.locator('#modal [name="finalDonationAmount"]').isVisible(),false);
  assert.equal(await page.locator('#modal [name="closedAt"]').evaluate(n=>n.required),false);
  assert.equal(await page.locator('#modal [name="finalDonationAmount"]').evaluate(n=>n.required),false);
  await page.evaluate(()=>{window.queueClosedByTest=false;window.fixtureWrites=0;window.auausaveDB.session=async()=>({data:{session:null}})});
  await page.locator('#modal button[type="submit"]').click();
  assert.equal(await page.evaluate(()=>db.siteSettings.projects.items.find(p=>p.id==='queue').status),'closed');
  assert.equal(await page.locator('#modal').count(),0);
  await page.evaluate(()=>projectDetailPage('queue'));
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.pr-queue .food-queue-row').count(),14,'closed queue retains existing registrations');
  assert.equal(await page.locator('.pr-queue .food-support-cta').isVisible(),false,'closed queue cannot register');
  assert.equal(await page.locator('.completed-total-raised,.donation-ledger').count(),0,'closed queue has no Donation closing fields');
  assert.equal(await page.locator('.pr-queue .pr-badge').innerText(),'Closed');
  await page.evaluate(()=>{db.siteSettings.projects.items.find(p=>p.id==='queue').status='active';openProjectForm('open')});
  await page.locator('.pr-status-choice[data-status-value="closed"]').click();
  assert.equal(await page.locator('#modal [name="closedAt"]').evaluate(n=>n.required),true);
  assert.equal(await page.locator('#modal [name="finalDonationAmount"]').evaluate(n=>n.required),true);
  // Exercise native submit validation while the preceding success toast is still visible.
  await page.locator('#modal button[type="submit"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>db.siteSettings.projects.items.find(p=>p.id==='open').status),'active');
  assert.equal(await page.locator('#modal').count(),1,'Donation cannot close without its original fields');
  await page.evaluate(()=>closeModal());
  // No-Sheet and connected-empty states retain known totals and give honest feedback.
  await page.evaluate(()=>{db.siteSettings.projects.items.find(p=>p.id==='closed').sheetUrl='';projectDetailPage('closed')});
  assert.equal(await page.locator('.pr-ledger-total strong').innerText(),'฿12,000.00');
  await page.evaluate(()=>{window.savedLoader=loadGoogleSheetTable;loadGoogleSheetTable=async()=>({cols:[{label:'Timestamp'},{label:'Donation Amount'}],rows:[]});projectDetailPage('open')});
  await page.waitForTimeout(70);
  assert.match(await page.locator('[data-donation-list]').innerText(),/No donations yet/);
  await page.evaluate(()=>{loadGoogleSheetTable=async()=>{throw Error('Fixture offline')};projectDetailPage('open')});
  await page.waitForTimeout(70);
  assert.match(await page.locator('[data-donation-list]').innerText(),/Unable to load donations/);
  await page.evaluate(()=>{loadGoogleSheetTable=window.savedLoader;db.siteSettings.projects.items.find(p=>p.id==='open').goal=100;projectDetailPage('open')});
  await page.waitForTimeout(90);
  assert.match(await page.locator('.pr-remaining').innerText(),/Goal reached/);
  // Handle-only ordering calls the incumbent persistence operation per step.
  await page.evaluate(()=>projectsAdmin());
  const beforeOrder=await page.evaluate(()=>db.siteSettings.projects.items.filter(p=>p.sectionId==='p').map(p=>p.id));
  const handle=page.locator('[data-project-id="soon"] .pr-drag-handle');
  await handle.focus();await page.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await page.evaluate(()=>db.siteSettings.projects.items.filter(p=>p.sectionId==='p').map(p=>p.id)),[beforeOrder[1],beforeOrder[0],...beforeOrder.slice(2)]);
  await page.evaluate(()=>{window.fixtureMoves=[];const move=moveProjectOrder;moveProjectOrder=(id,step)=>{window.fixtureMoves.push([id,step]);return move(id,step)}});
  await page.evaluate(()=>scrollTo(0,0));
  const dragStart=await page.locator('[data-project-id="soon"] .pr-drag-handle').boundingBox();
  const dragEnd=await page.locator('[data-project-id="hidden"]').boundingBox();
  await page.mouse.move(dragStart.x+dragStart.width/2,dragStart.y+dragStart.height/2);await page.mouse.down();
  await page.mouse.move(dragStart.x+dragStart.width/2,dragEnd.y+dragEnd.height/2,{steps:8});await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>window.fixtureMoves),[['soon',1],['soon',1]],'drag persists each step through existing handler');
  if(width<640){
    await page.locator('.project-admin-section[data-section-id="p"] > header summary').click();
    assert.equal(await page.locator('.project-admin-section[data-section-id="p"] > header .pr-menu-panel [onclick^="renameProjectSection"]').isVisible(),true);
  }
  await page.evaluate(()=>openProjectForm('soon'));
  if(width>=640){
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('.pr-editor-extra .pr-delete').click();
    assert.equal(await page.locator('#modal').count(),0,'confirmed deletion dismisses editor');
  }else await page.evaluate(()=>closeModal());
  // Late queue responses must never populate a newly opened project's dialog.
  await page.evaluate(()=>{
    window.queueResolvers=[];loadFoodSupportTable=()=>new Promise(resolve=>window.queueResolvers.push(resolve));
    openFoodQueueAdmin('open');closeModal();openFoodQueueAdmin('queue');
    window.queueResolvers[0]({cols:[{label:'Timestamp'},{label:'X Account'}],rows:[{c:[{v:'Date(2026,11,8,13,10,0)'},{v:'@wrong_project'}]}]});
  });
  await page.waitForTimeout(30);
  assert.doesNotMatch(await page.locator('[data-food-admin-list]').innerText(),/@wrong_project/);
  await page.evaluate(()=>{window.queueResolvers[1]({cols:[{label:'Timestamp'},{label:'X Account'}],rows:[{c:[{v:'Date(2026,11,8,13,10,0)'},{v:'@right_project'}]}]})});
  await page.waitForTimeout(30);
  assert.match(await page.locator('[data-food-admin-list]').innerText(),/@right_project/);
  await page.evaluate(()=>closeModal());
  const bootDb=await page.evaluate(()=>({...structuredClone(db),siteSettings:{...structuredClone(db.siteSettings),projects:JSON.parse(window.fixtureInitial)}}));
  await page.addInitScript(value=>localStorage.setItem('auausave-house-db-v9',JSON.stringify(value)),bootDb);
  externalSheets.length=0;useBootHtml=true;
  await page.goto(origin+'/project/soon');
  assert.equal(await page.locator('.pr-upcoming').count(),1,'direct upcoming URL uses presentation before first router call');
  assert.equal(await page.locator('.project-payment-grid,[data-donation-list]').count(),0);
  assert.deepEqual(externalSheets,[],'direct upcoming must never request a Sheet');
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: public/admin project presentation at 390, 834 and 1440px; data and fields retained.');
} finally {await browser.close()}
