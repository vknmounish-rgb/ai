-- VJ Cloud Tech private link storage
-- This policy is intentionally restricted to the exact admin email and MFA assurance level.
-- Confirm the admin email is verified and enable TOTP MFA in Supabase Auth first.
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
create policy "Only admin with MFA can read private links" on public.private_links for select to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) = 'vijaynellore@vjct.co.uk' and auth.jwt()->>'aal' = 'aal2');
create policy "Only admin with MFA can add private links" on public.private_links for insert to authenticated
with check (lower(coalesce(auth.jwt()->>'email','')) = 'vijaynellore@vjct.co.uk' and owner_id = auth.uid() and auth.jwt()->>'aal' = 'aal2');
create policy "Only admin with MFA can update private links" on public.private_links for update to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) = 'vijaynellore@vjct.co.uk' and owner_id = auth.uid() and auth.jwt()->>'aal' = 'aal2')
with check (lower(coalesce(auth.jwt()->>'email','')) = 'vijaynellore@vjct.co.uk' and owner_id = auth.uid() and auth.jwt()->>'aal' = 'aal2');
create policy "Only admin with MFA can delete private links" on public.private_links for delete to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) = 'vijaynellore@vjct.co.uk' and owner_id = auth.uid() and auth.jwt()->>'aal' = 'aal2');
revoke all on public.private_links from anon;
grant select, insert, update, delete on public.private_links to authenticated;
