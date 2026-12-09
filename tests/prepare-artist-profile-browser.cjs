const fs=require('node:fs');
let html=fs.readFileSync('index.html','utf8');
html=html.replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^\"]*|supabase-[^\"]*)"[^>]*><\/script>/g,'');
html=html.replace('</body>',String.raw`<script>
db=JSON.parse(sessionStorage.getItem('artist-profile-fixture')||'null')||structuredClone(AUAUSAVE_DATA.seed);
db.artists.forEach(artist=>{artist.id=canonicalArtistId(artist.id);artist.nameEN||=artist.name+' Full Name';artist.bio||='Artist biography.';});
if(!db.artists.some(artist=>artist.id==='AT04'))db.artists.push({id:'AT04',name:'MHIIPREAW',nameEN:'MhiiPraew',realName:'หมีแพรว',initial:'MP',role:'DAUGHTER',bio:'A mascot.'});
db.siteSettings||={};db.siteSettings.personalProfiles||={};
if(!sessionStorage.getItem('artist-profile-fixture')){
db.siteSettings.personalProfiles.AT03={zodiac:'Gemini',chineseZodiac:'Year of the Goat',bloodType:'O',education:'Faculty of Communication Arts',height:'174 cm',weight:'52 kg',bust:'31 in',waist:'26 in',shirtTops:'L',shoe:'40 EU',wristSize:'15–16 cm',fingerLeftT:'6',fingerRightT:'6',favorites:'Food | Somtum\nFruit | Apple',motto:'Keep going',updatedDate:'2026-11-24',moreAbout:'## Pets\nSave has two cats named Somsom and Jewjew, and one dog named Dada.\n## Pet Instagram Accounts\nSomsom: @som.somwrg\nDada: @dada_baby11'};
db.siteSettings.personalProfiles.AT04={zodiac:'Taurus',chineseZodiac:'Horse',education:'DMD Nursery',moreAbout:'เรื่องราวของหมีแพรว\n\nหมีแพรวชอบสวน ดอกไม้ และการถ่ายรูป'};
}
ensureHomePageSettings();ensureLocalizationSettings();
window.fixtureFailure=false;window.fixtureSavingDelay=0;window.fixtureSaved=null;
window.auausaveDB={session:async()=>({data:{session:{user:{email:'fixture@example.test'}}}}),save:async value=>{if(fixtureSavingDelay)await new Promise(resolve=>setTimeout(resolve,fixtureSavingDelay));if(fixtureFailure)throw new Error('Simulated offline');window.fixtureSaved=structuredClone(value);sessionStorage.setItem('artist-profile-fixture',JSON.stringify(value));return value;}};
adminAuthenticated=true;adminDatabaseLoaded=true;adminTab='artists';requestAdminAccess=async()=>admin();openArtistManager('AT03','data');
</script></body>`);
fs.mkdirSync('tmp',{recursive:true});fs.writeFileSync('tmp/artist-profile-browser.html',html);
