-- Apply once to a database created with the earlier SIWAPP schema.
-- This preserves historic payment records and existing access expiry.
begin;

alter table public.institutions add column if not exists access_expires_at timestamptz;
update public.institutions set access_expires_at = subscription_expires_at
  where access_expires_at is null and subscription_expires_at is not null;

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

alter table public.payment_attempts enable row level security;
alter table public.institution_entitlements enable row level security;
revoke all on public.payment_attempts, public.institution_entitlements from anon, authenticated;
revoke all on function public.settle_opay_payment(text, text) from public, anon, authenticated;
grant execute on function public.settle_opay_payment(text, text) to service_role;

commit;
