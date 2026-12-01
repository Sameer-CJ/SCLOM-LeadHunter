-- Run this script in Supabase SQL Editor for SCLOM LeadHunter.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace text not null check (workspace in ('SCLOM','BAJWA')),
  business_name text not null,
  platform text not null check (platform in ('LinkedIn','Facebook','TikTok','Instagram','Google','Other')),
  country text not null default '',
  service text not null default '',
  email text not null default '',
  website text not null default '',
  source_url text not null default '',
  requirement text not null default '',
  score integer not null default 0 check (score between 0 and 100),
  status text not null default 'Needs Review' check (status in ('Needs Review','New','Contacted','Interested','Not Interested')),
  message_draft text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_user_workspace_created_idx on public.leads(user_id,workspace,created_at desc);
alter table public.leads enable row level security;
drop policy if exists "Users can read their own leads" on public.leads;
create policy "Users can read their own leads" on public.leads for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can add their own leads" on public.leads;
create policy "Users can add their own leads" on public.leads for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can update their own leads" on public.leads;
create policy "Users can update their own leads" on public.leads for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own leads" on public.leads;
create policy "Users can delete their own leads" on public.leads for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.leads to authenticated;