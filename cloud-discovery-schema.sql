-- SCLOM LeadHunter cloud discovery additions.
-- Run after supabase-schema.sql in the Supabase SQL Editor.

alter table public.leads add column if not exists lead_fingerprint text not null default '';
update public.leads
set lead_fingerprint = md5(user_id::text || '|' || workspace || '|' ||
  coalesce(nullif(lower(trim(source_url)),''), lower(trim(business_name)) || '|' || lower(trim(email))))
where lead_fingerprint = '';
create unique index if not exists leads_user_workspace_fingerprint_uidx
  on public.leads(user_id, workspace, lead_fingerprint);

alter table public.leads drop constraint if exists leads_platform_check;
alter table public.leads add constraint leads_platform_check
  check(platform in ('LinkedIn','Facebook','TikTok','Instagram','Google','Email','Other'));

create table if not exists public.discovery_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace text not null check(workspace in ('SCLOM','BAJWA')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  query_count integer not null default 0,
  result_count integer not null default 0,
  inserted_count integer not null default 0,
  status text not null default 'running' check(status in ('running','completed','partial','failed')),
  error_message text not null default ''
);
create index if not exists discovery_runs_user_started_idx
  on public.discovery_runs(user_id, started_at desc);
alter table public.discovery_runs enable row level security;
drop policy if exists "Users can read their own discovery runs" on public.discovery_runs;
create policy "Users can read their own discovery runs"
  on public.discovery_runs for select to authenticated using(auth.uid()=user_id);
grant select on public.discovery_runs to authenticated;

-- Optional daily schedule: create a Vault secret named leadhunter_scheduler_secret
-- containing the SAME value configured as the Edge Function SCHEDULER_SECRET.
-- Supabase Cron uses UTC; 04:00 UTC is 09:00 Pakistan Standard Time.
-- Enable pg_cron, pg_net and Vault in Supabase before running this schedule.
-- select cron.schedule(
--   'leadhunter-daily-discovery',
--   '0 4 * * *',
--   $$ select net.http_post(
--      url := 'https://qinjuljukuofyhilscjs.supabase.co/functions/v1/daily-discovery',
--      headers := jsonb_build_object(
--        'Content-Type','application/json',
--        'x-scheduler-secret',(select decrypted_secret from vault.decrypted_secrets where name='leadhunter_scheduler_secret' limit 1)
--      ),
--      body := '{}'::jsonb
--   ); $$
-- );
