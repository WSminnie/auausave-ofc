-- AUAUSAVE HOUSE — Supabase schema
-- Run this entire file once in Supabase Dashboard > SQL Editor.

-- Supabase SQL Editor should run migrations with the database owner role.
set role postgres;

create table if not exists public.artists (
  id text primary key, nickname text not null, "name_TH" text, "name_EN" text, role text,
  birth text, initial text, color text, bio text, image_url text,
  social_links jsonb not null default '[]'::jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now()
);

-- Personal profile visibility: absent keys stay visible in older clients.
alter table public.artists add column if not exists profile_visibility jsonb not null default '{"groups":{"personal":true,"sizing":true,"more_about":true,"favorites":true,"motto":true},"fields":{"zodiac":true,"chinese_zodiac":true,"blood_type":true,"education":true,"height":true,"weight":true,"bust":true,"waist":true,"shirt":true,"shoe":true,"wrist":true,"finger_size":true}}'::jsonb;

-- Safe migration for databases created before Artist Official Socials existed.
alter table public.artists add column if not exists social_links jsonb not null default '[]'::jsonb;

create table if not exists public.event_types (
  id text primary key, name text not null unique, sort_order integer default 0
);

create table if not exists public.series (
  id text primary key, name text not null unique, description text,
  broadcasts jsonb not null default '[]'::jsonb
);
alter table public.series add column if not exists broadcasts jsonb not null default '[]'::jsonb;

create table if not exists public.events (
  id text primary key, artist_id text references public.artists(id) on delete cascade,
  artist_ids text[] not null default '{}',
  event_date date not null, title text not null, place text, event_type text not null,
  series_id text references public.series(id) on delete set null,
  source_url text, schedule_type text, episode integer,
  broadcasts jsonb not null default '[]'::jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table public.events add column if not exists artist_ids text[] not null default '{}';
alter table public.events add column if not exists schedule_type text;
alter table public.events add column if not exists episode integer;
alter table public.events add column if not exists broadcasts jsonb not null default '[]'::jsonb;
alter table public.events add column if not exists participation jsonb not null default '{}'::jsonb;
alter table public.events add column if not exists event_status text not null default 'scheduled' check (event_status in ('scheduled','postponed','canceled'));
update public.events set artist_ids = array[artist_id] where cardinality(artist_ids) = 0 and artist_id is not null;
create index if not exists events_date_idx on public.events(event_date);
create index if not exists events_artist_idx on public.events(artist_id);
create index if not exists events_artist_ids_idx on public.events using gin(artist_ids);

create table if not exists public.awards (
  id text primary key, artist_id text references public.artists(id) on delete cascade,
  award_year integer, title text not null, organization text, source_url text,
  created_at timestamptz default now()
);

create table if not exists public.award_sections (
  id text primary key,
  name text not null,
  slug text not null unique,
  parent_id text references public.award_sections(id) on delete restrict,
  display_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  check (parent_id is null or parent_id <> id)
);

alter table public.awards add column if not exists main_section_id text references public.award_sections(id) on delete set null;
alter table public.awards add column if not exists subsection_id text references public.award_sections(id) on delete set null;
alter table public.awards add column if not exists award_day integer check (award_day between 1 and 31);
alter table public.awards add column if not exists award_month integer check (award_month between 1 and 12);
alter table public.awards add column if not exists display_order integer not null default 0;
alter table public.awards add column if not exists image_url text;
alter table public.awards add column if not exists subtitle text;

insert into public.award_sections(id,name,slug,parent_id,display_order,active) values
 ('award-section-auausave','AUAUSAVE','auausave',null,1,true),
 ('award-section-auau','AUAU','auau',null,2,true),
 ('award-section-save','SAVE','save',null,3,true)
on conflict (id) do nothing;

create table if not exists public.award_section_assignments (
  id text primary key,
  award_id text not null references public.awards(id) on delete cascade,
  main_section_id text not null references public.award_sections(id) on delete cascade,
  subsection_id text references public.award_sections(id) on delete cascade,
  display_order integer not null default 0,
  created_at timestamptz default now(),
  unique (award_id, main_section_id, subsection_id)
);

create index if not exists award_section_assignments_section_order_idx
  on public.award_section_assignments(main_section_id, subsection_id, display_order);
create index if not exists award_section_assignments_award_idx
  on public.award_section_assignments(award_id);
create index if not exists awards_year_order_idx
  on public.awards(award_year, display_order);

insert into public.award_sections(id,name,slug,parent_id,display_order,active) values
 ('award-section-solo-artist','SOLO ARTIST','solo-artist','award-section-auau',1,true),
 ('award-section-dexx','DEXX','dexx','award-section-auau',2,true)
on conflict (id) do nothing;

create table if not exists public.award_data_migrations (
  migration_key text primary key,
  applied_at timestamptz not null default now()
);
-- Internal migration marker: never reachable through the API.
alter table public.award_data_migrations enable row level security;
revoke all on public.award_data_migrations from anon, authenticated;

-- Run legacy placement only once. Re-running this schema must never restore an
-- assignment that an admin intentionally removed later.
do $$
begin
  if not exists (
    select 1 from public.award_data_migrations
    where migration_key = 'award-section-assignments-v1'
  ) then
    update public.awards set main_section_id = case
      when artist_id in ('AT01','duo') then 'award-section-auausave'
      when artist_id in ('AT02','auau') then 'award-section-auau'
      when artist_id in ('AT03','save') then 'award-section-save'
      else main_section_id end
    where main_section_id is null;

    insert into public.award_section_assignments(id,award_id,main_section_id,subsection_id,display_order)
    select concat('asa-',md5(concat_ws('|',id,main_section_id,coalesce(subsection_id,'')))),
           id,main_section_id,subsection_id,display_order
    from public.awards
    where main_section_id is not null
    on conflict do nothing;

    insert into public.award_data_migrations(migration_key)
    values ('award-section-assignments-v1');
  end if;
end $$;

create table if not exists public.presenters (
  id text primary key, artist_id text references public.artists(id) on delete cascade,
  brand text not null, role text, presenter_year integer, color text, source_url text,
  logo_url text, announcement_image_url text, announcement_video_url text,
  media_fit text default 'contain' check (media_fit in ('contain','cover')),
  media_position text default 'center' check (media_position in ('top','center','bottom')),
  category text not null default 'ambassador' check (category in ('ambassador','collaboration','trusted')),
  created_at timestamptz default now()
);

create table if not exists public.videos (
  id text primary key, artist_id text references public.artists(id) on delete cascade,
  title text not null, views_label text, youtube_url text not null, embed_url text,
  category text default 'variety' check (category in ('auau','dexx','variety')),
  featured boolean default false, color text, thumbnail_url text,
  created_at timestamptz default now()
);

create table if not exists public.site_settings (
  id text primary key, settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

insert into public.event_types(id,name,sort_order) values
 ('event','Event',1),('live','Live',2),('series','Series',3),('private','Private',4),('other','Other',5),('dexx','DEXX',6),('series_broadcast','Series Broadcast',7)
on conflict (id) do update set name=excluded.name,sort_order=excluded.sort_order;
insert into public.series(id,name) values ('yoursky','YourSkySeries'),('fanboy','Mr.Fanboy Series')
on conflict (id) do update set name=excluded.name;

-- Approved admins. Signing in is NOT enough: the user must be listed here.
-- Add an admin (after creating the user in Authentication > Users):
--   insert into public.admin_users(user_id,email)
--   select id,email from auth.users where lower(email)='you@example.com';
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt())->>'is_anonymous','false') = 'false' and exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid())
  )
  -- Require aal2 only after the login UI supports MFA challenge and verification.
  ;
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Public visitors can read. Only approved admins (public.is_admin()) can change data.
alter table public.artists enable row level security;
alter table public.event_types enable row level security;
alter table public.series enable row level security;
alter table public.events enable row level security;
alter table public.awards enable row level security;
alter table public.award_sections enable row level security;
alter table public.award_section_assignments enable row level security;
alter table public.presenters enable row level security;
alter table public.videos enable row level security;
alter table public.site_settings enable row level security;

do $$ declare t text; begin
  foreach t in array array['artists','event_types','series','events','awards','award_sections','award_section_assignments','presenters','videos','site_settings'] loop
    execute format('drop policy if exists "Public read" on public.%I',t);
    execute format('create policy "Public read" on public.%I for select using (true)',t);
    -- Remove the old "any signed-in user" policies from earlier versions.
    execute format('drop policy if exists "Authenticated insert" on public.%I',t);
    execute format('drop policy if exists "Authenticated update" on public.%I',t);
    execute format('drop policy if exists "Authenticated delete" on public.%I',t);
    execute format('drop policy if exists "Admin insert" on public.%I',t);
    execute format('create policy "Admin insert" on public.%I for insert to authenticated with check ((select public.is_admin()))',t);
    execute format('drop policy if exists "Admin update" on public.%I',t);
    execute format('create policy "Admin update" on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',t);
    execute format('drop policy if exists "Admin delete" on public.%I',t);
    execute format('create policy "Admin delete" on public.%I for delete to authenticated using ((select public.is_admin()))',t);
  end loop;
end $$;

insert into public.site_settings(id,settings) values
('homepage','{}'::jsonb)
on conflict (id) do nothing;

-- Public media bucket. Reads are public; writes require a signed-in admin.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('media','media',true,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict (id) do update set public=true,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Public media read" on storage.objects;
create policy "Public media read" on storage.objects for select using (bucket_id='media');
drop policy if exists "Admin media insert" on storage.objects;
create policy "Admin media insert" on storage.objects for insert to authenticated with check (bucket_id='media' and (select public.is_admin()));
drop policy if exists "Admin media update" on storage.objects;
create policy "Admin media update" on storage.objects for update to authenticated using (bucket_id='media' and (select public.is_admin())) with check (bucket_id='media' and (select public.is_admin()));
drop policy if exists "Admin media delete" on storage.objects;
create policy "Admin media delete" on storage.objects for delete to authenticated using (bucket_id='media' and (select public.is_admin()));

-- Preserve the same boundary when this baseline is re-run on an existing site.
-- Fresh installations apply the Series/Diary migrations before the security fix.
do $$ declare t text; begin
  foreach t in array array['series_archives','series_cast','series_links','series_episodes','series_episode_links','series_appearances','series_media','series_moments'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "Archive editors" on public.%I',t);
      execute format('create policy "Archive editors" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',t);
    end if;
  end loop;
  if to_regclass('public.artist_blog_posts') is not null then
    alter policy "Edit diary stories" on public.artist_blog_posts using ((select public.is_admin())) with check ((select public.is_admin()));
    alter policy "Edit diary settings" on public.artist_blog_settings using ((select public.is_admin())) with check ((select public.is_admin()));
    alter policy "Manage diary images" on storage.objects
      using(bucket_id='artist-diary' and (select public.is_admin()))
      with check(bucket_id='artist-diary' and (select public.is_admin())
        and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](webp|jpg)$');
  end if;
end $$;

alter table public.events add column if not exists status_source_url text;
alter table public.events add column if not exists rescheduled_from text references public.events(id) on delete set null;
create unique index if not exists events_rescheduled_from_unique on public.events(rescheduled_from) where rescheduled_from is not null;
create or replace function public.validate_event_reschedule() returns trigger language plpgsql set search_path=public as $$
declare parent public.events;
begin
 if new.rescheduled_from is not null then
  select * into parent from public.events where id=new.rescheduled_from for update;
  if not found or parent.id=new.id or parent.event_status<>'postponed' or new.event_date<=parent.event_date then
   raise exception 'Ref requires a postponed event with an earlier date';
  end if;
 end if;
 if exists(select 1 from public.events where rescheduled_from=new.id and (new.event_status<>'postponed' or event_date<=new.event_date)) then
  raise exception 'Original event must remain postponed and earlier than its replacement';
 end if;
 return new;
end $$;
drop trigger if exists validate_event_reschedule on public.events;
create trigger validate_event_reschedule before insert or update on public.events for each row execute function public.validate_event_reschedule();
