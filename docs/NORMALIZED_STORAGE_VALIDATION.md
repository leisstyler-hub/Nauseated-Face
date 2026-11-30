# Normalized storage validation

The candidate preserves source payload strings and current/inactive/version history. Production cutover remains pending at this evidence point.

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
