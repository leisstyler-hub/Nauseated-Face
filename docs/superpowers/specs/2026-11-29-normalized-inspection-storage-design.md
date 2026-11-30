# Normalized inspection storage design

Tyler authorized implementation and data migration in Buzz d77c9ed103b0fa05da6f23f9a9ac8f9c0088b1859f20ddb87715d2041c202f66 and required existing connections/site functionality in d2593986439cf75fce4686c9e13426a1d298c11d85b1724acb8255f236359f54. Optional duplicate serving data requires measured speed improvement over 18%.

## Architecture and scope

One Postgres database, same production/preview namespaces. Preserve existing canonical jurisdiction/official business and inspection IDs, restaurant slugs, public contracts, credentials and account schemas. The linked location/inspection/violation domain already exists; do not replace working identities or invent cross-authority merging. Ground-up source storage uses one exact authoritative payload per existing (source_id,hash) in row_revisions; current state becomes narrow source_row_heads pointing to it. A source_rows compatibility VIEW exposes the old logical record shape to all readers, exports and backup tools. No raw JSONB conversion or loss of literal strings.

Build a compact metadata-only replacement while public reads remain available. Prove every current payload and event ID matches its canonical revision, copy metadata exactly, preserve defaults/indexes/outgoing foreign keys and validate replacement incoming relationships. During a bounded forward cutover, swap the logical name to a compatibility view and rebind existing foreign-key names. Remove the old redundant physical table only after exact canonical equality and metadata parity; RESTRICT and the transaction abort on unknown dependencies. Canonical revisions remain intact. This compact replacement releases redundant physical storage without a blocking VACUUM FULL.

Preserve table owner and SELECT grants, including PUBLIC/column grants. Refuse unexpected columns, custom constraints/triggers/rules/policies, replication/storage settings, unsupported dependencies, custom creation-time default privileges or an owner unable to read canonical revisions. Metadata-only source_row_keys is a normal view, not duplicated stored data.

## Alternatives and rationale

A separate database/service adds connection/identity/cutover complexity without evidence it helps. Per-city databases conflict with authority-wide data and global discovery. Rewriting all read contracts immediately risks site links and exports. Retaining current duplicated raw JSON indefinitely fails the organizing requirement. Use normalized payloads plus existing derived public projections; evaluate their speed separately with an explicit >18% gate. Add no new caches/materialized payload copies on assumption.

## Rollout and recovery

Publish a schema4-and5-compatible reader/importer first, verify live SHA and routes, then run explicit operator migration in existing production runtime after build. Migration uses the same importer advisory lock, 1500ms per-lock acquisition timeout, 120s preflight statements, a 2500ms forward critical-SQL budget, transaction, pre/post manifest and rollback-on-failure. The transaction commit itself adds network latency; this is not a zero-pause guarantee. Full independent post-commit readback runs outside exclusive locks while imports remain excluded. No automatic migration runs during public reads/default builds. The first explicitly overridden deployment prepares the additive metadata view while verifying the old live SHA. After the compatible SHA is live, a second explicit deployment invokes apply only after verifying that exact serving SHA and its schema4/5 marker. Existing public readers retain source_rows shape; new importer targets physical heads at5 and legacy table at4. In-flight imports finish or cause migration to defer without partial state. No pool/credential/auth changes.

Explicit recovery materializes current raw_json back from canonical revisions, including data ingested after migration, before restoring the legacy physical name/schema4. Never restore a stale snapshot over new history. Test rollback and post-rollback imports. A pre-compatible application commit is not a safe rollback while schema5 is active. Recovery materializes payloads under an exclusive lock and may block reads longer than forward cutover; schedule it as maintenance if required. Recovery changes internal physical column order; repository readers use named columns. Logical record/API shapes remain intact.

## Measurement and acceptance

Preserve exact logical source records and full revision history, application responses and source publication behavior. Run full backend/frontend suites and five-width public journeys. Benchmark deterministic synthetic multi-location/multi-inspection data with equivalent query output, warmups, interleaved baseline/candidate samples, medians/p95, physical/logical bytes and plans. Optional serving duplication is justified only where median latency reduction exceeds18% with p95 not regressing. A local result is not a hosted end-to-end speed promise. Production operator preflight records actual counts/bytes; no invented growth/billing figures.

## Primary research

- https://www.postgresql.org/docs/17/ddl-constraints.html (composite FK integrity)
- https://www.postgresql.org/docs/17/sql-createview.html (logical view compatibility, not copied storage)
- https://www.postgresql.org/docs/17/sql-altertable.html (locks and dropped-column physical space caveat)
- https://www.postgresql.org/docs/17/using-explain.html (ANALYZE/runtime and overhead)
- https://www.postgresql.org/docs/17/storage-toast.html (existing large-value compression)

No partitioning, new object storage, new billing or auth rewrite is required by current evidence. Migration manifests and measured results control release claims.
