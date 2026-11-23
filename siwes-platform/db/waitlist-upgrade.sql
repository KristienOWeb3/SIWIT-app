-- Apply once to a database created before the waitlist existed.
-- New projects get this table from schema.sql.
begin;

create table if not exists public.waitlist_applications (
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
create unique index if not exists waitlist_one_per_org_contact
  on public.waitlist_applications (kind, lower(organisation_name), contact_email);
create index if not exists idx_waitlist_status_created
  on public.waitlist_applications (status, created_at desc);

alter table public.waitlist_applications enable row level security;
-- Server-only, like every other application table.
revoke all on public.waitlist_applications from anon, authenticated;

commit;
