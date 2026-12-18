-- Run once in a new Supabase project. Application tables are server-only.
-- All privileged operations are checked in Next.js before using the server secret.
create extension if not exists pgcrypto;
create extension if not exists btree_gist with schema extensions;

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 3 and 160),
  domain text not null unique,
  applicant_email text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  access_expires_at timestamptz,
  created_by_admin_email text,
  intended_owner_email text,
  intended_owner_name text,
  official_contact_email text,
  owner_claimed boolean not null default false,
  owner_claimed_at timestamptz,
  evidence_record text,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id text, -- Clerk user ID (user_...)
  email text not null,
  role text not null check (role in ('student','institution_admin','supervisor','reviewer')),
  student_number text,
  full_name text,
  department text,
  session text,
  course text,
  claim_status text not null default 'eligible' check (claim_status in ('eligible','claimed','deactivated')),
  invitation_status text not null default 'sent' check (invitation_status in ('not_sent','sent','delivered','failed','claimed','revoked')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, email),
  constraint memberships_account_email_role exclude using gist
    ((lower(btrim(email))) with =, role with <>) where (active),
  constraint memberships_account_user_role exclude using gist
    (user_id with =, role with <>) where (active and user_id is not null)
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
  verified_by text, -- Clerk user ID
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- Live pilot journey: a one-time code a student issues to a named supervisor email.
create table public.supervision_codes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_membership_id uuid not null references public.memberships(id),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  supervisor_email text not null check (supervisor_email = lower(btrim(supervisor_email))),
  supervisor_name text not null,
  workplace_name text not null,
  workplace_address text not null,
  period_start date not null,
  period_end date not null,
  status text not null default 'issued' check (status in ('issued','accepted','revoked')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_by text, -- Clerk user ID
  accepted_at timestamptz,
  check (period_end >= period_start),
  check (expires_at > issued_at)
);
create table public.placements (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_membership_id uuid not null references public.memberships(id),
  workplace_id uuid not null references public.workplaces(id),
  supervisor_name text,
  supervisor_user_id text, -- Clerk user ID of the supervisor who redeemed the code
  supervisor_email text,
  supervision_code_id uuid references public.supervision_codes(id),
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
  reviewed_by text, -- Clerk user ID
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (placement_id, entry_date)
);

-- A supervisor's drawn signature (PNG data URL from the signature pad), kept so
-- signed weeks and the printed logbook never depend on a separate file store.
create table public.signatures (
  id uuid primary key default gen_random_uuid(),
  user_id text not null, -- Clerk user ID of the signer
  image text not null check (image like 'data:image/png;base64,%' and length(image) <= 200022),
  created_at timestamptz not null default now()
);
create index idx_signatures_user on public.signatures(user_id, created_at desc);

-- A supervisor's decision on one Monday-to-Sunday week of a placement.
create table public.weekly_signoffs (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  decision text not null check (decision in ('approved','returned')),
  remark text not null default '' check (length(remark) <= 1000),
  signer_user_id text not null, -- Clerk user ID
  signer_name text not null,
  signed_at timestamptz not null default now(),
  signature_id uuid references public.signatures(id), -- drawn signature; older sign-offs have none
  unique (placement_id, week_start),
  check (decision = 'approved' or length(btrim(remark)) > 0)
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

create table public.team_payments (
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

create table public.institutional_reviews (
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

create table public.student_identity_corrections (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  student_membership_id uuid not null references public.memberships(id) on delete cascade,
  actor_email text not null,
  reason text not null,
  old_values jsonb not null,
  new_values jsonb not null,
  corrected_at timestamptz not null default now()
);

-- Called only after the server independently queries OPay and matches the stored
-- reference, order number, amount and currency. The institution row lock makes
-- concurrent callbacks and early renewals apply exactly once in order.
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
revoke all on function public.settle_opay_payment(text, text) from public, anon, authenticated;
grant execute on function public.settle_opay_payment(text, text) to service_role;

-- Called when platform admin records a direct team payment.
-- Locks the institution row, preserves remaining paid time on early renewal,
-- updates entitlements and inserts payment audit record.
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
revoke all on function public.settle_team_payment(uuid, bigint, text, text, date, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.settle_team_payment(uuid, bigint, text, text, date, text, text, integer, text) to service_role;

create index idx_memberships_institution_role on public.memberships(institution_id,role);
create index idx_memberships_student_number on public.memberships(institution_id, student_number);
create index idx_workplaces_institution_verified on public.workplaces(institution_id,verified_at);
create index idx_placements_student on public.placements(student_membership_id);
create index idx_supervision_codes_student on public.supervision_codes(student_membership_id, issued_at desc);
create unique index placements_one_per_code on public.placements(supervision_code_id) where supervision_code_id is not null;
create index idx_placements_supervisor on public.placements(supervisor_user_id) where supervisor_user_id is not null;
create index idx_entries_student_date on public.entries(student_membership_id,entry_date desc);
create index idx_attachments_entry on public.attachments(entry_id);
create index idx_team_payments_institution on public.team_payments(institution_id);
create index idx_institutional_reviews_student on public.institutional_reviews(student_membership_id);
create index idx_institutional_reviews_institution on public.institutional_reviews(institution_id);
create index idx_identity_corrections_student on public.student_identity_corrections(student_membership_id);

alter table public.institutions enable row level security;
alter table public.memberships enable row level security;
alter table public.workplaces enable row level security;
alter table public.placements enable row level security;
alter table public.supervision_codes enable row level security;
alter table public.signatures enable row level security;
alter table public.weekly_signoffs enable row level security;
alter table public.entries enable row level security;
alter table public.attachments enable row level security;
alter table public.payment_attempts enable row level security;
alter table public.institution_entitlements enable row level security;
alter table public.team_payments enable row level security;
alter table public.institutional_reviews enable row level security;
alter table public.student_identity_corrections enable row level security;

-- Supervisor weekly review by WhatsApp/SMS link (see lib/review-links.ts and lib/whatsapp.ts).
-- Only the SHA-256 digest of the link token is stored; the raw token lives in the sent message.
create table public.supervisor_contacts (
  user_id text primary key, -- Clerk user ID
  phone_e164 text not null check (phone_e164 ~ '^\+234[789][01][0-9]{8}$'),
  channel text not null default 'whatsapp' check (channel in ('whatsapp','sms')),
  phone_verified_at timestamptz,
  opted_out_at timestamptz,
  saved_signature_path text,
  signature_saved_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.review_links (
  id uuid primary key default gen_random_uuid(),
  supervisor_user_id text not null, -- Clerk user ID
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'open' check (status in ('open','closed','superseded','expired')),
  reminders_sent integer not null default 0,
  last_sent_at timestamptz not null default now(),
  escalated_at timestamptz
);
create unique index review_links_one_open_per_supervisor on public.review_links (supervisor_user_id) where status = 'open';

create table public.review_link_items (
  link_id uuid not null references public.review_links(id) on delete cascade,
  placement_id uuid not null references public.placements(id) on delete cascade,
  week_start date not null,
  decision text check (decision in ('approved','returned')),
  decided_at timestamptz,
  primary key (link_id, placement_id, week_start)
);

create table public.review_messages (
  id uuid primary key default gen_random_uuid(),
  link_id uuid references public.review_links(id) on delete set null,
  kind text not null check (kind in ('weekly_digest','reminder','student_nudge','desk_escalation')),
  channel text not null check (channel in ('whatsapp','sms','desk')),
  provider_message_id text,
  status text not null default 'queued' check (status in ('queued','sent','delivered','read','failed')),
  created_at timestamptz not null default now()
);

alter table public.supervisor_contacts enable row level security;
alter table public.review_links enable row level security;
alter table public.review_link_items enable row level security;
alter table public.review_messages enable row level security;

-- Waitlist: short interest form for schools and businesses. The placement desk
-- follows up and collects full onboarding details (CAC number, branch addresses,
-- supervisors). A "both" submission is two rows sharing one submission_id.
create table public.waitlist_applications (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null,
  kind text not null check (kind in ('school','business')),
  status text not null default 'pending' check (status in ('pending','contacted','onboarding','onboarded','declined')),
  organisation_name text not null check (length(trim(organisation_name)) between 2 and 160),
  state text not null,
  city text not null,
  contact_name text not null,
  contact_role text not null,
  contact_email text not null,
  contact_phone text not null,
  official_email_domain boolean not null default false,
  details jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now()
);
create unique index waitlist_one_per_org_contact
  on public.waitlist_applications (kind, lower(organisation_name), contact_email);
create index idx_waitlist_status_created on public.waitlist_applications (status, created_at desc);
alter table public.waitlist_applications enable row level security;

-- Who signed or changed what, and when. Written by the server after each live action
-- (school approvals, roster changes, supervision codes, weekly sign-offs). Never edited.
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  actor_user_id text, -- Clerk user ID
  actor_email text not null,
  institution_id uuid references public.institutions(id) on delete set null,
  action text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb
);
create index idx_audit_events_institution on public.audit_events (institution_id, occurred_at desc);
alter table public.audit_events enable row level security;

-- How often each person or network address has repeated an action in the current
-- window (code tries, form submissions). Buckets are hashed: no emails, account IDs
-- or network addresses are stored. Rows older than two days are deleted by the server.
create table public.rate_limits (
  bucket text not null check (bucket ~ '^[a-z_]+:[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits integer not null default 1 check (hits > 0),
  primary key (bucket, window_start)
);
create index idx_rate_limits_window on public.rate_limits (window_start);
alter table public.rate_limits enable row level security;

-- Employers (build order Stage 5). A business registers with its CAC number and
-- the sites where students work; SIWIT's placement desk checks it by hand before
-- it shows as verified. The owner names the supervisors at each site.
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 160),
  cac_number text not null unique check (cac_number ~ '^(RC|BN|IT|LP|LLP)[0-9]{1,8}$'),
  address text not null check (length(btrim(address)) between 8 and 300),
  phone text not null check (phone ~ '^\+?[0-9 ]{7,20}$'),
  owner_user_id text not null unique, -- Clerk user ID; one business per account for now
  owner_email text not null,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  review_note text not null default '' check (length(review_note) <= 1000),
  reviewed_by text, -- Clerk user ID of the platform admin
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'rejected' or length(btrim(review_note)) > 0)
);

create table public.business_sites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 120),
  address text not null check (length(btrim(address)) between 8 and 300),
  created_at timestamptz not null default now()
);
create unique index idx_business_sites_name on public.business_sites(business_id, lower(name));

-- People the owner says supervise students at a site. A placement whose
-- supervisor email is on a verified business's list shows the business as its employer.
create table public.business_supervisors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  site_id uuid not null references public.business_sites(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  added_at timestamptz not null default now(),
  unique (business_id, email)
);
create index idx_business_supervisors_email on public.business_supervisors(email);
alter table public.businesses enable row level security;
alter table public.business_sites enable row level security;
alter table public.business_supervisors enable row level security;

-- No anon/authenticated table grants. Next.js API routes are the sole data gateway.
revoke all on all tables in schema public from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logbook-evidence', 'logbook-evidence', false, 5242880,
  array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Keep this bucket private. The server uploads with its secret key only after
-- checking the student's membership and ownership of the entry.
