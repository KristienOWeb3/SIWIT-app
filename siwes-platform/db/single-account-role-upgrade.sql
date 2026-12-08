-- Run in the Supabase SQL editor for an existing SIWIT database.
-- Active memberships must agree on their role by normalized email and by auth user ID.
-- If either constraint reports conflicting rows, review which role the account should
-- retain, deactivate the other memberships, then rerun this transaction.
begin;

create extension if not exists btree_gist with schema extensions;

alter table public.memberships
  add constraint memberships_account_email_role exclude using gist
    ((lower(btrim(email))) with =, role with <>) where (active),
  add constraint memberships_account_user_role exclude using gist
    (user_id with =, role with <>) where (active and user_id is not null);

commit;
