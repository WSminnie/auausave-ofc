const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
for(const file of ['index.html','series/index.html','admin/index.html','dist/client/index.html','dist/client/series/index.html'])test(file+' pins the existing SDK and keeps compatible page protections',()=>{
 const html=fs.readFileSync(file,'utf8');
 assert.match(html,/@supabase\/supabase-js@2\.120\.0" integrity="sha384-WNkkpSDVun\+\+lc5olg6hk3UJoG6WIndnfdfLtjOTYBJYWqroRMUETn46wGgXAmM5" crossorigin="anonymous"/);
 assert.match(html,/<meta name="referrer" content="strict-origin-when-cross-origin"/);
 assert.match(html,/object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests/);
 assert.match(html,/supabase-db\.js\?v=202612(?:09-security|27-brand-partners)/);assert.match(html,/app\.js\?v=(?:20261209-(?:security|projects-pearl)|20261215-project-donation-qr-crop|20261227-brand-partners)/);
});
