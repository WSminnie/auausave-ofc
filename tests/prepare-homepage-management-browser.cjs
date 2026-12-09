// Isolated local fixture. All remote database requests are removed.
const fs = require('node:fs');
let html = fs.readFileSync('index.html', 'utf8');
html = html.replace(/(src|href)="((?:series\/|styles\.css|data\.js|event-participation\.js|app\.js|public-routes\.js|admin\/)[^"]*)"/g, '$1="/$2"');
html = html.replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^\"]*|supabase-[^\"]*)"[^>]*><\/script>/g, '');
html = html.replace('</body>', `<script>
(() => {
const savedFixture = JSON.parse(sessionStorage.getItem('homepage-management-db') || 'null');
if (savedFixture) db = savedFixture;
db.siteSettings ||= {};
db.artists.forEach(artist => artist.id = canonicalArtistId(artist.id));
if (!db.artists.some(artist => artist.id === 'AT04')) db.artists.push({id:'AT04',name:'MHIIPREAW',realName:'หมีแพรว',initial:'MP',role:'DAUGHTER',color:'#a1bdcc'});
if (!savedFixture) {
  db.siteSettings.homeArtistOrder = ['AT03','AT01','AT02','AT04'];
  db.siteSettings.homeScheduleOrder = ['AT02','AT03','AT04','AT01'];
}
db.events = [
 { id:'one', artistId:'AT02', date:'2099-01-01', title:'AUAU early', time:'10:00 - 11:00' },
 { id:'two', artistId:'AT03', date:'2099-01-01', title:'SAVE early', time:'10:00 - 11:30' },
 { id:'three', artistId:'AT02', date:'2099-01-01', title:'AUAU late', time:'12:00' },
 { id:'four', artistId:'AT04', date:'2099-01-02', title:'MHIIPREAW later', time:'08:00' },
 { id:'today', artistId:'AT01', date:homeScheduleBangkokDate(), title:'AUAUSAVE today', time:'09:00' }
];
db.eventOrderByDate = { '2099-01-01': ['three', 'two', 'one'] };
ensureHomePageSettings(); ensureLocalizationSettings();
window.previewSaveFailure = false; window.previewSaveDelay = 0;
window.previewOrderSaves = []; window.previewFullSaves = 0;
let persisted = structuredClone(db);
async function savePreview(value) {
  if (window.previewSaveDelay) await new Promise(resolve => setTimeout(resolve, window.previewSaveDelay));
  if (window.previewSaveFailure) throw new Error('Simulated offline');
  persisted = structuredClone(value);
  sessionStorage.setItem('homepage-management-db', JSON.stringify(persisted));
  return value;
}
window.auausaveDB = {
 session:async()=>({data:{session:{user:{email:'preview@example.test'}}}}),
  save:async value => { window.previewFullSaves++; return savePreview(value); },
  saveHomepageArtistOrder:async ids => {
    window.previewOrderSaves.push([...ids]);
    await savePreview({ ...persisted, siteSettings: { ...persisted.siteSettings, homeArtistOrder: ids, homeScheduleOrder: ids } });
    return true;
  }
};
adminAuthenticated=true; adminDatabaseLoaded=true;
requestAdminAccess=async()=>admin();
if (PublicRoutes.resolve(location) === 'admin') {
  adminTab='artists'; admin();
} else {
  router();
}
})();
</script></body>`);
fs.mkdirSync('tmp', { recursive: true });
fs.writeFileSync('tmp/homepage-management.html', html);
console.log('Fixture written to tmp/homepage-management.html');
