const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const source=fs.readFileSync('app.js','utf8');
function setup(info={}){const c=vm.createContext({ArtistProfile:require("../artist-profile.js"),parseMoreAbout:require("../artist-profile.js").parseMoreAbout,Intl,Date,canonicalArtistId:x=>x,ensureHomePageSettings(){},db:{siteSettings:{personalProfiles:{AT02:info,AT03:info}}},legacyBirthToDateInput:value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?value:'',escapePageText:value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))});vm.runInContext(source.slice(source.indexOf('function personalProfileLines('),source.indexOf('const renderProfileWithPersonalDetails')),c);vm.runInContext(source.slice(source.indexOf('function formatArtistBirthEnglish('),source.indexOf('function validArtistSocials(')),c);return c;}
test('one shared template renders both possessive names and matches Hero birthday formatting',()=>{const c=setup({updatedDate:'2026-11-24'});for(const [id,name,birth,want] of [['AT02','AUAU','2002-03-08','AuAu'],['AT03','SAVE','2003-06-27','Save']]){const html=c.renderPersonalProfile({id,name,birth});assert.ok(html.includes(want+'’s Profile'));assert.ok(html.includes(c.formatArtistBirthEnglish(birth)));assert.match(html,/Profile info last updated on <time datetime="2026-11-24">24 Nov 2026<\/time>/);assert.doesNotMatch(html,/GET TO KNOW/);}});
test('finger table preserves five columns and missing cells with semantic row and column headers',()=>{const c=setup({fingerLeftT:'6',fingerRightI:'5.9-6',wristSize:'15 -16 cm'}),html=c.renderPersonalProfile({id:'AT03',name:'SAVE'});assert.match(html,/<table\b/);assert.match(html,/<thead>/);for(const label of ['Hand','Thumb','Index','Middle','Ring','Little'])assert.ok(html.includes('<th scope="col">'+label+'</th>'));for(const hand of ['Left','Right'])assert.ok(html.includes('<th scope="row">'+hand+'</th>'));assert.match(html,/FINGER SIZE/);assert.match(html,/Unit: cm/);assert.match(html,/15–16 cm/);assert.match(html,/5\.9–6/);assert.doesNotMatch(html,/Finger diameters/i);assert.equal((html.match(/<td>/g)||[]).length,10);});
test('range display preserves values and unrelated punctuation without mutating saved data',()=>{const info={wristSize:'15 -16 cm',fingerLeftT:'5.8 - 6',favorites:'Food | Thai-style salad'},before=JSON.stringify(info),c=setup(info);assert.equal(c.personalProfileRange('15 -16 cm'),'15–16 cm');assert.equal(c.personalProfileRange('5.9-6'),'5.9–6');assert.equal(c.personalProfileRange('Thai-style food'),'Thai-style food');assert.match(c.renderPersonalProfile({id:'AT03',name:'SAVE'}),/Thai-style salad/);assert.equal(JSON.stringify(info),before);});
test('legacy More About headings and pet account lines become safe Instagram links with no bullets',()=>{const c=setup({moreAbout:'## Pets\nTwo cats & one dog.\n\n## Pet Instagram Accounts\n• Somsom : @som.somwrg\n• Dada: @dada_baby11'}),html=c.renderPersonalProfile({id:'AT03',name:'SAVE'});assert.match(html,/personal-more-grid/);assert.match(html,/Two cats &amp; one dog\./);assert.match(html,/Somsom · <a href="https:\/\/instagram.com\/som.somwrg" target="_blank" rel="noopener noreferrer">@som.somwrg<\/a>/);assert.match(html,/https:\/\/instagram.com\/dada_baby11/);assert.doesNotMatch(html,/•/);assert.match(html,/Pets<\/span>/);});
test('unknown More About prose, absent dates and unsafe markup remain safe without invented facts',()=>{const c=setup({moreAbout:'Unstructured note\n<script>alert(1)</script>\nhello@example.com'}),html=c.renderPersonalProfile({id:'AT02',name:'AUAU'});assert.match(html,/Unstructured note/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script|Profile info last updated|instagram.com\/example/);assert.doesNotMatch(html,/<table/);});

test('the profile editor and public section use the current artist and their saved details', () => {
  const c = setup();
  const artists = [
    { id: 'AT01', name: 'AUAUSAVE' },
    { id: 'AT02', name: 'AUAU' },
    { id: 'AT03', name: 'SAVE' },
    { id: 'AT04', name: 'MHIIPREAW' },
    { id: 'AT05', name: 'New & Artist' },
  ];
  let editor = '';
  c.artistById = (id) => artists.find((artist) => artist.id === id);
  c.document = { body: { insertAdjacentHTML: (_position, html) => { editor = html; } } };
  vm.runInContext(source.slice(source.indexOf('function openPersonalProfileForm('), source.indexOf('function savePersonalProfile(')), c);

  c.db.siteSettings.personalProfiles.AT04 = {
    moreAbout: 'Saved MhiiPraew story',
    favorites: 'Flower | Tulips',
    motto: 'Keep growing',
  };
  for (const [id, name] of [['AT04', 'MHIIPREAW'], ['AT02', 'AuAu'], ['AT03', 'Save'], ['AT05', 'New &amp; Artist']]) {
    c.db.siteSettings.personalProfiles[id] ||= {}; c.db.siteSettings.personalProfiles[id].moreAbout ||= '## Facts\nSaved facts';
    c.openPersonalProfileForm(id);
    const heading = `More About ${name}</h3>`;
    assert.ok(editor.includes(heading), id);
    assert.ok(c.renderPersonalProfile(c.artistById(id)).includes(heading), id);
  }
  const publicProfile = c.renderPersonalProfile(c.artistById('AT04'));
  for (const copy of ['Saved MhiiPraew story', 'Tulips', 'Keep growing']) {
    assert.ok(publicProfile.includes(copy));
  }
  assert.equal(c.renderPersonalProfile(c.artistById('AT01')), '');
});
