# Admin reset link implementation plan

**Goal:** Tyler's approved flow: emailed reset link, set password, sign in; no separate emailed code. Active invitation and pinned identity remain required.

**Architecture:** Resolve an unexpired provider reset token to its provider identity on the server, require eligible administrator access, forward the reset to Neon, then mark only that unchanged identity's email verified after confirmed provider success. Reject absent, expired, reused, ineligible and failed resets. Retain the provider's password rules, rate limits and token consumption.

**Constraints:** No bulk verification or access grants. Preserve inspection records and legacy accounts. Five-width UI verification at 1440, 1200, 768, 390, 360px. Existing linked worktree, branch gaia/admin-reset-link. Provider configuration may still send signup verification messages; disabling those requires verified configuration access.

- [x] Add behavior tests using isolated provider-schema fixtures for successful reset, invalid/replayed/expired token, provider failure, revoked/ineligible identity and changed email.
- [x] Implement backend/admin-reset.mjs and wire the POST proxy to it.
- [x] Replace code-entry page with recovery redirect; remove code prompts and OTP proxy endpoints; update invitation instructions.
- [x] Run complete backend/frontend suites, lint/build, and five-width recovery/login browser checks.
- [ ] Review the complete diff, publish PR and release when provider compatibility is proven; disclose any remaining provider configuration blocker.

Local evidence: 148 backend tests, 12 frontend tests, lint/build, five-width browser tests with intercepted provider responses (`OUTBOX/NAUSEATED_FACE_ADMIN_RESET_LINK/RESULTS.json` in the workspace). Independent review found provider schema/token-storage and write-permission compatibility must be proven before release. Automatic approval rejected the production diagnostic deployment because it would use production credentials and output auth metadata to deployment logs. No production deployment, provider configuration or account records changed. Keep the PR draft until provider compatibility, a real reset/sign-in, and unused signup-email configuration are resolved.
