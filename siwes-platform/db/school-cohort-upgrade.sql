-- Apply once, after pilot-journey-upgrade.sql, to a database created before
-- schools could run their own cohort. New projects get the same table from schema.sql.
-- Safe to run more than once.
--
-- Adds the record of who signed or changed what, and when. The server writes one row
-- after each school approval, roster change, supervision code and weekly sign-off.
begin;

create table if not exists public.audit_events (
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
create index if not exists idx_audit_events_institution
  on public.audit_events (institution_id, occurred_at desc);
alter table public.audit_events enable row level security;
-- Server-only, like every other application table. Neon has no anon or
-- authenticated roles, so revoke from them only where they exist.
revoke all on public.audit_events from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.audit_events from anon, authenticated';
  end if;
end $$;

commit;
