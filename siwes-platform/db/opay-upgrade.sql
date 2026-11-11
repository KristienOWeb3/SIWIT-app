-- Apply once to a database created with the earlier schema.
-- This preserves historic payment records and existing access expiry.
begin;

alter table public.institutions add column if not exists access_expires_at timestamptz;
alter table public.institutions add column if not exists created_by_admin_email text;
alter table public.institutions add column if not exists intended_owner_email text;
alter table public.institutions add column if not exists intended_owner_name text;
alter table public.institutions add column if not exists official_contact_email text;
alter table public.institutions add column if not exists owner_claimed boolean not null default false;
alter table public.institutions add column if not exists owner_claimed_at timestamptz;
alter table public.institutions add column if not exists evidence_record text;

alter table public.memberships add column if not exists full_name text;
alter table public.memberships add column if not exists department text;
alter table public.memberships add column if not exists session text;
alter table public.memberships add column if not exists course text;
alter table public.memberships add column if not exists claim_status text not null default 'eligible' check (claim_status in ('eligible','claimed','deactivated'));
alter table public.memberships add column if not exists invitation_status text not null default 'sent' check (invitation_status in ('not_sent','sent','delivered','failed','claimed','revoked'));

create table if not exists public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  reference text not null unique,
  opay_order_no text unique,
  amount_kobo integer not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  transfer_bank_name text,
  transfer_account_number text,
  transfer_expires_at timestamptz,
  opay_transaction_id text,
  last_callback_at timestamptz,
  status text not null default 'pending' check (status in ('pending','paid','failed','expired')),
  paid_at timestamptz,
  entitlement_starts_at timestamptz,
  entitlement_ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.institution_entitlements (
  institution_id uuid primary key references public.institutions(id) on delete cascade,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.team_payments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  payment_method text not null,
  received_date date not null,
  receipt_reference text not null unique,
  recording_admin_email text not null,
  access_period_days integer not null default 365,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.institutional_reviews (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_membership_id uuid not null references public.memberships(id) on delete cascade,
  period text not null,
  record_version integer not null default 1,
  decision text not null check (decision in ('approved','needs_changes')),
  remarks text not null,
  reviewer_email text not null,
  reviewer_name text not null,
  reviewed_at timestamptz not null default now()
);

create table if not exists public.student_identity_corrections (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_membership_id uuid not null references public.memberships(id) on delete cascade,
  actor_email text not null,
  reason text not null,
  old_values jsonb not null,
  new_values jsonb not null,
  corrected_at timestamptz not null default now()
);

insert into public.institution_entitlements (institution_id, starts_at, expires_at)
select id, greatest(created_at, access_expires_at - interval '365 days'), access_expires_at
from public.institutions where access_expires_at > now()
on conflict (institution_id) do nothing;

create or replace function public.settle_opay_payment(payment_reference text, provider_order_no text)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  attempt public.payment_attempts%rowtype;
  current_expiry timestamptz;
  period_start timestamptz;
  period_end timestamptz;
begin
  select * into attempt from public.payment_attempts
    where reference = payment_reference for update;
  if not found or attempt.opay_order_no is distinct from provider_order_no then
    raise exception 'Payment attempt does not match';
  end if;
  if attempt.status = 'paid' then return; end if;
  if attempt.status <> 'pending' or attempt.currency <> 'NGN' then
    raise exception 'Payment attempt cannot be settled';
  end if;
  perform 1 from public.institutions where id = attempt.institution_id for update;
  select expires_at into current_expiry from public.institution_entitlements
    where institution_id = attempt.institution_id;
  period_start := greatest(now(), coalesce(current_expiry, now()));
  period_end := period_start + interval '365 days';
  insert into public.institution_entitlements (institution_id, starts_at, expires_at)
    values (attempt.institution_id, period_start, period_end)
    on conflict (institution_id) do update set
      starts_at = excluded.starts_at, expires_at = excluded.expires_at, updated_at = now();
  update public.institutions set access_expires_at = period_end
    where id = attempt.institution_id;
  update public.payment_attempts set status = 'paid', paid_at = now(),
    entitlement_starts_at = period_start, entitlement_ends_at = period_end
    where id = attempt.id;
end;
$$;

create or replace function public.settle_team_payment(
  p_institution_id uuid,
  p_amount_kobo bigint,
  p_currency text,
  p_payment_method text,
  p_received_date date,
  p_receipt_reference text,
  p_recording_admin_email text,
  p_access_period_days integer default 365,
  p_notes text default null
)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  current_expiry timestamptz;
  period_start timestamptz;
  period_end timestamptz;
  new_payment_id uuid;
begin
  if p_amount_kobo <= 0 then
    raise exception 'Amount must be positive';
  end if;
  if p_currency <> 'NGN' then
    raise exception 'Currency must be NGN';
  end if;
  perform 1 from public.institutions where id = p_institution_id for update;
  if not found then
    raise exception 'Institution not found';
  end if;
  select expires_at into current_expiry from public.institution_entitlements
    where institution_id = p_institution_id;
  period_start := greatest(now(), coalesce(current_expiry, now()));
  period_end := period_start + (p_access_period_days || ' days')::interval;

  insert into public.team_payments (
    institution_id, amount_kobo, currency, payment_method, received_date,
    receipt_reference, recording_admin_email, access_period_days, starts_at, expires_at, notes
  ) values (
    p_institution_id, p_amount_kobo, p_currency, p_payment_method, p_received_date,
    p_receipt_reference, p_recording_admin_email, p_access_period_days, period_start, period_end, p_notes
  ) returning id into new_payment_id;

  insert into public.institution_entitlements (institution_id, starts_at, expires_at)
    values (p_institution_id, period_start, period_end)
    on conflict (institution_id) do update set
      starts_at = excluded.starts_at, expires_at = excluded.expires_at, updated_at = now();

  update public.institutions set access_expires_at = period_end
    where id = p_institution_id;

  return new_payment_id;
end;
$$;

alter table public.payment_attempts enable row level security;
alter table public.institution_entitlements enable row level security;
alter table public.team_payments enable row level security;
alter table public.institutional_reviews enable row level security;
alter table public.student_identity_corrections enable row level security;

revoke all on public.payment_attempts, public.institution_entitlements, public.team_payments, public.institutional_reviews, public.student_identity_corrections from anon, authenticated;
revoke all on function public.settle_opay_payment(text, text) from public, anon, authenticated;
grant execute on function public.settle_opay_payment(text, text) to service_role;
revoke all on function public.settle_team_payment(uuid, bigint, text, text, date, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.settle_team_payment(uuid, bigint, text, text, date, text, text, integer, text) to service_role;

commit;
