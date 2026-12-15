-- LeadHunter client-owned business profiles and quota subscriptions.
-- Run after supabase-schema.sql and cloud-discovery-schema.sql.
-- Admins manually verify payment and assign verified leads; client quotas are enforced in the database.

create table if not exists public.client_businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(trim(business_name)) between 1 and 160),
  website text not null default '',
  industry text not null default '',
  products_services text not null default '',
  target_countries text[] not null default '{}',
  buyer_types text[] not null default '{}',
  notes text not null default '',
  status text not null default 'Pending Review' check (status in ('Pending Review','Active','Paused','Archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists client_businesses_owner_created_idx on public.client_businesses(owner_user_id,created_at desc);
alter table public.client_businesses enable row level security;
drop policy if exists "Clients manage own business profiles" on public.client_businesses;
create policy "Clients manage own business profiles" on public.client_businesses
for all to authenticated using (owner_user_id=auth.uid() or public.is_admin())
with check (owner_user_id=auth.uid() or public.is_admin());
grant select,insert,update,delete on public.client_businesses to authenticated;

create or replace function public.protect_client_business_status()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if not public.is_admin() and new.status is distinct from old.status then
    raise exception 'Only LeadHunter administrators can activate, pause or archive a business profile.';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_client_business_status_trigger on public.client_businesses;
create trigger protect_client_business_status_trigger before update on public.client_businesses
for each row execute function public.protect_client_business_status();

create table if not exists public.lead_subscriptions (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references auth.users(id) on delete cascade,
  package_name text not null default 'Custom Lead Package',
  lead_limit integer not null check (lead_limit between 1 and 100000),
  leads_delivered integer not null default 0 check (leads_delivered between 0 and lead_limit),
  duration_days integer not null default 30 check (duration_days between 1 and 365),
  starts_at timestamptz,
  expires_at timestamptz,
  status text not null default 'Pending Payment' check (status in ('Pending Payment','Pending Activation','Active','Expired','Cancelled')),
  amount numeric(12,2) not null default 0 check (amount >= 0),
  currency text not null default 'PKR' check (currency in ('PKR','USD','GBP','EUR')),
  payment_reference text not null default '',
  payment_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (leads_delivered <= lead_limit)
);
create index if not exists lead_subscriptions_client_status_idx on public.lead_subscriptions(client_user_id,status,created_at desc);
alter table public.lead_subscriptions enable row level security;
drop policy if exists "Clients read own subscriptions and admins read all" on public.lead_subscriptions;
create policy "Clients read own subscriptions and admins read all" on public.lead_subscriptions
for select to authenticated using (client_user_id=auth.uid() or public.is_admin());
drop policy if exists "Admins manage lead subscriptions" on public.lead_subscriptions;
create policy "Admins manage lead subscriptions" on public.lead_subscriptions
for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select,insert,update,delete on public.lead_subscriptions to authenticated;

create table if not exists public.lead_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  client_user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid references public.lead_subscriptions(id) on delete set null,
  requested_leads integer not null check (requested_leads between 1 and 100000),
  targeting jsonb not null default '{}'::jsonb,
  status text not null default 'Draft' check (status in ('Draft','Submitted','Approved','Processing','Paused','Completed','Rejected')),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lead_requests_client_created_idx on public.lead_requests(client_user_id,created_at desc);
alter table public.lead_requests enable row level security;
drop policy if exists "Clients read and create own lead requests" on public.lead_requests;
create policy "Clients read and create own lead requests" on public.lead_requests
for select to authenticated using (client_user_id=auth.uid() or public.is_admin());
drop policy if exists "Clients create requests for own businesses" on public.lead_requests;
create policy "Clients create requests for own businesses" on public.lead_requests
for insert to authenticated with check (
  client_user_id=auth.uid() and exists (
    select 1 from public.client_businesses b where b.id=business_id and b.owner_user_id=auth.uid()
  )
);
drop policy if exists "Admins manage lead requests" on public.lead_requests;
create policy "Admins manage lead requests" on public.lead_requests
for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select,insert,update,delete on public.lead_requests to authenticated;

alter table public.leads add column if not exists client_business_id uuid references public.client_businesses(id) on delete set null;
alter table public.leads add column if not exists subscription_id uuid references public.lead_subscriptions(id) on delete set null;
alter table public.leads add column if not exists quota_counted boolean not null default false;
alter table public.leads add column if not exists delivered_to_client_at timestamptz;
create index if not exists leads_subscription_delivery_idx on public.leads(subscription_id,quota_counted,created_at desc);

create or replace function public.admin_activate_lead_subscription(p_subscription_id uuid)
returns public.lead_subscriptions
language plpgsql security definer set search_path=public
as $$$
declare s public.lead_subscriptions;
begin
  if not public.is_admin() then raise exception 'Only an administrator can verify payment and activate a subscription.'; end if;
  update public.lead_subscriptions
    set status='Active', starts_at=now(),
        expires_at=now() + make_interval(days => duration_days),
        payment_verified_at=now(), updated_at=now()
    where id=p_subscription_id and status in ('Pending Payment','Pending Activation')
    returning * into s;
  if s.id is null then raise exception 'Subscription not found or not awaiting activation.'; end if;
  return s;
end;
$$;
revoke all on function public.admin_activate_lead_subscription(uuid) from public;
grant execute on function public.admin_activate_lead_subscription(uuid) to authenticated;

create or replace function public.admin_deliver_lead(p_lead_id uuid,p_subscription_id uuid,p_business_id uuid)
returns public.leads
language plpgsql security definer set search_path=public
as $$$
declare s public.lead_subscriptions; l public.leads; b public.client_businesses;
begin
  if not public.is_admin() then raise exception 'Only an administrator can deliver leads to a client.'; end if;
  select * into s from public.lead_subscriptions where id=p_subscription_id for update;
  if s.id is null or s.status <> 'Active' or s.expires_at <= now() then
    raise exception 'Subscription is not active or has expired.';
  end if;
  if s.leads_delivered >= s.lead_limit then raise exception 'Lead quota is complete. Renew the subscription.'; end if;
  select * into b from public.client_businesses where id=p_business_id and owner_user_id=s.client_user_id;
  if b.id is null then raise exception 'Business does not belong to this subscription owner.'; end if;
  select * into l from public.leads where id=p_lead_id for update;
  if l.id is null then raise exception 'Lead not found.'; end if;
  if l.quota_counted then raise exception 'This lead has already been counted toward a subscription.'; end if;
  update public.leads set user_id=s.client_user_id,client_business_id=p_business_id,
    subscription_id=p_subscription_id,quota_counted=true,delivered_to_client_at=now(),updated_at=now()
    where id=p_lead_id returning * into l;
  update public.lead_subscriptions set leads_delivered=leads_delivered+1,
    status=case when leads_delivered+1 >= lead_limit then 'Expired' else 'Active' end,
    updated_at=now()
    where id=p_subscription_id;
  return l;
end;
$$;
revoke all on function public.admin_deliver_lead(uuid,uuid,uuid) from public;
grant execute on function public.admin_deliver_lead(uuid,uuid,uuid) to authenticated;

create or replace function public.expire_elapsed_lead_subscriptions()
returns integer language plpgsql security definer set search_path=public
as $$$
declare changed integer;
begin
  update public.lead_subscriptions set status='Expired',updated_at=now()
  where status='Active' and (expires_at <= now() or leads_delivered >= lead_limit);
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.expire_elapsed_lead_subscriptions() from public, authenticated;

comment on table public.client_businesses is 'Client-owned business profiles and targeting context for lead discovery.';
comment on table public.lead_subscriptions is 'Lead quota packages. Subscription expires at the earlier of quota completion or duration expiry.';
comment on table public.lead_requests is 'Client-submitted lead quantity and targeting requests; admin approves and runs discovery.';
