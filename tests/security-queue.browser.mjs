import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const source=fs.readFileSync(process.env.SECURITY_APP_SOURCE||'app.js','utf8');
const functions=source.slice(source.indexOf('function openFoodQueueAdmin(projectId)'),source.indexOf('const foodProjectsAdmin = projectsAdmin;'));
const escape=source.slice(source.indexOf('function escapePageText(value ='),source.indexOf('function renderPageLanguageSettings('));
const browser=await chromium.launch({headless:true,channel:process.platform==='win32'?'msedge':undefined});
try{
 for(const key of ['timestamp|@ordinary|Personal Support',"timestamp|'-console.info(1)-' & \" < > %20 %zz|Personal Support",'timestamp|ไทย 😀 &#39; &quot;|Personal Support']){
  const page=await browser.newPage({serviceWorkers:'block'});await page.route('**/*',r=>r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setContent('<!doctype html><body></body>');
  await page.evaluate(key=>{window.fixtureKey=key;window.fixtureAccount='<img src=x onerror=alert(1)>';window.db={siteSettings:{projects:{items:[{id:'fixture',queueStatuses:{}}]}}};window.ensureProjectSettings=()=>{};window.loadFoodSupportTable=async()=>({});window.foodSupportRows=()=>({personal:[{queue:'1',key:window.fixtureKey,xAccount:window.fixtureAccount,status:'ลงทะเบียนแล้ว'}]});window.normalizeFoodStatus=v=>v;window.save=()=>{window.fixtureSaves=(window.fixtureSaves||0)+1};window.toast=()=>{}},key);
  await page.addScriptTag({content:escape+functions});await page.evaluate(()=>openFoodQueueAdmin('fixture'));
  await page.locator('[data-food-admin-list] select').waitFor();
  assert.equal(await page.locator('[data-food-admin-list] select').getAttribute('onchange'),null,'Sheet keys never enter executable handlers');
  await page.locator('select').selectOption('ยืนยันคิวแล้ว');
  assert.equal(await page.evaluate(()=>db.siteSettings.projects.items[0].queueStatuses[fixtureKey]),'ยืนยันคิวแล้ว');
  assert.equal(await page.evaluate(()=>fixtureSaves),1);assert.equal(await page.locator('img').count(),0);
  assert.equal(await page.locator('[data-food-admin-list] span').textContent(),'<img src=x onerror=alert(1)>');assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('PASS: ordinary, quote-bearing, percent-encoded and Unicode queue keys remain literal data; existing status save preserved.');
}finally{await browser.close()}
