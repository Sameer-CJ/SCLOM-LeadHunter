-- Allow imported email outreach contacts to appear as Email leads.
-- Run once in the Supabase SQL Editor before using the CSV import feature.
do $$
declare
  constraint_row record;
begin
  for constraint_row in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'leads'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%platform%'
  loop
    execute format('alter table public.leads drop constraint %I', constraint_row.conname);
  end loop;
end $$;

alter table public.leads
  add constraint leads_platform_check
  check (platform in ('LinkedIn','Facebook','TikTok','Instagram','Google','Email','Other'));
