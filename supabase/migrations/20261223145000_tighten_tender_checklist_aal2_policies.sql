-- Ensure tender checklist records and export metadata are only available
-- after the authorised Director has completed AAL2 (OneAuth) verification.
-- The older email-only permissive policies OR-combined with the AAL2 policies,
-- unintentionally allowing AAL1 sessions to pass the RLS check.

drop policy if exists "VJCT admin reads tender checklist exports"
  on public.tender_checklist_exports;

drop policy if exists "VJCT admin manages tender checklist"
  on public.tender_checklist_items;
