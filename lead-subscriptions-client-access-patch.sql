-- LeadHunter client access patch: safe client subscription requests and business status protection.
-- Run once after lead-subscriptions-schema.sql.

drop policy if exists "Clients request own lead subscriptions" on public.lead_subscriptions;
create policy "Clients request own lead subscriptions"
on public.lead_subscriptions
for insert to authenticated
with check (
  client_user_id=auth.uid()
  and status='Pending Payment'
  and leads_delivered=0
  and starts_at is null
  and expires_at is null
  and payment_verified_at is null
  and amount=0
);

create or replace function public.protect_client_business_status()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  if not public.is_admin() then
    if tg_op='INSERT' then
      new.status := 'Pending Review';
    elsif new.status is distinct from old.status then
      raise exception 'Only LeadHunter administrators can change business approval status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_client_business_status_trigger on public.client_businesses;
create trigger protect_client_business_status_trigger
before insert or update on public.client_businesses
for each row execute function public.protect_client_business_status();
