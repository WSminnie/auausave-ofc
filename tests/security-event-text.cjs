const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.env.SECURITY_APP_SOURCE||'app.js','utf8');
const escape=source.slice(source.indexOf('function escapePageText(value ='),source.indexOf('function renderPageLanguageSettings('));
const payload='<img src=x onerror=alert(1)> & "ไทย"';
function setup(){
 const panel={innerHTML:''},app={innerHTML:''},year=new Date().getFullYear();
 const event={id:'fixture',artistId:'duo',date:`${year}-12-31`,title:payload,place:payload,type:payload};
 const c=vm.createContext({app,db:{events:[event]},dashYearFrom:year,dashYearTo:year,dashMonthFrom:1,dashMonthTo:12,
  publicOrderedEvents:items=>items,day:()=>31,month:()=>12,eventParticipationCopy:()=>'',eventBadge:()=> 'Event',
  dashboardEventIncluded:()=>true,adminSidebarMarkup:()=>'',document:{querySelectorAll:()=>[],querySelector:selector=>selector==='.upcoming-panel'?panel:null}});
 vm.runInContext(escape,c);return {c,app,panel,event};
}
function literal(html){assert.doesNotMatch(html,/<img src=x/);assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;ไทย&quot;/)}
test('compact schedule treats event text as literal text',()=>{const s=setup();vm.runInContext(source.slice(source.indexOf('function compactSchedule(items)'),source.indexOf('function homeScheduleSection()')),s.c);literal(s.c.compactSchedule([s.event]))});
test('retained dashboard renderer escapes event title and place',()=>{const s=setup();vm.runInContext(source.slice(source.indexOf('function dashboardAdmin()'),source.indexOf('function dashboardDefaultRange()')),s.c);s.c.dashboardAdmin();literal(s.app.innerHTML)});
test('dashboard range refresh escapes event title and place',()=>{const s=setup();vm.runInContext(source.slice(source.indexOf('function applyDashboardRange()'),source.indexOf('const renderDashboardOverview =')),s.c);s.c.applyDashboardRange();literal(s.panel.innerHTML)});
