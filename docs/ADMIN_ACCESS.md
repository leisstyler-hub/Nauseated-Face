# Administrator invitations and recovery

Administrator approval lives in the application's private `admin_access_grants` table. Neon manages identities, password hashing, email verification and reset tokens. Neon account creation alone grants no private access. Only existing owners or unexpired owner-issued invitations may bind a verified Neon identity. Once bound, the identity ID must continue to match, and revocation takes effect on the next access check.

## Configuration

- Set `NEON_AUTH_BASE_URL` to the selected production branch's managed Auth URL. This application is Next.js; a Vite environment prefix is not used.
- Existing `BETTER_AUTH_SECRET` signs the Neon SDK's local cookies as well as the legacy session implementation. Keep it server-only.
- In Neon, allow `https://www.nauseated-face.app` as a trusted redirect domain, enable email sign-in/signup and verification, and enable session revocation on password reset. Public provider signup stays separate from application authorization.
- Run the authorized, additive `backend/admin-prepare.mjs` setup to create access/recovery tables before enabling the feature.

## Flow and migration

An owner enters the recipient's name and email in Admin Access. The application approves that address for seven days, creates a Neon identity with an unretained random password if needed, and requests Neon's native password setup/reset email. The recipient may also receive Neon's verification email. Password setup requires 16–128 characters and confirmation, then returns to login. The recipient completes email verification before private access is allowed. The UI labels all invited access as full owner access.

Existing owners retain their current login until their first verified Neon sign-in. That sign-in pins their new identity; subsequent legacy sign-ins and legacy sessions no longer authorize that account. During this one-time transition, resetting the Neon password does not itself change the separate legacy password. Complete verified Neon sign-in to finish migrating an existing owner; do not describe a pending migration as fully cut over.

Recovery accepts only existing local owner records or active application invitations. Unknown addresses receive the same generic success message but are not created or emailed. Public recovery is throttled per email and source address. Reset links and verification are managed by Neon; email-provider acceptance does not prove inbox delivery.

Invitations are audited in `admin_control_runs`. Failed delivery requests roll back approval; if a provider accepted mail before a later database failure, a message might still arrive, but it does not bypass the approval check. Original inspection data and previous local account records are retained.

## Verification boundaries

Use isolated fixtures for privilege checks, invitation expiration, provider-ID binding, revocation, provider failures and recovery throttling. Browser tests may intercept email responses to avoid sending test mail; label those separately from real delivery and signed-in production evidence. Never create synthetic production owners to pass a smoke test.

## Verification codes (2026-11-27)

Historical behavior below is superseded by the pending reset-link change on `gaia/admin-reset-link` (2026-11-29). Do not describe that candidate as live until managed-provider compatibility is verified and it is deployed.

Admin login and password setup link to `/admin/verify-email`. Invited users enter their email and six-digit Neon verification code there, or request a fresh email-verification code. Link-based emails remain supported. Verification does not grant administrator access: the existing active invitation, verified session and pinned provider identity checks still apply.

Provider contract: https://github.com/neondatabase/website/blob/main/content/docs/auth/guides/plugins/email-otp.md and installed `@neon/auth/dist/adapter-core.d.ts`. Only email-verification OTP send/verify routes are proxied; OTP sign-in and other code types remain unavailable. Browser QA uses intercepted provider responses; real inbox delivery and recipient acceptance require a real-user check.

## Pending reset-link flow (2026-11-29)

The candidate resolves an unexpired `reset-password:<token>` record to its provider user and requires an eligible administrator invitation or legacy owner. It forwards the password reset to Neon and marks only that same, unchanged provider email verified after Neon confirms success. It never accepts an email address as proof, grants access on link opening, or bulk-verifies users. All session authorization and invitation/pinned-ID checks remain in force. Missing, expired, reused, revoked and differently pinned identities fail closed. If verification storage fails after Neon resets the password, request a new link; no verification is assumed.

The code-entry page redirects to password recovery, and the admin proxy no longer exposes OTP routes. The provider may still send unused signup-verification emails until its configuration is updated separately. Before release, verify the managed `neon_auth.verification` schema/token representation, database privileges, and a real provider reset followed by password sign-in. Local fixture tests alone do not establish those provider properties.

Source: https://neon.com/docs/auth/authentication-flow and installed `better-auth/dist/api/routes/password.mjs`. Provider schema access diagnostic was rejected by automatic approval review; no production diagnostic deployment or account changes occurred.
