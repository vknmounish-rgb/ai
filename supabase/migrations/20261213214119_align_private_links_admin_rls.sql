-- Align private link storage with the VJCT director identity.
-- Access requires the authorised director email, AAL2 and ownership of each row.
drop policy if exists "Admin MFA permissions" on public.private_links;
drop policy if exists "MFA admin gate for all operations" on public.private_links;

create policy "vjct_admin_mfa_owner_access"
on public.private_links
for all
to authenticated
using (
  lower(coalesce(auth.jwt() ->> 'email', '')) = 'vjcloudtech@vjct.co.uk'
  and (auth.jwt() ->> 'aal') = 'aal2'
  and owner_id = auth.uid()
)
with check (
  lower(coalesce(auth.jwt() ->> 'email', '')) = 'vjcloudtech@vjct.co.uk'
  and (auth.jwt() ->> 'aal') = 'aal2'
  and owner_id = auth.uid()
);
