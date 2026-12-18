-- Apply once, after signatures-upgrade.sql, to a database created before
-- employer sign-up existed. New projects get the same objects from schema.sql.
-- Safe to run more than once.
begin;

-- Employers (build order Stage 5). A business registers with its CAC number and
-- the sites where students work; SIWIT's placement desk checks it by hand before
-- it shows as verified. The owner names the supervisors at each site.
create table if not exists public.businesses (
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

create table if not exists public.business_sites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 120),
  address text not null check (length(btrim(address)) between 8 and 300),
  created_at timestamptz not null default now()
);
create unique index if not exists idx_business_sites_name on public.business_sites(business_id, lower(name));

-- People the owner says supervise students at a site. A placement whose
-- supervisor email is on a verified business's list shows the business as its employer.
create table if not exists public.business_supervisors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  site_id uuid not null references public.business_sites(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  added_at timestamptz not null default now(),
  unique (business_id, email)
);
create index if not exists idx_business_supervisors_email on public.business_supervisors(email);
alter table public.businesses enable row level security;
alter table public.business_sites enable row level security;
alter table public.business_supervisors enable row level security;

-- Server-only, like every other application table. Neon has no anon or
-- authenticated roles, so revoke from them only where they exist.
revoke all on public.businesses, public.business_sites, public.business_supervisors from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.businesses, public.business_sites, public.business_supervisors from anon, authenticated';
  end if;
end $$;

commit;
