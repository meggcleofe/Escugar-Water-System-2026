-- Escugar Water System: sync the repo with the live database.
-- Idempotent: safe to run more than once.
-- Audit logging is handled by the existing log_edits() function
-- (triggers log_customers, log_billing, log_payments).
-- Do NOT add other audit triggers: edit_history requires record_type and record_id.

begin;

-- 0. Remove duplicate audit triggers from an earlier draft of this migration
drop trigger if exists audit_customers on public.customers;
drop trigger if exists audit_billing on public.billing_records;
drop trigger if exists audit_payments on public.payments;
drop function if exists public.audit_customers();
drop function if exists public.audit_billing();
drop function if exists public.audit_payments();
drop function if exists public.log_edit(uuid, text, text, text);

-- 1. Due-date columns used by the billing pages
alter table public.billing_records
  add column if not exists notice_received_date date,
  add column if not exists due_date date;

alter table public.billing_records drop constraint if exists due_after_notice;
alter table public.billing_records
  add constraint due_after_notice
  check (due_date is null
         or notice_received_date is null
         or due_date >= notice_received_date);

-- 2. Permissions the app needs on billing_records
grant insert (notice_received_date, due_date)
  on public.billing_records to authenticated;

grant update (billing_month, reading_date, meter_reading, total_bill, remarks,
              notice_received_date, due_date)
  on public.billing_records to authenticated;

-- 3. Lock total_bill once a payment exists
create or replace function public.lock_paid_bill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.total_bill <> old.total_bill
     and exists (select 1 from public.payments where billing_id = old.id) then
    raise exception 'Total bill is locked after payment';
  end if;
  return new;
end $$;

drop trigger if exists lock_paid_bill on public.billing_records;
create trigger lock_paid_bill
  before update on public.billing_records
  for each row execute function public.lock_paid_bill();

-- 4. edit_history: read-only for staff (rows are written by log_edits triggers)
create index if not exists edit_history_customer_idx
  on public.edit_history(customer_id, edited_at desc);

alter table public.edit_history enable row level security;
revoke all on public.edit_history from public, anon, authenticated;
grant select on public.edit_history to authenticated;

drop policy if exists admins_read on public.edit_history;
create policy admins_read on public.edit_history
  for select to authenticated
  using (exists (select 1 from public.water_admins
                 where user_id = (select auth.uid())));

commit;