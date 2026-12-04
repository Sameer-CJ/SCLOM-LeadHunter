-- SCLOM LeadHunter: secure user deletion, archival and immediate access revocation
-- Run once in the Supabase SQL Editor before deploying manage-user.

create or replace function public.is_active_user()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active = true
  );
$$;
grant execute on function public.is_active_user() to authenticated;

-- Keep all historical rows when an invited account is deleted.
do $$
declare t text;
begin
  foreach t in array array['leads','outreach_logs','lead_replies'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists archived_owner_email text not null default ''''', t);
      execute format('alter table public.%I alter column user_id drop not null', t);
      execute format('alter table public.%I drop constraint if exists %I', t, t || '_user_id_fkey');
      execute format('alter table public.%I add constraint %I foreign key (user_id) references auth.users(id) on delete set null', t, t || '_user_id_fkey');
    end if;
  end loop;
end $$;

-- Leads: active users can access only their own rows. Admin can inspect archived history.
drop policy if exists "Users can read their own leads" on public.leads;
create policy "Active users read their own leads" on public.leads for select to authenticated
using ((auth.uid() = user_id and public.is_active_user()) or (public.is_admin() and archived_owner_email <> ''));
drop policy if exists "Users can add their own leads" on public.leads;
create policy "Active users add their own leads" on public.leads for insert to authenticated
with check (auth.uid() = user_id and public.is_active_user());
drop policy if exists "Users can update their own leads" on public.leads;
create policy "Active users update their own leads" on public.leads for update to authenticated
using (auth.uid() = user_id and public.is_active_user())
with check (auth.uid() = user_id and public.is_active_user());
drop policy if exists "Users can delete their own leads" on public.leads;
create policy "Active users delete their own leads" on public.leads for delete to authenticated
using (auth.uid() = user_id and public.is_active_user());

-- Outreach logs remain attached to their SCLOM or Bajwa workspace after account deletion.
do $$
begin
  if to_regclass('public.outreach_logs') is not null then
    drop policy if exists "Users can read their own outreach logs" on public.outreach_logs;
    create policy "Active users read own outreach logs or admin archived history"
      on public.outreach_logs for select to authenticated
      using ((auth.uid() = user_id and public.is_active_user()) or (public.is_admin() and archived_owner_email <> ''));
    drop policy if exists "Users can add their own outreach logs" on public.outreach_logs;
    create policy "Active users add their own outreach logs"
      on public.outreach_logs for insert to authenticated
      with check (auth.uid() = user_id and public.is_active_user());
  end if;
end $$;

-- Reply history is retained; deleting a user no longer cascades into their replies.
do $$
begin
  if to_regclass('public.lead_replies') is not null then
    drop policy if exists "Users can read their own lead replies" on public.lead_replies;
    create policy "Active users read own replies or admin archived history"
      on public.lead_replies for select to authenticated
      using ((auth.uid() = user_id and public.is_active_user()) or (public.is_admin() and archived_owner_email <> ''));
    drop policy if exists "Users can add their own lead replies" on public.lead_replies;
    create policy "Active users add their own replies"
      on public.lead_replies for insert to authenticated
      with check (auth.uid() = user_id and public.is_active_user());
    drop policy if exists "Users can update their own lead replies" on public.lead_replies;
    create policy "Active users update their own replies"
      on public.lead_replies for update to authenticated
      using (auth.uid() = user_id and public.is_active_user())
      with check (auth.uid() = user_id and public.is_active_user());
  end if;
end $$;
