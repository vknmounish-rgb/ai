# Supabase Edge Function setup for VJ CloudTech

The website remains hosted on GitHub Pages. Its chatbot and contact form call the Supabase Edge Functions in this folder.

## Deployed functions

- `vj-ai`: validates chat messages, enforces a database-backed per-IP request limit, and calls OpenAI from the server.
- `notify-lead`: validates contact enquiries, enforces a database-backed per-IP request limit, and sends email through Resend. It does not log or forward chat messages or visitor browsing details.

Both functions validate the project's public publishable key in the `apikey` header and only allow the VJCT website origins (plus localhost:3000 for development). Supabase JWT verification is disabled at the gateway because the new `sb_publishable_...` keys are opaque, not JWTs; each function performs its own key check.

## Required Supabase Function secrets

In Supabase Dashboard → Project Settings → Edge Functions → Secrets, configure:

- `OPENAI_API_KEY`: server-side OpenAI API key for the chatbot.
- `RESEND_API_KEY`: server-side Resend API key for contact notifications.
- `RESEND_FROM_EMAIL`: a sender address on a domain verified in Resend, e.g. `VJ CloudTech <notifications@vjct.co.uk>`.
- `NOTIFICATION_TO`: optional; defaults to `vjcloudtech@vjct.co.uk`.

Do not put any of these secrets in GitHub or browser JavaScript. Supabase provides `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions automatically. The service-role key is used only server-side for the private rate-limit RPC.

The database migrations create a private RLS-protected rate-limit table and a service-role-only RPC. IP addresses are hashed with a server-side key before storage; old counters are periodically cleaned up. Do not grant access to `anon` or `authenticated`.

## Important

The functions are deployed, but they will return a configuration error until the OpenAI and Resend secrets above are set. The contact form displays “Sent” only after Resend accepts the email request. A successful provider API response confirms acceptance, not final inbox delivery.
