-- Allow the "Trusted by" category on the Presenters page. Existing rows are unchanged.
-- Run before adding Trusted by items in the admin page. Safe to run more than once.
begin;
alter table public.presenters drop constraint if exists presenters_category_check;
alter table public.presenters
  add constraint presenters_category_check check (category in ('ambassador', 'collaboration', 'trusted'));
commit;
