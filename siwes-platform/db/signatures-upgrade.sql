-- Apply once, after safety-limits-upgrade.sql, to a database created before
-- drawn signatures existed. New projects get the same objects from schema.sql.
-- Safe to run more than once.
--
-- Adds the table that keeps each supervisor's drawn signature and links every
-- new weekly sign-off to the signature used. Weeks signed earlier keep no image.
begin;

create table if not exists public.signatures (
  id uuid primary key default gen_random_uuid(),
  user_id text not null, -- Clerk user ID of the signer
  image text not null check (image like 'data:image/png;base64,%' and length(image) <= 200022),
  created_at timestamptz not null default now()
);
create index if not exists idx_signatures_user on public.signatures(user_id, created_at desc);
alter table public.signatures enable row level security;

alter table public.weekly_signoffs
  add column if not exists signature_id uuid references public.signatures(id);

-- Server-only, like every other application table. Neon has no anon or
-- authenticated roles, so revoke from them only where they exist.
revoke all on public.signatures from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.signatures from anon, authenticated';
  end if;
end $$;

commit;
