-- Run once in a new Supabase project. Application tables are server-only.
-- All privileged operations are checked in Next.js before using the server secret.
create extension if not exists pgcrypto;

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 3 and 160),
  domain text not null unique,
  applicant_email text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  access_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid unique references auth.users(id) on delete set null,
  email text not null,
  role text not null check (role in ('student','institution_admin','supervisor')),
  student_number text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, email)
);

create table public.workplaces (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  address text not null,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  google_place_id text,
  website text,
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.placements (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_membership_id uuid not null references public.memberships(id),
  workplace_id uuid not null references public.workplaces(id),
  supervisor_name text,
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete cascade,
  student_membership_id uuid not null references public.memberships(id),
  entry_date date not null,
  description text not null check (length(trim(description)) between 10 and 5000),
  status text not null default 'submitted' check (status in ('submitted','approved','needs_changes')),
  reviewer_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (placement_id, entry_date)
);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries(id) on delete cascade,
  storage_path text not null unique,
  original_name text not null,
  content_type text not null,
  review_flag text,
  created_at timestamptz not null default now()
);

create table public.payment_attempts (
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

create table public.institution_entitlements (
  institution_id uuid primary key references public.institutions(id) on delete cascade,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

-- Called only after the server independently queries OPay and matches the stored
-- reference, order number, amount and currency. The institution row lock makes
-- concurrent callbacks and early renewals apply exactly once in order.
create function public.settle_opay_payment(payment_reference text, provider_order_no text)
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
revoke all on function public.settle_opay_payment(text, text) from public, anon, authenticated;
grant execute on function public.settle_opay_payment(text, text) to service_role;

create index idx_memberships_institution_role on public.memberships(institution_id,role);
create index idx_workplaces_institution_verified on public.workplaces(institution_id,verified_at);
create index idx_placements_student on public.placements(student_membership_id);
create index idx_entries_student_date on public.entries(student_membership_id,entry_date desc);
create index idx_attachments_entry on public.attachments(entry_id);

alter table public.institutions enable row level security;
alter table public.memberships enable row level security;
alter table public.workplaces enable row level security;
alter table public.placements enable row level security;
alter table public.entries enable row level security;
alter table public.attachments enable row level security;
alter table public.payment_attempts enable row level security;
alter table public.institution_entitlements enable row level security;

-- No anon/authenticated table grants. Next.js API routes are the sole data gateway.
revoke all on all tables in schema public from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logbook-evidence', 'logbook-evidence', false, 5242880,
  array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Keep this bucket private. The server uploads with its secret key only after
-- checking the student's membership and ownership of the entry.
