-- VJ CloudTech private link storage (Supabase PostgreSQL)
-- IMPORTANT: Replace ADMIN_USER_UUID with the UUID of the verified
-- vijaynellore@vjct.co.uk account created in Supabase Auth before running.
-- Do not use an email address or password as an authorization secret.

create table if not exists public.private_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 120),
  url text not null check (url ~ '^https://'),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.private_links enable row level security;

-- Deny all access unless the request is authenticated as the one admin
-- account AND the session has completed the second authentication factor.
create policy "Only admin with MFA can read private links"
on public.private_links for select to authenticated
using (
  auth.uid() = 'ADMIN_USER_UUID'::uuid
  and (auth.jwt()->>'aal') = 'aal2'
);

create policy "Only admin with MFA can add private links"
on public.private_links for insert to authenticated
with check (
  auth.uid() = 'ADMIN_USER_UUID'::uuid
  and owner_id = auth.uid()
  and (auth.jwt()->>'aal') = 'aal2'
);

create policy "Only admin with MFA can update private links"
on public.private_links for update to authenticated
using (
  auth.uid() = 'ADMIN_USER_UUID'::uuid
  and owner_id = auth.uid()
  and (auth.jwt()->>'aal') = 'aal2'
)
with check (
  auth.uid() = 'ADMIN_USER_UUID'::uuid
  and owner_id = auth.uid()
  and (auth.jwt()->>'aal') = 'aal2'
);

create policy "Only admin with MFA can delete private links"
on public.private_links for delete to authenticated
using (
  auth.uid() = 'ADMIN_USER_UUID'::uuid
  and owner_id = auth.uid()
  and (auth.jwt()->>'aal') = 'aal2'
);

-- Ensure the anonymous role has no direct table privileges.
revoke all on public.private_links from anon;
grant select, insert, update, delete on public.private_links to authenticated;
