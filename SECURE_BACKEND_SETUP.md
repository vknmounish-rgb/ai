# VJ CloudTech secure login and private link storage

The public site is hosted on GitHub Pages. GitHub Pages is static hosting; it cannot safely store passwords, verify MFA, or enforce private data access. This project therefore uses Supabase Auth + PostgreSQL Row Level Security as the trusted backend.

## Current state

- The old browser-only password system has been disabled in `main.js`.
- The obsolete localStorage authentication implementation has been removed.
- Contact form uses the Formspree endpoint configured in `contact.html`.
- No Supabase project has been provisioned or connected yet. Login, MFA and private storage are NOT active until the setup below is completed.

## Provision the backend

1. Create a Supabase project on the Free plan at https://supabase.com/.
2. In Authentication > Providers, enable Email. Require email confirmation.
3. Enable multi-factor authentication and TOTP (authenticator app). Email OTP may be enabled as an additional factor if available for the project.
4. Create the administrator account yourself using the address `vijaynellore@vjct.co.uk`. Set a NEW password; do not reuse a password that has been shared in a chat or committed to source.
5. Turn on leaked-password protection if available and configure sensible rate limits / CAPTCHA for sign-in and recovery.
6. Open SQL Editor and run `supabase/private-links.sql` from this repository. The policies bind access to the verified administrator email and require `aal2` (password + verified TOTP).
7. In Project Settings > API, copy the Project URL and publishable/anon key. These are intended for browser use; NEVER put the service-role key or database password in this repository.
8. Replace the two placeholder values in `supabase-config.js` with the Project URL and publishable/anon key, then commit the file. The publishable key is designed to be public; RLS is the security boundary.
9. Configure the site's exact production URL and GitHub Pages URL in Authentication > URL Configuration, including allowed redirect URLs for sign-in, email confirmation and recovery.
10. Visit `signup.html` to create standard accounts (if public signups are enabled), or invite users from Supabase Authentication. Verify the administrator email before enabling the admin page.

## Required security behaviour for the frontend integration

- Use Supabase Auth only; never read or write passwords in localStorage, sessionStorage, cookies created by application JavaScript, or a custom client-side hash.
- Use the official Supabase browser client with the Project URL and publishable/anon key. The publishable key is not a password; database RLS is the security boundary.
- Require an enrolled and verified second factor. After password sign-in, if the session assurance level is not `aal2`, start the TOTP challenge and do not unlock protected routes until the challenge succeeds.
- Protect the exclusive page using both a frontend check and the database RLS policy. The frontend check is for user experience only; RLS is authoritative.
- Private link records are held in the `private_links` table. Only the configured administrator UUID with an `aal2` session can read, create, edit or delete them. Other accounts must receive no rows and no write access.
- Do not store passwords in the links table. Validate all URLs and render labels/notes as text, never as HTML.
- Use HTTPS only. Do not expose service-role keys, database passwords, SMTP credentials, or MFA recovery codes in GitHub Pages source.

## Security verification checklist

Before enabling production sign-in, test:
- Unauthenticated request to private_links is denied.
- A normal authenticated user (including any other email) cannot select, insert, update or delete rows.
- The administrator at AAL1 (password only) cannot access rows.
- The administrator at AAL2 (password + enrolled and verified TOTP) can perform intended operations.
- Expired/revoked sessions cannot access the table.
- SQL injection strings in labels/notes are treated as plain text.
- Invalid/non-HTTPS URLs are rejected.
- Sign-in, signup and recovery are rate limited; MFA recovery is secured.
- No secrets appear in repository history, browser bundles, source maps, logs or network responses.

## Important limitation

This repository change alone is not a penetration test or proof that the deployed site is secure. A real test requires the Supabase project to be configured and the live deployment to be available. Do not describe the site as penetration-tested until the checklist and an independent security assessment have been completed.
