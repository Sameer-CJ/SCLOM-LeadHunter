-- SCLOM LeadHunter Gmail inbox integration.
-- Run once in Supabase SQL Editor after reply-inbox-schema.sql.
create table if not exists public.gmail_oauth_states (
  nonce text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace text not null check (workspace in ('SCLOM','BAJWA')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.gmail_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace text not null check (workspace in ('SCLOM','BAJWA')),
  gmail_email text not null,
  refresh_token text not null,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  last_sync_status text not null default 'Connected',
  last_sync_message text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, workspace),
  unique (user_id, gmail_email)
);
alter table public.lead_replies
  add column if not exists gmail_message_id text,
  add column if not exists gmail_thread_id text,
  add column if not exists sender_email text,
  add column if not exists email_subject text;
create unique index if not exists lead_replies_user_gmail_message_uidx on public.lead_replies(user_id, gmail_message_id);
create index if not exists gmail_oauth_states_expiry_idx on public.gmail_oauth_states(expires_at);
create index if not exists gmail_connections_user_workspace_idx on public.gmail_connections(user_id, workspace);
alter table public.gmail_oauth_states enable row level security;
alter table public.gmail_connections enable row level security;
revoke all on public.gmail_oauth_states from anon, authenticated;
revoke all on public.gmail_connections from anon, authenticated;
grant all on public.gmail_oauth_states to service_role;
grant all on public.gmail_connections to service_role;
drop policy if exists "No browser access to Gmail OAuth states" on public.gmail_oauth_states;
create policy "No browser access to Gmail OAuth states" on public.gmail_oauth_states for all to anon, authenticated using (false) with check (false);
drop policy if exists "No browser access to Gmail connections" on public.gmail_connections;
create policy "No browser access to Gmail connections" on public.gmail_connections for all to anon, authenticated using (false) with check (false);
