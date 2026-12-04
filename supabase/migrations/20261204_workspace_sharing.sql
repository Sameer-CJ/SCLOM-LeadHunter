-- SCLOM LeadHunter: secure shared access to business workspaces.
-- Run once in the Supabase SQL Editor after the existing admin/outreach/reply migrations.

create table if not exists public.workspace_members (
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace text not null check (workspace in ('SCLOM','BAJWA')),
  member_role text not null default 'member' check (member_role in ('member','manager')),
  created_at timestamptz not null default now(),
  primary key (user_id, workspace)
);
alter table public.workspace_members enable row level security;

create or replace function public.has_workspace_access(p_workspace text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.active = true and p.role = 'admin'
    )
    or exists (
      select 1
      from public.workspace_members wm
      join public.profiles p on p.id = wm.user_id
      where wm.user_id = auth.uid()
        and wm.workspace = p_workspace
        and p.active = true
    );
$$;
grant execute on function public.has_workspace_access(text) to authenticated;

drop policy if exists "Admins manage workspace memberships" on public.workspace_members;
create policy "Admins manage workspace memberships"
  on public.workspace_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Existing invited Bajwa login gets access to Bajwa only.
insert into public.workspace_members (user_id, workspace, member_role)
select id, 'BAJWA', 'member'
from public.profiles
where lower(email) = 'bajwaindustryfsd@gmail.com'
  and role = 'user'
  and active = true
on conflict (user_id, workspace) do update
set member_role = excluded.member_role;

-- Keep one unique lead per business workspace, regardless of which member saved it.
drop index if exists public.leads_user_workspace_fingerprint_uidx;
create unique index if not exists leads_workspace_fingerprint_uidx
  on public.leads(workspace, lead_fingerprint);

-- Prevent a normal member from changing the creator/owner of an existing record.
create or replace function public.prevent_workspace_record_owner_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and new.user_id is distinct from old.user_id then
    raise exception 'Record owner cannot be changed';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['leads','outreach_logs','lead_replies'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists prevent_workspace_owner_change on public.%I', t);
      execute format(
        'create trigger prevent_workspace_owner_change before update of user_id on public.%I for each row execute function public.prevent_workspace_record_owner_change()',
        t
      );
    end if;
  end loop;
end $$;

-- Leads: members can see and work with all records in their assigned workspace.
drop policy if exists "Active users read their own leads" on public.leads;
drop policy if exists "Active users add their own leads" on public.leads;
drop policy if exists "Active users update their own leads" on public.leads;
drop policy if exists "Active users delete their own leads" on public.leads;
drop policy if exists "Users can read their own leads" on public.leads;
drop policy if exists "Users can add their own leads" on public.leads;
drop policy if exists "Users can update their own leads" on public.leads;
drop policy if exists "Users can delete their own leads" on public.leads;

create policy "Workspace members read leads"
  on public.leads for select to authenticated
  using (public.is_active_user() and public.has_workspace_access(workspace));
create policy "Workspace members add leads"
  on public.leads for insert to authenticated
  with check (auth.uid() = user_id and public.is_active_user() and public.has_workspace_access(workspace));
create policy "Workspace members update leads"
  on public.leads for update to authenticated
  using (public.is_active_user() and public.has_workspace_access(workspace))
  with check (public.is_active_user() and public.has_workspace_access(workspace));
create policy "Workspace members delete own leads"
  on public.leads for delete to authenticated
  using (auth.uid() = user_id and public.is_active_user() and public.has_workspace_access(workspace));

-- Outreach activity is visible to every member of the same business workspace.
do $$
begin
  if to_regclass('public.outreach_logs') is not null then
    drop policy if exists "Active users read own outreach logs or admin archived history" on public.outreach_logs;
    drop policy if exists "Active users add their own outreach logs" on public.outreach_logs;
    drop policy if exists "Users can read their own outreach logs" on public.outreach_logs;
    drop policy if exists "Users can add their own outreach logs" on public.outreach_logs;
    create policy "Workspace members read outreach logs"
      on public.outreach_logs for select to authenticated
      using (public.is_active_user() and public.has_workspace_access(workspace));
    create policy "Workspace members add outreach logs"
      on public.outreach_logs for insert to authenticated
      with check (auth.uid() = user_id and public.is_active_user() and public.has_workspace_access(workspace));
  end if;
end $$;

-- Reply inbox records and drafts are shared within the assigned workspace.
do $$
begin
  if to_regclass('public.lead_replies') is not null then
    drop policy if exists "Active users read own replies or admin archived history" on public.lead_replies;
    drop policy if exists "Active users add their own replies" on public.lead_replies;
    drop policy if exists "Active users update their own replies" on public.lead_replies;
    drop policy if exists "Users can read their own lead replies" on public.lead_replies;
    drop policy if exists "Users can add their own lead replies" on public.lead_replies;
    drop policy if exists "Users can update their own lead replies" on public.lead_replies;
    create policy "Workspace members read replies"
      on public.lead_replies for select to authenticated
      using (public.is_active_user() and public.has_workspace_access(workspace));
    create policy "Workspace members add replies"
      on public.lead_replies for insert to authenticated
      with check (auth.uid() = user_id and public.is_active_user() and public.has_workspace_access(workspace));
    create policy "Workspace members update replies"
      on public.lead_replies for update to authenticated
      using (public.is_active_user() and public.has_workspace_access(workspace))
      with check (public.is_active_user() and public.has_workspace_access(workspace));
  end if;
end $$;

-- Cloud scan history is shared with the workspace, not just the discovery owner's login.
do $$
begin
  if to_regclass('public.discovery_runs') is not null then
    drop policy if exists "Users can read their own discovery runs" on public.discovery_runs;
    create policy "Workspace members read discovery runs"
      on public.discovery_runs for select to authenticated
      using (public.is_active_user() and public.has_workspace_access(workspace));
  end if;
end $$;

grant select, insert, update, delete on public.workspace_members to authenticated;
