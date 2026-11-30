# Delete administrator access

Tyler requested removal from access lists and access, beyond a visible revoked entry (Buzz d42e1e9b11da80f3ef3124a1099fe57d73c08239ac46d496543da7eccb6f4aaa).

Implement Delete on each People and access card, with explicit confirmation. Remove the entry from the visible access list, revoke its Neon grant, demote legacy owner access and remove legacy sessions atomically. Preserve historical audit rows and all inspection records. Record deletion in the existing control audit; no schema migration or provider-account deletion. Protect self-deletion and the last active administrator. An owner may explicitly invite a removed email again; no automatic restoration. Reuse existing worktree on gaia/admin-access-delete, based on deployed 91f19c2 independently of blocked PR #7.

- [x] Isolated behavior tests: anonymous/cross-origin, self/last owner, legacy and Neon revocation, hidden deleted entries, explicit reinvite, transaction rollback.
- [x] Backend removal/list helpers and same-origin owner-only DELETE route; update invitation restoration for deliberately removed entries.
- [x] Confirmation UI and five-width verification, complete suites/lint/build, independent review.
- [ ] PR, production deployment and live no-write checks; disclose recipient workflow limitations.

Validation: 150 backend tests, 12 frontend tests, lint/build. Browser fixture tested self-disabled action, cancel, exact-email confirmation, failed deletion and successful retry at all five widths; real deletion/list/session behavior tested with isolated PostgreSQL fixtures and generated Better Auth schema. Browser evidence: workspace OUTBOX/NAUSEATED_FACE_ADMIN_DELETE/RESULTS.json and screenshots. No production deletions used for QA.

Review fixed stale in-flight invitation authorization and transaction-start audit ordering: invitations/deletions now share a transaction lock, recheck current actor identity, and stamp transitions after locking with clock_timestamp().
