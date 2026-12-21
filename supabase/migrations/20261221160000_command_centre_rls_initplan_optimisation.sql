-- Use init-plan expressions for JWT and UID lookups in Command Centre RLS policies.
ALTER POLICY vjct_director_all ON public.approval_requests
  USING (public.vjct_is_director() AND (((SELECT auth.jwt()) ->> 'aal') = 'aal2'))
  WITH CHECK (public.vjct_is_director() AND (((SELECT auth.jwt()) ->> 'aal') = 'aal2'));

ALTER POLICY email_approval_audit_director_read ON public.email_approval_audit
  USING (public.vjct_is_director() AND (((SELECT auth.jwt()) ->> 'aal') = 'aal2'));

ALTER POLICY vjct_admin_mfa_owner_access ON public.private_links
  USING (
    lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
    AND (((SELECT auth.jwt()) ->> 'aal') = 'aal2')
    AND owner_id = (SELECT auth.uid())
  )
  WITH CHECK (
    lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
    AND (((SELECT auth.jwt()) ->> 'aal') = 'aal2')
    AND owner_id = (SELECT auth.uid())
  );

ALTER POLICY "VJCT admin manages tender checklist" ON public.tender_checklist_items
  USING (lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk')
  WITH CHECK (lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk');

ALTER POLICY "VJCT admin reads tender checklist exports" ON public.tender_checklist_exports
  USING (lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk');

ALTER POLICY vjct_tender_checklist_items_aal2_guard ON public.tender_checklist_items
  USING (
    (((SELECT auth.jwt()) ->> 'aal') = 'aal2')
    AND lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  )
  WITH CHECK (
    (((SELECT auth.jwt()) ->> 'aal') = 'aal2')
    AND lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  );

ALTER POLICY vjct_tender_checklist_exports_aal2_guard ON public.tender_checklist_exports
  USING (
    (((SELECT auth.jwt()) ->> 'aal') = 'aal2')
    AND lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  );

ALTER POLICY "VJCT admin reads tender checklist files" ON storage.objects
  USING (
    bucket_id = 'vjct-tender-checklists'
    AND (((SELECT auth.jwt()) ->> 'aal') = 'aal2')
    AND lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  );

ALTER POLICY vjct_tender_checklist_files_aal2_guard ON storage.objects
  USING (
    bucket_id = 'vjct-tender-checklists'
    AND (((SELECT auth.jwt()) ->> 'aal') = 'aal2')
    AND lower(coalesce(((SELECT auth.jwt()) ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  );
