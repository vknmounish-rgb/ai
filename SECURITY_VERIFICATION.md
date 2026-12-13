# VJ CloudTech — security verification notes

Date: 3 December 2026
Repository: `vknmounish-rgb/ai`, branch `main`
Supabase project: `xjgdybwdjpnfqehsrofq`

## Confirmed configuration and database checks

| Check | Result | Evidence |
|---|---|---|
| Supabase project health | PASS | Project status `ACTIVE_HEALTHY` |
| Private-link table | PASS | `public.private_links` exists |
| Row Level Security | PASS | RLS enabled on `private_links` |
| Anonymous SELECT / INSERT | PASS | Both privilege checks returned false |
| Admin identity gate | CONFIGURED | Policy checks JWT email equals `vijaynellore@vjct.co.uk` |
| MFA gate | CONFIGURED | Both permissive and restrictive policies require JWT `aal2` |
| Record ownership | CONFIGURED | Permissive policy requires `owner_id = auth.uid()` |
| RLS helper execution | FIXED | `anon` and `authenticated` cannot execute `public.rls_auto_enable()` |
| Supabase project advisor checks | PASS WITH NOTE | No security findings after hardening; one informational unused-index note remained |
| Legacy browser password store | REMOVED | Old `auth.js` and duplicate `docs/auth.js` removed |
| Legacy visitor webhook | DISABLED | Frontend tracking removed and `api/notify.js` retired |
| Contact form | CONFIGURED | Native form submission targets the requested Formspree endpoint |
| Browser CSP | ADDED | CSP meta policy added to root HTML pages; not a replacement for HTTP response headers |
| Profile avatar bucket | PASS | Private Supabase Storage bucket, 2 MB limit, JPG/PNG/WebP only |
| Avatar access control | PASS | Storage RLS enabled with four authenticated per-user UID-folder policies |
| Public avatar access | DENIED BY DESIGN | Bucket is private; signed URLs are issued for the signed-in user's own image |
| Top-right account menu | ADDED | Secure login, account creation, profile upload, sign-out and AAL2-only admin link manager |
| Public contact email | UPDATED | `vjcloudtech@vjct.co.uk` on the public contact points |

## Automated production/code scans

| Scan | Result |
|---|---|
| CodeQL JavaScript/TypeScript workflow | SUCCESS — analysis ran and SARIF upload completed |
| OWASP ZAP passive baseline | SUCCESS — 55 passed checks, 0 failed rules, 13 warning categories |

The ZAP warnings included missing HTTP response headers (anti-clickjacking, X-Content-Type-Options, CSP response header, Permissions-Policy and COEP), cache-control observations, cross-domain configuration, SRI observations, a form anti-CSRF heuristic, and informational timestamp disclosure. Some response-header controls cannot be configured by files in GitHub Pages; a hosting layer that supports custom headers or a reverse proxy is required to set them reliably. The contact form posts directly to Formspree and does not use a VJCT cookie-based authenticated session, so the anti-CSRF heuristic requires context-specific review.

## Not yet verified

- The Supabase Auth user `vijaynellore@vjct.co.uk` did not exist during the last database check. Create it through the website signup flow, confirm the email, then enrol the authenticator.
- Supabase Auth allowed redirect URLs and dashboard-level password/rate-limit settings must be confirmed.
- A second ordinary account is needed for a real sign-in test that demonstrates the exclusive page is denied through the browser.
- The latest page deployment must finish before checking the deployed versions of every new page.
- No authenticated end-to-end login test or independent third-party penetration test has been completed.

This report records configuration checks and automated passive/static analysis. It is not a certificate of penetration testing and does not guarantee that the site cannot be compromised. GitHub Pages serves frontend source publicly; security must come from Supabase Auth and database-side RLS, not hiding HTML or JavaScript.
