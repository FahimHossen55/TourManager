-- ============================================================================
-- Tour Fund Manager — one-time database setup
-- ----------------------------------------------------------------------------
-- 1. In Supabase: Authentication → Users → "Add user" → "Create new user".
--    Enter YOUR admin email and password and tick "Auto Confirm User".
-- 2. Replace admin@example.com just below with that email.
-- 3. Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Run it once on a fresh project. (It is the two files in supabase/migrations
-- followed by the admin registration step.)
-- ============================================================================

select set_config('setup.admin_email', 'admin@example.com', false);  -- ← CHANGE THIS

-- Stop before changing anything if that user does not exist yet.
do $$ begin
  if not exists (select from auth.users where lower(email) = lower(trim(current_setting('setup.admin_email')))) then
    raise exception 'No Supabase user with email "%". Create it under Authentication → Users first (tick Auto Confirm), then run this file again.', current_setting('setup.admin_email');
  end if;
end $$;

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

begin;

drop policy "Public can read tour" on public.tour_settings;
drop policy "Public can read active member aggregates" on public.members;
drop policy "Public can read active expenses" on public.expenses;
drop policy "Public can read limited activity" on public.activity_events;
drop policy "Admin activity write" on public.activity_events;
revoke all on public.admin_users,public.members,public.expenses,public.payments,public.tour_settings,public.activity_events,public.notifications from public,anon,authenticated;
grant select,insert,update on public.members,public.expenses,public.payments,public.tour_settings to authenticated;
grant select on public.activity_events,public.notifications to authenticated;
grant update(read) on public.notifications to authenticated;
-- More than one administrator is allowed (see migrations/20261215000000_multiple_admins.sql).
create unique index tour_singleton on public.tour_settings ((true));
insert into public.tour_settings(name) select 'Our group tour' where not exists(select from public.tour_settings);
alter table public.members add constraint member_name_present check(length(trim(name)) between 1 and 120);
alter table public.expenses add constraint expense_text_valid check(length(trim(title)) between 1 and 160 and length(trim(category)) between 1 and 80);
alter table public.tour_settings add constraint tour_name_present check(length(trim(name)) between 1 and 160);
create index activity_recent on public.activity_events(created_at desc);

create function public.stamp_record() returns trigger language plpgsql set search_path='' as $$
begin
  new.updated_at := now();
  if tg_table_name in ('payments','expenses') then
    new.updated_by := auth.uid();
    if tg_op = 'INSERT' then new.created_by := auth.uid(); else new.created_by := old.created_by; end if;
  end if;
  if tg_table_name='payments' then
    if tg_op='INSERT' or new.member_id is distinct from old.member_id then
      perform 1 from public.members where id=new.member_id and not archived for share;
      if not found then raise exception 'Select a current member'; end if;
    end if;
  end if;
  return new;
end $$;

create function public.record_event() returns trigger language plpgsql security definer set search_path='' as $$
declare
  kind text := case tg_table_name when 'payments' then 'payment' when 'expenses' then 'expense' when 'members' then 'member' else 'tour' end;
  previous jsonb := case when tg_op='UPDATE' then to_jsonb(old) end;
  current_row jsonb := to_jsonb(new);
  verb text := case when tg_op='INSERT' then 'create' when (current_row->>'deleted')::boolean then 'delete' when (current_row->>'archived')::boolean then 'archive' else 'update' end;
  summary text;
begin
  summary := initcap(kind)||' '||case verb when 'create' then 'added' when 'delete' then 'deleted' when 'archive' then 'archived' else 'updated' end;
  insert into public.activity_events(actor_id,action,entity_type,entity_id,message,before_data,after_data)
  values(auth.uid(),verb,kind,new.id,summary,previous,current_row);
  if kind in ('expense','payment') then
    insert into public.notifications(event_type,message) values(kind, summary);
  end if;
  return new;
end $$;

do $$ declare tbl text; begin
  foreach tbl in array array['tour_settings','members','expenses','payments'] loop
    execute format('create trigger stamp before insert or update on public.%I for each row execute function public.stamp_record()',tbl);
    execute format('create trigger audit after insert or update on public.%I for each row execute function public.record_event()',tbl);
  end loop;
end $$;

create function public.dashboard_snapshot() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object(
  'tour',(select to_jsonb(t)-'created_at'-'updated_at' from public.tour_settings t limit 1),
  'collected',coalesce((select sum(amount) from public.payments where not deleted),0),
  'members',coalesce((select jsonb_agg(to_jsonb(m) order by m.name) from (
    select m.id,m.name,coalesce(sum(p.amount),0) paid from public.members m
    left join public.payments p on p.member_id=m.id and not p.deleted where not m.archived group by m.id
  ) m),'[]'::jsonb),
  'categories',coalesce((select jsonb_agg(to_jsonb(c) order by c.amount desc,c.name) from (
    select category name,sum(amount) amount from public.expenses where not deleted group by category
  ) c),'[]'::jsonb),
  'recent',coalesce((select jsonb_agg(to_jsonb(e) order by e.expense_date desc,e.id) from (
    select id,title,category,amount,expense_date,payer,receipt_path from public.expenses where not deleted order by expense_date desc,id limit 8
  ) e),'[]'::jsonb),
  'activity',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (
    select id,entity_type,action,created_at from public.activity_events order by created_at desc,id limit 8
  ) a),'[]'::jsonb)
) $$;
revoke all on function public.dashboard_snapshot() from public;
grant execute on function public.dashboard_snapshot() to anon,authenticated;

create function public.file_visible(path text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select from public.tour_settings where cover_image_path=path) or exists(
  select from (select receipt_path from public.expenses where not deleted order by expense_date desc,id limit 8) recent where receipt_path=path
) $$;
create policy tour_file_read on storage.objects for select to anon,authenticated using(bucket_id='tour-files' and (public.is_admin() or public.file_visible(name)));
create policy tour_file_add on storage.objects for insert to authenticated with check(bucket_id='tour-files' and public.is_admin());
create policy tour_file_remove on storage.objects for delete to authenticated using(bucket_id='tour-files' and public.is_admin());
update storage.buckets set file_size_limit=4194304 where id='tour-files';

-- A report reads a single database snapshot, even when another edit is committed.
create function public.export_snapshot() returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'dashboard',public.dashboard_snapshot(),
    'members',(select coalesce(jsonb_agg(to_jsonb(m) order by m.name),'[]') from public.members m),
    'expenses',(select coalesce(jsonb_agg(to_jsonb(e) order by e.expense_date,e.id),'[]') from public.expenses e where not deleted),
    'payments',(select coalesce(jsonb_agg(to_jsonb(p) order by p.payment_at,p.id),'[]') from public.payments p where not deleted)
  );
end $$;
revoke all on function public.export_snapshot() from public,anon;
grant execute on function public.export_snapshot() to authenticated;
commit;


-- ---------------------------------------------------------------------------
-- Register the single administrator (the user you created in step 1).
-- ---------------------------------------------------------------------------
insert into public.admin_users (id)
select id from auth.users
where lower(email) = lower(trim(current_setting('setup.admin_email')));
