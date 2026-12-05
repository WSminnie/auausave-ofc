'use strict';

// Generates one rollback-only SQL transaction. It never opens a connection.
// Run: node tests/artist-profile-migration.cjs --write-sql tmp/artist-profile-stage.sql
// Execute the resulting SQL as postgres using execute_sql or psql -v ON_ERROR_STOP=1.
// Actual public data is only SELECTed into isolated clones; all DDL/DML targets
// those clones, and the final ROLLBACK removes every staging object.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const defaults = {
  groups: { personal: true, sizing: true, more_about: true, favorites: true, motto: true },
  fields: { zodiac: true, chinese_zodiac: true, blood_type: true, education: true,
    height: true, weight: true, bust: true, waist: true, shirt: true,
    shoe: true, wrist: true, finger_size: true },
};

function migrationPath() {
  const files = fs.readdirSync(path.join(root, 'supabase/migrations'))
    .filter(name => /^\d+_artist_profile_visibility_more_about\.sql$/.test(name));
  assert.equal(files.length, 1, 'exactly one CLI-created migration is required');
  return path.join(root, 'supabase/migrations', files[0]);
}

function sqlLiteral(value) { return "'" + value.replaceAll("'", "''") + "'"; }
function compiledMigration(sql, schema) {
  return sql.replaceAll('artist_profile_migration_private', `${schema}_audit`)
    .replaceAll('public.artists', `${schema}.artists`)
    .replaceAll('public.site_settings', `${schema}.site_settings`);
}

function scenario(sql, schema, setup, fixtureChecks = '') {
  const migration = compiledMigration(sql, schema);
  return `
create schema ${schema};
${setup}
create temporary table ${schema}_artists_before as select to_jsonb(a) as row from ${schema}.artists a;
create temporary table ${schema}_settings_before as select to_jsonb(s) as row from ${schema}.site_settings s;
${migration}
do $checks$
declare
  old_row jsonb;
  expected jsonb;
  audit record;
  original jsonb;
  mask jsonb;
  defaults constant jsonb := ${sqlLiteral(JSON.stringify(defaults))}::jsonb;
begin
  if (select count(*) from ${schema}_audit.more_about_v1) <> (select count(*) from ${schema}.artists) then
    raise exception '${schema}: report does not cover every artist';
  end if;
  for old_row in select row from ${schema}_artists_before loop
    mask := coalesce(nullif(old_row->'profile_visibility', 'null'::jsonb), '{}'::jsonb);
    expected := mask || jsonb_build_object(
      'groups', (defaults->'groups') || coalesce(mask->'groups', '{}'::jsonb),
      'fields', (defaults->'fields') || coalesce(mask->'fields', '{}'::jsonb));
    if not exists (select 1 from ${schema}.artists a where a.id = old_row->>'id'
      and a.profile_visibility = expected
      and to_jsonb(a) - 'profile_visibility' = old_row - 'profile_visibility') then
      raise exception '${schema}: artist %, visibility normalization or unrelated columns changed', old_row->>'id';
    end if;
  end loop;
  for old_row in select row from ${schema}_settings_before loop
    expected := old_row->'settings';
    if old_row->>'id' = 'homepage' then
      for audit in select * from ${schema}_audit.more_about_v1 loop
        original := expected #> array['personalProfiles', audit.artist_id, 'moreAbout'];
        if original is distinct from audit.original_more_about then
          raise exception '${schema}: original backup mismatch for %', audit.artist_id;
        end if;
        if audit.original_exists is distinct from coalesce(
          jsonb_typeof(expected #> array['personalProfiles', audit.artist_id]) = 'object'
          and (expected #> array['personalProfiles', audit.artist_id]) ? 'moreAbout', false) then
          raise exception '${schema}: original presence mismatch for %', audit.artist_id;
        end if;
        if audit.status = 'changed' then
          expected := jsonb_set(expected, array['personalProfiles', audit.artist_id, 'moreAbout'], audit.migrated_more_about, false);
        end if;
      end loop;
    end if;
    if not exists (select 1 from ${schema}.site_settings s where s.id = old_row->>'id'
      and s.settings = expected and to_jsonb(s) - 'settings' = old_row - 'settings') then
      raise exception '${schema}: unrelated settings, non-homepage row or columns changed';
    end if;
  end loop;
  if exists (select 1 from pg_roles r where r.rolname in ('anon','authenticated','service_role')
    and (has_schema_privilege(r.rolname, '${schema}_audit', 'USAGE')
      or has_table_privilege(r.rolname, '${schema}_audit.more_about_v1', 'SELECT'))) then
    raise exception '${schema}: audit is client-readable';
  end if;
  if not (select relrowsecurity from pg_class where oid = '${schema}_audit.more_about_v1'::regclass)
    or exists (select 1 from pg_policies where schemaname = '${schema}_audit') then
    raise exception '${schema}: audit must enable RLS with no policies';
  end if;
  ${fixtureChecks}
end
$checks$;
create temporary table ${schema}_artists_once as select to_jsonb(a) as row from ${schema}.artists a;
create temporary table ${schema}_settings_once as select to_jsonb(s) as row from ${schema}.site_settings s;
create temporary table ${schema}_audit_once as select to_jsonb(a) as row from ${schema}_audit.more_about_v1 a;
${migration}
do $idempotence$
begin
  if exists ((select row from ${schema}_artists_once except select to_jsonb(a) from ${schema}.artists a)
    union all (select to_jsonb(a) from ${schema}.artists a except select row from ${schema}_artists_once))
    or exists ((select row from ${schema}_settings_once except select to_jsonb(s) from ${schema}.site_settings s)
    union all (select to_jsonb(s) from ${schema}.site_settings s except select row from ${schema}_settings_once))
    or exists ((select row from ${schema}_audit_once except select to_jsonb(a) from ${schema}_audit.more_about_v1 a)
    union all (select to_jsonb(a) from ${schema}_audit.more_about_v1 a except select row from ${schema}_audit_once)) then
    raise exception '${schema}: second migration changed data or backup';
  end if;
end
$idempotence$;
`;
}

function buildValidationSql(sql = fs.readFileSync(migrationPath(), 'utf8')) {
  const cases = {
    exact: ['Pets\r\nTwo cats\nPet Instagram Accounts\r@cat\n', '## Pets\r\nTwo cats\n## Pet Instagram Accounts\r@cat\n'],
    trimmed: [' \tPeTs \t\n\tpet instagram accounts \r\n', '##  \tPeTs \t\n## \tpet instagram accounts \r\n'],
    existing: ['## Pets\n## Pet Instagram Accounts', '## Pets\n## Pet Instagram Accounts'],
    singular: ['Pet Instagram Account\nPets are wonderful\nMy Pets\npetsv', '## Pet Instagram Account\nPets are wonderful\nMy Pets\npetsv'],
    singular_trimmed: [' \tpEt InStAgRaM aCcOuNt \r\n', '##  \tpEt InStAgRaM aCcOuNt \r\n'],
    empty: ['', ''],
    null_value: [null, null],
    numeric: [42, 42],
    array_value: [['Pets'], ['Pets']],
    adjacent: ['Pets\nPets\r\nPet Instagram Accounts', '## Pets\n## Pets\r\n## Pet Instagram Accounts'],
    unicode_trim: ['\u00a0Pets\ufeff\n', '## \u00a0Pets\ufeff\n'],
    prose: ['日本語 🐾 <b>cat</b>\n  plain text\n\n', '日本語 🐾 <b>cat</b>\n  plain text\n\n'],
  };
  const profiles = Object.fromEntries(Object.entries(cases).map(([id, [value]]) => [id, { moreAbout: value, keep: id }]));
  profiles.missing = { keep: 'no moreAbout key' };
  profiles.non_object = ['Pets'];
  profiles.orphan = { moreAbout: 'Pets', keep: 'not an artist' };
  const ids = [...Object.keys(cases), 'missing', 'non_object'];
  const fixtureSetup = `
create table ap_fixture.artists(id text primary key, nickname text not null, profile_visibility jsonb, keep text default 'unchanged');
create table ap_fixture.site_settings(id text primary key, settings jsonb not null, updated_at timestamptz default '2000-01-01');
insert into ap_fixture.artists(id,nickname) values ${ids.map(id => `(${sqlLiteral(id)},${sqlLiteral(id)})`).join(',')};
update ap_fixture.artists set profile_visibility = '{"futureTop":false,"groups":{"personal":false,"futureGroup":false},"fields":{"height":false,"futureField":false}}'::jsonb where id = 'exact';
insert into ap_fixture.site_settings(id,settings) values
 ('homepage',${sqlLiteral(JSON.stringify({ personalProfiles: profiles, unrelated: { nested: ['keep', false, 7] } }))}::jsonb),
 ('other', '{"personalProfiles":{"exact":{"moreAbout":"Pets"}},"keep":true}'::jsonb);
`;
  const fixtureChecks = Object.entries(cases).map(([id, [before, after]]) => `
  if (select settings #> array['personalProfiles',${sqlLiteral(id)},'moreAbout'] from ap_fixture.site_settings where id='homepage')
    is distinct from ${sqlLiteral(JSON.stringify(after))}::jsonb then raise exception 'fixture ${id}: exact content/line endings failed'; end if;
  if (select status from ap_fixture_audit.more_about_v1 where artist_id=${sqlLiteral(id)}) <> '${JSON.stringify(before) === JSON.stringify(after) ? 'no_change' : 'changed'}'
    then raise exception 'fixture ${id}: wrong status'; end if;`).join('\n') + `
  insert into ap_fixture.artists(id,nickname) values ('default_probe','default_probe');
  if (select profile_visibility from ap_fixture.artists where id='default_probe') <> defaults then
    raise exception 'new artist default mask mismatch';
  end if;
  delete from ap_fixture.artists where id='default_probe';
`;
  return `-- Generated from the exact migration artifact. Owner connection required.
-- No writes target production tables. One transaction; never replace ROLLBACK.
begin isolation level repeatable read;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
${scenario(sql, 'ap_actual', `
create table ap_actual.artists (like public.artists including all);
create table ap_actual.site_settings (like public.site_settings including all);
insert into ap_actual.artists select * from public.artists;
insert into ap_actual.site_settings select * from public.site_settings;
`)}
${scenario(sql, 'ap_fixture', fixtureSetup, fixtureChecks)}
${scenario(sql, 'ap_no_homepage', `
create table ap_no_homepage.artists(id text primary key, nickname text not null);
create table ap_no_homepage.site_settings(id text primary key, settings jsonb not null);
insert into ap_no_homepage.artists values ('missing_homepage','missing_homepage');
insert into ap_no_homepage.site_settings values ('other','{"keep":true}'::jsonb);
`)}
${scenario(sql, 'ap_null_profiles', `
create table ap_null_profiles.artists(id text primary key, nickname text not null);
create table ap_null_profiles.site_settings(id text primary key, settings jsonb not null);
insert into ap_null_profiles.artists values ('null_profiles','null_profiles');
insert into ap_null_profiles.site_settings values ('homepage','{"personalProfiles":null,"keep":true}'::jsonb);
`)}
-- Verify an edited field is never processed again after the per-artist marker.
update ap_fixture.site_settings set settings=jsonb_set(settings,'{personalProfiles,exact,moreAbout}',to_jsonb('Pets'::text)) where id='homepage';
${compiledMigration(sql, 'ap_fixture')}
do $one_time$
begin
  if (select settings #>> '{personalProfiles,exact,moreAbout}' from ap_fixture.site_settings where id='homepage') <> 'Pets'
    or exists (select row from ap_fixture_audit_once except select to_jsonb(a) from ap_fixture_audit.more_about_v1 a) then
    raise exception 'one-time marker or original backup was overwritten';
  end if;
end
$one_time$;
select 'actual artists validated twice; fixtures and one-time retry passed; all staging changes rolled back' as validation,
 (select count(*) from ap_actual.artists) as actual_artists,
 (select count(*) from ap_actual_audit.more_about_v1 where status='changed') as changed,
 (select count(*) from ap_actual_audit.more_about_v1 where status='no_change') as no_change;
rollback;
`;
}

function localChecks() {
  const sql = fs.readFileSync(migrationPath(), 'utf8');
  assert.match(sql, /backup precedes/i);
  assert.match(sql, /enable row level security/i);
  assert.doesNotMatch(sql, /security definer|create policy|grant .* to (anon|authenticated)/i);
  assert.match(sql, /'pets', 'pet instagram accounts', 'pet instagram account'/);
  const generated = buildValidationSql(sql);
  assert.match(generated, /^--[\s\S]*\nbegin isolation level repeatable read;/);
  assert.match(generated, /rollback;\s*$/);
  assert.equal((generated.match(/alter table public\./g) || []).length, 0);
  assert.equal((generated.match(/update public\./g) || []).length, 0);
  assert.equal((generated.match(/insert into public\./g) || []).length, 0);
  assert.equal((generated.match(/lock table public\./g) || []).length, 0);
  assert.match(generated, /create table ap_actual\.artists \(like public\.artists including all\)/);
  assert.match(generated, /second migration changed data or backup/);
  assert.match(generated, /fixture singular/);
  console.log('Migration artifact and rollback-only SQL generation checks passed. Database assertions must also be executed.');
}

module.exports = { buildValidationSql, migrationPath };
if (require.main === module) {
  localChecks();
  if (process.argv[2] === '--write-sql') {
    assert.ok(process.argv[3], 'provide output SQL path');
    const output = path.resolve(root, process.argv[3]);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, buildValidationSql());
    console.log(output);
  }
}
