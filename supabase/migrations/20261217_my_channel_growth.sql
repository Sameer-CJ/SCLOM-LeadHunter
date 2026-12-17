-- LeadHunter: personal YouTube channel growth workspace
-- Apply this migration in the Supabase SQL Editor before using the module.

create table if not exists public.channel_growth_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  channel_url text not null default 'https://youtube.com/@naqvig72-sc',
  channel_handle text not null default '@naqvig72-sc',
  niche text not null default 'Horror Stories',
  target_markets text[] not null default array['Pakistan','India','Worldwide']::text[],
  target_languages text[] not null default array['Urdu','Hindi','English']::text[],
  goals text[] not null default array['Subscribers','Views','Watch Hours']::text[],
  current_subscribers bigint not null default 0 check (current_subscribers >= 0),
  current_views bigint not null default 0 check (current_views >= 0),
  current_watch_hours numeric(12,2) not null default 0 check (current_watch_hours >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.channel_growth_leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('Creator Collaboration','Promotion Partner','Community','Voice-over Artist','Editor / Thumbnail Designer','Sponsor')),
  name text not null,
  platform text not null default 'YouTube',
  country text,
  language text,
  profile_url text,
  contact_url text,
  notes text,
  status text not null default 'New' check (status in ('New','Qualified','Contacted','Interested','Collaboration Confirmed','Not Relevant')),
  score integer not null default 0 check (score between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists channel_growth_leads_user_created_idx
  on public.channel_growth_leads(user_id, created_at desc);
create index if not exists channel_growth_leads_user_status_idx
  on public.channel_growth_leads(user_id, status);

alter table public.channel_growth_profiles enable row level security;
alter table public.channel_growth_leads enable row level security;

drop policy if exists "Users manage their own channel growth profile" on public.channel_growth_profiles;
create policy "Users manage their own channel growth profile"
  on public.channel_growth_profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their own channel growth leads" on public.channel_growth_leads;
create policy "Users manage their own channel growth leads"
  on public.channel_growth_leads for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.channel_growth_profiles to authenticated;
grant select, insert, update, delete on public.channel_growth_leads to authenticated;
