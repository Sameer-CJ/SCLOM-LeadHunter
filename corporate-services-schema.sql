-- LeadHunter Corporate Services: projects, deliverables, approvals and reporting.
-- Run once in Supabase SQL Editor after the existing LeadHunter migrations.
-- Client-facing records are scoped to the authenticated owner; only admins create/manage projects.

create table if not exists public.client_projects (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 1 and 160),
  project_name text not null check (char_length(project_name) between 1 and 180),
  service_scope text[] not null default '{}',
  billing_model text not null check (billing_model in ('Per Project','Monthly','Both')),
  deliverable_target integer not null default 0 check (deliverable_target between 0 and 10000),
  starts_on date,
  due_on date,
  project_status text not null default 'Planning' check (project_status in ('Planning','Active','On Hold','Completed','Cancelled')),
  agreed_amount numeric(12,2) not null default 0 check (agreed_amount >= 0),
  currency text not null default 'PKR' check (currency in ('PKR','USD','GBP','EUR')),
  advance_amount numeric(12,2) not null default 0 check (advance_amount >= 0),
  payment_status text not null default 'Awaiting Payment' check (payment_status in ('Awaiting Payment','Advance Due','Partially Paid','Paid','Overdue')),
  internal_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists client_projects_owner_created_idx on public.client_projects(client_user_id,created_at desc);
alter table public.client_projects enable row level security;

drop policy if exists "Clients read own projects and admins read all" on public.client_projects;
create policy "Clients read own projects and admins read all" on public.client_projects
for select to authenticated using (client_user_id=auth.uid() or public.is_admin());
drop policy if exists "Admins manage client projects" on public.client_projects;
create policy "Admins manage client projects" on public.client_projects
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.project_deliverables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.client_projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  deliverable_type text not null default 'Video' check (deliverable_type in ('Video','Reel','Short','Graphic','Poster','Brand Asset','Campaign','Other')),
  platform text not null default 'Other' check (platform in ('Instagram','Facebook','YouTube','TikTok','LinkedIn','Other')),
  status text not null default 'Pending' check (status in ('Pending','In Production','In Review','Revision Requested','Approved','Published / Delivered')),
  due_on date,
  preview_url text not null default '',
  final_url text not null default '',
  caption_or_copy text not null default '',
  revision_count integer not null default 0 check (revision_count >= 0),
  published_url text not null default '',
  published_at timestamptz,
  views bigint check (views is null or views >= 0),
  reach bigint check (reach is null or reach >= 0),
  engagements bigint check (engagements is null or engagements >= 0),
  clicks bigint check (clicks is null or clicks >= 0),
  metrics_source text not null default 'Not reported' check (metrics_source in ('Not reported','Platform analytics','Client supplied','Manually verified')),
  metrics_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_deliverables_project_status_idx on public.project_deliverables(project_id,status,due_on);
alter table public.project_deliverables enable row level security;

drop policy if exists "Clients read deliverables for own projects" on public.project_deliverables;
create policy "Clients read deliverables for own projects" on public.project_deliverables
for select to authenticated using (
  public.is_admin() or exists (
    select 1 from public.client_projects p
    where p.id=project_id and p.client_user_id=auth.uid()
  )
);
drop policy if exists "Admins manage project deliverables" on public.project_deliverables;
create policy "Admins manage project deliverables" on public.project_deliverables
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.project_approvals (
  id uuid primary key default gen_random_uuid(),
  deliverable_id uuid not null references public.project_deliverables(id) on delete cascade,
  client_user_id uuid not null references auth.users(id) on delete cascade,
  decision text not null check (decision in ('Approved','Revision Requested')),
  feedback text not null default '' check (char_length(feedback) <= 3000),
  created_at timestamptz not null default now()
);
create index if not exists project_approvals_deliverable_created_idx on public.project_approvals(deliverable_id,created_at desc);
alter table public.project_approvals enable row level security;

drop policy if exists "Clients read own project approvals" on public.project_approvals;
create policy "Clients read own project approvals" on public.project_approvals
for select to authenticated using (client_user_id=auth.uid() or public.is_admin());
drop policy if exists "Clients submit approval decisions for own deliverables" on public.project_approvals;
create policy "Clients submit approval decisions for own deliverables" on public.project_approvals
for insert to authenticated with check (
  client_user_id=auth.uid() and exists (
    select 1 from public.project_deliverables d
    join public.client_projects p on p.id=d.project_id
    where d.id=deliverable_id and p.client_user_id=auth.uid() and d.status='In Review'
  )
);
drop policy if exists "Admins manage project approvals" on public.project_approvals;
create policy "Admins manage project approvals" on public.project_approvals
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.project_report_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.client_projects(id) on delete cascade,
  report_period_start date not null,
  report_period_end date not null,
  summary text not null default '' check (char_length(summary) <= 5000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (report_period_end >= report_period_start)
);
create index if not exists project_report_notes_project_period_idx on public.project_report_notes(project_id,report_period_end desc);
alter table public.project_report_notes enable row level security;

drop policy if exists "Clients read own project reports" on public.project_report_notes;
create policy "Clients read own project reports" on public.project_report_notes
for select to authenticated using (
  public.is_admin() or exists (
    select 1 from public.client_projects p
    where p.id=project_id and p.client_user_id=auth.uid()
  )
);
drop policy if exists "Admins manage project reports" on public.project_report_notes;
create policy "Admins manage project reports" on public.project_report_notes
for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.client_projects, public.project_deliverables, public.project_approvals, public.project_report_notes to authenticated;
grant insert,update,delete on public.client_projects, public.project_deliverables, public.project_approvals, public.project_report_notes to authenticated;
