-- Database rules and permissions. Run as postgres: `npm run test:db` (local database).
-- Everything runs in one transaction and is rolled back, so existing data is untouched.
begin;
-- Start from empty ledgers inside this transaction, so the assertions are exact.
delete from public.payments;
delete from public.expenses;
delete from public.members;
delete from public.activity_events;
delete from public.notifications;
insert into auth.users(id) values('1e14328a-c434-438f-ba60-8997dd39c001');
insert into public.admin_users(id) values('1e14328a-c434-438f-ba60-8997dd39c001');
set local role authenticated;
select set_config('request.jwt.claim.sub','1e14328a-c434-438f-ba60-8997dd39c001',true);
insert into public.members(id,name) values('1e14328a-c434-438f-ba60-8997dd39c002','Member A'),('1e14328a-c434-438f-ba60-8997dd39c003','Member B');
insert into public.expenses(id,title,amount,category,payer) values('1e14328a-c434-438f-ba60-8997dd39c004','Ferry',100,'Transport','Member A');
insert into public.payments(id,member_id,amount,method,note) values
('1e14328a-c434-438f-ba60-8997dd39c005','1e14328a-c434-438f-ba60-8997dd39c002',45,'Cash','Private note'),
('1e14328a-c434-438f-ba60-8997dd39c006','1e14328a-c434-438f-ba60-8997dd39c002',15,'Cash','Private note');
do $$ declare s jsonb:=public.dashboard_snapshot(); begin
  assert (s->>'collected')::numeric=60;
  assert (s->'members'->0->>'paid')::numeric=60;
  assert (s->'categories'->0->>'amount')::numeric=100;
end $$;
update public.members set archived=true where id='1e14328a-c434-438f-ba60-8997dd39c002';
update public.expenses set amount=80 where id='1e14328a-c434-438f-ba60-8997dd39c004';
update public.payments set amount=25 where id='1e14328a-c434-438f-ba60-8997dd39c006';
update public.payments set deleted=true where id='1e14328a-c434-438f-ba60-8997dd39c005';
do $$ declare s jsonb:=public.dashboard_snapshot(); begin
  assert (s->>'collected')::numeric=25;
  assert jsonb_array_length(s->'members')=1;
  assert (s->'categories'->0->>'amount')::numeric=80;
  assert (select count(*) from public.payments)=2;
  assert (select count(*) from public.activity_events where action='delete' and before_data->>'deleted'='false' and after_data->>'deleted'='true')=1;
  assert (select count(*) from public.notifications)=6;
  assert s::text not like '%Private note%';
end $$;
update public.expenses set deleted=true where id='1e14328a-c434-438f-ba60-8997dd39c004';
do $$ begin assert jsonb_array_length(public.dashboard_snapshot()->'categories')=0; end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
  perform public.dashboard_snapshot();
  begin insert into public.members(name) values('Denied');raise exception 'Anonymous write succeeded';exception when insufficient_privilege then null;end;
  begin perform 1 from public.payments;raise exception 'Anonymous ledger exposed';exception when insufficient_privilege then null;end;
  begin perform public.export_snapshot();raise exception 'Anonymous export exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','1e14328a-c434-438f-ba60-8997dd39c099',true);
do $$ begin
  assert not public.is_admin();
  assert (select count(*) from public.payments)=0;
  begin insert into public.members(name) values('Denied');raise exception 'Nonadministrator write succeeded';exception when insufficient_privilege then null;end;
end $$;
rollback;
