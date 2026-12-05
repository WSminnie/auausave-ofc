-- Apply as the database owner. This script is transactional when executed by the
-- Supabase migration runner (or inside an explicit BEGIN/COMMIT).
-- The private audit table intentionally has no client grants or RLS policies.

create schema if not exists artist_profile_migration_private;
revoke all on schema artist_profile_migration_private from public, anon, authenticated, service_role;

create table if not exists artist_profile_migration_private.more_about_v1 (
  artist_id text primary key,
  original_exists boolean not null,
  original_more_about jsonb,
  migrated_more_about jsonb,
  status text not null check (status in ('changed', 'no_change')),
  reason text not null,
  migrated_at timestamptz not null default transaction_timestamp()
);
alter table artist_profile_migration_private.more_about_v1 enable row level security;
revoke all on table artist_profile_migration_private.more_about_v1 from public, anon, authenticated, service_role;

-- Lock both inputs for the complete read/backup/update operation. The table
-- locks are released with the surrounding transaction.
lock table public.artists, public.site_settings in share row exclusive mode;

alter table public.artists add column if not exists profile_visibility jsonb;

do $visibility$
declare
  defaults constant jsonb := '{"groups":{"personal":true,"sizing":true,"more_about":true,"favorites":true,"motto":true},"fields":{"zodiac":true,"chinese_zodiac":true,"blood_type":true,"education":true,"height":true,"weight":true,"bust":true,"waist":true,"shirt":true,"shoe":true,"wrist":true,"finger_size":true}}'::jsonb;
begin
  -- Refuse malformed pre-existing masks rather than discarding unknown data.
  if exists (
    select 1 from public.artists
    where (profile_visibility is not null and jsonb_typeof(profile_visibility) <> 'object')
       or (profile_visibility ? 'groups' and jsonb_typeof(profile_visibility->'groups') <> 'object')
       or (profile_visibility ? 'fields' and jsonb_typeof(profile_visibility->'fields') <> 'object')
  ) then
    raise exception 'profile_visibility contains a non-object mask; inspect before migrating';
  end if;

  update public.artists
  set profile_visibility = coalesce(profile_visibility, '{}'::jsonb)
    || jsonb_build_object(
      'groups', (defaults->'groups') || coalesce(profile_visibility->'groups', '{}'::jsonb),
      'fields', (defaults->'fields') || coalesce(profile_visibility->'fields', '{}'::jsonb)
    )
  where profile_visibility is distinct from (
    coalesce(profile_visibility, '{}'::jsonb)
    || jsonb_build_object(
      'groups', (defaults->'groups') || coalesce(profile_visibility->'groups', '{}'::jsonb),
      'fields', (defaults->'fields') || coalesce(profile_visibility->'fields', '{}'::jsonb)
    )
  );
end
$visibility$;

alter table public.artists
  alter column profile_visibility set default '{"groups":{"personal":true,"sizing":true,"more_about":true,"favorites":true,"motto":true},"fields":{"zodiac":true,"chinese_zodiac":true,"blood_type":true,"education":true,"height":true,"weight":true,"bust":true,"waist":true,"shirt":true,"shoe":true,"wrist":true,"finger_size":true}}'::jsonb,
  alter column profile_visibility set not null;

do $more_about$
declare
  artist record;
  homepage jsonb;
  profile jsonb;
  original_value jsonb;
  original_text text;
  migrated_text text;
  migrated_value jsonb;
  line_parts text[];
  value_exists boolean;
  result_status text;
  result_reason text;
begin
  select settings into homepage from public.site_settings where id = 'homepage';

  for artist in select id from public.artists order by id loop
    -- A backup record is also the one-time marker, including missing/no-change
    -- values. A later editor change must never be re-migrated by a retry.
    if exists (select 1 from artist_profile_migration_private.more_about_v1 where artist_id = artist.id) then
      continue;
    end if;

    profile := homepage #> array['personalProfiles', artist.id];
    value_exists := coalesce(jsonb_typeof(profile) = 'object' and profile ? 'moreAbout', false);
    original_value := case when value_exists then profile->'moreAbout' else null end;
    migrated_value := original_value;
    result_status := 'no_change';
    result_reason := case
      when not value_exists then 'missing'
      when original_value = 'null'::jsonb then 'null'
      when jsonb_typeof(original_value) <> 'string' then 'non_string'
      else 'no_matching_heading'
    end;

    if jsonb_typeof(original_value) = 'string' then
      original_text := original_value #>> '{}';
      migrated_text := '';
      -- Capture each original delimiter separately, preserving CRLF, LF, CR,
      -- mixed line endings, blank lines, spacing and a final newline exactly.
      for line_parts in
        select regexp_matches(original_text, E'([^\\r\\n]*)(\\r\\n|\\r|\\n|$)', 'g')
      loop
        if lower(btrim(line_parts[1], E' \t\013\f' || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) in ('pets', 'pet instagram accounts', 'pet instagram account') then
          migrated_text := migrated_text || '## ' || line_parts[1] || line_parts[2];
        else
          migrated_text := migrated_text || line_parts[1] || line_parts[2];
        end if;
      end loop;
      if original_text = '' then result_reason := 'empty'; end if;
      if migrated_text is distinct from original_text then
        migrated_value := to_jsonb(migrated_text);
        result_status := 'changed';
        result_reason := 'legacy_heading';
      end if;
    end if;

    -- Backup precedes the data write. No upsert can overwrite the first copy.
    insert into artist_profile_migration_private.more_about_v1
      (artist_id, original_exists, original_more_about, migrated_more_about, status, reason)
    values
      (artist.id, value_exists, original_value, migrated_value, result_status, result_reason);

    if result_status = 'changed' then
      update public.site_settings
      set settings = jsonb_set(settings, array['personalProfiles', artist.id, 'moreAbout'], migrated_value, false)
      where id = 'homepage';
    end if;
  end loop;
end
$more_about$;

-- Owner-only audit/report. No personal text is included in normal output.
select artist_id, status, reason
from artist_profile_migration_private.more_about_v1
where artist_id in (select id from public.artists)
order by artist_id;
