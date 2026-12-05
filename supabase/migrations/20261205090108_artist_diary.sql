create table public.artist_blog_settings (
  artist_id text primary key references public.artists(id) on delete cascade,
  enabled boolean not null default true,
  tab_name text not null default 'Diary' check (char_length(btrim(tab_name)) between 1 and 40),
  section_title text not null check (char_length(btrim(section_title)) between 1 and 100),
  theme text not null default 'scrapbook' check (theme in ('scrapbook', 'clean', 'journal'))
);

create table public.artist_blog_posts (
  id uuid primary key default gen_random_uuid(),
  artist_id text not null references public.artists(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  excerpt text not null default '' check (char_length(excerpt) <= 500),
  status text not null default 'draft' check (status in ('draft', 'published')),
  publish_date date,
  pinned boolean not null default false,
  paper text not null default 'rose' check (paper in ('rose', 'cream', 'blue', 'mint', 'plain')),
  tilted boolean not null default true,
  taped boolean not null default true,
  handwritten boolean not null default false,
  cover jsonb check (cover is null or jsonb_typeof(cover) = 'object'),
  blocks jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array'),
  tags text[] not null default '{}' check (cardinality(tags) <= 12),
  updated_at timestamptz not null default now(),
  unique (artist_id, slug),
  check (status <> 'published' or publish_date is not null),
  check (
    jsonb_array_length(jsonb_path_query_array(blocks, '$[*].image.path'))
    + jsonb_array_length(jsonb_path_query_array(blocks, '$[*].images[*].path'))
    + case when cover->>'path' is null then 0 else 1 end <= 20
  )
);

create index artist_blog_posts_listing_idx
  on public.artist_blog_posts (artist_id, status, pinned desc, publish_date desc, updated_at desc);

create function public.touch_artist_blog_post() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

revoke all on function public.touch_artist_blog_post() from public, anon, authenticated;
create trigger artist_blog_post_updated before update on public.artist_blog_posts
for each row execute function public.touch_artist_blog_post();

alter table public.artist_blog_settings enable row level security;
alter table public.artist_blog_posts enable row level security;
revoke all on public.artist_blog_settings, public.artist_blog_posts from public, anon, authenticated;
grant select on public.artist_blog_settings, public.artist_blog_posts to anon, authenticated;
grant insert, update, delete on public.artist_blog_settings, public.artist_blog_posts to authenticated;

create policy "Read diary settings" on public.artist_blog_settings for select using (true);
create policy "Read visible diary stories" on public.artist_blog_posts for select
using (
  status = 'published'
  and publish_date <= (now() at time zone 'Asia/Bangkok')::date
  and not exists (
    select 1 from public.artist_blog_settings
    where artist_id = artist_blog_posts.artist_id and not enabled
  )
  and not exists (
    select 1 from public.site_settings
    where id = 'homepage' and settings->'artistPublication'->artist_blog_posts.artist_id = 'false'::jsonb
  )
);
create policy "Edit diary settings" on public.artist_blog_settings for all to authenticated
using ((select auth.jwt()->>'is_anonymous') is distinct from 'true')
with check ((select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy "Edit diary stories" on public.artist_blog_posts for all to authenticated
using ((select auth.jwt()->>'is_anonymous') is distinct from 'true')
with check ((select auth.jwt()->>'is_anonymous') is distinct from 'true');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artist-diary', 'artist-diary', false, 8388608, array['image/webp', 'image/jpeg']);

-- Private files are available to visitors only while referenced by a visible story.
-- Matching the folder to the primary key limits the RLS lookup to one post.
create policy "Read visible diary images" on storage.objects for select
using (
  bucket_id = 'artist-diary'
  and exists (
    select 1 from public.artist_blog_posts p
    where p.id = case when split_part(name, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then split_part(name, '/', 1)::uuid end
      and (
        p.cover->>'path' = name
        or jsonb_path_exists(p.blocks, '$[*].image.path ? (@ == $file)', jsonb_build_object('file', name))
        or jsonb_path_exists(p.blocks, '$[*].images[*].path ? (@ == $file)', jsonb_build_object('file', name))
      )
  )
);
create policy "Manage diary images" on storage.objects for all to authenticated
using (bucket_id = 'artist-diary' and (select auth.jwt()->>'is_anonymous') is distinct from 'true')
with check (
  bucket_id = 'artist-diary'
  and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
  and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](webp|jpg)$'
);
