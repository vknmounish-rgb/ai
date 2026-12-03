-- VJ CloudTech private link storage. Re-runnable schema + hardened policies.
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

drop policy if exists "Only admin with MFA can read private links" on public.private_links;
drop policy if exists "Only admin with MFA can add private links" on public.private_links;
drop policy if exists "Only admin with MFA can update private links" on public.private_links;
drop policy if exists "Only admin with MFA can delete private links" on public.private_links;
drop policy if exists "Admin MFA permissions" on public.private_links;
drop policy if exists "MFA admin gate for all operations" on public.private_links;

-- A permissive policy defines the allowed administrator and row owner.
create policy "Admin MFA permissions"
on public.private_links
as permissive
for all
to authenticated
using (
  lower(coalesce(((select auth.jwt())->>'email'), '')) = 'vijaynellore@vjct.co.uk'
  and ((select auth.jwt())->>'aal') = 'aal2'
  and owner_id = (select auth.uid())
)
with check (
  lower(coalesce(((select auth.jwt())->>'email'), '')) = 'vijaynellore@vjct.co.uk'
  and ((select auth.jwt())->>'aal') = 'aal2'
  and owner_id = (select auth.uid())
);

-- Restrictive policy provides a second, non-bypassable gate.
create policy "MFA admin gate for all operations"
on public.private_links
as restrictive
for all
to authenticated
using (
  lower(coalesce(((select auth.jwt())->>'email'), '')) = 'vijaynellore@vjct.co.uk'
  and ((select auth.jwt())->>'aal') = 'aal2'
)
with check (
  lower(coalesce(((select auth.jwt())->>'email'), '')) = 'vijaynellore@vjct.co.uk'
  and ((select auth.jwt())->>'aal') = 'aal2'
);

revoke all on public.private_links from anon;
grant select, insert, update, delete on public.private_links to authenticated;

create index if not exists private_links_owner_id_idx on public.private_links(owner_id);

-- Keep this event-trigger helper out of the public Data API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
