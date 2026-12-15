-- LeadHunter final subscription hardening + expiry automation
-- Run in Supabase SQL Editor AFTER lead-subscriptions-schema.sql and
-- lead-subscriptions-client-access-patch.sql.

-- A client can submit a request only for their own approved business,
-- against their own active subscription, and within its remaining quota.
drop policy if exists "Clients create requests for own businesses" on public.lead_requests;
create policy "Clients create requests for own businesses"
on public.lead_requests
for insert to authenticated
with check (
  client_user_id = auth.uid()
  and subscription_id is not null
  and exists (
    select 1 from public.client_businesses b
    where b.id = business_id
      and b.owner_user_id = auth.uid()
      and b.status = 'Active'
  )
  and exists (
    select 1 from public.lead_subscriptions s
    where s.id = subscription_id
      and s.client_user_id = auth.uid()
      and s.status = 'Active'
      and s.expires_at > now()
      and s.leads_delivered + requested_leads <= s.lead_limit
  )
);

-- Enable the Supabase Cron extension from Dashboard > Database > Extensions
-- if it is not already enabled. This schedules expiry checks every hour.
create extension if not exists pg_cron;

select cron.unschedule(jobid)
from cron.job
where jobname = 'leadhunter-expire-subscriptions-hourly';

select cron.schedule(
  'leadhunter-expire-subscriptions-hourly',
  '0 * * * *',
  $$ select public.expire_elapsed_lead_subscriptions(); $$
);
