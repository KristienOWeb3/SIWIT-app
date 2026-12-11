-- Apply once to a database created before the live pilot journey existed.
-- New projects get the same tables and columns from schema.sql.
--
-- A student issues a one-time supervision code for a named supervisor email.
-- Only that signed-in person can redeem it, which creates the placement.
-- The supervisor then signs or returns each Monday-to-Sunday week of entries.
begin;

create table if not exists public.supervision_codes (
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
create index if not exists idx_supervision_codes_student
  on public.supervision_codes (student_membership_id, issued_at desc);

alter table public.placements add column if not exists supervisor_user_id text; -- Clerk user ID
alter table public.placements add column if not exists supervisor_email text;
alter table public.placements add column if not exists supervision_code_id uuid references public.supervision_codes(id);
create unique index if not exists placements_one_per_code
  on public.placements (supervision_code_id) where supervision_code_id is not null;
create index if not exists idx_placements_supervisor
  on public.placements (supervisor_user_id) where supervisor_user_id is not null;

create table if not exists public.weekly_signoffs (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  decision text not null check (decision in ('approved','returned')),
  remark text not null default '' check (length(remark) <= 1000),
  signer_user_id text not null, -- Clerk user ID
  signer_name text not null,
  signed_at timestamptz not null default now(),
  unique (placement_id, week_start),
  check (decision = 'approved' or length(btrim(remark)) > 0)
);

alter table public.supervision_codes enable row level security;
alter table public.weekly_signoffs enable row level security;
-- Server-only, like every other application table. Neon has no anon or
-- authenticated roles, so revoke from them only where they exist.
revoke all on public.supervision_codes, public.weekly_signoffs from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.supervision_codes, public.weekly_signoffs from anon, authenticated';
  end if;
end $$;

commit;
