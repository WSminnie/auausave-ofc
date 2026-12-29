import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8879';
const output = process.env.TEST_OUTPUT || 'outputs/awards-management';
// All assets are fulfilled locally. Supabase code is removed and every API is an in-memory stub.
const fixture = fs.readFileSync('index.html', 'utf8')
  .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*|supabase-[^"]*)"[^>]*><\/script>/g, '')
  .replace('</body>', '<script>(' + initialize.toString() + ')();</script></body>');
const browser = await chromium.launch({channel: process.platform === 'win32' ? 'msedge' : undefined});
const results = [];
fs.mkdirSync(output, {recursive: true});

function initialize() {
  const persisted = sessionStorage.getItem('awards-fixture');
  db = persisted ? JSON.parse(persisted) : structuredClone(AUAUSAVE_DATA.seed);
  if (!persisted) {
    const pair = 'award-section-auausave', auau = 'award-section-auau', save = 'award-section-save';
    const entries = [
      ['fixture-duo','duo','BL Supporting Duo Award','The Viral Hits Love Moment Awards 2026',6,30,pair],
      ['fixture-mr','duo','รางวัลนักแสดงซีรีส์วายดาวรุ่งแห่งปี','Best Artist Award 2026',11,28,pair],
      ['fixture-elle','auau','ELLE MEN STYLE AWARDS 2026','ELLE MEN STYLE AWARDS 2026',11,25,auau],
      ['fixture-howe','auau','HOWE RISING ICON AWARD 2026','HOWE AWARDS 2026',10,20,auau],
      ['fixture-save','save','HOWE RISING ICON AWARD 2026','HOWE AWARDS 2026',10,20,save],
      ['fixture-rising','auau','Rising Icon Awards','Lifestyle Asia Thailand',8,20,auau],
      ['fixture-solo','auau','RISING STAR ARTIST Award','The Viral Hits Love Moment Awards 2026',6,30,auau,'award-section-solo-artist'],
      ['fixture-dexx','auau','DEXX · T-POP ยอดนิยม','KCL AWARDS 2026',5,27,auau,'award-section-dexx'],
      ['fixture-trending','auau','DEXX · Trending Artist Award','KAZZ AWARDS 2026',5,14,auau,'award-section-dexx'],
      ['fixture-rookie2','auau','Rookie of the week [2 week]','T-Pop Stage week 8 / 2026',2,26,auau,'award-section-solo-artist'],
      ['fixture-rookie','auau','Rookie of the week','T-Pop Stage week 7 / 2026',2,19,auau,'award-section-solo-artist'],
      ['fixture-group','auau','DEXX · Most Popular Rookie Male Group','The Viral Hits Awards 2025',1,28,auau,'award-section-dexx'],
      ['fixture-unassigned','auau','Unassigned <b>award</b>','Organization "quoted"',1,1,''],
    ];
    db.award_sections = [
      [pair,'AUAUSAVE','',1], [auau,'AUAU','',2], [save,'SAVE','',3],
      ['award-section-solo-artist','SOLO ARTIST',auau,1], ['award-section-dexx','DEXX',auau,2],
    ].map(([id,name,parentId,displayOrder]) => ({id,name,parentId,displayOrder,slug:id,active:true}));
    db.siteSettings ||= {};
    db.siteSettings.awardDates = {};
    db.awards = entries.map(([id,artistId,title,org,month,day,mainSectionId,subsectionId = ''],index) => {
      // Seven legacy rows store only their year on the award itself.
      const legacy = index >= 6;
      if (legacy) db.siteSettings.awardDates[id] = {month,day};
      const sectionAssignments = mainSectionId ? [{mainSectionId,subsectionId,displayOrder:index + 1}] : [];
      if (id === 'fixture-duo') sectionAssignments.push({mainSectionId:auau,subsectionId:'',displayOrder:1}, {mainSectionId:save,subsectionId:'',displayOrder:1});
      return {id,artistId,title,org,year:2026,...(legacy ? {} : {month,day}),mainSectionId,subsectionId,sectionAssignments,
        image:'/fixture-award-image.svg?id=' + id};
    });
  }
  ensureAwardSections();
  ensureHomePageSettings();
  ensureLocalizationSettings();
  const persist = () => sessionStorage.setItem('awards-fixture',JSON.stringify(db));
  window.auausaveDB = {
    session:async()=>({data:{session:{user:{email:'preview@example.test'}}}}),
    save:async snapshot => {sessionStorage.setItem('awards-fixture',JSON.stringify(snapshot));return snapshot;},
    upsertAwardSectionAssignments:async rows=>rows,
    removeAwardAssignment:async()=>{persist();return true;},
    upsertAwardAssignments:async()=>{persist();return true;},
  };
  adminAuthenticated=true;
  adminDatabaseLoaded=true;
  requestAdminAccess=async()=>admin();
  adminTab='awards';
  admin();
}

try {
  for (const width of [390,834,1440]) {
    const page = await browser.newPage({viewport:{width,height:1000},serviceWorkers:'block'});
    page.setDefaultTimeout(6500);
    const errors = [], awardImages = [], databaseRequests = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const request=route.request(), url=new URL(request.url());
      if (/supabase\.(co|in)/.test(url.hostname)) databaseRequests.push(request.url());
      if (url.origin!==origin) return route.abort();
      if (url.pathname === '/fixture-award-image.svg') {
        awardImages.push(url.href);
        return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#ded9cf"/></svg>'});
      }
      if (request.isNavigationRequest()) return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
      const file=path.resolve('.'+decodeURIComponent(url.pathname));
      return file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()
        ? route.fulfill({path:file}) : route.fulfill({status:404});
    });
    await page.goto(origin+'/admin/?tab=awards');
    assert.deepEqual(errors,[], 'Fixture initialization');
    const tabs=page.locator('.yearly-admin-tabs'), modal=page.locator('#modal');
    const submit=async()=>{await modal.locator('button[type=submit]').press('Enter');await modal.waitFor({state:'hidden'});};
    const select=async name=>{const tab=tabs.getByRole('tab',{name,exact:true});await tab.click();assert.equal(await tab.getAttribute('aria-selected'),'true');};
    const snap=async name=>{
      await page.evaluate(()=>scrollTo(0,0));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' '+width);
      const undersized = await page.locator('.admin-awards button:visible').evaluateAll(nodes=>nodes.filter(node=>{const r=node.getBoundingClientRect();return r.height<44 || r.width<44;}).map(node=>node.outerHTML));
      assert.deepEqual(undersized,[],name+' touch targets');
      await page.screenshot({path:output+'/after-'+name+'-'+width+'.png',fullPage:true});
    };
    const main=page.locator('.award-admin-folder.main');
    const mainNamed=name=>main.filter({has:page.locator('.folder-title strong',{hasText:new RegExp('^'+name+'$')})});
    const controls=node=>node.locator(':scope > header .award-section-controls');
    const sectionButton=(node,action)=>controls(node).locator('button[onclick^="'+action+'"]');
    const edit=node=>node.locator('button[onclick^="openForm"]');
    const duo=mainNamed('AUAUSAVE'),auau=mainNamed('AUAU'),save=mainNamed('SAVE');
    await snap('manage');
    assert.deepEqual(await duo.locator('.award-admin-record-copy strong').allTextContents(),['รางวัลนักแสดงซีรีส์วายดาวรุ่งแห่งปี','BL Supporting Duo Award']);
    for (const section of [duo,auau,save]) assert.equal(await section.locator('.award-admin-record').filter({hasText:'BL Supporting Duo Award'}).count(),1);
    assert.equal(await auau.locator(':scope > header .folder-title > span').innerText(),'10 รายการ');
    assert.equal(await page.locator('.unassigned').count(),1);
    assert.equal(await page.locator('.unassigned b').count(),0);
    assert.equal(await page.locator('.award-admin-record [draggable],.award-admin-record button[onclick^="moveAward"]').count(),0);
    assert.equal(await page.locator('.admin-awards img').count(),0);
    const solo=auau.locator('.subsection').filter({has:page.locator('.award-group-tag',{hasText:'SOLO ARTIST'})});
    assert.deepEqual(await solo.locator('.award-admin-record-copy strong').allTextContents(),['RISING STAR ARTIST Award','Rookie of the week [2 week]','Rookie of the week']);

    await select('หัวข้อและคำอธิบาย');
    const content=page.locator('[data-page-content-settings=awards]');
    await snap('content');
    await tabs.getByRole('tab',{name:'หัวข้อและคำอธิบาย'}).press('ArrowRight');
    assert.equal(await tabs.getByRole('tab',{name:'จัด Section'}).getAttribute('aria-selected'),'true');
    assert.ok(await tabs.getByRole('tab',{name:'จัด Section'}).evaluate(node=>node===document.activeElement));
    await tabs.getByRole('tab',{name:'จัด Section'}).press('Home');
    await content.locator('[name=title]').fill('Awards fixture <b>title</b>');
    await content.locator('[name=description]').fill('Awards fixture description');
    await content.getByRole('button',{name:'บันทึกข้อความ'}).click();
    await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem('awards-fixture')).siteSettings.pageCopy.awards.title==='Awards fixture <b>title</b>');
    await page.reload();
    await select('หัวข้อและคำอธิบาย');
    assert.equal(await content.locator('[name=title]').inputValue(),'Awards fixture <b>title</b>');
    assert.equal(await content.locator('b').count(),0);
    await select('จัด Section');
    assert.equal(await sectionButton(duo,'moveAwardSection').first().getAttribute('aria-disabled'),'true');

    await page.getByRole('button',{name:'+ เพิ่ม Section',exact:true}).click();
    await modal.locator('[name=name]').fill('Fixture Main');
    await page.screenshot({path:output+'/after-add-section-'+width+'.png'});
    await submit();
    await sectionButton(mainNamed('Fixture Main'),'openAwardSectionForm').click();
    await modal.locator('[name=name]').fill('Fixture Renamed');
    await submit();
    const extra=mainNamed('Fixture Renamed');
    await sectionButton(extra,'toggleAwardSection').click();
    assert.equal(await controls(extra).getByRole('switch').getAttribute('aria-checked'),'false');
    await sectionButton(extra,'toggleAwardSection').press('Space');
    assert.equal(await controls(extra).getByRole('switch').getAttribute('aria-checked'),'true');
    const prior=await main.locator(':scope > header .folder-title strong').allTextContents();
    await sectionButton(extra,'moveAwardSection').first().press('Enter');
    assert.notDeepEqual(await main.locator(':scope > header .folder-title strong').allTextContents(),prior);
    await sectionButton(extra,'moveAwardSection').last().click();
    assert.deepEqual(await main.locator(':scope > header .folder-title strong').allTextContents(),prior);
    page.once('dialog',dialog=>dialog.dismiss());
    await sectionButton(extra,'removeAwardSection').click();
    assert.equal(await extra.count(),1);
    page.once('dialog',dialog=>dialog.accept());
    await sectionButton(extra,'removeAwardSection').click();
    assert.equal(await extra.count(),0);

    await auau.getByRole('button',{name:'+ เพิ่ม Subsection',exact:true}).click();
    assert.equal(await modal.locator('[name=parentId]').inputValue(),'award-section-auau');
    await modal.locator('[name=name]').fill('Fixture Subsection');
    await modal.getByRole('switch').click();
    await submit();
    const sub=auau.locator('.subsection').filter({has:page.locator('.award-group-tag',{hasText:'Fixture Subsection'})});
    const subControls=()=>sub.locator('.award-section-controls');
    const subButton=action=>subControls().locator('button[onclick^="'+action+'"]');
    assert.equal(await subControls().getByRole('switch').getAttribute('aria-checked'),'false');
    await subButton('openAwardSectionForm').click();
    await modal.locator('[name=name]').fill('Fixture Subsection edited');
    await submit();
    await subButton('toggleAwardSection').click();
    assert.equal(await subControls().getByRole('switch').getAttribute('aria-checked'),'true');
    await subButton('moveAwardSection').first().click();
    assert.notEqual(await auau.locator('.subsection').last().locator('.award-group-tag').innerText(),'Fixture Subsection edited');
    page.once('dialog',dialog=>dialog.accept());
    await subButton('removeAwardSection').click();
    assert.equal(await sub.count(),0);

    await duo.getByRole('button',{name:'+ เลือกรางวัลที่มีอยู่',exact:true}).click();
    assert.equal(await modal.locator('img').count(),0);
    assert.ok(await modal.getByRole('button',{name:'เพิ่ม 0 รางวัล'}).isDisabled());
    const candidateTitles=await modal.locator('.award-picker-list strong').allTextContents();
    assert.equal(candidateTitles.at(-1),'Unassigned <b>award</b>');
    await modal.locator('[name=awardId][value=fixture-elle]').check();
    assert.ok(await modal.getByRole('button',{name:'เพิ่ม 1 รางวัล'}).isEnabled());
    await page.screenshot({path:output+'/after-pick-awards-'+width+'.png'});
    assert.deepEqual(awardImages,[],'Award images must never be requested by lists, records or pickers');
    await submit();
    const inserted=duo.locator('.award-admin-record').filter({hasText:'ELLE MEN STYLE'});
    await inserted.waitFor();
    await inserted.getByRole('button',{name:'นำออกจาก Section',exact:true}).click();
    await inserted.waitFor({state:'hidden'});
    assert.ok(await page.evaluate(()=>db.awards.some(item=>item.id==='fixture-elle') && awardHasPlacement(db.awards.find(item=>item.id==='fixture-elle'),'award-section-auau')));

    const duoAward=duo.locator('.award-admin-record').filter({hasText:'BL Supporting Duo Award'});
    await duoAward.getByRole('button',{name:'Section ของ BL Supporting Duo Award',exact:true}).click();
    assert.equal(await modal.locator('[name=placement]:checked').count(),3);
    await modal.locator('[name=placement][value="award-section-auau|award-section-dexx"]').check();
    await submit();
    assert.equal(await auau.locator(':scope > header .folder-title > span').innerText(),'10 รายการ','Main counts each award once across direct and subsection');
    await edit(duoAward).click();
    const artists=modal.locator('[data-award-artist-picker]');
    const derivedChoices=artists.locator('[data-award-duo-derived]');
    assert.equal(await derivedChoices.count(),2,'Existing AUAUSAVE awards tick both individual artists');
    for (const choice of await derivedChoices.all()) {
      assert.ok(await choice.isChecked());
      assert.ok(await choice.isDisabled());
    }
    await modal.locator('[name=org]').fill('Edited event');
    await page.screenshot({path:output+'/after-edit-award-'+width+'.png'});
    assert.equal(await modal.locator('img').count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const saveButtonBox=await modal.locator('[type=submit]').boundingBox();
    assert.ok(saveButtonBox.y>=0 && saveButtonBox.y+saveButtonBox.height<=1000,'Save remains visible while the editor body scrolls');
    if ([390,1440].includes(width)) {
      const file=modal.locator('input[type=file]');
      const priorImage=await modal.locator('[name=image]').inputValue();
      await file.setInputFiles('assets/pwa/icon-512.png');
      const crop=page.locator('#cropImageModal');
      await crop.waitFor();
      assert.equal(await page.evaluate(()=>cropRatio()),2/3);
      await crop.getByRole('button',{name:'ยกเลิก',exact:true}).click();
      assert.equal(await modal.locator('[name=image]').inputValue(),priorImage);
      await file.setInputFiles('assets/pwa/icon-512.png');
      await crop.waitFor();
      await crop.locator('#cropZoom').press('ArrowRight');
      assert.ok(await page.evaluate(()=>cropImageState.zoom>1));
      await crop.getByRole('button',{name:'ใช้รูปที่ปรับแล้ว',exact:true}).click();
      assert.match(await modal.locator('[name=image]').inputValue(),/^data:image\/jpeg/);
      const ratio=await modal.locator('#uploadPreview_image img').evaluate(async node=>{await node.decode();return node.naturalWidth/node.naturalHeight;});
      assert.equal(ratio,2/3);
    }
    await submit();
    assert.equal(await page.evaluate(()=>awardPlacements(db.awards.find(item=>item.id==='fixture-duo')).length),4,'Editing preserves every additional Section');
    if ([390,1440].includes(width)) {
      await edit(duoAward).click();
      await modal.getByRole('button',{name:'ลบรูปนี้',exact:true}).click();
      assert.equal(await modal.locator('[name=image]').inputValue(),'');
      assert.equal(await modal.locator('#uploadPreview_image img').count(),0);
      await submit();
      assert.ok(await page.evaluate(()=>!awardImage(db.awards.find(item=>item.id==='fixture-duo'))));
    }

    await select('ข้อมูลทั้งหมด');
    await snap('records');
    const rows=page.locator('.data-table tbody tr');
    assert.deepEqual(await rows.locator('.award-table-title b').allTextContents(),await page.evaluate(()=>awardAdminSorted(db.awards).map(item=>item.title)));
    const shared=rows.filter({hasText:'BL Supporting Duo Award'});
    assert.equal(await shared.locator('[data-label="แสดงใน"]').innerText(),'AUAUSAVE, AUAU, AUAU › DEXX, SAVE');
    const search=page.getByRole('searchbox',{name:'ค้นหาชื่อรางวัลหรือเวที'});
    await search.fill('ELLE');
    assert.equal(await rows.count(),1);
    await search.fill('kcl awards');
    assert.equal(await rows.count(),1);
    assert.match(await rows.innerText(),/T-POP/);
    await search.fill('No matching award');
    assert.equal(await rows.innerText(),'ไม่พบรางวัล');
    await search.fill('');
    await shared.getByRole('button',{name:'Section ของ BL Supporting Duo Award',exact:true}).click();
    await modal.getByRole('button',{name:'ยกเลิก',exact:true}).click();
    await page.getByRole('button',{name:'+ เพิ่มรางวัล',exact:true}).click();
    await modal.locator('[name=title]').fill('Fixture new award');
    await modal.locator('[name=adminDate]').fill('2026-12-02');
    await modal.locator('[name=org]').fill('Fixture event');
    await modal.locator('[name=artistChoice]').first().check();
    assert.equal(await modal.locator('[name=artistChoice]:disabled:checked').count(),2);
    assert.equal(await modal.locator('[name=artistId]').inputValue(),'AT01');
    await modal.locator('[name=artistChoice]').first().uncheck();
    assert.equal(await modal.locator('[name=artistChoice]:disabled').count(),0,'Unchecking the pair unlocks individual choices');
    assert.equal(await modal.locator('[name=artistChoice]:checked').count(),0,'Derived ticks are cleared with AUAUSAVE');
    await modal.locator('[name=artistChoice]').nth(1).check();
    assert.ok(await modal.locator('[name=artistChoice]').nth(1).isEnabled());
    assert.equal(await modal.locator('[name=artistId]').inputValue(),'AT02');
    await modal.locator('[name=artistChoice]').first().check();
    assert.equal(await modal.locator('[name=artistChoice]:disabled:checked').count(),2);
    await modal.locator('[name=mainSectionId]').selectOption('award-section-auausave');
    await modal.locator('[name=title]').fill('   ');
    await modal.locator('[type=submit]').click();
    assert.ok(await modal.isVisible(),'Whitespace-only titles are invalid');
    await modal.locator('[name=title]').fill('Fixture new award');
    await submit();
    const added=rows.filter({hasText:'Fixture new award'});
    await added.waitFor();
    assert.equal(await rows.first().locator('.award-table-title b').innerText(),'Fixture new award');
    page.once('dialog',dialog=>dialog.dismiss());
    await added.locator('button[onclick^="removeItem"]').click();
    assert.equal(await added.count(),1);
    page.once('dialog',dialog=>dialog.accept());
    await added.locator('button[onclick^="removeItem"]').click();
    assert.equal(await added.count(),0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(databaseRequests,[]);
    results.push({width,content:'passed',sections:'passed',subsections:'passed',placements:'passed',dates:'passed',search:'passed',noListImages:'passed',records:'passed'});
    console.log(JSON.stringify(results.at(-1)));
    await page.close();
  }
} finally {
  fs.writeFileSync(output+'/after-results.json',JSON.stringify(results,null,2));
  await browser.close();
}
