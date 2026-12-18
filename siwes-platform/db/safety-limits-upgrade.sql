-- Apply once, after school-cohort-upgrade.sql, to a database created before the
-- limits on repeated tries existed. New projects get the same table from schema.sql.
-- Safe to run more than once.
--
-- Adds the counts behind the limits on supervision code tries, logbook writes,
-- roster changes, school registrations and waitlist sign-ups. Buckets are hashed,
-- so no email address, account ID or network address is stored.
begin;

create table if not exists public.rate_limits (
  bucket text not null check (bucket ~ '^[a-z_]+:[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits integer not null default 1 check (hits > 0),
  primary key (bucket, window_start)
);
create index if not exists idx_rate_limits_window on public.rate_limits (window_start);
alter table public.rate_limits enable row level security;
-- Server-only, like every other application table. Neon has no anon or
-- authenticated roles, so revoke from them only where they exist.
revoke all on public.rate_limits from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.rate_limits from anon, authenticated';
  end if;
end $$;

commit;
