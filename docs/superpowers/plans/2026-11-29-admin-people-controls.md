# People access controls

Tyler requested person tiles with action buttons and no typed email confirmation (Buzz ad4bafa645a9e0c88a1dac764e60d9a9a7836481860cd66b69869d9f93ddf1bb).

Use the existing card grid and server authorization. Add Revoke (keeps a visible revoked entry), Delete (removes the list entry), and setup/reinvite actions targeting the selected card. Confirm destructive actions with named buttons; preserve existing DELETE contract by supplying selected email after the explicit click. Self actions disabled. Reinvite requires an explicit confirmation and uses existing invitation endpoint and rate limit. No provider-account or inspection deletion.

- [ ] Add isolated tests for revocation, visible denied access, explicit reinvitation, self protection and same-origin requests.
- [ ] Share transactional removal with revoke mode and expose PATCH; retain DELETE compatibility.
- [ ] Upgrade cards with status, initials, per-person actions, feedback and button confirmation.
- [ ] Run full backend/frontend suites, lint/build, five-width browser fixture, clean-frame review; publish PR and deploy with no-write live checks.

Validation complete: 152 backend tests, 12 frontend tests, lint and production build; independent review findings fixed and rereviewed. Five-width interactive fixtures cover all four actions, self protection, cancel, error/retry and no email typing. Fixture removed before release build; production people untouched in QA. Screenshots and results: workspace OUTBOX/NAUSEATED_FACE_ADMIN_PEOPLE. Optimistic display state is tied to the current server snapshot so refreshed grants remain authoritative. Explicit reinvite can restore an existing verified session immediately; confirmation states this accurately.
