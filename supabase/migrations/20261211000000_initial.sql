create extension if not exists "pgcrypto";

create table if not exists public.admin_users (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.tour_settings (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  destination text not null default '',
  start_date date,
  end_date date,
  description text not null default '',
  cover_image_path text,
  currency text not null default 'BDT',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_tour_dates check (end_date is null or start_date is null or end_date >= start_date)
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  amount numeric(12,2) not null check (amount > 0),
  category text not null,
  expense_date date not null default current_date,
  payer text not null default '',
  description text not null default '',
  receipt_path text,
  deleted boolean not null default false,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  amount numeric(12,2) not null check (amount > 0),
  payment_at timestamptz not null default now(),
  method text not null check (method in ('Cash','bKash','Nagad','Bank','Other')),
  reference text not null default '',
  note text not null default '',
  deleted boolean not null default false,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  message text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists expenses_date_idx on public.expenses(expense_date);
create index if not exists expenses_category_idx on public.expenses(category);
create index if not exists payments_member_idx on public.payments(member_id);
create index if not exists payments_at_idx on public.payments(payment_at);

alter table public.admin_users enable row level security;
alter table public.tour_settings enable row level security;
alter table public.members enable row level security;
alter table public.expenses enable row level security;
alter table public.payments enable row level security;
alter table public.activity_events enable row level security;
alter table public.notifications enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.admin_users where id = auth.uid())
$$;

create policy "Public can read tour" on public.tour_settings for select to anon, authenticated using (true);
create policy "Public can read active member aggregates" on public.members for select to anon, authenticated using (true);
create policy "Public can read active expenses" on public.expenses for select to anon, authenticated using (not deleted);
create policy "Public cannot read payments" on public.payments for select to anon using (false);
create policy "Public can read limited activity" on public.activity_events for select to anon, authenticated using (entity_type in ('expense','member'));

create policy "Admin tour write" on public.tour_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admin member write" on public.members for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admin expense write" on public.expenses for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admin payment write" on public.payments for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admin activity read" on public.activity_events for select to authenticated using (public.is_admin());
create policy "Admin activity write" on public.activity_events for insert to authenticated with check (public.is_admin());
create policy "Admin notification access" on public.notifications for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tour-files','tour-files',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;
