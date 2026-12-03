# VJ CloudTech secure login and private link storage

The public website stays on GitHub Pages. Supabase project `xjgdybwdjpnfqehsrofq` is connected as the trusted auth/database backend in EU West.

## Implemented and verified

- Supabase project is `ACTIVE_HEALTHY`.
- Public frontend configuration contains the project URL and a Supabase publishable key only. No service-role key or database password is stored in GitHub.
- Supabase Auth is used for password verification and session management; the site never creates or stores password hashes itself.
- Login page guides users through TOTP enrollment on first sign-in, then challenges a verified TOTP factor on later sign-ins.
- Supabase-managed sessions persist across devices independently; users sign in on each device.
- The `private_links` table exists with RLS enabled.
- The table has no `anon` SELECT or INSERT grants.
- RLS policies require the exact administrator email, owner UID, and JWT assurance level `aal2`. A separate restrictive policy prevents later permissive policies widening access.
- Public execution rights were revoked for `public.rls_auto_enable()`, a SECURITY DEFINER event-trigger function that the advisor had flagged as callable from the Data API.
- The old browser-only `auth.js` implementation was deleted.
- The top-right account menu provides sign-in with MFA, account creation, profile-picture upload, and an admin-only private link manager.
- Profile pictures use the private `profile-avatars` Supabase Storage bucket, are limited to 2 MB JPG/PNG/WebP, and are restricted by Storage RLS to the signed-in user's own UID folder.
- Public company contact email is `vjcloudtech@vjct.co.uk`.

## Remaining owner setup

1. In Supabase Authentication settings, enable Email sign-in and require email confirmation. Set minimum password length to 12 or higher, configure reasonable sign-in/sign-up/recovery rate limits, and set the allowed redirect URL `https://vjct.co.uk/login.html` (plus the GitHub Pages origin if also used).
2. Visit `https://vjct.co.uk/signup.html` and create the administrator account `vijaynellore@vjct.co.uk`. Check its email and confirm it.
3. Sign in at `https://vjct.co.uk/login.html`. On first sign-in the page prompts you to scan the authenticator QR and enter the current code. Store a backup authenticator separately.
4. Test subsequent sign-in on another device. The user must complete a new TOTP challenge on that device.
5. Create a normal test account, enroll its TOTP, and confirm it cannot enter `link-storage.html` or access `private_links`.

Supabase MFA TOTP is available through its Auth APIs. The public login flow performs enrollment and challenge; the database is the authoritative access-control boundary. If project-level MFA enforcement or other Auth controls are changed in the Dashboard later, re-run the checks below.

## Database migration

`supabase/private-links.sql` is the re-runnable source of truth for the private link table and policies. It binds authorization to the verified email claim and AAL2. It intentionally does not rely on user-editable profile metadata.

`supabase/profile-avatars.sql` creates the private avatar bucket and per-user Storage policies. Profile picture paths are saved in Supabase Auth user metadata; the actual image files remain private and are displayed with short-lived signed URLs.

## Security verification checklist

- [x] Private-links table exists and RLS is enabled.
- [x] Anonymous database role has no SELECT or INSERT privilege on private_links.
- [x] Policies require administrator email, owner UID, and AAL2.
- [x] A restrictive policy duplicates the critical authorization gate to prevent permissive policy broadening.
- [x] The flagged SECURITY DEFINER helper is no longer executable by anon/authenticated.
- [x] No service-role key or database password has been written to repository source.
- [x] Private profile-avatar bucket created and Storage RLS policies applied.
- [x] Public pages include the top-right account menu and profile picture upload.
- [ ] Administrator account created and email verified.
- [ ] Admin authenticator enrolled and tested with a successful AAL2 sign-in.
- [ ] A second, non-admin account tested and denied from the exclusive page and table.
- [ ] Live website paths and browser flows verified from the deployed host.

The checks above are not a full independent penetration test. A live security assessment still requires the admin and normal-user accounts, browser testing, and HTTP testing against the deployed site.
