# Optional analytics consent

Design approval: Buzz event `ec988ab3dd154a4e7ca2dce91c745f7cad0f8f42db8dfb2627312974899a4b6d`, channel `9fc33b38-bc65-413e-aaec-e220a81ecd9e`, thread `0183121698400cf0d68f3c94f561e6ec81a2bf1de07736a81d6f17640457eb34`.

Public pages show equally accessible **Allow** and **No thanks** buttons. No analytics events are sent before Allow. The footer and privacy page provide Privacy choices. DNT/GPC overrides Allow. Existing opt-outs remain respected. Admin/API/maintenance exclusions remain.

`POST /api/analytics-preference` validates same origin and the exact choice, sets an HMAC-signed `nf-analytics-consent` cookie for 180 days, and either issues a fresh signed `nf-visitor` on Allow or expires it on No thanks. Consent is signed using the existing server-only `BETTER_AUTH_SECRET`; no new environment configuration or database schema is needed. The preference cookie is readable by the client for immediate gating; the server validates its signature, version and expiry independently. It has no random visitor ID. This is consent state, not an authentication credential.

The client additionally remembers refusal in the existing opt-out local storage key. Choosing Allow removes that opt-out only after a successful server response. Errors fail closed locally and show a retry message. Traffic queued before a choice change cannot be replayed after a later opt-in. A local-only operation marker preserves the newest choice across tabs, and Web Locks serialize cookie-writing responses. On browsers without Web Locks, Allow fails closed with a visible message; No thanks still works. The marker is not sent to analytics or the server. Existing analytics identifiers are replaced on Allow or cleared on No thanks so a new opt-in does not reconnect an earlier cookie. The visitor cookie expires 180 days from Allow; traffic responses never create or renew it, preventing delayed responses from undoing withdrawal. If the visitor cookie is independently cleared, Privacy choices then Allow issues a fresh one.

`POST /api/traffic` records only when a valid unexpired Allow cookie accompanies the request. Missing, tampered or denied consent does not call the recorder and expires the old visitor cookie. A missing or invalid visitor identifier also prevents recording. Existing privacy-signal/admin/bot exclusions still apply. Existing visitor/session/event rows are not deleted or migrated.

No thanks does not prevent requested search, selected-city preferences or account security. It does not enable alternate fingerprinting, cookieless click histories or aggregate refusal analytics. Consent-exempt measurement needs a separately established exemption; first-party or cookie-free alone is insufficient. See [CNIL guidance](https://www.cnil.fr/fr/node/677).

Analytics reports now describe the consenting population and warn that earlier records used opt-out collection. Growth comparisons and return cohorts can shift when consent starts; no total traffic estimate is fabricated. Previously recorded data retention and hosting log configuration remain open review items.

Rollback: reverting this code would restore default-on collection. Prefer fixing forward or disabling the collector rather than reverting the consent gate while leaving the new policy text in place.
