-- SCLOM LeadHunter: manually confirmed outreach tracking
-- Run once in Supabase SQL Editor.
create table if not exists public.outreach_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace text not null check (workspace in ('SCLOM','BAJWA')),
  lead_id uuid references public.leads(id) on delete set null,
  business_name text not null default '',
  channel text not null default 'Manual',
  recipient text not null default '',
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists outreach_logs_user_workspace_sent_idx
  on public.outreach_logs(user_id, workspace, sent_at desc);

alter table public.outreach_logs enable row level security;

drop policy if exists "Users can read their own outreach logs" on public.outreach_logs;
create policy "Users can read their own outreach logs"
  on public.outreach_logs for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add their own outreach logs" on public.outreach_logs;
create policy "Users can add their own outreach logs"
  on public.outreach_logs for insert
  to authenticated
  with check (auth.uid() = user_id);
