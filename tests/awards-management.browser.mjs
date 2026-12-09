import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8879';
const baseline = process.env.TEST_AWARDS_BASELINE === '1';
const output = process.env.TEST_OUTPUT || 'outputs/awards-management';
const phase = baseline ? 'before' : 'after';
const fixture = fs.readFileSync(baseline ? 'tmp/awards-before-index.html' : 'index.html', 'utf8')
  .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*|supabase-[^"]*)"[^>]*><\/script>/g, '')
  .replace('</body>', '<script>(' + initialize.toString() + ')();</script></body>');
const browser = await chromium.launch({channel:process.platform === 'win32' ? 'msedge' : undefined});
const results = [];
fs.mkdirSync(output,{recursive:true});

function initialize() {
  const persisted = sessionStorage.getItem('awards-fixture');
  db = persisted ? JSON.parse(persisted) : structuredClone(AUAUSAVE_DATA.seed);
  if (!persisted) {
    const main = 'award-section-auausave';
    const entries = [
      ['fixture-duo','duo','BL Supporting Duo Award','The Viral Hits Love Moment Awards 2026',6,30],
      ['fixture-mr','duo','รางวัลนักแสดงซีรีส์วายดาวรุ่งแห่งปีซีรีส์เรื่องMr. Fanboy Series (รักสุดใจนายแฟนบอย)','Best Artist Award 2026',11,28],
      ['fixture-elle','auau','ELLE MEN STYLE AWARDS 2026','ELLE MEN STYLE AWARDS 2026',11,25],
      ['fixture-howe','auau','HOWE RISING ICON AWARD 2026','HOWE AWARDS 2026',10,20],
      ['fixture-save','save','HOWE RISING ICON AWARD 2026','HOWE AWARDS 2026',10,20],
    ];
    db.awards = entries.map(([id,artistId,title,org,month,day],index) => {
      const mainSectionId = index < 2 ? main : 'award-section-' + artistId;
      return {id,artistId,title,org,month,day,year:2026,mainSectionId,
        sectionAssignments:[{mainSectionId,displayOrder:index + 1}]};
    });
  }
  ensureAwardSections();
  ensureHomePageSettings();
  ensureLocalizationSettings();
  window.auausaveDB = {
    session:async()=>({data:{session:{user:{email:'preview@example.test'}}}}),
    save:async snapshot => {
      sessionStorage.setItem('awards-fixture',JSON.stringify(snapshot));
      return snapshot;
    },
    upsertAwardSectionAssignments:async rows=>rows,
    removeAwardAssignment:async()=>true,
    upsertAwardAssignments:async()=>true,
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
    const errors=[];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*',route=>{
      const request=route.request();
      const url=new URL(request.url());
      if (url.origin!==origin) return route.abort();
      if (request.isNavigationRequest()) return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
      if (baseline && url.pathname === '/app.js') return route.fulfill({contentType:'text/javascript',path:'tmp/awards-before-app.js'});
      const file=path.resolve('.'+decodeURIComponent(url.pathname));
      return file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()
        ? route.fulfill({path:file}) : route.fulfill({status:404});
    });
    await page.goto(origin+'/admin/?tab=awards');
    const tabs=page.locator('.yearly-admin-tabs');
    const modal=page.locator('#modal');
    const submit=async()=>{
      await modal.locator('button[type="submit"]').press('Enter');
      await modal.waitFor({state:'hidden'});
    };
    const select=async name=>{
      const tab=tabs.locator('button',{hasText:name});
      await tab.click();
      if (!baseline) assert.equal(await tab.getAttribute('aria-selected'),'true');
    };
    const snap=async tab=>{
      await page.evaluate(()=>scrollTo(0,0));
      if (!baseline) {
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,tab+' '+width);
        if (tab !== 'content') {
          const box=await page.locator('.admin-awards .award-icon:visible').first().boundingBox();
          const size=width===390 ? 44 : 34;
          assert.deepEqual([box.width,box.height],[size,size]);
          if (width === 390) {
            const wrapped=await page.locator('.admin-awards .actions:visible').evaluateAll(groups=>groups.some(group=>{
              const actions=[...group.querySelectorAll('button')].map(button=>button.getBoundingClientRect());
              return actions.some(action=>action.top!==actions[0].top || action.right>group.getBoundingClientRect().right+1);
            }));
            assert.equal(wrapped,false,tab+' actions fit on one row');
          }
        }
      }
      await page.screenshot({path:output+'/'+phase+'-'+tab+'-'+width+'.png',fullPage:true});
    };

    await select('หัวข้อและคำอธิบาย');
    const content=page.locator('[data-page-content-settings="awards"]');
    await snap('content');
    await select('ข้อมูลทั้งหมด');
    await snap('records');
    await select('หัวข้อและคำอธิบาย');
    if (!baseline) {
      await tabs.getByRole('tab',{name:'หัวข้อและคำอธิบาย'}).press('ArrowRight');
      const active=tabs.getByRole('tab',{name:'จัดการรางวัล'});
      assert.equal(await active.getAttribute('aria-selected'),'true');
      assert.ok(await active.evaluate(button=>document.activeElement===button));
      await active.press('Home');
    }
    await content.getByRole('button',{name:'แก้ไขข้อความ'}).click();
    await modal.locator('[name=title]').fill('Awards fixture title');
    await modal.locator('[name=description]').fill('Awards fixture description');
    await submit();
    await page.reload();
    await select('หัวข้อและคำอธิบาย');
    assert.match(await content.innerText(),/Awards fixture title/);

    await select('จัดการรางวัล');
    const main=page.locator('.award-admin-folder.main');
    const mainNamed=name=>main.filter({has:page.locator('.folder-title strong',{hasText:new RegExp('^'+name+'$')})});
    const folderHead=node=>node.locator(':scope > header');
    const sectionButton=(node,action)=>folderHead(node).locator('button[onclick^="'+action+'"]');
    const edit=(node)=>node.locator('button[onclick^="openForm"]');
    const duo=mainNamed('AUAUSAVE');
    const auau=mainNamed('AUAU');
    await sectionButton(auau,'toggleAwardAdminFolder').click();
    await snap('manage');
    if (!baseline) {
      const firstUp=sectionButton(duo,'moveAwardSection').first();
      assert.equal(await firstUp.getAttribute('aria-disabled'),'true');
      assert.equal(await firstUp.getAttribute('title'),'อยู่ลำดับแรกแล้ว');
      assert.equal(await sectionButton(duo,'toggleAwardAdminFolder').getAttribute('aria-expanded'),'true');
    }
    await sectionButton(duo,'toggleAwardAdminFolder').press('Enter');
    await duo.locator('.award-admin-folder-body').waitFor({state:'hidden'});
    await sectionButton(duo,'toggleAwardAdminFolder').press('Enter');
    assert.ok(await duo.locator('.award-admin-folder-body').isVisible());
    await page.getByRole('button',{name:'+ เพิ่ม Section หลัก',exact:true}).click();
    await modal.locator('[name=name]').fill('Fixture Main');
    await modal.locator('[name=displayOrder]').fill('99');
    await submit();
    await sectionButton(mainNamed('Fixture Main'),'openAwardSectionForm').click();
    await modal.locator('[name=name]').fill('Fixture Renamed');
    await submit();
    const extra=mainNamed('Fixture Renamed');
    await sectionButton(extra,'toggleAwardSection').click();
    assert.match(await folderHead(extra).innerText(),/Inactive/);
    await sectionButton(extra,'toggleAwardSection').click();
    assert.match(await folderHead(extra).innerText(),/Active/);
    const mainNames=()=>main.locator(':scope > header .folder-title strong').allTextContents();
    const prior=await mainNames();
    await sectionButton(extra,'moveAwardSection').first().press('Enter');
    assert.notDeepEqual(await mainNames(),prior);
    if (width===1440) {
      await folderHead(extra).locator('.drag-handle').dragTo(folderHead(main.last()));
      assert.deepEqual(await mainNames(),prior);
    }
    page.once('dialog',dialog=>dialog.dismiss());
    await sectionButton(extra,'removeAwardSection').click();
    assert.equal(await extra.count(),1);
    page.once('dialog',dialog=>dialog.accept());
    await sectionButton(extra,'removeAwardSection').click();
    assert.equal(await extra.count(),0);

    await auau.getByRole('button',{name:'+ เพิ่ม Subsection',exact:true}).click();
    assert.equal(await modal.locator('[name=parentId]').inputValue(),'award-section-auau');
    await modal.locator('[name=name]').fill('Fixture Subsection');
    await modal.locator('[name=displayOrder]').fill('99');
    await submit();
    const sub=auau.locator('.subsection').filter({hasText:'Fixture Subsection'});
    await sectionButton(sub,'openAwardSectionForm').click();
    await modal.locator('[name=name]').fill('Fixture Subsection edited');
    await submit();
    await sectionButton(sub,'toggleAwardSection').click();
    assert.match(await folderHead(sub).innerText(),/Inactive/);
    await sectionButton(sub,'toggleAwardSection').click();
    await sectionButton(sub,'moveAwardSection').first().press('Enter');
    assert.notEqual(await auau.locator('.subsection').last().locator('.folder-title strong').innerText(),'Fixture Subsection edited');
    page.once('dialog',dialog=>dialog.accept());
    await sectionButton(sub,'removeAwardSection').click();
    assert.equal(await sub.count(),0);

    const duoRows=duo.locator('.award-admin-record');
    const titles=()=>duoRows.locator('.award-admin-record-copy strong').allTextContents();
    const original=await titles();
    await duoRows.first().locator('button[onclick^="moveAwardInFolder"]').last().press('Enter');
    await page.waitForFunction(()=>reorderingAwardIds.size===0);
    assert.deepEqual(await titles(),[original[1],original[0]]);
    if (width===1440) {
      await duoRows.first().locator('.drag-handle').dragTo(duoRows.last());
      await page.waitForFunction(()=>reorderingAwardIds.size===0);
      assert.deepEqual(await titles(),original);
    }
    await edit(duoRows.first()).click();
    await modal.locator('[name=title]').fill('Fixture award edited in Section');
    await submit();
    const editedInSection=duoRows.filter({hasText:'Fixture award edited in Section'});
    await editedInSection.getByRole('button',{name:'Sections',exact:true}).click();
    assert.ok(await modal.locator('input[name=placement]').first().isChecked());
    await modal.locator('input[name=placement][value="award-section-save|"]').press('Space');
    await submit();
    assert.ok(await page.evaluate(()=>{
      const award=db.awards.find(item=>item.title==='Fixture award edited in Section');
      return awardHasPlacement(award,'award-section-save','');
    }));
    await duo.getByRole('button',{name:'+ เลือกรางวัลจากข้อมูลทั้งหมด',exact:true}).click();
    await modal.locator('[name=awardId][value=fixture-elle]').check();
    await submit();
    const inserted=duoRows.filter({hasText:'ELLE MEN STYLE'});
    await inserted.waitFor();
    await inserted.getByRole('button',{name:'นำออกจาก Section',exact:true}).click();
    await inserted.waitFor({state:'hidden'});
    assert.ok(await page.evaluate(()=>db.awards.some(award=>award.id==='fixture-elle')));

    await select('ข้อมูลทั้งหมด');
    const rows=page.locator('.data-table tbody tr');
    const count=await rows.count();
    assert.match(await page.locator('.data-table').locator('..').innerText(),new RegExp(count+' รายการ'));
    await rows.first().getByRole('button',{name:'+ Section',exact:true}).click();
    await modal.locator('input[name=placement]').first().waitFor();
    await modal.getByRole('button',{name:'ยกเลิก',exact:true}).click();
    await edit(rows.first()).click();
    await modal.locator('[name=title]').fill('Fixture edited award');
    await submit();
    const edited=rows.filter({hasText:'Fixture edited award'});
    await edited.waitFor();
    await page.getByRole('button',{name:'+ เพิ่มข้อมูล',exact:true}).click();
    await modal.locator('[name=title]').fill('Fixture new award');
    await modal.locator('[name=adminDate]').fill('2026-12-02');
    await modal.locator('[name=org]').fill('Fixture event');
    await modal.locator('[name=artistChoice]').first().press('Space');
    await submit();
    const added=rows.filter({hasText:'Fixture new award'});
    await added.waitFor();
    assert.equal(await rows.count(),count+1);
    page.once('dialog',dialog=>dialog.dismiss());
    await added.locator('button[onclick^="removeItem"]').click();
    assert.equal(await added.count(),1);
    page.once('dialog',dialog=>dialog.accept());
    await added.locator('button[onclick^="removeItem"]').click();
    assert.equal(await rows.count(),count);
    assert.deepEqual(errors,[]);
    results.push({width,pageCopy:'passed',mainSections:'passed',subsections:'passed',awardPlacement:'passed',records:'passed'});
    console.log(JSON.stringify(results.at(-1)));
    await page.close();
  }
} finally {
  fs.writeFileSync(output+'/'+phase+'-results.json',JSON.stringify(results,null,2));
  await browser.close();
}
