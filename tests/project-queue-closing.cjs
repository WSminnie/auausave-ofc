const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const saver=source.slice(source.indexOf('saveProjectForm = async function'),source.indexOf('function openFoodQueueAdmin('));
async function submit(type,overrides={},sheetTotal=500){
 const item={id:'fixture',slug:'fixture',title:'Original',status:'active',description:'keep',queueStatuses:{one:'ลงทะเบียนแล้ว'}};
 const values={title:'Fixture',slug:'fixture',projectType:type,status:'closed',sectionId:'s',finalDonationAmount:'',closedAt:'',actualExpense:'',remainingAmount:'',summaryReportUrl:'',openingBalance:'',sheetUrl:'https://example.test/sheet',visible:'on',personalQueueEnabled:'on',...overrides};
 const messages=[];let saves=0,reads=0,closes=0;
 const c=vm.createContext({URL,console,db:{siteSettings:{projects:{items:[item]}}},FormData:class{constructor(v){this.v=v}get(k){return this.v[k]??null}},ensureProjectSettings(){},toast:m=>messages.push(m),loadGoogleSheetTable:async()=>{reads++;return[]},projectDonationsFromTable:()=>[{amount:sheetTotal}],projectReportUrl:value=>/^https?:\/\//.test(value)?value:'',save(){saves++},closeModal(){closes++},projectsAdmin(){}});
 vm.runInContext(saver,c);
 await c.saveProjectForm({preventDefault(){},currentTarget:values},'fixture');
 return{item,messages,saves,reads,closes};
}
test('Personal Support Queue closes without Donation totals/date or a donation Sheet read',async()=>{
 const r=await submit('personalSupportQueue');
 assert.equal(r.saves,1,r.messages.join('; '));assert.equal(r.reads,0);assert.equal(r.item.status,'closed');assert.equal(r.closes,1);assert.equal(r.item.description,'keep');
});
test('Personal Support Queue does not validate hidden Donation closing fields',async()=>{
 const r=await submit('personalSupportQueue',{actualExpense:'invalid',remainingAmount:'invalid',summaryReportUrl:'not-a-report'});
 assert.equal(r.saves,1,r.messages.join('; '));assert.equal(r.reads,0);
});
test('Donation still requires final total and closed date',async()=>{
 for(const fields of [{},{finalDonationAmount:'1000'},{closedAt:'2026-12-09T13:10'},{finalDonationAmount:'-1',closedAt:'2026-12-09T13:10'}]){
  const r=await submit('donation',fields);assert.equal(r.saves,0);assert.equal(r.item.status,'active');
 }
});
test('Donation still validates closing amounts/report URL and Sheet minimum',async()=>{
 for(const fields of [{actualExpense:'invalid'},{remainingAmount:'invalid'},{summaryReportUrl:'javascript:invalid'},{finalDonationAmount:'100'}]){
  const r=await submit('donation',{finalDonationAmount:'1000',closedAt:'2026-12-09T13:10',...fields});assert.equal(r.saves,0);
 }
 const valid=await submit('donation',{finalDonationAmount:'1000',closedAt:'2026-12-09T13:10'});
 assert.equal(valid.saves,1);assert.equal(valid.reads,1);assert.equal(valid.item.finalDonationAmount,1000);
});
test('combined project type retains its existing Donation closing validation',async()=>{
 const r=await submit('foodSupportQueue');assert.equal(r.saves,0);
});
