-- LeadHunter public quote requests and reviewed self-registration.
create table if not exists public.leadhunter_inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 1 and 120),
  business_name text not null default '' check (char_length(business_name) <= 160),
  email text not null check (char_length(email) <= 180),
  whatsapp text not null check (char_length(whatsapp) <= 40),
  service text not null check (char_length(service) <= 120),
  target_country text not null default '' check (char_length(target_country) <= 120),
  package text not null default '' check (char_length(package) <= 80),
  requirements text not null default '' check (char_length(requirements) <= 3000),
  status text not null default 'New' check (status in ('New','Contacted','Converted','Closed')),
  created_at timestamptz not null default now()
);
alter table public.leadhunter_inquiries enable row level security;
drop policy if exists "Anyone can submit a quote request" on public.leadhunter_inquiries;
create policy "Anyone can submit a quote request" on public.leadhunter_inquiries
for insert to anon, authenticated with check (true);
drop policy if exists "Admins can read quote requests" on public.leadhunter_inquiries;
create policy "Admins can read quote requests" on public.leadhunter_inquiries
for select to authenticated using (public.is_admin());
drop policy if exists "Admins can update quote requests" on public.leadhunter_inquiries;
create policy "Admins can update quote requests" on public.leadhunter_inquiries
for update to authenticated using (public.is_admin()) with check (public.is_admin());
grant insert on public.leadhunter_inquiries to anon, authenticated;
grant select, update on public.leadhunter_inquiries to authenticated;

-- Public registrations are created as inactive user accounts until the owner reviews them.
create or replace function public.handle_new_leadhunter_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id,email,role,active)
  values (
    new.id,
    lower(coalesce(new.email,'')),
    case when lower(coalesce(new.email,''))='naqvishahvlog@gmail.com' then 'admin' else 'user' end,
    case
      when lower(coalesce(new.email,''))='naqvishahvlog@gmail.com' then true
      when coalesce(new.raw_user_meta_data->>'signup_source','')='leadhunter_public' then false
      else true
    end
  )
  on conflict (id) do update set email=excluded.email;
  return new;
end;
$$;
