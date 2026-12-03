# Micah design migration

Selected reference: https://nauseated-face-v2.micahnmowrey.workers.dev/ . Tyler requested reviewing its links and implementing its design on December 3, 2026 (Buzz events fe808309ab2b2ee3a62d99a76b6f946713c43bccce11985da004c0941e3347ff and 5226179fde2fd3e2962c4c8e9f8df4d8a5ed7af40bda65c8099d13edf991a52a).

## Changes

- Barlow Condensed headings, olive-black surfaces, lime accents, round mascot, pill navigation/search, responsive city links, compact dated record panels, patch collection, correction ribbon and four-column footer.
- Public entrances at `/king-county`, `/nyc`, `/most-nauseating`, `/closures`, `/badges`, plus `/right-to-respond` forwarding to the existing contact flow.
- Shared styling carries through canonical city pages, search results, category reports, restaurant profiles, full inspection pages and information pages. Existing profile chart, expandable exact findings, issued badge counters and evidence dialogs remain intact.
- County report links carry an explicit `area` through category navigation and pagination without changing the saved-city preference. Invalid areas do not broaden the scope.
- Registry-backed coverage, official records, source links, award ledger, privacy choices and optional analytics consent remain authoritative. No persistence schema or write operation was introduced.

## Reference comparison and limits

All 45 distinct homepage links were clicked in a browser. Seven page types were checked at 1440, 1200, 768, 390 and 360px (35 reference layout checks). A bounded crawl also fetched 251 linked documents; this was not an exhaustive audit of thousands of restaurant/pagination URLs. Primary page types loaded. Deeper reference city URLs including `/king-county/sumner`, `/king-county/lynnwood` and `/king-county/belleue` returned 500 responses in that crawl; these invalid routes are not copied.

The reference changes data policy as well as design. It introduces a 0–3 face rating, weekly top-ten award, one-visit and threshold badge rules, a post-closure comeback definition, NYC rankings and a 30-minute refresh statement. This migration preserves the existing approved scoring, award ledger and refresh schedule. Consequently the public panels retain their actual monthly/critical-finding eligibility windows. NYC remains unprepared under this application's existing source configuration. Enabling it and changing award/rating rules are outstanding product/data work if exact semantic parity is wanted.

Existing canonical restaurant/city URLs remain in use. Reference totals, record examples, sample counters and unsupported borough pages are not imported. Public coverage totals use saved counts. Missing or failed reports are presented as unavailable, not zero.

## Verification

- Full backend suite: 202 passed, 0 failed; includes five new source guard, explicit scope, failure-state and pagination-route tests with isolated reads.
- Full frontend suite: 12 passed, 0 failed.
- Lint and production build checked.
- Local browser: ten page types at all five widths, plus badge evidence/issue date, Escape and focus return, expandable findings, chart selection, search submission, mobile navigation and privacy choices. 55 checks; no page errors or horizontal overflow. Populated records and profile tests used a temporary synthetic fixture, removed before the release commit.
- Independent code review completed; fixed the skip-link order and explicit report scope findings.

Workspace artifacts: `OUTBOX/NAUSEATED_FACE_MICAH_MIGRATION_2026_12_03/` (reference/local screenshots and browser JSON). No production deployment, data writes, imports, migrations or badge issuance were performed.
