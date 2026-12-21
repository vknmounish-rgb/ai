-- Keep the approval workflow's persisted states aligned with the email-approval Edge Function.
ALTER TABLE public.approval_requests
  DROP CONSTRAINT IF EXISTS approval_requests_status_check;

ALTER TABLE public.approval_requests
  ADD CONSTRAINT approval_requests_status_check
  CHECK (status = ANY (ARRAY[
    'pending',
    'approved',
    'rejected',
    'expired',
    'cancelled',
    'executed',
    'sending',
    'sent',
    'send_failed',
    'superseded'
  ]::text[]));

-- Tender checklist rows and private Excel exports must require the same
-- Director AAL2 assurance level as the rest of the Command Centre.
CREATE POLICY vjct_tender_checklist_items_aal2_guard
  ON public.tender_checklist_items
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    (SELECT auth.jwt() ->> 'aal') = 'aal2'
    AND lower(coalesce((SELECT auth.jwt() ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  )
  WITH CHECK (
    (SELECT auth.jwt() ->> 'aal') = 'aal2'
    AND lower(coalesce((SELECT auth.jwt() ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  );

CREATE POLICY vjct_tender_checklist_exports_aal2_guard
  ON public.tender_checklist_exports
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.jwt() ->> 'aal') = 'aal2'
    AND lower(coalesce((SELECT auth.jwt() ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  );

CREATE POLICY vjct_tender_checklist_files_aal2_guard
  ON storage.objects
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'vjct-tender-checklists'
    AND (SELECT auth.jwt() ->> 'aal') = 'aal2'
    AND lower(coalesce((SELECT auth.jwt() ->> 'email'), '')) = 'vjcloudtech@vjct.co.uk'
  );
