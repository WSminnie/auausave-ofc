-- Split the Presenters page into Ambassadors & Presenters and Brand Collaboration.
-- Additive: existing rows start as 'ambassador'. Safe to run more than once.
begin;
alter table public.presenters
  add column if not exists category text not null default 'ambassador';
alter table public.presenters drop constraint if exists presenters_category_check;
alter table public.presenters
  add constraint presenters_category_check check (category in ('ambassador', 'collaboration'));
update public.presenters set category = 'collaboration'
where lower(trim(brand)) in ('oriental princess', 'senka', 'honah lee')
  and not exists (select 1 from public.presenters where category = 'collaboration');
notify pgrst, 'reload schema';
commit;
select brand, presenter_year, category from public.presenters order by category desc, presenter_year desc, brand;
