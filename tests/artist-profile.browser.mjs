import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8876';
const browser=await chromium.launch({headless:true,channel:process.platform==='win32'?'msedge':undefined});
const results=[],errors=[];fs.mkdirSync('outputs/artist-profile',{recursive:true});
try{
for(const width of [390,834,1440]){
 const page=await browser.newPage({viewport:{width,height:1100}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.route(origin+'/**',route=>{
   if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync('tmp/artist-profile-browser.html','utf8')});
   const file=path.resolve('.'+new URL(route.request().url()).pathname);
   return file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()
     ?route.fulfill({path:file}):route.fulfill({status:404,body:'Fixture asset not found'});
 });
 await page.goto(origin+'/tmp/artist-profile-browser.html#admin');
 await page.locator('[data-artist-overview]').waitFor();
 await page.evaluate(()=>{history.pushState(null,'','/savewrg');router();});
 const publicProfile=page.locator('.personal-profile-layout');
 await publicProfile.waitFor();
 const positions=await publicProfile.evaluate(layout=>{
   const box=node=>node.getBoundingClientRect();
   const basics=layout.querySelector('.personal-basics');
   const sizing=layout.querySelector('.personal-sizing');
   const [label,value]=basics.querySelector('.personal-row').children;
   const metrics=[...sizing.querySelector('.sizing-metrics').children];
   const boxes=[...sizing.querySelector('.sizing-box-grid').children];
   return {
     sameRow:box(value).left>box(label).left&&Math.abs(box(value).top-box(label).top)<8,
     metrics:metrics.map(node=>node.querySelector('span').textContent),
     metricsSideBySide:box(metrics[0]).top===box(metrics[1]).top,
     boxes:boxes.map(node=>node.querySelector('span').textContent),
     wrist:sizing.querySelector('.wrist-size strong').textContent,
     fingers:sizing.querySelector('.finger-table tbody').rows.length,
     overflow:document.documentElement.scrollWidth>innerWidth,
   };
 });
 assert.deepEqual(positions,{
   sameRow:true,metrics:['Height','Weight'],metricsSideBySide:true,
   boxes:['Bust','Waist','Shirt/Tops','Shoe'],wrist:'15–16 cm',fingers:2,overflow:false,
 });
 const moreAbout=publicProfile.locator('.personal-more-about');
 const aboutLayout=await moreAbout.evaluate(card=>{
   const grid=card.querySelector('.personal-more-grid');
   const rowCounts=()=>{
     const blocks=[...card.querySelectorAll('.personal-more-detail')];
     const tops=blocks.map(block=>block.getBoundingClientRect().top);
     return [...new Set(tops)].map(top=>tops.filter(value=>value===top).length);
   };
   const result={
     twoBlocks:rowCounts(),
     separator:getComputedStyle(grid.firstElementChild).borderTopWidth,
     headingCase:getComputedStyle(grid.querySelector('span')).textTransform,
     linkWeight:getComputedStyle(grid.querySelector('a')).fontWeight,
   };
   grid.outerHTML=ArtistProfile.renderMoreAbout('## Pets\nTwo cats and one dog\n## Pet Instagram Accounts\nCat: @example_cat\n## Fun facts\nFootball');
   result.threeBlocks=rowCounts();
   card.querySelector('.personal-more-grid').outerHTML=ArtistProfile.renderMoreAbout(
     'Introduction\n## Pets\nTwo cats and one dog\n## Pet Instagram Accounts\nCat: @example_cat\n## Fun facts\nFootball'
   );
   result.fourBlocks=rowCounts();
   card.querySelector('.personal-more-grid').replaceWith(grid);
   return result;
 });
 assert.deepEqual(aboutLayout,{
   threeBlocks:width===390?[1,1,1]:[3],
   twoBlocks:width===390?[1,1]:[2],
   fourBlocks:width===390?[1,1,1,1]:[2,2],
   separator:'1px',headingCase:'uppercase',linkWeight:'700',
 });
 await moreAbout.screenshot({path:`outputs/artist-profile/more-details-${width}.png`});
 const favorites=publicProfile.locator('.personal-favorites');
 const favoritesStyles=await favorites.evaluate(card=>{
   const row=card.querySelector('.personal-row');
   const [label,value]=row.children;
   const rowStyle=getComputedStyle(row);
   const motto=getComputedStyle(card.querySelector('blockquote'));
   return {
     headingBorder:getComputedStyle(card.querySelector('h3')).borderBottomWidth,
     columns:value.getBoundingClientRect().left>label.getBoundingClientRect().left,
     rowTopBorder:rowStyle.borderTopWidth,
     rowBottomBorder:rowStyle.borderBottomWidth,
     rowPadding:rowStyle.paddingTop,
     valueFontSize:getComputedStyle(value).fontSize,
     mottoAccent:motto.borderLeftWidth,
     mottoRadius:motto.borderRadius,
     mottoPadding:motto.paddingTop,
   };
 });
 assert.deepEqual(favoritesStyles,{
   headingBorder:'0px',columns:true,rowTopBorder:'1px',rowBottomBorder:'0px',
   rowPadding:'10px',valueFontSize:'13px',mottoAccent:'1px',mottoRadius:'15px',mottoPadding:'18px',
 });
 await favorites.screenshot({path:`outputs/artist-profile/favorites-restored-${width}.png`});
 await publicProfile.screenshot({path:`outputs/artist-profile/restored-${width}.png`});
 await page.evaluate(()=>openArtistManager('AT03','data'));
 assert.equal(await page.locator('input[name="birth"]').getAttribute('type'),'date');
 assert.equal(await page.locator('textarea[name="bio"],[data-ap-bio-count]').count(),0);
 assert.equal(await page.locator('input[name="color"]').count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Overview overflow '+width);
 await page.screenshot({path:`outputs/artist-profile/overview-${width}.png`,fullPage:true});
 await page.getByLabel('Nickname', {exact:false}).fill('SAVE UPDATED');
 assert.equal(await page.locator('[data-ap-preview-name]').innerText(),'SAVE UPDATED');
 if(width<768)await page.evaluate(()=>openAdminSidebar());
 page.once('dialog',dialog=>dialog.dismiss());
 await page.locator('[data-admin-tab="dashboard"]').click();
 if(width<768)await page.evaluate(()=>closeAdminSidebar(false));
 assert.equal(await page.locator('input[name="name"]').inputValue(),'SAVE UPDATED','cancel navigation retains draft');
 await page.getByRole('button',{name:'Discard',exact:true}).click();
 assert.equal(await page.locator('input[name="name"]').inputValue(),'SAVE');
 await page.locator('input[name="name"]').fill('SAVE EDITED');
 await page.getByRole('button',{name:'Save changes',exact:true}).click();
 await page.waitForFunction(()=>window.fixtureSaved?.artists.some(artist=>artist.name==='SAVE EDITED'));
 assert.ok(await page.evaluate(()=>window.fixtureSaved.artists.find(artist=>artist.id==='AT03').bio));
 assert.equal(await page.locator('[data-ap-status]').innerText(),'0 unsaved changes');
 if(width===1440){
   await page.locator('.ap-stats button').filter({hasText:'socials'}).click();
   assert.equal(await page.locator('[data-artist-socials]').count(),1);
   await page.getByRole('link',{name:'Overview',exact:true}).click();
   await page.locator('input[name="name"]').fill('Discard this edit');
   page.once('dialog',dialog=>dialog.accept());
   await page.evaluate(()=>openArtistManager('AT02','data'));
   await page.evaluate(()=>openArtistManager('AT03','data'));
   assert.equal(await page.locator('input[name="name"]').inputValue(),'SAVE EDITED');
   await page.locator('#ap-photo-input').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/b9sAAAAASUVORK5CYII=','base64')});
   await page.locator('#cropImageModal').waitFor();assert.equal(await page.evaluate(()=>cropRatio()),1);
   await page.locator('#cropImageModal [onclick="applyCroppedImage()"]').click();
   assert.match(await page.locator('.ap-photo img').getAttribute('src'),/^data:image\/jpeg/);
   await page.getByRole('button',{name:'Discard',exact:true}).click();
 }
 await page.getByRole('link',{name:'Personal profile',exact:true}).click();
 assert.equal(new URL(page.url()).searchParams.get('view'),'personal');
 assert.equal(await page.locator('[data-ap-group]').count(),5);
 assert.equal(await page.locator('[data-ap-group="personal"] input[name="zodiac"]').getAttribute('type'),'text');
 assert.equal(await page.locator('textarea[name="education"]').count(),1);
 await page.getByRole('button',{name:'Hide Weight',exact:true}).click();
 assert.equal(await page.locator('input[name="weight"]').inputValue(),'52 kg');
 assert.equal(await page.getByRole('button',{name:'Show Weight',exact:true}).getAttribute('aria-pressed'),'true');
 await page.getByRole('switch',{name:'Sizing',exact:true}).click();
 assert.equal(await page.locator('#ap-group-body-sizing').isVisible(),false);
 if(width<768)await page.getByRole('button',{name:'Expand More about Save',exact:true}).click();
 await page.locator('textarea[name="moreAbout"]').fill('## Pets\nTwo cats\n## Pet X accounts\nCat : @example_cat\n## Fun facts\nFootball');
 assert.equal(await page.locator('[data-ap-blocks] span').count(),3);
 const morePreview=page.locator('[data-ap-more-preview]');
 assert.equal(await morePreview.locator('.personal-more-detail').count(),3);
 assert.equal(await morePreview.locator('a').getAttribute('href'),'https://x.com/example_cat');
 assert.equal(await morePreview.locator('.personal-more-detail > span').first()
   .evaluate(heading=>getComputedStyle(heading).textTransform),'uppercase');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Personal overflow '+width);
 await page.screenshot({path:`outputs/artist-profile/personal-${width}.png`,fullPage:true});
 await page.evaluate(()=>window.fixtureFailure=true);
 await page.getByRole('button',{name:'Save profile',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[data-ap-status]')?.textContent.includes('Unable to save'));
 assert.equal(await page.locator('textarea[name="moreAbout"]').inputValue(),'## Pets\nTwo cats\n## Pet X accounts\nCat : @example_cat\n## Fun facts\nFootball');
 assert.notEqual(await page.evaluate(()=>artistById('AT03').profileVisibility?.groups.sizing),false,'failed save rolls back live mask');
 await page.evaluate(()=>window.fixtureFailure=false);
 await page.getByRole('button',{name:'Save profile',exact:true}).click();
 await page.waitForFunction(()=>window.fixtureSaved?.artists.find(artist=>artist.id==='AT03')?.profileVisibility?.groups.sizing===false);
 const publicHtml=await page.evaluate(()=>renderPersonalProfile(artistById('AT03')));
 assert.doesNotMatch(publicHtml,/personal-sizing/);assert.match(publicHtml,/personal-profile-layout--single/);assert.match(publicHtml,/data-block-count="3"/);
 await page.evaluate(()=>{artistManagerArtistId='';history.pushState(null,'','/savewrg');router();scrollTo(0,0);});
 await page.locator('main.save-profile-page').waitFor();
 await page.waitForTimeout(400);
 await page.screenshot({path:`outputs/artist-profile/public-${width}.png`,fullPage:true});
 assert.equal(await page.locator('.personal-more-grid[data-block-count="3"]').count(),1);
 await page.evaluate(()=>openArtistManager('AT03','personal'));
 await page.reload();await page.locator('[data-artist-overview]').waitFor();
 await page.getByRole('link',{name:'Personal profile',exact:true}).click();
 assert.equal(await page.getByRole('switch',{name:'Sizing',exact:true}).getAttribute('aria-checked'),'false');
 assert.equal(await page.evaluate(()=>db.siteSettings.personalProfiles.AT03.weight),'52 kg');
 for(const group of ['Personal information','More about Save','Favorites','Motto'])await page.getByRole('switch',{name:group,exact:true}).click();
 await page.getByRole('button',{name:'Save profile',exact:true}).click();
 await page.waitForFunction(()=>Object.values(artistById('AT03').profileVisibility.groups).every(value=>value===false));
 await page.evaluate(()=>{artistManagerArtistId='';history.pushState(null,'','/savewrg');router();});
 await page.locator('main.save-profile-page').waitFor();
 assert.equal(await page.locator('[data-save-tab="profile"]').count(),0);
 assert.equal(await page.locator('[data-save-panel="schedule"]').isVisible(),true);
 assert.equal(new URL(page.url()).pathname,'/savewrg/schedule');
 assert.equal(await page.locator('.personal-profile-section').count(),0);
 if(width===1440){
   await page.evaluate(()=>{
     const id='a1999999999999';db.artists.push({id,name:'Future Artist',initial:'F',role:'Artist',bio:'Future artist biography'});
     db.siteSettings.personalProfiles[id]={moreAbout:'## A new story\nProfile content'};ensureArtistPageBuilders();
     history.pushState(null,'','/artist/'+id);router();
   });
   assert.equal(await page.locator('[data-save-tab="profile"]').count(),1);
   assert.match(await page.locator('.personal-more-about').innerText(),/A NEW STORY|A new story/i);
 }
 await page.evaluate(()=>openArtistManager('AT04','personal'));
 const arrangement=page.locator('[data-profile-card-editor]');
 await arrangement.locator('summary').click();
 if(width===1440){
   await arrangement.locator('[data-card-order-key="more_about"] .ap-card-order-grip')
     .dragTo(arrangement.locator('[data-card-order-key="sizing"]'));
 }else{
   await arrangement.getByRole('button',{name:'Move More about MHIIPREAW up',exact:true}).press('Enter');
 }
 const personalWidth=arrangement.getByRole('combobox',{name:'Width for Personal information',exact:true});
 const aboutWidth=arrangement.getByRole('combobox',{name:'Width for More about MHIIPREAW',exact:true});
 await personalWidth.selectOption('half');
 await aboutWidth.selectOption('half');
 assert.equal(await page.evaluate(()=>db.siteSettings.personalProfiles.AT04.cardLayout),undefined);
 const preview=await arrangement.locator('[data-preview-card]').evaluateAll(nodes=>nodes.map(node=>[
   node.dataset.previewCard,node.style.getPropertyValue('--profile-card-span'),
 ]));
 assert.deepEqual(preview,[['personal','6'],['more_about','6']]);
 await page.screenshot({path:`outputs/artist-profile/card-order-admin-${width}.png`});
 await page.getByRole('button',{name:'Save profile',exact:true}).click();
 await page.waitForFunction(()=>window.fixtureSaved?.siteSettings.personalProfiles.AT04.cardLayout?.[1]?.key==='more_about');
 await page.reload();
 await page.evaluate(()=>{history.pushState(null,'','/mhiipraew');router();});
 const customCards=page.locator('.personal-profile-layout--custom');
 await customCards.waitFor();
 const alignment=await customCards.evaluate(node=>{
   const a=node.querySelector('[data-profile-card=personal]').getBoundingClientRect();
   const b=node.querySelector('[data-profile-card=more_about]').getBoundingClientRect();
   return { paired:a.top===b.top&&b.left>a.left, stacked:b.top>=a.bottom&&b.left===a.left,
     overflow:document.documentElement.scrollWidth>innerWidth };
 });
 assert.deepEqual(alignment,{paired:width>850,stacked:width<=850,overflow:false});
 assert.match(await customCards.locator('[data-profile-card=more_about]').innerText(),/เรื่องราวของหมีแพรว/);
 assert.equal(await customCards.locator('[data-profile-card=sizing]').count(),0);
 await customCards.screenshot({path:`outputs/artist-profile/card-order-public-${width}.png`});
 if(width===1440){
   await page.evaluate(()=>openArtistManager('AT04','personal'));
   await arrangement.locator('summary').click();
   assert.equal(await aboutWidth.inputValue(),'half');
   await arrangement.getByRole('button',{name:'Reset layout',exact:true}).click();
   await page.getByRole('button',{name:'Save profile',exact:true}).click();
   await page.waitForFunction(()=>window.fixtureSaved?.siteSettings.personalProfiles.AT04.cardLayout===null);
   await page.evaluate(()=>{history.pushState(null,'','/mhiipraew');router();});
   assert.equal(await page.locator('.personal-profile-layout--custom').count(),0);
 }
 results.push({width,overview:'passed',personal:'passed',rollback:'passed',reload:'passed',autoHiddenTab:'passed',cardLayout:'passed'});
 await page.close();
}
assert.deepEqual(errors,[]);fs.writeFileSync('outputs/artist-profile/browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
