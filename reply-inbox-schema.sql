-- SCLOM LeadHunter: incoming reply inbox (run once in Supabase SQL Editor)
create table if not exists public.lead_replies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  workspace text not null check (workspace in ('SCLOM','BAJWA')),
  business_name text not null,
  platform text not null default 'Other',
  sender_name text not null default '',
  incoming_message text not null,
  response_draft text not null default '',
  status text not null default 'Unread' check (status in ('Unread','Drafted','Replied')),
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists lead_replies_user_workspace_received_idx
  on public.lead_replies(user_id,workspace,received_at desc);
alter table public.lead_replies enable row level security;
drop policy if exists "Users can read their own lead replies" on public.lead_replies;
create policy "Users can read their own lead replies" on public.lead_replies for select to authenticated using (auth.uid()=user_id);
drop policy if exists "Users can add their own lead replies" on public.lead_replies;
create policy "Users can add their own lead replies" on public.lead_replies for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "Users can update their own lead replies" on public.lead_replies;
create policy "Users can update their own lead replies" on public.lead_replies for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
grant select,insert,update on public.lead_replies to authenticated;
