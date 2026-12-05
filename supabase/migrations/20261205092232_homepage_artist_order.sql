-- Preserve A as the source of truth and retain the first A/B snapshot for reporting.
update public.site_settings
set settings = settings
  || jsonb_build_object(
    'homepageArtistOrderV1', jsonb_build_object(
      'originalA', settings->'homeArtistOrder',
      'originalB', settings->'homeScheduleOrder',
      'different', settings->'homeArtistOrder' is distinct from settings->'homeScheduleOrder'
    ),
    'homeArtistOrder', case when jsonb_typeof(settings->'homeArtistOrder') = 'array'
      then settings->'homeArtistOrder'
      else coalesce((select jsonb_agg(id order by id) from public.artists), '[]'::jsonb) end,
    'homeScheduleOrder', case when jsonb_typeof(settings->'homeArtistOrder') = 'array'
      then settings->'homeArtistOrder'
      else coalesce((select jsonb_agg(id order by id) from public.artists), '[]'::jsonb) end
  )
where id = 'homepage' and not settings ? 'homepageArtistOrderV1';

create or replace function public.mirror_homepage_artist_order() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.settings ? 'homepageArtistOrderV1' then
    new.settings := new.settings || pg_catalog.jsonb_build_object(
      'homepageArtistOrderV1', old.settings->'homepageArtistOrderV1'
    );
  end if;
  if pg_catalog.jsonb_typeof(new.settings->'homeArtistOrder') = 'array' then
    new.settings := new.settings || pg_catalog.jsonb_build_object(
      'homeScheduleOrder', new.settings->'homeArtistOrder'
    );
  end if;
  return new;
end;
$$;
revoke all on function public.mirror_homepage_artist_order() from public, anon, authenticated;
drop trigger if exists homepage_artist_order_mirror on public.site_settings;
create trigger homepage_artist_order_mirror before update of settings on public.site_settings
for each row when (new.id = 'homepage') execute function public.mirror_homepage_artist_order();

-- The ordering control updates just the two order keys, avoiding writes to schedules.
create or replace function public.set_homepage_artist_order(order_ids text[]) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare saved jsonb;
begin
  if order_ids is null or cardinality(order_ids) <> (select count(*) from public.artists)
     or cardinality(order_ids) <> (select count(distinct id) from unnest(order_ids) as proposed(id))
     or exists (select 1 from unnest(order_ids) as proposed(id)
                where not exists (select 1 from public.artists where artists.id = proposed.id)) then
    raise exception 'The artist list has changed. Reload Homepage and try again.';
  end if;
  update public.site_settings
  set settings = settings || pg_catalog.jsonb_build_object('homeArtistOrder', order_ids)
  where id = 'homepage'
  returning settings->'homeArtistOrder' into saved;
  if saved is null then raise exception 'Homepage settings could not be saved.'; end if;
  return saved;
end;
$$;
revoke all on function public.set_homepage_artist_order(text[]) from public, anon, authenticated;
grant execute on function public.set_homepage_artist_order(text[]) to authenticated;

create or replace function public.set_artist_page_builder(p_artist_id text, p_sections jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare saved jsonb;
begin
  if p_sections is null or pg_catalog.jsonb_typeof(p_sections) <> 'array'
     or not exists (select 1 from public.artists where id = p_artist_id) then
    raise exception 'Invalid artist page layout.';
  end if;
  update public.site_settings
  set settings = settings || pg_catalog.jsonb_build_object(
    'artistPageBuilders', coalesce(settings->'artistPageBuilders', '{}'::jsonb)
      || pg_catalog.jsonb_build_object(p_artist_id, p_sections)
  )
  where id = 'homepage'
  returning settings->'artistPageBuilders'->p_artist_id into saved;
  if saved is null then raise exception 'Artist page layout could not be saved.'; end if;
  return saved;
end;
$$;
revoke all on function public.set_artist_page_builder(text, jsonb) from public, anon, authenticated;
grant execute on function public.set_artist_page_builder(text, jsonb) to authenticated;

select settings->'homepageArtistOrderV1' as original_orders
from public.site_settings where id = 'homepage';
