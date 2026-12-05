// Isolated PostgreSQL staging. Synthetic data only; no credentials or production snapshot.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const { PGlite }=await import('../tmp/profile-stage-runtime/node_modules/@electric-sql/pglite/dist/index.js');
const { buildValidationSql }=require('./artist-profile-migration.cjs');
const pg=new PGlite();
try {
  await pg.exec(`create role anon; create role authenticated; create role service_role;
    create table public.artists(id text primary key,nickname text not null,bio text,created_at timestamptz default '2000-01-01');
    create table public.site_settings(id text primary key,settings jsonb not null);
    insert into public.artists(id,nickname,bio) values ('AT01','Pair','Preserve bio'),('AT02','Artist two','Original'),('AT03','Artist three','Original'),('AT04','New artist','Original');`);
  await pg.query('insert into public.site_settings values ($1,$2)', ['homepage',JSON.stringify({personalProfiles:{AT02:{moreAbout:'Pets\nTwo pets\nPet Instagram Account\nPet: @example'},AT03:{moreAbout:'Pets\nOne pet\nPet Instagram Accounts\nName: @example_2'},AT04:{moreAbout:'A plain story'}},homeArtistOrder:['AT04','AT02','AT03','AT01'],unrelated:{keep:true}})]);
  const results=await pg.exec(buildValidationSql());
  const summary=results.flatMap(result=>result.rows || []).find(row=>row.validation);
  const untouched=await pg.query("select not exists(select 1 from information_schema.columns where table_schema='public' and table_name='artists' and column_name='profile_visibility') as rolled_back;");
  if(!untouched.rows[0].rolled_back)throw new Error('Staging transaction was not rolled back');
  fs.mkdirSync('outputs/artist-profile',{recursive:true});
  fs.writeFileSync('outputs/artist-profile/migration-local.json',JSON.stringify({engine:'PGlite PostgreSQL',data:'synthetic only',summary,rolledBack:true},null,2));
  console.log(JSON.stringify({staging:'passed',data:'synthetic only',summary,rolledBack:true}));
} catch(error) { console.error(error.message);process.exitCode=1; }
finally { await pg.close(); }
