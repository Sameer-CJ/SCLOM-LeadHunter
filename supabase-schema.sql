-- SCLOM LeadHunter: invitation-only authentication and role controls.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'user' check (role in ('admin','user')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active = true); $$;

create or replace function public.handle_new_leadhunter_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id,email,role,active)
  values (new.id,lower(coalesce(new.email,'')),case when lower(coalesce(new.email,''))='naqvishahvlog@gmail.com' then 'admin' else 'user' end,true)
  on conflict (id) do update set email=excluded.email;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_leadhunter on auth.users;
create trigger on_auth_user_created_leadhunter after insert on auth.users
for each row execute procedure public.handle_new_leadhunter_user();

insert into public.profiles (id,email,role,active)
select id,lower(coalesce(email,'')),case when lower(coalesce(email,''))='naqvishahvlog@gmail.com' then 'admin' else 'user' end,true
from auth.users
on conflict (id) do update set email=excluded.email,
role=case when excluded.email='naqvishahvlog@gmail.com' then 'admin' else public.profiles.role end;

drop policy if exists "Users can read own profile or admin can read all" on public.profiles;
create policy "Users can read own profile or admin can read all" on public.profiles for select to authenticated
using (auth.uid()=id or public.is_admin());
drop policy if exists "Only admin can update profiles" on public.profiles;
create policy "Only admin can update profiles" on public.profiles for update to authenticated
using (public.is_admin()) with check (public.is_admin());

create table if not exists public.access_invites (
 id uuid primary key default gen_random_uuid(), email text not null unique,
 invited_by uuid not null references auth.users(id),
 status text not null default 'pending' check(status in ('pending','accepted','revoked')),
 created_at timestamptz not null default now()
);
alter table public.access_invites enable row level security;
drop policy if exists "Admins manage access invitations" on public.access_invites;
create policy "Admins manage access invitations" on public.access_invites for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create table if not exists public.leads (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 workspace text not null check(workspace in ('SCLOM','BAJWA')),
 business_name text not null, platform text not null check(platform in ('LinkedIn','Facebook','Instagram','Google','Other')),
 country text not null default '', service text not null default '', email text not null default '',
 website text not null default '', source_url text not null default '', requirement text not null default '',
 score integer not null default 0 check(score between 0 and 100),
 status text not null default 'Needs Review' check(status in ('Needs Review','New','Contacted','Interested','Not Interested')),
 message_draft text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists leads_user_workspace_created_idx on public.leads(user_id,workspace,created_at desc);
alter table public.leads enable row level security;
drop policy if exists "Users can read their own leads" on public.leads;
create policy "Users can read their own leads" on public.leads for select to authenticated using(auth.uid()=user_id);
drop policy if exists "Users can add their own leads" on public.leads;
create policy "Users can add their own leads" on public.leads for insert to authenticated with check(auth.uid()=user_id);
drop policy if exists "Users can update their own leads" on public.leads;
create policy "Users can update their own leads" on public.leads for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "Users can delete their own leads" on public.leads;
create policy "Users can delete their own leads" on public.leads for delete to authenticated using(auth.uid()=user_id);
grant select,update on public.profiles to authenticated;
grant select,insert,update,delete on public.access_invites to authenticated;
grant select,insert,update,delete on public.leads to authenticated;
