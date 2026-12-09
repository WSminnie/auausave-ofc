-- Approved-admin access controls. Run as database owner, as one transaction.
-- First install: set app.approved_admin_emails to a JSON array in this session.
-- Example (use your approved accounts in SQL Editor, not a committed file):
-- select set_config('app.approved_admin_emails','["admin@example.com"]',false);
-- Re-runs retain the existing approved list. No website content is changed.
begin;
set local role postgres;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from public, anon, authenticated;

do $$
declare requested jsonb := coalesce(nullif(current_setting('app.approved_admin_emails',true),''),'[]')::jsonb;
begin
  if jsonb_typeof(requested) <> 'array' or exists (
    select 1 from jsonb_array_elements(requested) e where jsonb_typeof(e) <> 'string'
  ) then raise exception 'approved_admin_emails must be a JSON array of email strings'; end if;
  if exists (
    select 1 from jsonb_array_elements_text(requested) e(email)
    where not exists (
      select 1 from auth.users u where lower(u.email)=lower(btrim(e.email))
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until <= now())
    )
  ) then raise exception 'Every approved email must match an existing confirmed, non-anonymous, unbanned account'; end if;
  insert into public.admin_users(user_id,email)
  select u.id,u.email from auth.users u
  where exists(select 1 from jsonb_array_elements_text(requested) e(email) where lower(btrim(e.email))=lower(u.email))
  on conflict(user_id) do update set email=excluded.email;
  if not exists(select 1 from public.admin_users a join auth.users u on u.id=a.user_id
    where u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until <= now())) then
    raise exception 'No usable approved administrator; all changes are rolled back';
  end if;
end $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'
    and exists(select 1 from public.admin_users a where a.user_id=(select auth.uid()));
$$;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated;
-- Do not add an aal2 requirement until enrollment AND the login challenge flow work.

do $$ declare t text; begin
  foreach t in array array['artists','event_types','series','events','awards','award_sections','award_section_assignments','presenters','videos','site_settings'] loop
    if not (select c.relrowsecurity from pg_class c where c.oid=to_regclass('public.' || t)) then
      execute format('alter table public.%I enable row level security',t);
    end if;
    execute format('drop policy if exists "Authenticated insert" on public.%I',t);
    execute format('drop policy if exists "Authenticated update" on public.%I',t);
    execute format('drop policy if exists "Authenticated delete" on public.%I',t);
    execute format('drop policy if exists "Admin insert" on public.%I',t);
    execute format('drop policy if exists "Admin update" on public.%I',t);
    execute format('drop policy if exists "Admin delete" on public.%I',t);
    execute format('create policy "Admin insert" on public.%I for insert to authenticated with check ((select public.is_admin()))',t);
    execute format('create policy "Admin update" on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',t);
    execute format('create policy "Admin delete" on public.%I for delete to authenticated using ((select public.is_admin()))',t);
  end loop;
  foreach t in array array['series_archives','series_cast','series_links','series_episodes','series_episode_links','series_appearances','series_media','series_moments'] loop
    execute format('drop policy if exists "Archive editors" on public.%I',t);
    execute format('create policy "Archive editors" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',t);
  end loop;
end $$;

alter policy "Edit diary stories" on public.artist_blog_posts
  using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "Edit diary settings" on public.artist_blog_settings
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admin media insert" on storage.objects;
create policy "Admin media insert" on storage.objects for insert to authenticated
  with check(bucket_id='media' and (select public.is_admin()));
drop policy if exists "Admin media update" on storage.objects;
create policy "Admin media update" on storage.objects for update to authenticated
  using(bucket_id='media' and (select public.is_admin()))
  with check(bucket_id='media' and (select public.is_admin()));
drop policy if exists "Admin media delete" on storage.objects;
create policy "Admin media delete" on storage.objects for delete to authenticated
  using(bucket_id='media' and (select public.is_admin()));
alter policy "Manage diary images" on storage.objects
  using(bucket_id='artist-diary' and (select public.is_admin()))
  with check(bucket_id='artist-diary' and (select public.is_admin())
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](webp|jpg)$');

alter table public.award_data_migrations enable row level security;
revoke all on public.award_data_migrations from public,anon,authenticated;

-- Refuse a partial fix if another write policy would OR around these predicates.
do $$ begin
  if exists(select 1 from pg_policies where schemaname='public'
    and tablename in ('artists','event_types','series','events','awards','award_sections','award_section_assignments','presenters','videos','site_settings',
      'series_archives','series_cast','series_links','series_episodes','series_episode_links','series_appearances','series_media','series_moments','artist_blog_posts','artist_blog_settings')
    and roles && array['public','anon','authenticated']::name[] and cmd in ('ALL','INSERT','UPDATE','DELETE')
    and (coalesce(qual,'') || coalesce(with_check,'')) not like '%is_admin%') then
    raise exception 'An additional application write policy needs review; all changes are rolled back';
  end if;
end $$;
commit;
