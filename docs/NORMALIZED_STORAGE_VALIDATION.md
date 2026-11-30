# Normalized storage validation

The candidate preserves source payload strings and current/inactive/version history. Production cutover has completed; see the production completion evidence below.

## Verification

- 174 backend tests and 12 frontend tests pass; lint and production build pass.
- Integration tests cover schema4/5 imports, operator prepare/apply/recovery, production/preview isolation, source switches, guest favorites/watch links, admin sentinel, backup preservation and licensed export.
- Unknown columns/custom dependencies, payload mismatches, importer contention and critical-budget expiry abort safely.
- Independent review approved the repository-defined schema; owner/default grant preflight was added from review.

## Synthetic benchmark

9000 source rows, 1500 locations, 4500 inspections, deterministic seed20261129. Five warmups and25 interleaved measured samples; exact output parity. Local in-memory PGlite results are not hosted Neon/Vercel latency measurements.

| Query | Schema4 median ms | Schema5 median ms | Reduction |
|---|---:|---:|---:|
| counts | 2.951 | 2.551 | 13.57% |
| search | 16.365 | 16.494 | -0.79% |
| profile | 2.095 | 2.222 | -6.11% |
| detail | 2.841 | 3.287 | -15.73% |
| importKeyScan | 62.523 | 61.525 | 1.60% |

Retained catalog serving projection versus equivalent canonical raw aggregation: 165.378ms -> 9.246ms median (94.41% reduction), p95 176.429 -> 10.500ms. Passes >18% duplication gate. No new stored cache is added.

Synthetic total physical namespace bytes: 27205632 -> 22077440. Exact authoritative payload bytes remain 4705110; duplicate current payload bytes become zero.

Inspection detail joins canonical revisions and is about0.45ms slower in this fixture. This tradeoff is disclosed; there is no broad website speedup claim. Full samples and EXPLAIN ANALYZE BUFFERS plans: workspace OUTBOX/NAUSEATED_FACE_NORMALIZED_STORAGE/BENCHMARK.json.

Live baseline homepage, search, restaurant profile and protected-admin redirect passed at1440,1200,768,390,360px without horizontal overflow or page errors. Profile screenshots visually reviewed at each width. Signed-in production account actions are not exercised by this migration QA.

## Recovery

Keep the compatible app live. Explicit recover materializes current canonical payloads, including post-cutover imports, and restores schema4. Recovery may block reads during materialization and should be scheduled as maintenance; it is not covered by the forward2500ms SQL budget. Never roll back to an incompatible application while schema5 serves.

## Production completion

Release8a5499c8084ccc01259c7ed40a56fbd22f0bcc0a is READY in dpl_A9ifsqmJHrydRd15cyi8UCCc1Ke8. Explicit authorized migration4->5 completed, audit IDad9d7a08-454b-4a3f-9d5a-f670f63feec6. Independent committed readback matches all recorded source/revision counts, logical payload byte totals, metadata fingerprints and domain/history counts.

- Source rows877801; active261424; revisions877908.
- Inspections133257; restaurant locations32752; violations172298.
- Change history1494332; import runs87; quarantine8485; backfill windows42.
- Exact current logical payload bytes745772678; revision bytes746186314: unchanged.
- Physical current storage1160503296 -> 246882304bytes. 913620992bytes reclaimed (about914MB decimal). Revision physical storage1058258944bytes unchanged. This is relation storage, not a billing or monthly-transfer claim.
- Five-width post-migration homepage/search/profile/protected-admin journeys and existing King County inspection URLs pass. Search sample response and profile/inspection URLs match baseline. No page errors/overflow observed. Uncached inspection list/detail return real records; anonymous admin delete returns401.
- Guest API503 unavailable response matches the protected prior0d73d11 deployment exactly. Guest accounts remain disabled; signed-in production guest/admin workflows were not exercised.
- Production writes were the explicitly authorized schema/layout migration, metadata pointer copy and migration audit; no new QA inspection/account records. Canonical source/history data retained.

Evidence: workspace OUTBOX/NAUSEATED_FACE_NORMALIZED_STORAGE/PRODUCTION_MIGRATION.json, PRODUCTION_PREPARE.json, AFTER_JOURNEYS.json, AFTER_INSPECTION.json, LIVE_API_CHECK.json, PRIOR_GUEST_BASELINE.json and screenshots. PR:https://github.com/leisstyler-hub/Nauseated-Face/pull/11.

Keep the compatible application deployed. Do not promote older schema4-only deployments without explicit current-based recovery. Recovery can require a maintenance window. No billing, domains, database provider, credentials or authentication configuration changed. Existing Neon retained; Supabase is not used.
