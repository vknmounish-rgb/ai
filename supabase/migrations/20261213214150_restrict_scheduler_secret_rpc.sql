-- Prevent anonymous clients from testing scheduler-secret guesses.
-- The scheduled Edge Function validates with the server-side service role key.
revoke all on function public.validate_vjct_scheduler_secret(text) from public, anon, authenticated;
grant execute on function public.validate_vjct_scheduler_secret(text) to service_role;
