-- Run once in a fresh Supabase project as the project owner.
begin;
create table public.water_admins(user_id uuid primary key references auth.users on delete cascade);
create table public.customers(
 id uuid primary key default gen_random_uuid(), full_name text not null check(trim(full_name)<>''),
 address text not null check(trim(address)<>''), contact_number text default '',
 status text not null default 'Active' check(status in ('Active','Inactive')),
 created_at timestamptz not null default now());
create table public.billing_records(
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.customers,
 billing_month date not null check(extract(day from billing_month)=1), reading_date date not null,
 meter_reading numeric(14,3) not null check(meter_reading>=0), total_bill numeric(14,2) not null check(total_bill>0),
 remarks text default '', created_at timestamptz not null default now(), unique(customer_id,billing_month));
create table public.payments(
 id uuid primary key default gen_random_uuid(), billing_id uuid not null unique references public.billing_records,
 payment_date date not null, payment_method text not null check(payment_method in ('Cash','GCash','Bank transfer')),
 amount_paid numeric(14,2) not null check(amount_paid>0),
 receipt_number bigint generated always as identity unique, created_at timestamptz not null default now());
alter table public.water_admins enable row level security;
alter table public.customers enable row level security;
alter table public.billing_records enable row level security;
alter table public.payments enable row level security;
revoke all on public.water_admins,public.customers,public.billing_records,public.payments from public,anon,authenticated;
grant select on public.water_admins,public.customers,public.billing_records,public.payments to authenticated;
grant insert(full_name,address,contact_number,status),update(full_name,address,contact_number,status) on public.customers to authenticated;
grant insert(customer_id,billing_month,reading_date,meter_reading,total_bill,remarks) on public.billing_records to authenticated;
grant insert(billing_id,payment_date,payment_method,amount_paid),update(payment_date,payment_method) on public.payments to authenticated;
create policy own_access on public.water_admins for select to authenticated using(user_id=(select auth.uid()));
create policy admins on public.customers to authenticated using(exists(select from public.water_admins where user_id=(select auth.uid())));
create policy admins on public.billing_records to authenticated using(exists(select from public.water_admins where user_id=(select auth.uid())));
create policy admins on public.payments to authenticated using(exists(select from public.water_admins where user_id=(select auth.uid())))
 with check(exists(select from public.water_admins where user_id=(select auth.uid())) and
 exists(select from public.billing_records b where b.id=billing_id and b.total_bill=amount_paid));
commit;
-- After creating an Auth user, run separately with their actual UUID:
-- insert into public.water_admins(user_id) values ('YOUR-AUTH-USER-UUID');
